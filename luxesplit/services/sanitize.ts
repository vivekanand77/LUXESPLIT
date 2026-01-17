/**
 * INPUT SANITIZATION SERVICE
 * 
 * Provides functions to sanitize user inputs and prevent:
 * - XSS (Cross-Site Scripting) attacks
 * - HTML injection
 * - SQL-like injection patterns
 * - Excessive whitespace/newlines
 * - Overly long inputs
 */

// ============ HTML ENTITY ENCODING ============

/**
 * Encode HTML entities to prevent XSS attacks.
 * Converts dangerous characters to their HTML entity equivalents.
 */
const encodeHtmlEntities = (str: string): string => {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .replace(/\//g, '&#x2F;');
};

// ============ WHITESPACE NORMALIZATION ============

/**
 * Normalize whitespace: collapse multiple spaces, trim edges.
 */
const normalizeWhitespace = (str: string): string => {
    return str
        .replace(/\s+/g, ' ')  // Collapse multiple whitespace to single space
        .trim();
};

/**
 * Remove all newlines and carriage returns.
 */
const removeNewlines = (str: string): string => {
    return str.replace(/[\r\n]+/g, ' ');
};

// ============ DANGEROUS PATTERN REMOVAL ============

/**
 * Remove script tags and event handlers.
 */
const removeScriptPatterns = (str: string): string => {
    return str
        // Remove script tags
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        // Remove event handlers
        .replace(/\bon\w+\s*=/gi, '')
        // Remove javascript: URLs
        .replace(/javascript:/gi, '')
        // Remove data: URLs (can contain scripts)
        .replace(/data:/gi, '');
};

/**
 * Remove SQL-like injection patterns (for defense in depth).
 */
const removeSqlPatterns = (str: string): string => {
    return str
        .replace(/(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE)\b)/gi, '')
        .replace(/--/g, '')
        .replace(/;/g, '');
};

// ============ LENGTH LIMITS ============

/**
 * Truncate string to max length.
 */
const truncate = (str: string, maxLength: number): string => {
    if (str.length <= maxLength) return str;
    return str.substring(0, maxLength);
};

// ============ MAIN SANITIZATION FUNCTIONS ============

export interface SanitizeOptions {
    maxLength?: number;
    allowNewlines?: boolean;
    encodeHtml?: boolean;
    removeSql?: boolean;
}

const DEFAULT_OPTIONS: SanitizeOptions = {
    maxLength: 500,
    allowNewlines: false,
    encodeHtml: true,
    removeSql: true,
};

/**
 * Sanitize a general text input.
 * Use this for names, descriptions, notes, etc.
 */
export const sanitizeText = (
    input: string | null | undefined,
    options: SanitizeOptions = {}
): string => {
    if (!input) return '';
    
    const opts = { ...DEFAULT_OPTIONS, ...options };
    let sanitized = String(input);
    
    // 1. Remove dangerous patterns first
    sanitized = removeScriptPatterns(sanitized);
    
    if (opts.removeSql) {
        sanitized = removeSqlPatterns(sanitized);
    }
    
    // 2. Handle newlines
    if (!opts.allowNewlines) {
        sanitized = removeNewlines(sanitized);
    }
    
    // 3. Normalize whitespace
    sanitized = normalizeWhitespace(sanitized);
    
    // 4. Encode HTML entities (if enabled)
    if (opts.encodeHtml) {
        sanitized = encodeHtmlEntities(sanitized);
    }
    
    // 5. Truncate to max length
    if (opts.maxLength) {
        sanitized = truncate(sanitized, opts.maxLength);
    }
    
    return sanitized;
};

/**
 * Sanitize a display name (person's name).
 * More restrictive than general text.
 */
export const sanitizeName = (input: string | null | undefined): string => {
    if (!input) return '';
    
    let sanitized = String(input);
    
    // Remove all non-alphanumeric except spaces, hyphens, apostrophes, and periods
    sanitized = sanitized.replace(/[^a-zA-Z0-9\s\-'.\u0080-\uFFFF]/g, '');
    
    // Normalize whitespace
    sanitized = normalizeWhitespace(sanitized);
    
    // Limit length for names
    sanitized = truncate(sanitized, 100);
    
    return sanitized;
};

/**
 * Sanitize an expense description/item name.
 */
export const sanitizeDescription = (input: string | null | undefined): string => {
    return sanitizeText(input, {
        maxLength: 200,
        allowNewlines: false,
        encodeHtml: true,
        removeSql: true,
    });
};

/**
 * Sanitize a room name.
 */
export const sanitizeRoomName = (input: string | null | undefined): string => {
    if (!input) return '';
    
    let sanitized = String(input);
    
    // Remove dangerous characters but allow common punctuation
    sanitized = sanitized.replace(/[<>'"`;]/g, '');
    
    // Normalize whitespace
    sanitized = normalizeWhitespace(sanitized);
    
    // Limit length
    sanitized = truncate(sanitized, 50);
    
    return sanitized;
};

/**
 * Sanitize a note/comment (allows newlines).
 */
export const sanitizeNote = (input: string | null | undefined): string => {
    return sanitizeText(input, {
        maxLength: 1000,
        allowNewlines: true,
        encodeHtml: true,
        removeSql: true,
    });
};

/**
 * Validate and sanitize a currency amount.
 * Returns null if invalid.
 */
export const sanitizeAmount = (
    input: string | number | null | undefined,
    maxAmount: number = 10000000
): number | null => {
    if (input === null || input === undefined || input === '') return null;
    
    let amount: number;
    
    if (typeof input === 'string') {
        // Remove currency symbols and commas
        const cleaned = input.replace(/[₹$€£,\s]/g, '');
        amount = parseFloat(cleaned);
    } else {
        amount = input;
    }
    
    // Validate
    if (isNaN(amount) || !isFinite(amount)) return null;
    if (amount <= 0) return null;
    if (amount > maxAmount) return null;
    
    // Round to 2 decimal places
    return Math.round(amount * 100) / 100;
};

/**
 * Validate email format (basic validation).
 */
export const isValidEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
};

/**
 * Sanitize and validate email.
 */
export const sanitizeEmail = (input: string | null | undefined): string => {
    if (!input) return '';
    
    let sanitized = String(input).trim().toLowerCase();
    sanitized = truncate(sanitized, 254); // Max email length
    
    return sanitized;
};
