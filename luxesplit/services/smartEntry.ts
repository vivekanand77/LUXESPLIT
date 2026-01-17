/**
 * Smart Entry Service
 * 
 * Provides AI-powered expense parsing via secure Firebase Functions.
 * The Gemini API key is stored server-side, never exposed to clients.
 */

import { getFunctions, httpsCallable, HttpsCallableResult } from 'firebase/functions';
import app from '../firebase';

// Types for the Smart Entry API
export interface SmartEntryInput {
    text: string;
    memberNames: string[];
}

export interface SmartEntryPayer {
    name: string;
    amount: number;
}

export interface SmartEntryResult {
    amount: number;
    description: string;
    payers: SmartEntryPayer[];
    beneficiaryNames: string[];
}

interface SmartEntryResponse {
    success: boolean;
    data: SmartEntryResult;
}

// Initialize Functions
const functions = getFunctions(app);

// Callable function reference
const parseSmartExpenseFunction = httpsCallable<SmartEntryInput, SmartEntryResponse>(
    functions, 
    'parseSmartExpense'
);

/**
 * Parse expense text using AI (via secure Firebase Function)
 * 
 * @param text - Natural language expense description
 * @param memberNames - List of member names for context
 * @returns Parsed expense data
 * @throws Error if parsing fails or user is not authenticated
 */
export async function parseSmartExpense(
    text: string, 
    memberNames: string[]
): Promise<SmartEntryResult> {
    // Input validation (also done server-side, but fail fast)
    if (!text || text.trim().length === 0) {
        throw new Error('Please enter an expense description');
    }
    
    if (text.length > 500) {
        throw new Error('Expense description is too long. Maximum 500 characters.');
    }
    
    if (!memberNames || memberNames.length === 0) {
        throw new Error('Member information is required');
    }
    
    try {
        const result: HttpsCallableResult<SmartEntryResponse> = await parseSmartExpenseFunction({
            text: text.trim(),
            memberNames: memberNames.filter(n => n && n.trim().length > 0)
        });
        
        if (!result.data.success) {
            throw new Error('Failed to parse expense');
        }
        
        return result.data.data;
    } catch (error: unknown) {
        // Handle Firebase Function errors
        if (error && typeof error === 'object' && 'code' in error) {
            const fbError = error as { code: string; message: string };
            switch (fbError.code) {
                case 'functions/unauthenticated':
                    throw new Error('Please sign in to use Smart Entry');
                case 'functions/resource-exhausted':
                    throw new Error('Too many requests. Please wait a moment.');
                case 'functions/invalid-argument':
                    throw new Error(fbError.message || 'Invalid input');
                case 'functions/unavailable':
                    throw new Error('Smart Entry is temporarily unavailable');
                default:
                    console.error('Smart Entry error:', fbError);
                    throw new Error('Failed to process. Please try entering manually.');
            }
        }
        
        console.error('Smart Entry error:', error);
        throw new Error('Failed to process expense. Please try again.');
    }
}

/**
 * Check if Smart Entry is available
 * (Can be used to hide/show the feature based on auth state)
 */
export function isSmartEntryAvailable(): boolean {
    // Smart Entry requires authentication
    // This could be extended to check for feature flags, etc.
    return true;
}
