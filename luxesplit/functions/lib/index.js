"use strict";
/**
 * Firebase Cloud Functions for LuxeSplit
 *
 * Secure API endpoints for server-side operations.
 * The Gemini API key is stored in Firebase environment config,
 * NOT exposed to the client.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSmartExpense = void 0;
const functions = __importStar(require("firebase-functions"));
const https_1 = require("firebase-functions/v2/https");
const genai_1 = require("@google/genai");
// Use functions.config() for secrets in v1 style
const getGeminiApiKey = () => {
    var _a;
    return process.env.GEMINI_API_KEY || ((_a = functions.config().gemini) === null || _a === void 0 ? void 0 : _a.apikey) || '';
};
// Rate limiting map (in production, use Redis or Firestore)
const rateLimitMap = new Map();
const RATE_LIMIT_MAX = 20; // 20 requests per minute
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
function checkRateLimit(userId) {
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
/**
 * Smart Entry Parser
 *
 * Securely processes expense text using Gemini AI.
 * Requires authenticated user and applies rate limiting.
 */
exports.parseSmartExpense = (0, https_1.onCall)(async (request) => {
    // 1. Verify authentication
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'You must be signed in to use Smart Entry.');
    }
    const userId = request.auth.uid;
    // 2. Apply rate limiting
    if (!checkRateLimit(userId)) {
        throw new https_1.HttpsError('resource-exhausted', 'Too many requests. Please wait a moment and try again.');
    }
    // 3. Validate input
    const { text, memberNames } = request.data;
    if (!text || typeof text !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'Expense text is required.');
    }
    if (text.length > 500) {
        throw new https_1.HttpsError('invalid-argument', 'Expense text is too long. Maximum 500 characters.');
    }
    if (!Array.isArray(memberNames) || memberNames.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'Member names are required.');
    }
    // Sanitize member names
    const sanitizedMembers = memberNames
        .filter((name) => typeof name === 'string')
        .map(name => name.slice(0, 50).trim())
        .filter(name => name.length > 0);
    if (sanitizedMembers.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'At least one valid member name is required.');
    }
    // 4. Call Gemini API securely
    try {
        const apiKey = getGeminiApiKey();
        if (!apiKey) {
            console.error('GEMINI_API_KEY secret is not configured');
            throw new https_1.HttpsError('unavailable', 'Smart Entry is temporarily unavailable. Please try again later.');
        }
        const ai = new genai_1.GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
            model: 'gemini-2.0-flash',
            contents: `Analyze this expense: "${text}". Members are: ${sanitizedMembers.join(', ')}.`,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: genai_1.Type.OBJECT,
                    properties: {
                        amount: { type: genai_1.Type.NUMBER },
                        description: { type: genai_1.Type.STRING },
                        payers: {
                            type: genai_1.Type.ARRAY,
                            items: {
                                type: genai_1.Type.OBJECT,
                                properties: {
                                    name: { type: genai_1.Type.STRING },
                                    amount: { type: genai_1.Type.NUMBER }
                                }
                            }
                        },
                        beneficiaryNames: {
                            type: genai_1.Type.ARRAY,
                            items: { type: genai_1.Type.STRING }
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
                    ? parsedData.payers.map((p) => ({
                        name: typeof p.name === 'string' ? p.name.slice(0, 50).trim() : '',
                        amount: typeof p.amount === 'number' ? Math.max(0, p.amount) : 0
                    }))
                    : [],
                beneficiaryNames: Array.isArray(parsedData.beneficiaryNames)
                    ? parsedData.beneficiaryNames
                        .filter((n) => typeof n === 'string')
                        .map((n) => n.slice(0, 50).trim())
                    : []
            }
        };
    }
    catch (error) {
        console.error('Gemini API error:', error);
        // Don't expose internal errors
        if (error instanceof https_1.HttpsError) {
            throw error;
        }
        throw new https_1.HttpsError('internal', 'Failed to process expense. Please try again or enter manually.');
    }
});
//# sourceMappingURL=index.js.map