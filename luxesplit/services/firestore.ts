// Firestore service layer for LuxeSplit
import {
    collection,
    doc,
    addDoc,
    getDocs,
    getDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    orderBy,
    Timestamp,
    onSnapshot,
    increment,
    writeBatch
} from 'firebase/firestore';
import { db } from '../firebase';
import { Room, Member, Expense, MemberStats, Settlement, Payment, Obligation } from '../types';

// ============ ROOMS ============

export const createRoom = async (name: string): Promise<Room> => {
    const roomRef = await addDoc(collection(db, 'rooms'), {
        name,
        memberCount: 0,
        isActive: true,
        createdAt: Timestamp.now()
    });

    return {
        id: roomRef.id,
        name,
        memberCount: 0,
        isActive: true,
        createdAt: new Date()
    };
};

export const getRooms = async (): Promise<Room[]> => {
    const roomsSnap = await getDocs(
        query(collection(db, 'rooms'), orderBy('createdAt', 'desc'))
    );

    return roomsSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        memberCount: doc.data().memberCount || 0,
        isActive: doc.data().isActive ?? true,
        createdAt: doc.data().createdAt?.toDate()
    }));
};

export const subscribeToRooms = (callback: (rooms: Room[]) => void) => {
    return onSnapshot(
        query(collection(db, 'rooms'), orderBy('createdAt', 'desc')),
        (snapshot) => {
            const rooms = snapshot.docs.map(doc => ({
                id: doc.id,
                name: doc.data().name,
                memberCount: doc.data().memberCount || 0,
                isActive: doc.data().isActive ?? true,
                createdAt: doc.data().createdAt?.toDate()
            }));
            callback(rooms);
        }
    );
};

// ============ MEMBERS ============

export const addMember = async (roomId: string, name: string): Promise<Member> => {
    const memberRef = await addDoc(collection(db, 'rooms', roomId, 'members'), {
        name,
        createdAt: Timestamp.now()
    });

    // Update room member count
    const roomRef = doc(db, 'rooms', roomId);
    await updateDoc(roomRef, {
        memberCount: increment(1)
    });

    return {
        id: memberRef.id,
        name,
        roomId,
        createdAt: new Date()
    };
};

export const getMembers = async (roomId: string): Promise<Member[]> => {
    const membersSnap = await getDocs(
        query(collection(db, 'rooms', roomId, 'members'), orderBy('createdAt', 'asc'))
    );

    return membersSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        roomId,
        createdAt: doc.data().createdAt?.toDate()
    }));
};

export const subscribeToMembers = (roomId: string, callback: (members: Member[]) => void) => {
    return onSnapshot(
        query(collection(db, 'rooms', roomId, 'members'), orderBy('createdAt', 'asc')),
        (snapshot) => {
            const members = snapshot.docs.map(doc => ({
                id: doc.id,
                name: doc.data().name,
                roomId,
                createdAt: doc.data().createdAt?.toDate()
            }));
            callback(members);
        }
    );
};

export const deleteMember = async (roomId: string, memberId: string): Promise<void> => {
    await deleteDoc(doc(db, 'rooms', roomId, 'members', memberId));

    // Update room member count
    const roomRef = doc(db, 'rooms', roomId);
    await updateDoc(roomRef, {
        memberCount: increment(-1)
    });
};

// ============ EXPENSES ============

export const addExpense = async (expense: Omit<Expense, 'id'>): Promise<Expense> => {
    const expenseRef = await addDoc(collection(db, 'rooms', expense.roomId, 'expenses'), {
        itemName: expense.itemName,
        totalAmount: expense.totalAmount,
        date: expense.date,
        payments: expense.payments,
        beneficiaries: expense.beneficiaries,
        createdAt: Timestamp.now()
    });

    return {
        id: expenseRef.id,
        ...expense
    };
};

export const getExpenses = async (roomId: string, month?: string): Promise<Expense[]> => {
    let q = query(
        collection(db, 'rooms', roomId, 'expenses'),
        orderBy('date', 'desc')
    );

    const expensesSnap = await getDocs(q);

    let expenses = expensesSnap.docs.map(doc => ({
        id: doc.id,
        roomId,
        itemName: doc.data().itemName,
        totalAmount: doc.data().totalAmount,
        date: doc.data().date,
        payments: doc.data().payments || [],
        beneficiaries: doc.data().beneficiaries || []
    }));

    // Filter by month if provided (YYYY-MM format)
    if (month) {
        expenses = expenses.filter(e => e.date.startsWith(month));
    }

    return expenses;
};

export const subscribeToExpenses = (roomId: string, callback: (expenses: Expense[]) => void) => {
    return onSnapshot(
        query(collection(db, 'rooms', roomId, 'expenses'), orderBy('date', 'desc')),
        (snapshot) => {
            const expenses = snapshot.docs.map(doc => ({
                id: doc.id,
                roomId,
                itemName: doc.data().itemName,
                totalAmount: doc.data().totalAmount,
                date: doc.data().date,
                payments: doc.data().payments || [],
                beneficiaries: doc.data().beneficiaries || []
            }));
            callback(expenses);
        }
    );
};

// ============ CALCULATIONS (OBLIGATION-BASED MODEL) ============

/**
 * OBLIGATION-BASED EXPENSE SPLITTING
 * 
 * This module uses explicit one-to-one debt records instead of net balances
 * for complete transparency and auditability.
 * 
 * Key Principles:
 * 1. Every expense generates explicit debtor → creditor records
 * 2. Each beneficiary owes their share to each payer proportionally
 * 3. Obligations are never merged across different expenses
 * 4. Settlement shows exactly which expenses contribute to each payment
 */

/**
 * Creates obligation records from a single expense
 * 
 * For each expense:
 * - Calculate each beneficiary's share = totalAmount / beneficiaries.length
 * - For each beneficiary (who is NOT a payer), they owe their share to payers
 * - The share is distributed to payers proportionally to how much each paid
 * 
 * Example: ₹5,000 rent paid by vivek, split among 5 people (vivek, abhi, gowtham, chaithu, purna)
 * - Each person's share = ₹1,000
 * - vivek paid ₹5,000, so he covered everyone's share
 * - Creates 4 obligations: abhi→vivek ₹1,000, gowtham→vivek ₹1,000, etc.
 */
const createObligationsFromExpense = (
    expense: Expense,
    members: Member[]
): Obligation[] => {
    const obligations: Obligation[] = [];
    
    // Calculate per-beneficiary share
    const sharePerBeneficiary = expense.totalAmount / expense.beneficiaries.length;
    
    // Get member name helper
    const getMemberName = (id: string) => members.find(m => m.id === id)?.name || 'Unknown';
    
    // Total paid by all payers (should equal totalAmount)
    const totalPaid = expense.payments.reduce((sum, p) => sum + p.amount, 0);
    
    // For each beneficiary
    for (const beneficiaryId of expense.beneficiaries) {
        // Find how much this beneficiary paid (if they are also a payer)
        const beneficiaryPayment = expense.payments.find(p => p.memberId === beneficiaryId);
        const beneficiaryPaidAmount = beneficiaryPayment?.amount || 0;
        
        // What the beneficiary owes = their share - what they paid
        let remainingOwed = sharePerBeneficiary - beneficiaryPaidAmount;
        
        if (remainingOwed <= 0.01) {
            // This beneficiary has paid their share or more, no obligation needed
            continue;
        }
        
        // Distribute what they owe to each payer proportionally
        for (const payment of expense.payments) {
            // Skip if the payer is the beneficiary themselves
            if (payment.memberId === beneficiaryId) continue;
            
            // Calculate how much this payer is owed from this beneficiary
            // Proportional to how much of the total this payer contributed
            // But capped at what the payer actually "loaned" to others
            
            // How much did this payer pay beyond their own share?
            const payerShare = expense.beneficiaries.includes(payment.memberId) 
                ? sharePerBeneficiary 
                : 0;
            const payerExcess = payment.amount - payerShare;
            
            if (payerExcess <= 0.01) continue; // This payer didn't pay for others
            
            // This beneficiary owes this payer their share, proportional to payer's contribution
            // Simple approach: each payer who paid extra is owed proportionally
            const totalExcess = expense.payments.reduce((sum, p) => {
                const pShare = expense.beneficiaries.includes(p.memberId) ? sharePerBeneficiary : 0;
                return sum + Math.max(0, p.amount - pShare);
            }, 0);
            
            const amountOwedToPayer = (payerExcess / totalExcess) * remainingOwed;
            
            if (amountOwedToPayer > 0.01) {
                obligations.push({
                    id: `${expense.id}_${beneficiaryId}_${payment.memberId}`,
                    debtorId: beneficiaryId,
                    debtorName: getMemberName(beneficiaryId),
                    creditorId: payment.memberId,
                    creditorName: getMemberName(payment.memberId),
                    amount: Math.round(amountOwedToPayer * 100) / 100,
                    expenseId: expense.id,
                    expenseDescription: expense.itemName,
                    roomId: expense.roomId
                });
            }
        }
    }
    
    return obligations;
};

/**
 * Generate all obligations from all expenses
 */
export const generateAllObligations = (
    expenses: Expense[],
    members: Member[]
): Obligation[] => {
    const allObligations: Obligation[] = [];
    
    for (const expense of expenses) {
        const expenseObligations = createObligationsFromExpense(expense, members);
        allObligations.push(...expenseObligations);
    }
    
    return allObligations;
};

/**
 * Calculate member statistics based on obligations
 * This replaces the old net-balance approach with obligation tracking
 */
export const calculateMemberStats = (
    members: Member[],
    expenses: Expense[]
): MemberStats[] => {
    // Generate all obligations from expenses
    const allObligations = generateAllObligations(expenses, members);
    
    // Initialize stats for each member
    const statsMap = new Map<string, MemberStats>();

    for (const member of members) {
        statsMap.set(member.id, {
            memberId: member.id,
            memberName: member.name,
            totalExpense: 0,
            totalSpends: 0,
            balance: 0,
            owesTo: [],
            owedBy: []
        });
    }

    // Process each expense for totalExpense and totalSpends
    for (const expense of expenses) {
        const share = expense.totalAmount / expense.beneficiaries.length;

        // Add expense share to each beneficiary
        for (const beneficiaryId of expense.beneficiaries) {
            const stats = statsMap.get(beneficiaryId);
            if (stats) {
                stats.totalExpense += share;
            }
        }

        // Add payment amount to each payer's spends
        for (const payment of expense.payments) {
            const stats = statsMap.get(payment.memberId);
            if (stats) {
                stats.totalSpends += payment.amount;
            }
        }
    }

    // Assign obligations to each member
    for (const obligation of allObligations) {
        // Add to debtor's "owesTo" list
        const debtorStats = statsMap.get(obligation.debtorId);
        if (debtorStats) {
            debtorStats.owesTo.push(obligation);
        }
        
        // Add to creditor's "owedBy" list
        const creditorStats = statsMap.get(obligation.creditorId);
        if (creditorStats) {
            creditorStats.owedBy.push(obligation);
        }
    }

    // Calculate final balances from obligations
    for (const stats of statsMap.values()) {
        const totalOwes = stats.owesTo.reduce((sum, o) => sum + o.amount, 0);
        const totalOwed = stats.owedBy.reduce((sum, o) => sum + o.amount, 0);
        stats.balance = Math.round((totalOwed - totalOwes) * 100) / 100;
        
        // Round other values
        stats.totalExpense = Math.round(stats.totalExpense * 100) / 100;
        stats.totalSpends = Math.round(stats.totalSpends * 100) / 100;
    }

    return Array.from(statsMap.values());
};

/**
 * Calculate settlements with obligation details
 * Groups obligations by debtor→creditor pair and provides full traceability
 */
export const calculateSettlements = (memberStats: MemberStats[]): Settlement[] => {
    // Collect all obligations
    const allObligations: Obligation[] = [];
    for (const stats of memberStats) {
        allObligations.push(...stats.owesTo);
    }
    
    // Group obligations by debtor→creditor pair
    const groupedObligations = new Map<string, Obligation[]>();
    
    for (const obligation of allObligations) {
        const key = `${obligation.debtorId}_${obligation.creditorId}`;
        if (!groupedObligations.has(key)) {
            groupedObligations.set(key, []);
        }
        groupedObligations.get(key)!.push(obligation);
    }
    
    // Create settlements from grouped obligations
    const settlements: Settlement[] = [];
    
    for (const [key, obligations] of groupedObligations) {
        const totalAmount = obligations.reduce((sum, o) => sum + o.amount, 0);
        
        if (totalAmount > 0.01) {
            const firstObligation = obligations[0];
            settlements.push({
                from: firstObligation.debtorName,
                fromId: firstObligation.debtorId,
                to: firstObligation.creditorName,
                toId: firstObligation.creditorId,
                amount: Math.round(totalAmount * 100) / 100,
                obligations: obligations
            });
        }
    }
    
    // Sort by amount descending
    settlements.sort((a, b) => b.amount - a.amount);
    
    return settlements;
};

// ============ SETTLEMENT EXECUTION ============

export const executeSettlement = async (roomId: string): Promise<void> => {
    // Archive current expenses (optional: move to archive collection)
    // For now, we'll just delete all expenses to reset the ledger
    const expensesSnap = await getDocs(collection(db, 'rooms', roomId, 'expenses'));

    const batch = writeBatch(db);
    expensesSnap.docs.forEach(expenseDoc => {
        batch.delete(expenseDoc.ref);
    });

    await batch.commit();
};
