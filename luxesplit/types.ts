
// ============ ROLE & PERMISSION TYPES ============

/**
 * Room member roles for authorization.
 * OWNER: Full control, can execute settlements, approve joins
 * MEMBER: Verified user with standard permissions
 * ANONYMOUS_MEMBER: Temporary user with limited permissions
 * FROZEN: Read-only access, cannot add expenses
 */
export type RoomRole = 'OWNER' | 'MEMBER' | 'ANONYMOUS_MEMBER' | 'FROZEN';

/**
 * Join request status for room access control.
 * PENDING: Awaiting approval from owner/quorum
 * APPROVED: Can access room fully
 * REJECTED: Access denied
 * EXPIRED: Request timed out (default 24h)
 */
export type JoinRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';

/**
 * Room member record with role and verification status.
 * Stored in Firestore: rooms/{roomId}/roomMembers/{userId}
 */
export interface RoomMember {
  userId: string;            // Firebase Auth UID
  memberId: string;        // Reference to member document in members subcollection
  name: string;
  role: RoomRole;
  isVerified: boolean;     // True if user upgraded from anonymous
  joinedAt: Date;
  lastActiveAt?: Date;
}

/**
 * Join request for room access.
 * Stored in Firestore: rooms/{roomId}/joinRequests/{requestId}
 */
export interface JoinRequest {
  id: string;
  userId: string;
  userName: string;
  isVerified?: boolean;    // True if user has verified account (not anonymous)
  roomCode: string;        // Room code used to request join
  requestedAt: Date;
  expiresAt: Date;         // Auto-expire after 24h
  status: JoinRequestStatus;
  approvedBy?: string[];   // UIDs of approvers (for quorum)
  rejectedBy?: string;     // UID of rejector
  processedAt?: Date;
}

/**
 * Leave request status
 */
export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/**
 * Leave request for members wanting to exit a room.
 * Requires owner approval before removal.
 * Stored in Firestore: rooms/{roomId}/leaveRequests/{requestId}
 */
export interface LeaveRequest {
  id: string;
  userId: string;
  userName: string;
  memberId: string;        // Reference to member document
  requestedAt: Date;
  status: LeaveRequestStatus;
  processedBy?: string;    // UID of owner who processed
  processedAt?: Date;
  reason?: string;         // Optional reason for leaving
}

// ============ SETTLEMENT PERIOD TYPES ============

/**
 * Settlement period for archiving.
 * Instead of deleting expenses, we archive them under periods.
 * Stored in Firestore: rooms/{roomId}/periods/{periodId}
 */
export interface SettlementPeriod {
  id: string;
  roomId: string;
  executedBy: string;      // UID of user who executed
  executedByName: string;
  executedAt: Date;
  startDate: Date;         // First expense date in period
  endDate: Date;           // Last expense date in period
  membersSnapshot: MemberSnapshot[];  // Frozen state of members
  obligationSummary: ObligationSummary[];  // Final obligations
  totalVolume: number;     // Sum of all expenses
}

/**
 * Frozen member state at settlement time.
 */
export interface MemberSnapshot {
  memberId: string;
  name: string;
  totalPaid: number;
  totalOwed: number;
  netBalance: number;
}

/**
 * Summary of obligations at settlement.
 */
export interface ObligationSummary {
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  totalAmount: number;
}

// ============ SETTLEMENT CONFIRMATION TYPES ============

/**
 * Settlement confirmation record.
 * Created when a creditor confirms they received payment from a debtor.
 * Stored in Firestore: rooms/{roomId}/settlementConfirmations/{confirmationId}
 * 
 * Only the creditor (person owed money) can create this record.
 * This provides an audit trail and allows partial settlements.
 * 
 * IMPORTANT: debtorId and creditorId use member IDs (not user IDs)
 * for consistent lookup with obligations/settlements.
 */
export interface SettlementConfirmation {
  id: string;
  roomId: string;

  // Which obligation(s) this confirmation is for
  obligationIds: string[];   // Can confirm multiple obligations at once

  // Settlement details (uses member IDs for consistency)
  debtorId: string;          // Member ID of who paid
  debtorName: string;
  creditorId: string;        // Member ID of who received
  creditorName: string;

  // Amount confirmed
  amount: number;            // Total amount confirmed

  // Confirmation metadata
  confirmedBy: string;       // Firebase UID of who confirmed
  creditorUserId?: string;   // Firebase UID of creditor (for security audit)
  confirmedAt: Date;

  // Optional reference (e.g., UPI transaction ID)
  paymentReference?: string;
  note?: string;
}

/**
 * Aggregated settlement status for UI display.
 * Groups obligations by creditor for creditor-centric view.
 */
export interface CreditorSettlementGroup {
  creditorId: string;
  creditorName: string;
  totalOwed: number;         // Total amount owed to this creditor
  confirmedAmount: number;   // Amount already confirmed
  remainingAmount: number;   // Amount still pending
  debtors: DebtorDetail[];   // Individual debtor breakdowns
}

export interface DebtorDetail {
  debtorId: string;
  debtorName: string;
  amount: number;            // Amount this debtor owes to the creditor
  confirmedAmount: number;   // Already confirmed
  remainingAmount: number;   // Still pending
  obligations: Obligation[]; // Specific obligations
  isConfirmed: boolean;      // Fully confirmed?
}

// ============ REMINDER TYPES ============

/**
 * Payment reminder from creditor to debtor.
 * Stored in Firestore: rooms/{roomId}/reminders/{reminderId}
 */
export interface PaymentReminder {
  id: string;
  roomId: string;
  fromUserId: string;      // Creditor sending reminder
  fromUserName: string;
  toUserId: string;        // Debtor receiving reminder
  toUserName: string;
  obligationIds: string[]; // Specific obligations this reminder is for
  totalAmount: number;
  sentAt: Date;
  message?: string;
}

/**
 * Cooldown tracking for rate-limiting reminders.
 * Key: `${fromUserId}_${toUserId}` → last reminder timestamp
 */
export interface ReminderCooldown {
  lastSentAt: Date;
  cooldownMinutes: number; // Default 24 hours = 1440 minutes
}

// ============ EXTENDED OBLIGATION FOR PARTIAL SETTLEMENTS ============

export interface Member {
  id: string;
  name: string;
  roomId: string;
  createdAt?: Date;
}

export interface Room {
  id: string;
  name: string;
  roomCode: string;        // 6-8 character unique code for joining
  memberCount: number;
  isActive: boolean;
  createdAt?: Date;
  // New fields for governance
  ownerId?: string;        // Firebase UID of owner
  ownerVerified?: boolean; // True if owner has verified account
  requireApproval?: boolean; // Whether joins need approval
  approvalQuorum?: number; // Percentage needed for quorum (e.g., 60)
}

// Payment by a single member for an expense
export interface Payment {
  memberId: string;
  amount: number;
}

// Expense edit history record for audit trail
export interface ExpenseEditRecord {
  editedBy: string;          // Firebase UID of editor
  editedAt: Date;
  previousValues: {
    itemName?: string;
    totalAmount?: number;
    date?: string;
    payments?: Payment[];
    beneficiaries?: string[];
  };
  reason?: string;           // Optional reason for the edit
}

export interface Expense {
  id: string;
  roomId: string;
  itemName: string;
  totalAmount: number;
  date: string;
  payments: Payment[];       // Multiple payers with their amounts
  beneficiaries: string[];   // Member IDs who benefit from this expense
  // Tracking fields
  createdBy?: string;        // Firebase UID of creator
  createdAt?: Date;
  periodId?: string;         // Set when archived to a period
  // Audit trail
  editHistory?: ExpenseEditRecord[];  // History of edits
  lastEditedBy?: string;     // Firebase UID of last editor
  lastEditedAt?: Date;
}

/**
 * OBLIGATION-BASED DEBT MODEL
 * 
 * Each expense generates explicit debtor → creditor records.
 * This replaces net-balance calculations for complete transparency.
 * 
 * Key Principle: Every expense creates N obligations where N = 
 * (number of beneficiaries) × (number of payers who paid for that beneficiary's share)
 * 
 * EXTENDED: Now supports partial settlements with originalAmount, settledAmount, remainingAmount
 */
export interface Obligation {
  id: string;

  // Who owes money
  debtorId: string;
  debtorName: string;

  // Who is owed money (the payer)
  creditorId: string;
  creditorName: string;

  // Amount tracking for partial settlements
  amount: number;          // Remaining amount (for backward compatibility)
  originalAmount?: number; // Original obligation amount
  settledAmount?: number;  // Amount already settled
  remainingAmount?: number; // Amount still owed

  // Link to source expense for auditability
  expenseId: string;
  expenseDescription: string;

  // Room context
  roomId: string;
}

// Calculated stats for a member (not stored, computed from obligations)
export interface MemberStats {
  memberId: string;
  memberName: string;
  totalExpense: number;   // What they should pay (sum of shares as beneficiary)
  totalSpends: number;    // What they actually paid (sum of payments)
  balance: number;        // spends - expense (positive = receive, negative = pay)
  // Detailed obligation breakdown
  owesTo: Obligation[];   // What this member owes to others
  owedBy: Obligation[];   // What others owe to this member
}

// Settlement instruction derived from obligations
export interface Settlement {
  from: string;           // Member name who should pay
  fromId: string;         // Member ID
  to: string;             // Member name who should receive
  toId: string;           // Member ID
  amount: number;
  // Detailed breakdown of which expenses contribute to this settlement
  obligations: Obligation[];
  // Flag to indicate if this settlement is from greedy optimization
  isOptimized?: boolean;
}

// ============ CONFIGURATION ============

/**
 * App configuration constants.
 * These can be overridden per-room if needed.
 */
export const APP_CONFIG = {
  EXPENSE_EDIT_WINDOW_HOURS: 24,     // Anonymous users can edit expenses within this window
  JOIN_REQUEST_EXPIRY_HOURS: 24,     // Join requests expire after this
  REMINDER_COOLDOWN_HOURS: 24,       // Minimum time between reminders to same user
  DEFAULT_APPROVAL_QUORUM: 60,       // Default quorum percentage for join approvals

  // Rate limiting
  INVITE_COOLDOWN_MINUTES: 5,        // Minimum time between invite generation
  INVITE_MAX_PER_DAY: 10,            // Maximum invites per room per day
  JOIN_REQUEST_COOLDOWN_MINUTES: 30, // Minimum time between join request retries
  CONFIRMATION_COOLDOWN_SECONDS: 10, // Minimum time between settlement confirmations
  EXPENSE_COOLDOWN_SECONDS: 5,       // Minimum time between expense additions

  // Anonymous user limits
  ANONYMOUS_MAX_EXPENSE_AMOUNT: 50000,    // Max expense amount for anonymous users (₹50,000)
  ANONYMOUS_MAX_EXPENSES_PER_DAY: 10,     // Max expenses per day for anonymous users
  VERIFIED_MAX_EXPENSE_AMOUNT: 10000000,  // Max expense amount for verified users (₹1 crore)
} as const;

export type Screen = 'login' | 'members' | 'add-expense' | 'dashboard' | 'settlement' | 'member-profile' | 'settings' | 'join-room' | 'requests' | 'expenses';

// ============ TOAST NOTIFICATION TYPES ============

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

