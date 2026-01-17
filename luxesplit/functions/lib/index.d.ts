/**
 * Firebase Cloud Functions for LuxeSplit
 *
 * Secure API endpoints for server-side operations.
 * The Gemini API key is stored in Firebase environment config,
 * NOT exposed to the client.
 */
import * as functions from 'firebase-functions';
interface SmartExpenseData {
    text: string;
    memberNames: string[];
}
interface SmartExpenseResult {
    success: boolean;
    data: {
        amount: number;
        description: string;
        payers: Array<{
            name: string;
            amount: number;
        }>;
        beneficiaryNames: string[];
    };
}
/**
 * Smart Entry Parser
 *
 * Securely processes expense text using Gemini AI.
 * Requires authenticated user and applies rate limiting.
 */
export declare const parseSmartExpense: functions.https.CallableFunction<SmartExpenseData, Promise<SmartExpenseResult>, unknown>;
export {};
