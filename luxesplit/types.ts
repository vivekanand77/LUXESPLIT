
export interface Member {
  id: string;
  name: string;
  roomId: string;
  createdAt?: Date;
}

export interface Room {
  id: string;
  name: string;
  memberCount: number;
  isActive: boolean;
  createdAt?: Date;
}

// Payment by a single member for an expense
export interface Payment {
  memberId: string;
  amount: number;
}

export interface Expense {
  id: string;
  roomId: string;
  itemName: string;
  totalAmount: number;
  date: string;
  payments: Payment[];       // Multiple payers with their amounts
  beneficiaries: string[];   // Member IDs who benefit from this expense
}

/**
 * OBLIGATION-BASED DEBT MODEL
 * 
 * Each expense generates explicit debtor → creditor records.
 * This replaces net-balance calculations for complete transparency.
 * 
 * Key Principle: Every expense creates N obligations where N = 
 * (number of beneficiaries) × (number of payers who paid for that beneficiary's share)
 */
export interface Obligation {
  id: string;
  
  // Who owes money
  debtorId: string;
  debtorName: string;
  
  // Who is owed money (the payer)
  creditorId: string;
  creditorName: string;
  
  // Amount owed for this specific expense
  amount: number;
  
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
}

export type Screen = 'login' | 'members' | 'add-expense' | 'dashboard' | 'settlement' | 'member-profile';
