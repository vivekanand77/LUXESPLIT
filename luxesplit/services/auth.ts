/**
 * AUTH SERVICE
 * 
 * Handles authentication flows including:
 * - Anonymous sign-in
 * - Account upgrade (anonymous → verified)
 * - Google sign-in
 * - Email/password sign-in
 * 
 * Key: Firebase preserves UID during account linking,
 * so all user data remains intact after upgrade.
 */

import {
    signInAnonymously,
    signInWithPopup,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    linkWithPopup,
    linkWithCredential,
    GoogleAuthProvider,
    EmailAuthProvider,
    User,
    AuthError
} from 'firebase/auth';
import { auth } from '../firebase';

// ============ PROVIDERS ============

const googleProvider = new GoogleAuthProvider();

// ============ ANONYMOUS AUTH ============

/**
 * Sign in anonymously (guest access).
 * Creates a temporary Firebase UID that persists until:
 * - User signs out
 * - User upgrades to verified account
 * - Browser data is cleared
 */
export const signInAsGuest = async (): Promise<User> => {
    const result = await signInAnonymously(auth);
    return result.user;
};

// ============ ACCOUNT UPGRADE (ANONYMOUS → VERIFIED) ============

/**
 * Upgrade anonymous account to Google.
 * 
 * IMPORTANT: This preserves the Firebase UID, so all existing
 * room memberships, expenses, and permissions remain intact.
 * 
 * @throws AuthError if linking fails (e.g., Google account already linked to another user)
 */
export const upgradeToGoogle = async (currentUser: User): Promise<User> => {
    if (!currentUser.isAnonymous) {
        throw new Error('User is already verified. No upgrade needed.');
    }
    
    try {
        const result = await linkWithPopup(currentUser, googleProvider);
        return result.user;
    } catch (error) {
        const authError = error as AuthError;
        
        // Handle specific error cases
        if (authError.code === 'auth/credential-already-in-use') {
            throw new Error('This Google account is already linked to another user. Please use a different account.');
        }
        
        if (authError.code === 'auth/popup-closed-by-user') {
            throw new Error('Sign-in popup was closed. Please try again.');
        }
        
        throw error;
    }
};

/**
 * Upgrade anonymous account to email/password.
 * 
 * @throws AuthError if email is already in use
 */
export const upgradeToEmail = async (
    currentUser: User,
    email: string,
    password: string
): Promise<User> => {
    if (!currentUser.isAnonymous) {
        throw new Error('User is already verified. No upgrade needed.');
    }
    
    try {
        const credential = EmailAuthProvider.credential(email, password);
        const result = await linkWithCredential(currentUser, credential);
        return result.user;
    } catch (error) {
        const authError = error as AuthError;
        
        if (authError.code === 'auth/email-already-in-use') {
            throw new Error('This email is already registered. Please use a different email or sign in.');
        }
        
        if (authError.code === 'auth/weak-password') {
            throw new Error('Password is too weak. Please use at least 6 characters.');
        }
        
        throw error;
    }
};

// ============ DIRECT SIGN-IN (NON-ANONYMOUS) ============

/**
 * Sign in with Google directly (not upgrading anonymous).
 */
export const signInWithGoogle = async (): Promise<User> => {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
};

/**
 * Sign in with email/password.
 */
export const signInWithEmail = async (email: string, password: string): Promise<User> => {
    const result = await signInWithEmailAndPassword(auth, email, password);
    return result.user;
};

/**
 * Create new account with email/password.
 */
export const createAccountWithEmail = async (email: string, password: string): Promise<User> => {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    return result.user;
};

// ============ SIGN OUT ============

/**
 * Sign out current user.
 * WARNING: If user is anonymous, all data association is lost.
 */
export const signOut = async (): Promise<void> => {
    await auth.signOut();
};

// ============ USER INFO HELPERS ============

/**
 * Get user display name from various sources.
 */
export const getUserDisplayName = (user: User | null): string => {
    if (!user) return 'Guest';
    return user.displayName || user.email?.split('@')[0] || 'User';
};

/**
 * Get user avatar URL.
 */
export const getUserPhotoURL = (user: User | null): string | null => {
    return user?.photoURL || null;
};

/**
 * Get verification provider name.
 */
export const getProviderName = (user: User | null): string => {
    if (!user) return 'None';
    if (user.isAnonymous) return 'Guest';
    
    const providerId = user.providerData[0]?.providerId;
    switch (providerId) {
        case 'google.com': return 'Google';
        case 'password': return 'Email';
        default: return 'Verified';
    }
};
