/**
 * Firebase Cloud Functions for LuxeSplit
 * 
 * Secure API endpoints for server-side operations.
 * The Gemini API key is stored in Firebase environment config,
 * NOT exposed to the client.
 */

import * as functions from 'firebase-functions';
import { onCall, HttpsError, CallableRequest } from 'firebase-functions/v2/https';
import { GoogleGenAI, Type } from '@google/genai';

// Use functions.config() for secrets in v1 style
const getGeminiApiKey = (): string => {
    return process.env.GEMINI_API_KEY || functions.config().gemini?.apikey || '';
};

// Rate limiting map (in production, use Redis or Firestore)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 20; // 20 requests per minute
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute

function checkRateLimit(userId: string): boolean {
    const now = Date.now();
    const userLimit = rateLimitMap.get(userId);
    
    if (!userLimit || now > userLimit.resetAt) {
        rateLimitMap.set(userId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
        return true;
    }
    
    if (userLimit.count >= RATE_LIMIT_MAX) {
        return false;
    }
    
    userLimit.count++;
    return true;
}

interface SmartExpenseData {
    text: string;
    memberNames: string[];
}

interface SmartExpenseResult {
    success: boolean;
    data: {
        amount: number;
        description: string;
        payers: Array<{ name: string; amount: number }>;
        beneficiaryNames: string[];
    };
}

/**
 * Smart Entry Parser
 * 
 * Securely processes expense text using Gemini AI.
 * Requires authenticated user and applies rate limiting.
 */
export const parseSmartExpense = onCall(
    async (request: CallableRequest<SmartExpenseData>): Promise<SmartExpenseResult> => {
        // 1. Verify authentication
        if (!request.auth) {
            throw new HttpsError(
                'unauthenticated',
                'You must be signed in to use Smart Entry.'
            );
        }
        
        const userId = request.auth.uid;
        
        // 2. Apply rate limiting
        if (!checkRateLimit(userId)) {
            throw new HttpsError(
                'resource-exhausted',
                'Too many requests. Please wait a moment and try again.'
            );
        }
        
        // 3. Validate input
        const { text, memberNames } = request.data;
        
        if (!text || typeof text !== 'string') {
            throw new HttpsError(
                'invalid-argument',
                'Expense text is required.'
            );
        }
        
        if (text.length > 500) {
            throw new HttpsError(
                'invalid-argument',
                'Expense text is too long. Maximum 500 characters.'
            );
        }
        
        if (!Array.isArray(memberNames) || memberNames.length === 0) {
            throw new HttpsError(
                'invalid-argument',
                'Member names are required.'
            );
        }
        
        // Sanitize member names
        const sanitizedMembers = memberNames
            .filter((name): name is string => typeof name === 'string')
            .map(name => name.slice(0, 50).trim())
            .filter(name => name.length > 0);
        
        if (sanitizedMembers.length === 0) {
            throw new HttpsError(
                'invalid-argument',
                'At least one valid member name is required.'
            );
        }
        
        // 4. Call Gemini API securely
        try {
            const apiKey = getGeminiApiKey();
            
            if (!apiKey) {
                console.error('GEMINI_API_KEY secret is not configured');
                throw new HttpsError(
                    'unavailable',
                    'Smart Entry is temporarily unavailable. Please try again later.'
                );
            }
            
            const ai = new GoogleGenAI({ apiKey });
            
            const response = await ai.models.generateContent({
                model: 'gemini-2.0-flash',
                contents: `Analyze this expense: "${text}". Members are: ${sanitizedMembers.join(', ')}.`,
                config: {
                    responseMimeType: 'application/json',
                    responseSchema: {
                        type: Type.OBJECT,
                        properties: {
                            amount: { type: Type.NUMBER },
                            description: { type: Type.STRING },
                            payers: {
                                type: Type.ARRAY,
                                items: {
                                    type: Type.OBJECT,
                                    properties: {
                                        name: { type: Type.STRING },
                                        amount: { type: Type.NUMBER }
                                    }
                                }
                            },
                            beneficiaryNames: { 
                                type: Type.ARRAY, 
                                items: { type: Type.STRING } 
                            }
                        },
                        required: ['amount', 'description', 'payers', 'beneficiaryNames']
                    }
                }
            });
            
            const parsedData = JSON.parse(response.text || '{}');
            
            // 5. Validate and sanitize output
            return {
                success: true,
                data: {
                    amount: typeof parsedData.amount === 'number' 
                        ? Math.max(0, Math.min(parsedData.amount, 10000000)) 
                        : 0,
                    description: typeof parsedData.description === 'string'
                        ? parsedData.description.slice(0, 200).trim()
                        : '',
                    payers: Array.isArray(parsedData.payers)
                        ? parsedData.payers.map((p: { name?: string; amount?: number }) => ({
                            name: typeof p.name === 'string' ? p.name.slice(0, 50).trim() : '',
                            amount: typeof p.amount === 'number' ? Math.max(0, p.amount) : 0
                        }))
                        : [],
                    beneficiaryNames: Array.isArray(parsedData.beneficiaryNames)
                        ? parsedData.beneficiaryNames
                            .filter((n: unknown): n is string => typeof n === 'string')
                            .map((n: string) => n.slice(0, 50).trim())
                        : []
                }
            };
            
        } catch (error) {
            console.error('Gemini API error:', error);
            
            // Don't expose internal errors
            if (error instanceof HttpsError) {
                throw error;
            }
            
            throw new HttpsError(
                'internal',
                'Failed to process expense. Please try again or enter manually.'
            );
        }
    }
);
