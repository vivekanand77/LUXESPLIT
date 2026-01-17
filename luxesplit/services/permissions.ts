/**
 * PERMISSION SERVICE
 * 
 * Handles role-based authorization for LuxeSplit.
 * All permission checks are performed client-side for UX,
 * but must be enforced server-side via Firestore Security Rules.
 */

import { User } from 'firebase/auth';
import { auth } from '../firebase';
import { RoomRole, RoomMember, APP_CONFIG, Expense } from '../types';

// ============ SESSION VALIDATION ============

/**
 * Validate that user session is still active.
 * This checks that the auth token is not expired and user is authenticated.
 * Throws error if session is invalid.
 */
export const validateSession = async (): Promise<User> => {
    const user = auth.currentUser;
    
    if (!user) {
        throw new Error('SESSION_EXPIRED: Please sign in again');
    }
    
    try {
        // Force token refresh to validate session is still active
        await user.getIdToken(true);
        return user;
    } catch (error: any) {
        // Token refresh failed - session is invalid
        if (error.code === 'auth/user-token-expired' || 
            error.code === 'auth/user-disabled' ||
            error.code === 'auth/user-not-found') {
            throw new Error('SESSION_EXPIRED: Your session has expired. Please sign in again');
        }
        throw error;
    }
};

/**
 * Validate session without throwing - returns null if invalid.
 */
export const validateSessionSafe = async (): Promise<User | null> => {
    try {
        return await validateSession();
    } catch {
        return null;
    }
};

// ============ USER VERIFICATION CHECKS ============

/**
 * Check if Firebase user is anonymous (temporary identity).
 */
export const isAnonymousUser = (user: User | null): boolean => {
    return user?.isAnonymous ?? true;
};

/**
 * Check if user has verified their account (not anonymous).
 */
export const isVerifiedUser = (user: User | null): boolean => {
    return user !== null && !user.isAnonymous;
};

// ============ ROLE-BASED PERMISSION CHECKS ============

/**
 * Permission matrix for room actions.
 * Returns true if the role is allowed to perform the action.
 */
const PERMISSION_MATRIX: Record<string, RoomRole[]> = {
    // Room management
    'room.delete': ['OWNER'],
    'room.edit': ['OWNER'],
    'room.transferOwnership': ['OWNER'],
    
    // Member management
    'member.approve': ['OWNER'],
    'member.reject': ['OWNER'],
    'member.freeze': ['OWNER'],
    'member.remove': ['OWNER'],
    
    // Expense management
    'expense.add': ['OWNER', 'MEMBER', 'ANONYMOUS_MEMBER'],
    'expense.edit': ['OWNER', 'MEMBER', 'ANONYMOUS_MEMBER'], // Further restricted by time window
    'expense.delete': ['OWNER'],
    
    // Settlement
    'settlement.execute': ['OWNER'], // Also requires verified user
    'settlement.view': ['OWNER', 'MEMBER', 'ANONYMOUS_MEMBER', 'FROZEN'],
    
    // Reminders
    'reminder.send': ['OWNER', 'MEMBER'], // Only verified users
    
    // View permissions
    'room.view': ['OWNER', 'MEMBER', 'ANONYMOUS_MEMBER', 'FROZEN'],
    'expense.view': ['OWNER', 'MEMBER', 'ANONYMOUS_MEMBER', 'FROZEN'],
};

/**
 * Check if a role has permission for an action.
 */
export const hasPermission = (role: RoomRole | undefined, action: string): boolean => {
    if (!role) return false;
    const allowedRoles = PERMISSION_MATRIX[action];
    return allowedRoles?.includes(role) ?? false;
};

// ============ COMPOSITE PERMISSION CHECKS ============

/**
 * Check if user can execute settlement.
 * Requires: OWNER role AND verified account.
 */
export const canExecuteSettlement = (
    user: User | null,
    roomMember: RoomMember | null
): { allowed: boolean; reason?: string } => {
    if (!user) {
        return { allowed: false, reason: 'You must be logged in.' };
    }
    
    if (isAnonymousUser(user)) {
        return { allowed: false, reason: 'Verify your account to execute settlements.' };
    }
    
    if (!roomMember) {
        return { allowed: false, reason: 'You are not a member of this room.' };
    }
    
    if (roomMember.role !== 'OWNER') {
        return { allowed: false, reason: 'Only the room owner can execute settlements.' };
    }
    
    return { allowed: true };
};

/**
 * Check if user can edit an expense.
 * Anonymous users: only within edit window (default 24h).
 * Verified users: anytime if they have permission.
 */
export const canEditExpense = (
    user: User | null,
    roomMember: RoomMember | null,
    expense: Expense
): { allowed: boolean; reason?: string } => {
    if (!user || !roomMember) {
        return { allowed: false, reason: 'You must be a member of this room.' };
    }
    
    if (roomMember.role === 'FROZEN') {
        return { allowed: false, reason: 'Your account is frozen. Contact the room owner.' };
    }
    
    // Check basic permission
    if (!hasPermission(roomMember.role, 'expense.edit')) {
        return { allowed: false, reason: 'You do not have permission to edit expenses.' };
    }
    
    // Anonymous users have time-limited edit window
    if (isAnonymousUser(user)) {
        const createdAt = expense.createdAt ? new Date(expense.createdAt) : new Date(expense.date);
        const hoursElapsed = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60);
        
        if (hoursElapsed > APP_CONFIG.EXPENSE_EDIT_WINDOW_HOURS) {
            return { 
                allowed: false, 
                reason: `Verify your account to edit expenses older than ${APP_CONFIG.EXPENSE_EDIT_WINDOW_HOURS} hours.` 
            };
        }
        
        // Anonymous users can only edit their own expenses
        if (expense.createdBy && expense.createdBy !== user.uid) {
            return { allowed: false, reason: 'You can only edit expenses you created.' };
        }
    }
    
    return { allowed: true };
};

/**
 * Check if user can approve/reject join requests.
 */
export const canManageJoinRequests = (
    user: User | null,
    roomMember: RoomMember | null
): { allowed: boolean; reason?: string } => {
    if (!user) {
        return { allowed: false, reason: 'You must be logged in.' };
    }
    
    if (isAnonymousUser(user)) {
        return { allowed: false, reason: 'Verify your account to manage join requests.' };
    }
    
    if (!roomMember || roomMember.role !== 'OWNER') {
        return { allowed: false, reason: 'Only the room owner can manage join requests.' };
    }
    
    return { allowed: true };
};

/**
 * Check if user can send payment reminders.
 */
export const canSendReminder = (
    user: User | null,
    roomMember: RoomMember | null
): { allowed: boolean; reason?: string } => {
    if (!user) {
        return { allowed: false, reason: 'You must be logged in.' };
    }
    
    if (isAnonymousUser(user)) {
        return { allowed: false, reason: 'Verify your account to send reminders.' };
    }
    
    if (!roomMember) {
        return { allowed: false, reason: 'You are not a member of this room.' };
    }
    
    if (!hasPermission(roomMember.role, 'reminder.send')) {
        return { allowed: false, reason: 'You do not have permission to send reminders.' };
    }
    
    return { allowed: true };
};

/**
 * Get the effective role for a new user joining a room.
 */
export const getNewMemberRole = (user: User | null, isFirstMember: boolean): RoomRole => {
    if (isFirstMember) {
        // First member becomes owner (temporary if anonymous)
        return 'OWNER';
    }
    
    // New members are anonymous until verified
    return isAnonymousUser(user) ? 'ANONYMOUS_MEMBER' : 'MEMBER';
};

/**
 * Check if user's ownership should be flagged as temporary.
 */
export const isTemporaryOwner = (user: User | null, role: RoomRole): boolean => {
    return role === 'OWNER' && isAnonymousUser(user);
};
