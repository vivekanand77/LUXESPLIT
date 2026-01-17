// Firestore service layer for LuxeSplit
import {
    collection,
    doc,
    addDoc,
    getDocs,
    getDoc,
    updateDoc,
    deleteDoc,
    setDoc,
    query,
    where,
    orderBy,
    Timestamp,
    onSnapshot,
    increment,
    writeBatch,
    serverTimestamp
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { 
    Room, Member, Expense, MemberStats, Settlement, Payment, Obligation,
    RoomMember, RoomRole, JoinRequest, JoinRequestStatus,
    SettlementPeriod, MemberSnapshot, ObligationSummary,
    PaymentReminder, APP_CONFIG
} from '../types';
import { isAnonymousUser } from './permissions';

// ============ ROOMS ============

export const createRoom = async (name: string): Promise<Room> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
        throw new Error('Must be authenticated to create a room');
    }
    
    const isAnon = isAnonymousUser(currentUser);
    
    // Check if user already has a room (one room per account)
    const existingRoomsSnap = await getDocs(
        query(collection(db, 'rooms'), where('ownerId', '==', currentUser.uid))
    );
    
    if (!existingRoomsSnap.empty) {
        throw new Error('You already have a room. Each account can only have one room.');
    }
    
    // Create room with owner info
    const roomRef = await addDoc(collection(db, 'rooms'), {
        name,
        memberCount: 1, // Owner is automatically a member
        isActive: true,
        createdAt: Timestamp.now(),
        // Governance fields
        ownerId: currentUser.uid,
        ownerVerified: !isAnon,
        requireApproval: true,  // Default: require approval for joins
        approvalQuorum: APP_CONFIG.DEFAULT_APPROVAL_QUORUM
    });

    // Add owner as a member in the members subcollection
    const ownerName = currentUser.displayName || currentUser.email?.split('@')[0] || 'Owner';
    const memberRef = await addDoc(collection(db, 'rooms', roomRef.id, 'members'), {
        name: ownerName,
        roomId: roomRef.id,
        createdAt: Timestamp.now(),
        userId: currentUser.uid // Link to auth user
    });

    // Add owner to roomMembers with their member ID
    await setDoc(doc(db, 'rooms', roomRef.id, 'roomMembers', currentUser.uid), {
        oduserId: currentUser.uid,
        memberId: memberRef.id,
        name: ownerName,
        role: 'OWNER' as RoomRole,
        isVerified: !isAnon,
        joinedAt: Timestamp.now(),
        lastActiveAt: Timestamp.now()
    });

    return {
        id: roomRef.id,
        name,
        memberCount: 1,
        isActive: true,
        createdAt: new Date(),
        ownerId: currentUser.uid,
        ownerVerified: !isAnon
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
    const currentUser = auth.currentUser;
    if (!currentUser) {
        callback([]);
        return () => {};
    }
    
    // Only return rooms where user is the owner (one room per account)
    return onSnapshot(
        query(collection(db, 'rooms'), where('ownerId', '==', currentUser.uid)),
        (snapshot) => {
            const rooms = snapshot.docs.map(doc => ({
                id: doc.id,
                name: doc.data().name,
                memberCount: doc.data().memberCount || 0,
                isActive: doc.data().isActive ?? true,
                createdAt: doc.data().createdAt?.toDate(),
                ownerId: doc.data().ownerId,
                ownerVerified: doc.data().ownerVerified,
                requireApproval: doc.data().requireApproval,
                approvalQuorum: doc.data().approvalQuorum
            }));
            callback(rooms);
        }
    );
};

// ============ ROOM MEMBERS (Role-based) ============

/**
 * Get current user's room membership.
 * Returns null if user is not a member of the room.
 */
export const getRoomMember = async (roomId: string, userId: string): Promise<RoomMember | null> => {
    const docRef = doc(db, 'rooms', roomId, 'roomMembers', userId);
    const docSnap = await getDoc(docRef);
    
    if (!docSnap.exists()) return null;
    
    const data = docSnap.data();
    return {
        oduserId: data.oduserId,
        memberId: data.memberId,
        name: data.name,
        role: data.role as RoomRole,
        isVerified: data.isVerified,
        joinedAt: data.joinedAt?.toDate(),
        lastActiveAt: data.lastActiveAt?.toDate()
    };
};

/**
 * Subscribe to current user's room membership.
 */
export const subscribeToRoomMember = (
    roomId: string, 
    userId: string, 
    callback: (member: RoomMember | null) => void
) => {
    return onSnapshot(
        doc(db, 'rooms', roomId, 'roomMembers', userId),
        (docSnap) => {
            if (!docSnap.exists()) {
                callback(null);
                return;
            }
            
            const data = docSnap.data();
            callback({
                oduserId: data.oduserId,
                memberId: data.memberId,
                name: data.name,
                role: data.role as RoomRole,
                isVerified: data.isVerified,
                joinedAt: data.joinedAt?.toDate(),
                lastActiveAt: data.lastActiveAt?.toDate()
            });
        }
    );
};

/**
 * Subscribe to all room members (for ownership transfer, etc.)
 */
export const subscribeToAllRoomMembers = (
    roomId: string,
    callback: (members: RoomMember[]) => void
) => {
    return onSnapshot(
        collection(db, 'rooms', roomId, 'roomMembers'),
        (snapshot) => {
            const members = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    oduserId: data.oduserId,
                    memberId: data.memberId,
                    name: data.name,
                    role: data.role as RoomRole,
                    isVerified: data.isVerified,
                    joinedAt: data.joinedAt?.toDate(),
                    lastActiveAt: data.lastActiveAt?.toDate()
                };
            });
            callback(members);
        }
    );
};

/**
 * Update user's verification status after account upgrade.
 * Called when anonymous user verifies their account.
 */
export const updateMemberVerificationStatus = async (
    roomId: string,
    userId: string,
    isVerified: boolean
): Promise<void> => {
    const docRef = doc(db, 'rooms', roomId, 'roomMembers', userId);
    await updateDoc(docRef, {
        isVerified,
        lastActiveAt: Timestamp.now()
    });
    
    // If this user is the owner, update room's ownerVerified field
    const roomMember = await getRoomMember(roomId, userId);
    if (roomMember?.role === 'OWNER') {
        await updateDoc(doc(db, 'rooms', roomId), {
            ownerVerified: isVerified
        });
    }
};

/**
 * Change a member's role.
 * Only OWNER can change roles.
 */
export const updateMemberRole = async (
    roomId: string,
    userId: string,
    newRole: RoomRole
): Promise<void> => {
    await updateDoc(doc(db, 'rooms', roomId, 'roomMembers', userId), {
        role: newRole,
        lastActiveAt: Timestamp.now()
    });
};

/**
 * Transfer room ownership to another member.
 * The current owner becomes a regular MEMBER.
 * Owner cannot leave the room without transferring ownership first.
 */
export const transferOwnership = async (
    roomId: string,
    newOwnerId: string
): Promise<void> => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('User must be authenticated');
    
    // Verify current user is the owner
    const currentMember = await getRoomMember(roomId, currentUser.uid);
    if (!currentMember || currentMember.role !== 'OWNER') {
        throw new Error('Only the owner can transfer ownership');
    }
    
    // Verify new owner exists and is a member
    const newOwnerMember = await getRoomMember(roomId, newOwnerId);
    if (!newOwnerMember) {
        throw new Error('New owner must be a member of the room');
    }
    
    // Use batch write for atomicity
    const batch = writeBatch(db);
    
    // Demote current owner to MEMBER
    batch.update(doc(db, 'rooms', roomId, 'roomMembers', currentUser.uid), {
        role: 'MEMBER' as RoomRole,
        lastActiveAt: Timestamp.now()
    });
    
    // Promote new owner to OWNER
    batch.update(doc(db, 'rooms', roomId, 'roomMembers', newOwnerId), {
        role: 'OWNER' as RoomRole,
        lastActiveAt: Timestamp.now()
    });
    
    // Update room's ownerId
    batch.update(doc(db, 'rooms', roomId), {
        ownerId: newOwnerId,
        ownerVerified: newOwnerMember.isVerified
    });
    
    await batch.commit();
};

// ============ JOIN REQUESTS ============

/**
 * Create a join request for a room.
 * Used when requireApproval is true.
 */
export const createJoinRequest = async (roomId: string, userName: string): Promise<JoinRequest> => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('User must be authenticated');
    
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + APP_CONFIG.JOIN_REQUEST_EXPIRY_HOURS);
    
    const requestRef = await addDoc(collection(db, 'rooms', roomId, 'joinRequests'), {
        oduserId: currentUser.uid,
        userName,
        requestedAt: Timestamp.now(),
        expiresAt: Timestamp.fromDate(expiresAt),
        status: 'PENDING' as JoinRequestStatus,
        approvedBy: [],
        rejectedBy: null,
        processedAt: null
    });
    
    return {
        id: requestRef.id,
        oduserId: currentUser.uid,
        userName,
        requestedAt: new Date(),
        expiresAt,
        status: 'PENDING',
        approvedBy: []
    };
};

/**
 * Subscribe to pending join requests for a room.
 */
export const subscribeToPendingJoinRequests = (
    roomId: string,
    callback: (requests: JoinRequest[]) => void
) => {
    return onSnapshot(
        query(
            collection(db, 'rooms', roomId, 'joinRequests'),
            where('status', '==', 'PENDING'),
            orderBy('requestedAt', 'desc')
        ),
        (snapshot) => {
            const requests = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    id: doc.id,
                    oduserId: data.oduserId,
                    userName: data.userName,
                    requestedAt: data.requestedAt?.toDate(),
                    expiresAt: data.expiresAt?.toDate(),
                    status: data.status as JoinRequestStatus,
                    approvedBy: data.approvedBy || [],
                    rejectedBy: data.rejectedBy,
                    processedAt: data.processedAt?.toDate()
                };
            });
            callback(requests);
        }
    );
};

/**
 * Approve a join request.
 * Creates room member record with ANONYMOUS_MEMBER or MEMBER role.
 */
export const approveJoinRequest = async (roomId: string, requestId: string): Promise<void> => {
    const requestRef = doc(db, 'rooms', roomId, 'joinRequests', requestId);
    const requestSnap = await getDoc(requestRef);
    
    if (!requestSnap.exists()) throw new Error('Join request not found');
    
    const requestData = requestSnap.data();
    
    // Update request status
    await updateDoc(requestRef, {
        status: 'APPROVED' as JoinRequestStatus,
        processedAt: Timestamp.now(),
        approvedBy: [...(requestData.approvedBy || []), auth.currentUser?.uid]
    });
    
    // Determine role based on verification status
    // (We can't know this without additional data, default to ANONYMOUS_MEMBER)
    const role: RoomRole = 'ANONYMOUS_MEMBER';
    
    // Create room member record
    await setDoc(doc(db, 'rooms', roomId, 'roomMembers', requestData.oduserId), {
        oduserId: requestData.oduserId,
        memberId: '',  // Will be linked when they add a member name
        name: requestData.userName,
        role,
        isVerified: false,  // Will be updated if they verify
        joinedAt: Timestamp.now(),
        lastActiveAt: Timestamp.now()
    });
};

/**
 * Reject a join request.
 */
export const rejectJoinRequest = async (roomId: string, requestId: string): Promise<void> => {
    await updateDoc(doc(db, 'rooms', roomId, 'joinRequests', requestId), {
        status: 'REJECTED' as JoinRequestStatus,
        processedAt: Timestamp.now(),
        rejectedBy: auth.currentUser?.uid
    });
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
    const currentUser = auth.currentUser;
    
    const expenseRef = await addDoc(collection(db, 'rooms', expense.roomId, 'expenses'), {
        itemName: expense.itemName,
        totalAmount: expense.totalAmount,
        date: expense.date,
        payments: expense.payments,
        beneficiaries: expense.beneficiaries,
        createdAt: Timestamp.now(),
        createdBy: currentUser?.uid || null  // Track who created for edit permissions
    });

    return {
        id: expenseRef.id,
        ...expense,
        createdBy: currentUser?.uid,
        createdAt: new Date()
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

/**
 * Greedy Settlement Optimization
 * 
 * This algorithm minimizes the number of transactions needed to settle all debts.
 * Instead of making individual payments for each obligation, it calculates net balances
 * and uses a greedy approach to match debtors with creditors efficiently.
 * 
 * Algorithm:
 * 1. Calculate net balance for each member (positive = owed money, negative = owes money)
 * 2. Sort debtors (negative balance) and creditors (positive balance) by amount
 * 3. Greedily match largest debtor with largest creditor
 * 4. Continue until all balances are settled
 * 
 * Example:
 * - Alice owes Bob ₹500, Bob owes Charlie ₹500, Charlie owes Alice ₹500
 * - Net balances: All zero → No transactions needed!
 * 
 * - Alice owes Bob ₹1000, Charlie owes Bob ₹500
 * - Net: Alice=-1000, Bob=+1500, Charlie=-500
 * - Optimized: Alice→Bob ₹1000, Charlie→Bob ₹500 (2 transactions instead of 2)
 */
export const calculateOptimizedSettlements = (memberStats: MemberStats[]): Settlement[] => {
    // Calculate net balance for each member
    interface NetBalance {
        memberId: string;
        memberName: string;
        balance: number; // positive = owed money, negative = owes money
    }
    
    const balances: NetBalance[] = memberStats.map(stats => ({
        memberId: stats.memberId,
        memberName: stats.memberName,
        balance: stats.balance // Already calculated as (owedBy - owesTo)
    }));
    
    // Separate into debtors (negative balance) and creditors (positive balance)
    let debtors = balances
        .filter(b => b.balance < -0.01)
        .map(b => ({ ...b, balance: Math.abs(b.balance) })) // Make positive for easier math
        .sort((a, b) => b.balance - a.balance); // Sort by amount descending
    
    let creditors = balances
        .filter(b => b.balance > 0.01)
        .sort((a, b) => b.balance - a.balance); // Sort by amount descending
    
    const optimizedSettlements: Settlement[] = [];
    
    // Collect all obligations for reference (used for traceability)
    const allObligations: Obligation[] = [];
    for (const stats of memberStats) {
        allObligations.push(...stats.owesTo);
    }
    
    // Greedy matching: match largest debtor with largest creditor
    while (debtors.length > 0 && creditors.length > 0) {
        const debtor = debtors[0];
        const creditor = creditors[0];
        
        // The settlement amount is the minimum of what debtor owes and what creditor is owed
        const settlementAmount = Math.min(debtor.balance, creditor.balance);
        
        if (settlementAmount > 0.01) {
            // Find relevant obligations for traceability
            const relevantObligations = allObligations.filter(o => 
                o.debtorId === debtor.memberId || o.creditorId === creditor.memberId
            );
            
            optimizedSettlements.push({
                from: debtor.memberName,
                fromId: debtor.memberId,
                to: creditor.memberName,
                toId: creditor.memberId,
                amount: Math.round(settlementAmount * 100) / 100,
                obligations: relevantObligations,
                isOptimized: true // Flag to indicate this is from optimization
            });
        }
        
        // Update balances
        debtor.balance -= settlementAmount;
        creditor.balance -= settlementAmount;
        
        // Remove settled parties
        if (debtor.balance < 0.01) {
            debtors.shift();
        }
        if (creditor.balance < 0.01) {
            creditors.shift();
        }
    }
    
    // Sort by amount descending
    optimizedSettlements.sort((a, b) => b.amount - a.amount);
    
    return optimizedSettlements;
};

// ============ SETTLEMENT EXECUTION (with Period Archiving) ============

/**
 * Execute settlement with proper archiving.
 * 
 * IMPORTANT CHANGES FROM PREVIOUS VERSION:
 * 1. Expenses are NOT deleted, they are archived under periods
 * 2. Creates an immutable SettlementPeriod record
 * 3. Stores member snapshots for auditability
 * 4. Only verified OWNER can execute (enforced by caller)
 */
export const executeSettlement = async (
    roomId: string,
    executorName?: string
): Promise<SettlementPeriod> => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('User must be authenticated');
    
    // Get all current expenses
    const expensesSnap = await getDocs(collection(db, 'rooms', roomId, 'expenses'));
    const expenses: Expense[] = expensesSnap.docs.map(doc => ({
        id: doc.id,
        roomId,
        itemName: doc.data().itemName,
        totalAmount: doc.data().totalAmount,
        date: doc.data().date,
        payments: doc.data().payments || [],
        beneficiaries: doc.data().beneficiaries || [],
        createdBy: doc.data().createdBy,
        createdAt: doc.data().createdAt?.toDate()
    }));
    
    if (expenses.length === 0) {
        throw new Error('No expenses to settle');
    }
    
    // Get all members
    const membersSnap = await getDocs(collection(db, 'rooms', roomId, 'members'));
    const members: Member[] = membersSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        roomId,
        createdAt: doc.data().createdAt?.toDate()
    }));
    
    // Calculate final stats and obligations
    const stats = calculateMemberStats(members, expenses);
    const settlements = calculateSettlements(stats);
    
    // Create member snapshots
    const membersSnapshot: MemberSnapshot[] = stats.map(s => ({
        memberId: s.memberId,
        name: s.memberName,
        totalPaid: s.totalSpends,
        totalOwed: s.totalExpense,
        netBalance: s.balance
    }));
    
    // Create obligation summaries
    const obligationSummary: ObligationSummary[] = settlements.map(s => ({
        debtorId: s.fromId,
        debtorName: s.from,
        creditorId: s.toId,
        creditorName: s.to,
        totalAmount: s.amount
    }));
    
    // Calculate date range
    const dates = expenses.map(e => new Date(e.date)).sort((a, b) => a.getTime() - b.getTime());
    const startDate = dates[0];
    const endDate = dates[dates.length - 1];
    const totalVolume = expenses.reduce((sum, e) => sum + e.totalAmount, 0);
    
    // Create settlement period
    const periodRef = await addDoc(collection(db, 'rooms', roomId, 'periods'), {
        roomId,
        executedBy: currentUser.uid,
        executedByName: executorName || currentUser.displayName || 'Owner',
        executedAt: Timestamp.now(),
        startDate: Timestamp.fromDate(startDate),
        endDate: Timestamp.fromDate(endDate),
        membersSnapshot,
        obligationSummary,
        totalVolume
    });
    
    // Archive expenses under the period (copy, don't move to preserve structure)
    const batch = writeBatch(db);
    
    for (const expense of expenses) {
        // Add to period's expenses subcollection
        const archivedExpenseRef = doc(db, 'rooms', roomId, 'periods', periodRef.id, 'expenses', expense.id);
        batch.set(archivedExpenseRef, {
            ...expense,
            periodId: periodRef.id,
            archivedAt: Timestamp.now()
        });
        
        // Delete from active expenses
        batch.delete(doc(db, 'rooms', roomId, 'expenses', expense.id));
    }
    
    await batch.commit();
    
    return {
        id: periodRef.id,
        roomId,
        executedBy: currentUser.uid,
        executedByName: executorName || currentUser.displayName || 'Owner',
        executedAt: new Date(),
        startDate,
        endDate,
        membersSnapshot,
        obligationSummary,
        totalVolume
    };
};

/**
 * Get all settlement periods for a room.
 */
export const getSettlementPeriods = async (roomId: string): Promise<SettlementPeriod[]> => {
    const periodsSnap = await getDocs(
        query(collection(db, 'rooms', roomId, 'periods'), orderBy('executedAt', 'desc'))
    );
    
    return periodsSnap.docs.map(doc => {
        const data = doc.data();
        return {
            id: doc.id,
            roomId,
            executedBy: data.executedBy,
            executedByName: data.executedByName,
            executedAt: data.executedAt?.toDate(),
            startDate: data.startDate?.toDate(),
            endDate: data.endDate?.toDate(),
            membersSnapshot: data.membersSnapshot || [],
            obligationSummary: data.obligationSummary || [],
            totalVolume: data.totalVolume || 0
        };
    });
};

/**
 * Subscribe to settlement periods.
 */
export const subscribeToSettlementPeriods = (
    roomId: string,
    callback: (periods: SettlementPeriod[]) => void
) => {
    return onSnapshot(
        query(collection(db, 'rooms', roomId, 'periods'), orderBy('executedAt', 'desc')),
        (snapshot) => {
            const periods = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    id: doc.id,
                    roomId,
                    executedBy: data.executedBy,
                    executedByName: data.executedByName,
                    executedAt: data.executedAt?.toDate(),
                    startDate: data.startDate?.toDate(),
                    endDate: data.endDate?.toDate(),
                    membersSnapshot: data.membersSnapshot || [],
                    obligationSummary: data.obligationSummary || [],
                    totalVolume: data.totalVolume || 0
                };
            });
            callback(periods);
        }
    );
};

// ============ PAYMENT REMINDERS ============

/**
 * Send a payment reminder.
 * Enforces cooldown period to prevent spam.
 */
export const sendPaymentReminder = async (
    roomId: string,
    toUserId: string,
    toUserName: string,
    obligationIds: string[],
    totalAmount: number,
    message?: string
): Promise<PaymentReminder> => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('User must be authenticated');
    
    // Check cooldown
    const cooldownKey = `${currentUser.uid}_${toUserId}`;
    const cooldownRef = doc(db, 'rooms', roomId, 'reminderCooldowns', cooldownKey);
    const cooldownSnap = await getDoc(cooldownRef);
    
    if (cooldownSnap.exists()) {
        const lastSentAt = cooldownSnap.data().lastSentAt?.toDate();
        const cooldownMs = APP_CONFIG.REMINDER_COOLDOWN_HOURS * 60 * 60 * 1000;
        
        if (lastSentAt && Date.now() - lastSentAt.getTime() < cooldownMs) {
            const hoursRemaining = Math.ceil((cooldownMs - (Date.now() - lastSentAt.getTime())) / (1000 * 60 * 60));
            throw new Error(`Please wait ${hoursRemaining} more hours before sending another reminder.`);
        }
    }
    
    // Create reminder
    const reminderRef = await addDoc(collection(db, 'rooms', roomId, 'reminders'), {
        roomId,
        fromUserId: currentUser.uid,
        fromUserName: currentUser.displayName || 'User',
        toUserId,
        toUserName,
        obligationIds,
        totalAmount,
        sentAt: Timestamp.now(),
        message: message || null
    });
    
    // Update cooldown
    await setDoc(cooldownRef, {
        lastSentAt: Timestamp.now(),
        cooldownMinutes: APP_CONFIG.REMINDER_COOLDOWN_HOURS * 60
    });
    
    return {
        id: reminderRef.id,
        roomId,
        fromUserId: currentUser.uid,
        fromUserName: currentUser.displayName || 'User',
        toUserId,
        toUserName,
        obligationIds,
        totalAmount,
        sentAt: new Date(),
        message
    };
};

/**
 * Get reminders for a user (as recipient).
 */
export const getRemindersForUser = async (roomId: string, userId: string): Promise<PaymentReminder[]> => {
    const remindersSnap = await getDocs(
        query(
            collection(db, 'rooms', roomId, 'reminders'),
            where('toUserId', '==', userId),
            orderBy('sentAt', 'desc')
        )
    );
    
    return remindersSnap.docs.map(doc => {
        const data = doc.data();
        return {
            id: doc.id,
            roomId,
            fromUserId: data.fromUserId,
            fromUserName: data.fromUserName,
            toUserId: data.toUserId,
            toUserName: data.toUserName,
            obligationIds: data.obligationIds || [],
            totalAmount: data.totalAmount,
            sentAt: data.sentAt?.toDate(),
            message: data.message
        };
    });
};

/**
 * Subscribe to reminders for current user.
 */
export const subscribeToReminders = (
    roomId: string,
    userId: string,
    callback: (reminders: PaymentReminder[]) => void
) => {
    return onSnapshot(
        query(
            collection(db, 'rooms', roomId, 'reminders'),
            where('toUserId', '==', userId),
            orderBy('sentAt', 'desc')
        ),
        (snapshot) => {
            const reminders = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    id: doc.id,
                    roomId,
                    fromUserId: data.fromUserId,
                    fromUserName: data.fromUserName,
                    toUserId: data.toUserId,
                    toUserName: data.toUserName,
                    obligationIds: data.obligationIds || [],
                    totalAmount: data.totalAmount,
                    sentAt: data.sentAt?.toDate(),
                    message: data.message
                };
            });
            callback(reminders);
        }
    );
};
