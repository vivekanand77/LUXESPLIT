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
    limit,
    Timestamp,
    onSnapshot,
    increment,
    writeBatch,
    serverTimestamp,
    arrayUnion,
    runTransaction,
    collectionGroup,
    deleteField
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import {
    Room, Member, Expense, MemberStats, Settlement, Payment, Obligation,
    RoomMember, RoomRole, JoinRequest, JoinRequestStatus,
    LeaveRequest, LeaveRequestStatus,
    SettlementPeriod, MemberSnapshot, ObligationSummary,
    PaymentReminder, APP_CONFIG, SettlementConfirmation
} from '../types';
import { isAnonymousUser, validateSession } from './permissions';
import { sanitizeName, sanitizeRoomName, sanitizeDescription, sanitizeNote, sanitizeAmount } from './sanitize';

// ============ ROOMS ============

export const createRoom = async (name: string): Promise<Room> => {
    // Validate session before sensitive operation
    const currentUser = await validateSession();

    if (!currentUser) {
        throw new Error('Must be authenticated to create a room');
    }

    // Sanitize room name
    const sanitizedName = sanitizeRoomName(name);
    if (!sanitizedName || sanitizedName.length < 2) {
        throw new Error('Room name must be at least 2 characters');
    }

    const isAnon = isAnonymousUser(currentUser);

    // Issue #21 Fix: Check for pending join requests before allowing room creation
    // This prevents the scenario where a user creates a room while having a pending
    // join request, which could result in them being in multiple rooms.
    const allRoomsSnap = await getDocs(collection(db, 'rooms'));
    for (const roomDoc of allRoomsSnap.docs) {
        const joinRequestRef = doc(db, 'rooms', roomDoc.id, 'joinRequests', currentUser.uid);
        const joinRequestSnap = await getDoc(joinRequestRef);
        if (joinRequestSnap.exists() && joinRequestSnap.data().status === 'PENDING') {
            throw new Error(
                'You have a pending join request for another room. ' +
                'Please wait for it to be processed or cancel it before creating a new room.'
            );
        }
    }

    // Check if user already has a room (one room per account)
    const existingRoomsSnap = await getDocs(
        query(collection(db, 'rooms'), where('ownerId', '==', currentUser.uid))
    );

    if (!existingRoomsSnap.empty) {
        throw new Error('You already have a room. Each account can only have one room.');
    }

    // Generate unique room code
    const roomCode = await generateRoomCode();

    // Create room with owner info
    const roomRef = await addDoc(collection(db, 'rooms'), {
        name: sanitizedName,
        roomCode,  // NEW: Add room code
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
        userId: currentUser.uid,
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
        roomCode,  // NEW: Include room code in return value
        memberCount: 1,
        isActive: true,
        createdAt: new Date(),
        ownerId: currentUser.uid,
        ownerVerified: !isAnon
    };
};

// ============ ROOM CODES ============

/**
 * Generate unique room code for a room.
 * Format: 6 uppercase alphanumeric characters
 * Example: "LUXE2K", "SPLIT4"
 */
export const generateRoomCode = async (): Promise<string> => {
    const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Exclude confusing chars (0,O,1,I,L)
    let code = '';
    let isUnique = false;

    while (!isUnique) {
        // Generate 6-character code
        code = Array.from({ length: 6 }, () =>
            characters.charAt(Math.floor(Math.random() * characters.length))
        ).join('');

        // Check if code already exists
        const existingRoom = await getDocs(
            query(collection(db, 'rooms'), where('roomCode', '==', code))
        );

        isUnique = existingRoom.empty;
    }

    return code;
};

/**
 * Migrate a legacy room by generating a proper room code.
 * Call this for rooms that show 'LEGACY' as their code.
 */
export const migrateLegacyRoomCode = async (roomId: string): Promise<string> => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Must be authenticated');

    // Verify user is the owner
    const roomMember = await getRoomMember(roomId, currentUser.uid);
    if (!roomMember || roomMember.role !== 'OWNER') {
        throw new Error('Only room owners can migrate room codes');
    }

    // Check if room already has a valid code
    const roomDoc = await getDoc(doc(db, 'rooms', roomId));
    if (!roomDoc.exists()) throw new Error('Room not found');

    const existingCode = roomDoc.data().roomCode;
    if (existingCode && existingCode !== 'LEGACY') {
        return existingCode; // Already has a valid code
    }

    // Generate new code
    const newCode = await generateRoomCode();

    // Update room with new code
    await updateDoc(doc(db, 'rooms', roomId), {
        roomCode: newCode
    });

    return newCode;
};

/**
 * Find room by room code.
 * Returns room data if code is valid, null otherwise.
 */
export const findRoomByCode = async (
    roomCode: string
): Promise<{ valid: boolean; room?: Room; error?: string }> => {
    try {
        const normalizedCode = roomCode.toUpperCase().trim();

        if (normalizedCode.length < 6 || normalizedCode.length > 8) {
            return { valid: false, error: 'Room code must be 6-8 characters' };
        }

        const roomsSnap = await getDocs(
            query(collection(db, 'rooms'), where('roomCode', '==', normalizedCode))
        );

        if (roomsSnap.empty) {
            return { valid: false, error: 'Room not found' };
        }

        const roomDoc = roomsSnap.docs[0];
        const roomData = roomDoc.data();

        return {
            valid: true,
            room: {
                id: roomDoc.id,
                name: roomData.name,
                roomCode: roomData.roomCode,
                memberCount: roomData.memberCount || 0,
                isActive: roomData.isActive ?? true,
                createdAt: roomData.createdAt?.toDate(),
                ownerId: roomData.ownerId,
                ownerVerified: roomData.ownerVerified,
                requireApproval: roomData.requireApproval,
                approvalQuorum: roomData.approvalQuorum
            }
        };
    } catch (error) {
        console.error('Error finding room by code:', error);
        return { valid: false, error: 'Failed to find room' };
    }
};

/**
 * Create join request using room code.
 * Validates user, room, and prevents duplicates.
 */
export const createJoinRequestByCode = async (
    roomCode: string,
    userName: string
): Promise<JoinRequest> => {
    const currentUser = await validateSession();

    // Sanitize user name
    const sanitizedUserName = sanitizeName(userName);
    if (!sanitizedUserName || sanitizedUserName.length < 2) {
        throw new Error('Display name must be at least 2 characters');
    }

    // Find room by code
    const roomResult = await findRoomByCode(roomCode);
    if (!roomResult.valid || !roomResult.room) {
        throw new Error(roomResult.error || 'Invalid room code');
    }

    const room = roomResult.room;

    // Rate limiting check
    const globalRateLimitRef = doc(db, 'userRateLimits', currentUser.uid);
    const globalRateLimitSnap = await getDoc(globalRateLimitRef);

    if (globalRateLimitSnap.exists()) {
        const lastJoinRequestAt = globalRateLimitSnap.data().lastJoinRequestAt?.toDate();

        if (lastJoinRequestAt) {
            const cooldownMs = APP_CONFIG.JOIN_REQUEST_COOLDOWN_MINUTES * 60 * 1000;
            const timeSinceLastRequest = Date.now() - lastJoinRequestAt.getTime();

            if (timeSinceLastRequest < cooldownMs) {
                const minutesRemaining = Math.ceil((cooldownMs - timeSinceLastRequest) / 60000);
                throw new Error(`Please wait ${minutesRemaining} minute(s) before submitting another join request`);
            }
        }
    }

    // Check if user already has a join request
    const existingRequest = await getDoc(
        doc(db, 'rooms', room.id, 'joinRequests', currentUser.uid)
    );

    if (existingRequest.exists()) {
        const status = existingRequest.data().status;
        if (status === 'PENDING') {
            throw new Error('You already have a pending join request for this room');
        } else if (status === 'APPROVED') {
            // Only block if they are actually an active member
            const existingMember = await getRoomMember(room.id, currentUser.uid);
            if (existingMember && existingMember.role !== 'FROZEN') {
                throw new Error('You are already an active member of this room');
            }
            // If they are frozen or not found, allow them to re-request
        }
    }

    // Check if user is already an active member
    try {
        const existingMember = await getRoomMember(room.id, currentUser.uid);
        if (existingMember && existingMember.role !== 'FROZEN') {
            throw new Error('You are already an active member of this room');
        }
    } catch (memberCheckError: any) {
        if (memberCheckError?.code !== 'permission-denied') {
            const isActiveMemberError = memberCheckError?.message?.includes('already an active member');
            if (isActiveMemberError) throw memberCheckError;
            console.warn('Could not verify membership status:', memberCheckError);
        }
    }

    const isVerified = !isAnonymousUser(currentUser);
    const now = Timestamp.now();
    const expiresAt = Timestamp.fromDate(
        new Date(Date.now() + APP_CONFIG.JOIN_REQUEST_EXPIRY_HOURS * 60 * 60 * 1000)
    );

    const requestData = {
        userId: currentUser.uid,
        userName: sanitizedUserName,
        isVerified,
        roomCode: room.roomCode,  // Track which code was used
        requestedAt: now,
        expiresAt,
        status: 'PENDING' as JoinRequestStatus,
        approvedBy: []
    };

    await setDoc(
        doc(db, 'rooms', room.id, 'joinRequests', currentUser.uid),
        requestData
    );

    // Update rate limit tracking
    await setDoc(globalRateLimitRef, {
        lastJoinRequestAt: now
    }, { merge: true });

    return {
        id: currentUser.uid,
        ...requestData,
        requestedAt: now.toDate(),
        expiresAt: expiresAt.toDate()
    };
};


export const getRooms = async (): Promise<Room[]> => {
    const roomsSnap = await getDocs(
        query(collection(db, 'rooms'), orderBy('createdAt', 'desc'))
    );

    return roomsSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        roomCode: doc.data().roomCode || 'LEGACY',
        memberCount: doc.data().memberCount || 0,
        isActive: doc.data().isActive ?? true,
        createdAt: doc.data().createdAt?.toDate()
    }));
};

export const subscribeToRooms = (callback: (rooms: Room[]) => void) => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
        callback([]);
        return () => { };
    }

    // Only return rooms where user is the owner (one room per account)
    return onSnapshot(
        query(collection(db, 'rooms'), where('ownerId', '==', currentUser.uid)),
        (snapshot) => {
            const rooms = snapshot.docs.map(doc => ({
                id: doc.id,
                name: doc.data().name,
                roomCode: doc.data().roomCode || 'LEGACY',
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

/**
 * Subscribe to user's room membership via the userRooms collection.
 * This is the CANONICAL source of truth for "which room is this user in".
 * Much simpler and more reliable than collectionGroup queries.
 */
export const subscribeToUserRoom = (
    userId: string,
    callback: (room: Room | null) => void
) => {
    if (!userId) {
        callback(null);
        return () => { };
    }

    return onSnapshot(
        doc(db, 'userRooms', userId),
        async (docSnap) => {
            if (!docSnap.exists()) {
                console.log('[DEBUG] subscribeToUserRoom: No userRoom doc for user:', userId);
                callback(null);
                return;
            }

            const data = docSnap.data();
            console.log('[DEBUG] subscribeToUserRoom: Found userRoom:', data.roomId, data.roomName);
            
            // If not active, treat as no room
            if (!data.isActive) {
                callback(null);
                return;
            }

            // Fetch the full room data
            try {
                const roomDoc = await getDoc(doc(db, 'rooms', data.roomId));
                if (!roomDoc.exists()) {
                    console.log('[DEBUG] subscribeToUserRoom: Room does not exist:', data.roomId);
                    callback(null);
                    return;
                }

                const roomData = roomDoc.data();
                callback({
                    id: roomDoc.id,
                    name: roomData.name,
                    roomCode: roomData.roomCode || 'LEGACY',
                    memberCount: roomData.memberCount || 0,
                    isActive: roomData.isActive ?? true,
                    createdAt: roomData.createdAt?.toDate(),
                    ownerId: roomData.ownerId,
                    ownerVerified: roomData.ownerVerified,
                    requireApproval: roomData.requireApproval,
                    approvalQuorum: roomData.approvalQuorum
                });
            } catch (error) {
                console.error('[DEBUG] subscribeToUserRoom: Error fetching room:', error);
                callback(null);
            }
        },
        (error) => {
            console.error('Error in userRoom subscription:', error);
            callback(null);
        }
    );
};

/**
 * Subscribe to rooms where user is a MEMBER (not owner).
 * This is critical for detecting when a user's join request has been approved or if they left.
 * Uses collectionGroup query for reactive membership tracking across all rooms.
 */
export const subscribeToMemberRooms = (
    userId: string,
    callback: (rooms: Room[]) => void
) => {
    if (!userId) {
        callback([]);
        return () => { };
    }

    // Use explicit 'in' query to match the composite index (userId, role) perfectly.
    // This requires an index on userId ASC, role ASC (which we have).
    const validRoles: RoomRole[] = ['OWNER', 'MEMBER', 'ANONYMOUS_MEMBER'];

    return onSnapshot(
        query(
            collectionGroup(db, 'roomMembers'),
            where('userId', '==', userId),
            where('role', 'in', validRoles)
        ),
        async (snapshot) => {
            console.log('[DEBUG] subscribeToMemberRooms snapshot:', snapshot.docs.length, 'docs for user:', userId);
            
            const roomPromises = snapshot.docs.map(async (memberDoc) => {
                const data = memberDoc.data();
                console.log('[DEBUG] Processing roomMember doc:', memberDoc.id, 'role:', data.role, 'userId:', data.userId);

                // Filter out FROZEN (left) members in code for maximum reliability
                if (data.role === 'FROZEN') return null;

                const roomRef = memberDoc.ref.parent.parent;
                if (!roomRef) return null;

                try {
                    const roomDoc = await getDoc(roomRef);
                    if (!roomDoc.exists()) {
                        console.log('[DEBUG] Room doc does not exist:', roomRef.id);
                        return null;
                    }

                    const roomData = roomDoc.data();

                    // Don't include rooms the user owns here (handled by subscribeToRooms)
                    if (roomData.ownerId === userId) {
                        console.log('[DEBUG] Skipping owned room:', roomRef.id);
                        return null;
                    }

                    console.log('[DEBUG] Including room:', roomRef.id, roomData.name);
                    return {
                        id: roomRef.id,
                        name: roomData.name,
                        roomCode: roomData.roomCode || 'LEGACY',
                        memberCount: roomData.memberCount || 0,
                        isActive: roomData.isActive ?? true,
                        createdAt: roomData.createdAt?.toDate(),
                        ownerId: roomData.ownerId,
                        ownerVerified: roomData.ownerVerified,
                        requireApproval: roomData.requireApproval,
                        approvalQuorum: roomData.approvalQuorum
                    } as Room;
                } catch (error) {
                    console.debug(`Cannot access room ${roomRef.id}:`, error);
                    return null;
                }
            });

            const rooms = (await Promise.all(roomPromises)).filter((r): r is Room => r !== null);
            callback(rooms);
        },
        (error) => {
            console.error('Error in member rooms subscription:', error);
            callback([]);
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
        userId: data.userId,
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

            // Treat FROZEN members as non-members for UI purposes
            if (data.role === 'FROZEN') {
                callback(null);
                return;
            }

            callback({
                userId: data.userId,
                memberId: data.memberId,
                name: data.name,
                role: data.role as RoomRole,
                isVerified: data.isVerified,
                joinedAt: data.joinedAt?.toDate(),
                lastActiveAt: data.lastActiveAt?.toDate()
            });
        },
        (error) => {
            console.error('Error subscribing to room member:', error);
            callback(null);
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
                    userId: data.userId,
                    memberId: data.memberId,
                    name: data.name,
                    role: data.role as RoomRole,
                    isVerified: data.isVerified,
                    joinedAt: data.joinedAt?.toDate(),
                    lastActiveAt: data.lastActiveAt?.toDate()
                };
            });
            callback(members);
        },
        (error) => {
            console.error('Error subscribing to all room members:', error);
            callback([]);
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
 * Uses a transaction for atomic read-then-write to prevent race conditions.
 */
export const transferOwnership = async (
    roomId: string,
    newOwnerId: string
): Promise<void> => {
    // Validate session before sensitive operation
    const currentUser = await validateSession();

    // Cannot transfer ownership to yourself
    if (currentUser.uid === newOwnerId) {
        throw new Error('Cannot transfer ownership to yourself');
    }

    // Use a transaction for atomic read-then-write
    await runTransaction(db, async (transaction) => {
        // Read current user's membership
        const currentMemberRef = doc(db, 'rooms', roomId, 'roomMembers', currentUser.uid);
        const currentMemberSnap = await transaction.get(currentMemberRef);

        if (!currentMemberSnap.exists()) {
            throw new Error('You are not a member of this room');
        }

        const currentMemberData = currentMemberSnap.data();
        if (currentMemberData.role !== 'OWNER') {
            throw new Error('Only the owner can transfer ownership');
        }

        // Read new owner's membership
        const newOwnerRef = doc(db, 'rooms', roomId, 'roomMembers', newOwnerId);
        const newOwnerSnap = await transaction.get(newOwnerRef);

        if (!newOwnerSnap.exists()) {
            throw new Error('New owner must be a member of the room');
        }

        const newOwnerData = newOwnerSnap.data();
        const now = Timestamp.now();

        // Demote current owner to MEMBER
        transaction.update(currentMemberRef, {
            role: 'MEMBER' as RoomRole,
            lastActiveAt: now
        });

        // Promote new owner to OWNER
        transaction.update(newOwnerRef, {
            role: 'OWNER' as RoomRole,
            lastActiveAt: now
        });

        // Update room's ownerId
        const roomRef = doc(db, 'rooms', roomId);
        transaction.update(roomRef, {
            ownerId: newOwnerId,
            ownerVerified: newOwnerData.isVerified || false
        });
    });
};

// ============ JOIN REQUESTS ============

// Removed old createJoinRequest - now handled by invite-based flow above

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
                    userId: data.userId,  // Fixed: was oduserId
                    userName: data.userName,
                    isVerified: data.isVerified,
                    roomCode: data.roomCode || '',
                    requestedAt: data.requestedAt?.toDate(),
                    expiresAt: data.expiresAt?.toDate(),
                    status: data.status as JoinRequestStatus,
                    approvedBy: data.approvedBy || [],
                    rejectedBy: data.rejectedBy,
                    processedAt: data.processedAt?.toDate()
                };
            });
            callback(requests);
        },
        (error) => {
            console.error('Error subscribing to join requests:', error);
            // Return empty array on error to prevent UI crash
            callback([]);
        }
    );
};

/**
 * Approve a join request (invite-based).
 * Creates room member record with ANONYMOUS_MEMBER or MEMBER role.
 * 
 * Issue #1 Fix: Uses Firestore transaction for atomic read-then-write
 * to prevent race conditions where multiple approvers approve simultaneously.
 */
export const approveJoinRequest = async (roomId: string, requestId: string): Promise<void> => {
    // Validate session before sensitive operation
    const currentUser = await validateSession();

    // Use a transaction for atomic read-then-write to prevent race conditions
    await runTransaction(db, async (transaction) => {
        // Get request and room data within transaction
        const requestRef = doc(db, 'rooms', roomId, 'joinRequests', requestId);
        const requestSnap = await transaction.get(requestRef);
        if (!requestSnap.exists()) throw new Error('Join request not found');

        const roomRef = doc(db, 'rooms', roomId);
        const roomSnap = await transaction.get(roomRef);
        if (!roomSnap.exists()) throw new Error('Room not found');

        const requestData = requestSnap.data();
        const roomData = roomSnap.data();

        // Check if request is already processed (race condition check)
        if (requestData.status !== 'PENDING') {
            // Request already processed by another approver - silently return
            return;
        }

        // Check if current user is the OWNER
        const currentMemberRef = doc(db, 'rooms', roomId, 'roomMembers', currentUser.uid);
        const currentMemberSnap = await transaction.get(currentMemberRef);
        if (!currentMemberSnap.exists()) throw new Error('Not a member of this room');
        
        const currentMemberData = currentMemberSnap.data();
        const isOwner = currentMemberData.role === 'OWNER';
        const approvedBy = requestData.approvedBy || [];

        // If user already approved, don't duplicate
        if (approvedBy.includes(currentUser.uid)) {
            return; // Already voted
        }

        // Determine if we should finalize approval
        let shouldFinalize = false;

        if (isOwner) {
            // Owner decision is final and instant
            shouldFinalize = true;
        } else {
            // Add vote and check quorum
            const newApprovedBy = [...approvedBy, currentUser.uid];

            // Calculate quorum
            const memberCount = roomData.memberCount || 1;
            const quorumPercent = roomData.approvalQuorum || APP_CONFIG.DEFAULT_APPROVAL_QUORUM;

            // Count verified members only for total pool? 
            // For simplicity: percentage of ALL current members
            const approvalRate = (newApprovedBy.length / memberCount) * 100;

            if (approvalRate >= quorumPercent) {
                shouldFinalize = true;
            } else {
                // Just record the vote within the transaction
                transaction.update(requestRef, {
                    approvedBy: newApprovedBy,
                    lastActivityAt: Timestamp.now()
                });
                return;
            }
        }

        // Process Final Approval (all within transaction)
        const userId = requestData.userId;
        const userName = requestData.userName;
        const isVerified = requestData.isVerified || false;
        const role: RoomRole = isVerified ? 'MEMBER' : 'ANONYMOUS_MEMBER';

        // 1. Add or Reactivate roomMember
        const roomMemberRef = doc(db, 'rooms', roomId, 'roomMembers', userId);
        const existingMemberSnap = await transaction.get(roomMemberRef);
        let memberId: string;

        if (existingMemberSnap.exists()) {
            // REACTIVATE: User was previously a member (FROZEN)
            // Re-use their existing memberId to preserve financial history
            memberId = existingMemberSnap.data().memberId;
            transaction.update(roomMemberRef, {
                userId, // Crucial for collectionGroup queries
                name: userName,
                role,
                isVerified,
                joinedAt: Timestamp.now(), // Refresh join date
                lastActiveAt: Timestamp.now(),
                leftAt: deleteField() // Remove the "leftAt" timestamp
            });
        } else {
            // NEW MEMBER: Create everything from scratch
            // Create member in legacy members collection first (for reference/traceability)
            const memberRef = doc(collection(db, 'rooms', roomId, 'members'));
            memberId = memberRef.id;
            transaction.set(memberRef, {
                name: userName,
                roomId,
                createdAt: Timestamp.now(),
                userId
            });

            transaction.set(roomMemberRef, {
                userId: userId,
                memberId: memberId,
                name: userName,
                role,
                isVerified,
                joinedAt: Timestamp.now(),
                lastActiveAt: Timestamp.now()
            });
        }

        // 2. Update request status
        transaction.update(requestRef, {
            status: 'APPROVED',
            processedAt: Timestamp.now(),
            approvedBy: arrayUnion(currentUser.uid) // Ensure finalizer is included
        });

        // 3. Increment member count
        transaction.update(roomRef, {
            memberCount: increment(1)
        });

        // 4. CRITICAL FIX: Write to userRooms collection for direct querying
        // This creates the canonical source of truth for "which room is this user in"
        // The landing page can query this directly without collectionGroup
        const userRoomRef = doc(db, 'userRooms', userId);
        transaction.set(userRoomRef, {
            userId: userId,
            roomId: roomId,
            roomName: roomData.name,
            role,
            joinedAt: Timestamp.now(),
            isActive: true
        }, { merge: false }); // Explicitly overwrite to ensure clean state for re-joining members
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

// ============ LEAVE REQUESTS ============

/**
 * Create a leave request (for non-owner members).
 * Owner must approve before the member is removed.
 */
export const createLeaveRequest = async (roomId: string, reason?: string): Promise<LeaveRequest> => {
    const currentUser = await validateSession();

    // Get current member info
    const roomMember = await getRoomMember(roomId, currentUser.uid);
    if (!roomMember) {
        throw new Error('You are not a member of this room');
    }

    if (roomMember.role === 'OWNER') {
        throw new Error('Room owners cannot leave. Transfer ownership first.');
    }

    // Check if already has a pending leave request
    const existingRequest = await getDoc(
        doc(db, 'rooms', roomId, 'leaveRequests', currentUser.uid)
    );

    if (existingRequest.exists() && existingRequest.data().status === 'PENDING') {
        throw new Error('You already have a pending leave request');
    }

    const now = Timestamp.now();
    const requestData = {
        userId: currentUser.uid,
        userName: roomMember.name,
        memberId: roomMember.memberId,
        requestedAt: now,
        status: 'PENDING' as LeaveRequestStatus,
        reason: reason || ''
    };

    await setDoc(
        doc(db, 'rooms', roomId, 'leaveRequests', currentUser.uid),
        requestData
    );

    return {
        id: currentUser.uid,
        ...requestData,
        requestedAt: now.toDate()
    };
};

/**
 * Get pending leave requests for a room (owner only).
 */
export const subscribeToLeaveRequests = (
    roomId: string,
    callback: (requests: LeaveRequest[]) => void
) => {
    return onSnapshot(
        query(
            collection(db, 'rooms', roomId, 'leaveRequests'),
            where('status', '==', 'PENDING'),
            orderBy('requestedAt', 'desc')
        ),
        (snapshot) => {
            const requests = snapshot.docs.map(doc => ({
                id: doc.id,
                userId: doc.data().userId,
                userName: doc.data().userName,
                memberId: doc.data().memberId,
                requestedAt: doc.data().requestedAt?.toDate(),
                status: doc.data().status as LeaveRequestStatus,
                processedBy: doc.data().processedBy,
                processedAt: doc.data().processedAt?.toDate(),
                reason: doc.data().reason
            }));
            callback(requests);
        }
    );
};

/**
 * Approve a leave request (owner only).
 * Removes the member from the room.
 * 
 * IMPORTANT: Will reject if member has unsettled obligations (balance != 0)
 * This prevents data inconsistency where a member leaves with outstanding debts/credits.
 */
export const approveLeaveRequest = async (roomId: string, requestId: string): Promise<void> => {
    const currentUser = await validateSession();

    // Verify caller is owner
    const callerMember = await getRoomMember(roomId, currentUser.uid);
    if (!callerMember || callerMember.role !== 'OWNER') {
        throw new Error('Only room owners can approve leave requests');
    }

    // Get the leave request
    const requestRef = doc(db, 'rooms', roomId, 'leaveRequests', requestId);
    const requestSnap = await getDoc(requestRef);
    if (!requestSnap.exists()) {
        throw new Error('Leave request not found');
    }

    const requestData = requestSnap.data();
    if (requestData.status !== 'PENDING') {
        throw new Error('This request has already been processed');
    }

    // Issue #6 Fix: Check if member has zero balance before allowing leave
    // Get all members and expenses to calculate the leaving member's balance
    const membersSnap = await getDocs(collection(db, 'rooms', roomId, 'members'));
    const members: Member[] = membersSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        roomId,
        createdAt: doc.data().createdAt?.toDate()
    }));

    const expensesSnap = await getDocs(collection(db, 'rooms', roomId, 'expenses'));
    const expenses: Expense[] = expensesSnap.docs
        .filter(doc => !doc.data().periodId) // Only active expenses
        .map(doc => ({
            id: doc.id,
            roomId,
            itemName: doc.data().itemName,
            totalAmount: doc.data().totalAmount,
            date: doc.data().date,
            payments: doc.data().payments || [],
            beneficiaries: doc.data().beneficiaries || []
        }));

    // Get confirmations to account for settled amounts
    const confirmationsSnap = await getDocs(collection(db, 'rooms', roomId, 'settlementConfirmations'));
    const confirmations: SettlementConfirmation[] = confirmationsSnap.docs.map(doc => {
        const data = doc.data();
        return {
            id: doc.id,
            roomId,
            obligationIds: data.obligationIds || [],
            debtorId: data.debtorId,
            debtorName: data.debtorName,
            creditorId: data.creditorId,
            creditorName: data.creditorName,
            amount: data.amount,
            confirmedBy: data.confirmedBy,
            confirmedAt: data.confirmedAt?.toDate()
        };
    });

    const stats = calculateMemberStats(members, expenses, confirmations);
    const leavingMemberStats = stats.find(s => s.memberId === requestData.memberId);

    // Allow a small tolerance for floating-point rounding (₹1 threshold)
    const BALANCE_TOLERANCE = 1.0;
    if (leavingMemberStats && Math.abs(leavingMemberStats.balance) > BALANCE_TOLERANCE) {
        const balanceType = leavingMemberStats.balance > 0 ? 'is owed' : 'owes';
        const absBalance = Math.abs(leavingMemberStats.balance).toFixed(2);
        throw new Error(
            `Cannot approve leave request: ${requestData.userName} ${balanceType} ₹${absBalance}. ` +
            `All obligations must be settled before leaving the room.`
        );
    }

    const batch = writeBatch(db);

    // 1. Update leave request status
    batch.update(requestRef, {
        status: 'APPROVED' as LeaveRequestStatus,
        processedBy: currentUser.uid,
        processedAt: Timestamp.now()
    });

    // 2. Update roomMember role to FROZEN (soft delete)
    const roomMemberRef = doc(db, 'rooms', roomId, 'roomMembers', requestData.userId);
    batch.update(roomMemberRef, {
        role: 'FROZEN' as RoomRole,
        leftAt: Timestamp.now()
    });

    // 3. Decrement member count
    const roomRef = doc(db, 'rooms', roomId);
    batch.update(roomRef, {
        memberCount: increment(-1)
    });

    // 4. Clear userRooms document (canonical membership record)
    const userRoomRef = doc(db, 'userRooms', requestData.userId);
    batch.update(userRoomRef, {
        isActive: false,
        leftAt: Timestamp.now()
    });

    await batch.commit();
};

/**
 * Reject a leave request (owner only).
 */
export const rejectLeaveRequest = async (roomId: string, requestId: string): Promise<void> => {
    const currentUser = await validateSession();

    // Verify caller is owner
    const callerMember = await getRoomMember(roomId, currentUser.uid);
    if (!callerMember || callerMember.role !== 'OWNER') {
        throw new Error('Only room owners can reject leave requests');
    }

    await updateDoc(doc(db, 'rooms', roomId, 'leaveRequests', requestId), {
        status: 'REJECTED' as LeaveRequestStatus,
        processedBy: currentUser.uid,
        processedAt: Timestamp.now()
    });
};

// ============ MEMBERS ============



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

/**
 * Check if a member can be safely deleted
 * Returns info about any unsettled obligations involving the member
 */
export const checkMemberDeletable = async (
    roomId: string,
    memberId: string
): Promise<{
    canDelete: boolean;
    hasUnsettledDebts: boolean;
    hasUnsettledCredits: boolean;
    debtAmount: number;
    creditAmount: number;
    expenseCount: number;
}> => {
    // Check unsettled obligations where member is debtor
    const debtorQuery = query(
        collection(db, 'rooms', roomId, 'obligations'),
        where('debtorId', '==', memberId),
        where('status', '==', 'pending')
    );
    const debtorSnapshot = await getDocs(debtorQuery);
    const debtAmount = debtorSnapshot.docs.reduce((sum, doc) => {
        const data = doc.data();
        return sum + (data.remainingAmount ?? data.amount ?? 0);
    }, 0);

    // Check unsettled obligations where member is creditor
    const creditorQuery = query(
        collection(db, 'rooms', roomId, 'obligations'),
        where('creditorId', '==', memberId),
        where('status', '==', 'pending')
    );
    const creditorSnapshot = await getDocs(creditorQuery);
    const creditAmount = creditorSnapshot.docs.reduce((sum, doc) => {
        const data = doc.data();
        return sum + (data.remainingAmount ?? data.amount ?? 0);
    }, 0);

    // Check if member is in any active expenses (not archived to a period)
    const expensesQuery = query(
        collection(db, 'rooms', roomId, 'expenses')
    );
    const expensesSnapshot = await getDocs(expensesQuery);
    const memberExpenses = expensesSnapshot.docs.filter(doc => {
        const data = doc.data();
        // Only count expenses not yet settled (no periodId)
        if (data.periodId) return false;
        // Check if member is payer or beneficiary
        const isInPayments = data.payments?.some((p: { memberId: string }) => p.memberId === memberId);
        const isBeneficiary = data.beneficiaries?.includes(memberId);
        return isInPayments || isBeneficiary;
    });

    const hasUnsettledDebts = debtAmount > 0;
    const hasUnsettledCredits = creditAmount > 0;

    return {
        canDelete: !hasUnsettledDebts && !hasUnsettledCredits && memberExpenses.length === 0,
        hasUnsettledDebts,
        hasUnsettledCredits,
        debtAmount,
        creditAmount,
        expenseCount: memberExpenses.length
    };
};

/**
 * Delete a member from a room
 * 
 * Options:
 * - force: true - Delete even if member has unsettled obligations (marks them as cancelled)
 * - force: false (default) - Throws error if member has unsettled obligations
 */
export const deleteMember = async (
    roomId: string,
    memberId: string,
    options: { force?: boolean } = {}
): Promise<void> => {
    const { force = false } = options;

    // Check if member can be safely deleted
    const deletableCheck = await checkMemberDeletable(roomId, memberId);

    if (!deletableCheck.canDelete && !force) {
        const issues: string[] = [];
        if (deletableCheck.hasUnsettledDebts) {
            issues.push(`owes ₹${deletableCheck.debtAmount.toLocaleString()}`);
        }
        if (deletableCheck.hasUnsettledCredits) {
            issues.push(`is owed ₹${deletableCheck.creditAmount.toLocaleString()}`);
        }
        if (deletableCheck.expenseCount > 0) {
            issues.push(`is in ${deletableCheck.expenseCount} active expense(s)`);
        }
        throw new Error(
            `Cannot delete member: ${issues.join(', ')}. ` +
            `Settle all obligations first or use force delete.`
        );
    }

    // If force deleting, mark related obligations as cancelled
    if (force && !deletableCheck.canDelete) {
        // Cancel obligations where member is debtor
        const debtorQuery = query(
            collection(db, 'rooms', roomId, 'obligations'),
            where('debtorId', '==', memberId),
            where('status', '==', 'pending')
        );
        const debtorDocs = await getDocs(debtorQuery);
        for (const obligationDoc of debtorDocs.docs) {
            await updateDoc(obligationDoc.ref, {
                status: 'cancelled',
                cancelledReason: 'Member deleted from room',
                cancelledAt: new Date()
            });
        }

        // Cancel obligations where member is creditor
        const creditorQuery = query(
            collection(db, 'rooms', roomId, 'obligations'),
            where('creditorId', '==', memberId),
            where('status', '==', 'pending')
        );
        const creditorDocs = await getDocs(creditorQuery);
        for (const obligationDoc of creditorDocs.docs) {
            await updateDoc(obligationDoc.ref, {
                status: 'cancelled',
                cancelledReason: 'Member deleted from room',
                cancelledAt: new Date()
            });
        }

        console.warn(
            `Force deleted member ${memberId} from room ${roomId}. ` +
            `Cancelled ${debtorDocs.size + creditorDocs.size} obligations.`
        );
    }

    // Delete the member document
    await deleteDoc(doc(db, 'rooms', roomId, 'members', memberId));

    // Update room member count
    const roomRef = doc(db, 'rooms', roomId);
    await updateDoc(roomRef, {
        memberCount: increment(-1)
    });
};

// ============ EXPENSES ============

export const addExpense = async (expense: Omit<Expense, 'id'>): Promise<Expense> => {
    // Validate session before sensitive operation
    const currentUser = await validateSession();

    // Sanitize expense description
    const sanitizedItemName = sanitizeDescription(expense.itemName);
    if (!sanitizedItemName || sanitizedItemName.length < 2) {
        throw new Error('Expense description must be at least 2 characters');
    }

    // Check if user is anonymous and apply appropriate limits
    const isAnonymous = isAnonymousUser(currentUser);
    const maxAmount = isAnonymous
        ? APP_CONFIG.ANONYMOUS_MAX_EXPENSE_AMOUNT
        : APP_CONFIG.VERIFIED_MAX_EXPENSE_AMOUNT;

    // Validate amount with user-appropriate limit
    const sanitizedAmount = sanitizeAmount(expense.totalAmount, maxAmount);
    if (!sanitizedAmount) {
        if (isAnonymous && expense.totalAmount > APP_CONFIG.ANONYMOUS_MAX_EXPENSE_AMOUNT) {
            throw new Error(`Anonymous users can add expenses up to ₹${APP_CONFIG.ANONYMOUS_MAX_EXPENSE_AMOUNT.toLocaleString()}. Verify your account to add larger expenses.`);
        }
        throw new Error('Invalid expense amount');
    }

    // Rate limit for anonymous users: check daily expense count
    if (isAnonymous) {
        const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
        // Query all user's expenses and filter by date prefix client-side
        // (Firestore string comparison doesn't work well for ISO dates)
        const userExpensesQuery = query(
            collection(db, 'rooms', expense.roomId, 'expenses'),
            where('createdBy', '==', currentUser.uid)
        );
        const userExpenses = await getDocs(userExpensesQuery);

        // Count expenses created today
        const todayCount = userExpenses.docs.filter(doc => {
            const createdAt = doc.data().createdAt?.toDate();
            if (!createdAt) return false;
            return createdAt.toISOString().split('T')[0] === today;
        }).length;

        if (todayCount >= APP_CONFIG.ANONYMOUS_MAX_EXPENSES_PER_DAY) {
            throw new Error(`Anonymous users can add up to ${APP_CONFIG.ANONYMOUS_MAX_EXPENSES_PER_DAY} expenses per day. Verify your account for unlimited expenses.`);
        }
    }

    // Validate payments and beneficiaries
    if (!expense.payments || expense.payments.length === 0) {
        throw new Error('At least one payer is required');
    }
    if (!expense.beneficiaries || expense.beneficiaries.length === 0) {
        throw new Error('At least one beneficiary is required');
    }

    // Validate payment amounts sum to total
    const totalPayments = expense.payments.reduce((sum, p) => sum + p.amount, 0);
    if (Math.abs(totalPayments - sanitizedAmount) > 0.01) {
        throw new Error('Payment amounts must equal total expense amount');
    }

    // M-02: Validate expense date
    const expenseDate = new Date(expense.date);
    const now = new Date();
    const maxFutureDate = new Date(now.getTime() + 24 * 60 * 60 * 1000); // Allow 1 day in future for timezone issues
    const minPastDate = new Date('2000-01-01'); // Reasonable minimum date

    if (isNaN(expenseDate.getTime())) {
        throw new Error('Invalid expense date format');
    }
    if (expenseDate > maxFutureDate) {
        throw new Error('Expense date cannot be more than 1 day in the future');
    }
    if (expenseDate < minPastDate) {
        throw new Error('Expense date is too far in the past');
    }

    // M-03: Validate beneficiaries are valid room members
    const membersSnapshot = await getDocs(collection(db, 'rooms', expense.roomId, 'members'));
    const validMemberIds = new Set(membersSnapshot.docs.map(doc => doc.id));

    // Issue #4 Enhancement: Also check roomMembers for FROZEN status
    // FROZEN members cannot be beneficiaries or payers of new expenses
    const roomMembersSnapshot = await getDocs(collection(db, 'rooms', expense.roomId, 'roomMembers'));
    const frozenMemberIds = new Set(
        roomMembersSnapshot.docs
            .filter(doc => doc.data().role === 'FROZEN')
            .map(doc => doc.data().memberId)
    );
    const activeMemberIds = new Set(
        [...validMemberIds].filter(id => !frozenMemberIds.has(id))
    );

    for (const beneficiaryId of expense.beneficiaries) {
        if (!validMemberIds.has(beneficiaryId)) {
            throw new Error('Invalid beneficiary: not a member of this room');
        }
        if (frozenMemberIds.has(beneficiaryId)) {
            throw new Error('Cannot add expense for a member who has left the room');
        }
    }

    // Also validate payers are valid active members
    for (const payment of expense.payments) {
        if (!validMemberIds.has(payment.memberId)) {
            throw new Error('Invalid payer: not a member of this room');
        }
        if (frozenMemberIds.has(payment.memberId)) {
            throw new Error('Cannot record payment from a member who has left the room');
        }
    }

    // Check for potential duplicates (same amount, same day, similar description)
    // Use date prefix for comparison (YYYY-MM-DD) since ISO strings have varying times
    const expenseDatePrefix = expense.date.split('T')[0]; // Get YYYY-MM-DD part
    const allExpenses = await getDocs(
        query(
            collection(db, 'rooms', expense.roomId, 'expenses'),
            where('totalAmount', '==', sanitizedAmount)
        )
    );

    for (const expenseDoc of allExpenses.docs) {
        const docDate = expenseDoc.data().date?.split('T')[0] || '';

        // Only check expenses on the same day
        if (docDate !== expenseDatePrefix) continue;

        const existingName = expenseDoc.data().itemName?.toLowerCase() || '';
        const newName = sanitizedItemName.toLowerCase();

        // Check for similar names (exact match or high similarity)
        if (existingName === newName ||
            existingName.includes(newName) ||
            newName.includes(existingName)) {
            throw new Error(
                `Potential duplicate detected: "${expenseDoc.data().itemName}" with same amount on ${expenseDatePrefix}. ` +
                'If this is intentional, please use a more specific description.'
            );
        }
    }

    const expenseRef = await addDoc(collection(db, 'rooms', expense.roomId, 'expenses'), {
        itemName: sanitizedItemName,
        totalAmount: sanitizedAmount,
        date: expense.date,
        payments: expense.payments,
        beneficiaries: expense.beneficiaries,
        createdAt: Timestamp.now(),
        createdBy: currentUser?.uid || null  // Track who created for edit permissions
    });

    return {
        id: expenseRef.id,
        ...expense,
        itemName: sanitizedItemName,
        totalAmount: sanitizedAmount,
        createdBy: currentUser?.uid,
        createdAt: new Date()
    };
};

/**
 * Update an existing expense with full audit trail.
 * Tracks who edited, when, and what the previous values were.
 */
export const updateExpense = async (
    roomId: string,
    expenseId: string,
    updates: Partial<Pick<Expense, 'itemName' | 'totalAmount' | 'date' | 'payments' | 'beneficiaries'>>,
    reason?: string
): Promise<Expense> => {
    // Validate session before sensitive operation
    const currentUser = await validateSession();

    // Get current expense data
    const expenseRef = doc(db, 'rooms', roomId, 'expenses', expenseId);
    const expenseSnap = await getDoc(expenseRef);

    if (!expenseSnap.exists()) {
        throw new Error('Expense not found');
    }

    const currentData = expenseSnap.data();

    // Check edit permissions
    const isAnonymous = isAnonymousUser(currentUser);
    const isCreator = currentData.createdBy === currentUser.uid;
    const createdAt = currentData.createdAt?.toDate();
    const editWindowMs = APP_CONFIG.EXPENSE_EDIT_WINDOW_HOURS * 60 * 60 * 1000;
    const withinEditWindow = createdAt && (Date.now() - createdAt.getTime() < editWindowMs);

    // Anonymous users can only edit their own expenses within the edit window
    if (isAnonymous && (!isCreator || !withinEditWindow)) {
        throw new Error('Anonymous users can only edit their own expenses within 24 hours. Verify your account for extended edit permissions.');
    }

    // Sanitize updates
    const sanitizedUpdates: Record<string, unknown> = {};
    const previousValues: Record<string, unknown> = {};

    if (updates.itemName !== undefined) {
        const sanitizedItemName = sanitizeDescription(updates.itemName);
        if (!sanitizedItemName || sanitizedItemName.length < 2) {
            throw new Error('Expense description must be at least 2 characters');
        }
        previousValues.itemName = currentData.itemName;
        sanitizedUpdates.itemName = sanitizedItemName;
    }

    if (updates.totalAmount !== undefined) {
        const maxAmount = isAnonymous
            ? APP_CONFIG.ANONYMOUS_MAX_EXPENSE_AMOUNT
            : APP_CONFIG.VERIFIED_MAX_EXPENSE_AMOUNT;
        const sanitizedAmount = sanitizeAmount(updates.totalAmount, maxAmount);
        if (!sanitizedAmount) {
            throw new Error('Invalid expense amount');
        }
        previousValues.totalAmount = currentData.totalAmount;
        sanitizedUpdates.totalAmount = sanitizedAmount;
    }

    if (updates.date !== undefined) {
        previousValues.date = currentData.date;
        sanitizedUpdates.date = updates.date;
    }

    if (updates.payments !== undefined) {
        previousValues.payments = currentData.payments;
        sanitizedUpdates.payments = updates.payments;
    }

    if (updates.beneficiaries !== undefined) {
        previousValues.beneficiaries = currentData.beneficiaries;
        sanitizedUpdates.beneficiaries = updates.beneficiaries;
    }

    // Validate payment amounts if both are updated
    const newAmount = sanitizedUpdates.totalAmount as number ?? currentData.totalAmount;
    const newPayments = (sanitizedUpdates.payments as Payment[]) ?? currentData.payments;
    const totalPayments = newPayments.reduce((sum: number, p: Payment) => sum + p.amount, 0);

    if (Math.abs(totalPayments - newAmount) > 0.01) {
        throw new Error('Payment amounts must equal total expense amount');
    }

    // Create edit history record
    const editRecord = {
        editedBy: currentUser.uid,
        editedAt: Timestamp.now(),
        previousValues,
        reason: reason ? sanitizeNote(reason) : null
    };

    // Get existing edit history or create new
    const existingHistory = currentData.editHistory || [];

    // Update expense with audit trail
    await updateDoc(expenseRef, {
        ...sanitizedUpdates,
        editHistory: [...existingHistory, editRecord],
        lastEditedBy: currentUser.uid,
        lastEditedAt: Timestamp.now()
    });

    // Return updated expense
    return {
        id: expenseId,
        roomId,
        itemName: (sanitizedUpdates.itemName as string) ?? currentData.itemName,
        totalAmount: newAmount,
        date: (sanitizedUpdates.date as string) ?? currentData.date,
        payments: newPayments,
        beneficiaries: (sanitizedUpdates.beneficiaries as string[]) ?? currentData.beneficiaries,
        createdBy: currentData.createdBy,
        createdAt: currentData.createdAt?.toDate(),
        lastEditedBy: currentUser.uid,
        lastEditedAt: new Date()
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
/**
 * Helper function to round currency values to 2 decimal places
 * Uses Math.round to avoid floating point precision issues
 */
const roundCurrency = (value: number): number => Math.round(value * 100) / 100;

const createObligationsFromExpense = (
    expense: Expense,
    members: Member[]
): Obligation[] => {
    const obligations: Obligation[] = [];
    const beneficiaryCount = expense.beneficiaries.length;

    // Calculate per-beneficiary share with proper rounding
    // To handle remainders (e.g., 100/3 = 33.33, 33.33, 33.34), we distribute pennies
    const baseShare = Math.floor((expense.totalAmount * 100) / beneficiaryCount) / 100;
    const totalBaseShares = roundCurrency(baseShare * beneficiaryCount);
    const remainder = roundCurrency(expense.totalAmount - totalBaseShares);
    const extraPennies = Math.round(remainder * 100); // Number of beneficiaries who get an extra penny

    // Create a map of beneficiary shares (first N beneficiaries get extra penny for remainder)
    const beneficiaryShares = new Map<string, number>();
    expense.beneficiaries.forEach((id, index) => {
        const share = index < extraPennies ? roundCurrency(baseShare + 0.01) : baseShare;
        beneficiaryShares.set(id, share);
    });

    // Get member name helper
    const getMemberName = (id: string) => members.find(m => m.id === id)?.name || 'Unknown';

    // For each beneficiary
    for (const beneficiaryId of expense.beneficiaries) {
        const sharePerBeneficiary = beneficiaryShares.get(beneficiaryId) || baseShare;

        // Find how much this beneficiary paid (if they are also a payer)
        const beneficiaryPayment = expense.payments.find(p => p.memberId === beneficiaryId);
        const beneficiaryPaidAmount = beneficiaryPayment?.amount || 0;

        // What the beneficiary owes = their share - what they paid
        let remainingOwed = roundCurrency(sharePerBeneficiary - beneficiaryPaidAmount);

        if (remainingOwed <= 0.01) {
            // This beneficiary has paid their share or more, no obligation needed
            continue;
        }

        // Calculate total excess (what payers paid beyond their own shares)
        const payerExcesses: { memberId: string; excess: number }[] = [];
        let totalExcess = 0;

        for (const payment of expense.payments) {
            if (payment.memberId === beneficiaryId) continue;

            const payerShare = beneficiaryShares.get(payment.memberId) || 0;
            const excess = roundCurrency(payment.amount - payerShare);

            if (excess > 0.01) {
                payerExcesses.push({ memberId: payment.memberId, excess });
                totalExcess = roundCurrency(totalExcess + excess);
            }
        }

        if (totalExcess <= 0.01) continue;

        // Distribute what they owe to each payer proportionally
        let distributedAmount = 0;
        for (let i = 0; i < payerExcesses.length; i++) {
            const { memberId, excess } = payerExcesses[i];

            let amountOwedToPayer: number;
            if (i === payerExcesses.length - 1) {
                // Last payer gets the remaining amount to avoid rounding errors
                amountOwedToPayer = roundCurrency(remainingOwed - distributedAmount);
            } else {
                // Calculate proportional share
                amountOwedToPayer = roundCurrency((excess / totalExcess) * remainingOwed);
            }

            distributedAmount = roundCurrency(distributedAmount + amountOwedToPayer);

            if (amountOwedToPayer > 0.01) {
                obligations.push({
                    id: `${expense.id}_${beneficiaryId}_${memberId}`,
                    debtorId: beneficiaryId,
                    debtorName: getMemberName(beneficiaryId),
                    creditorId: memberId,
                    creditorName: getMemberName(memberId),
                    amount: amountOwedToPayer,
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
    expenses: Expense[],
    confirmations: SettlementConfirmation[] = []
): MemberStats[] => {
    // Generate all obligations from expenses
    const allObligations = generateAllObligations(expenses, members);

    // Calculate confirmed amounts per debtor-creditor pair
    const confirmedPairs = new Map<string, number>();
    for (const conf of confirmations) {
        const key = `${conf.debtorId}_${conf.creditorId}`;
        confirmedPairs.set(key, (confirmedPairs.get(key) || 0) + conf.amount);
    }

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
        const count = expense.beneficiaries.length;
        if (count === 0) continue;

        const share = expense.totalAmount / count;

        for (const beneficiaryId of expense.beneficiaries) {
            const stats = statsMap.get(beneficiaryId);
            if (stats) stats.totalExpense += share;
        }

        for (const payment of expense.payments) {
            const stats = statsMap.get(payment.memberId);
            if (stats) stats.totalSpends += payment.amount;
        }
    }

    // Assign and ADJUST obligations based on confirmations
    // We deep clone obligations so we don't mutate original data structures
    const processedObligations = allObligations.map(o => ({ ...o }));

    // Sort or track pairs to subtract confirmations from specific obligations
    // For each debtor-creditor pair, subtract confirmations from their total obligations
    const pairConfirmationUsage = new Map<string, number>();

    for (const obligation of processedObligations) {
        const key = `${obligation.debtorId}_${obligation.creditorId}`;
        const totalConfirmedForPair = confirmedPairs.get(key) || 0;
        const alreadyUsedForPair = pairConfirmationUsage.get(key) || 0;

        const remainingConfirmation = Math.max(0, totalConfirmedForPair - alreadyUsedForPair);

        if (remainingConfirmation > 0) {
            const deduction = Math.min(obligation.amount, remainingConfirmation);
            obligation.amount -= deduction;
            pairConfirmationUsage.set(key, alreadyUsedForPair + deduction);
        }

        // Add to debtor's "owesTo" list if there's any amount left
        if (obligation.amount > 0.01) {
            const debtorStats = statsMap.get(obligation.debtorId);
            if (debtorStats) debtorStats.owesTo.push(obligation);

            const creditorStats = statsMap.get(obligation.creditorId);
            if (creditorStats) creditorStats.owedBy.push(obligation);
        }
    }

    // Calculate final balances from adjusted obligations
    for (const stats of statsMap.values()) {
        const totalOwes = stats.owesTo.reduce((sum, o) => sum + o.amount, 0);
        const totalOwed = stats.owedBy.reduce((sum, o) => sum + o.amount, 0);
        stats.balance = Math.round((totalOwed - totalOwes) * 100) / 100;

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
            // M-05: Improved traceability - only show obligations where both parties are involved
            // but prioritize obligations directly linking these two if possible
            const directObligations = allObligations.filter(o =>
                o.debtorId === debtor.memberId && o.creditorId === creditor.memberId
            );

            optimizedSettlements.push({
                from: debtor.memberName,
                fromId: debtor.memberId,
                to: creditor.memberName,
                toId: creditor.memberId,
                amount: Math.round(settlementAmount * 100) / 100,
                obligations: directObligations.length > 0 ? directObligations : [],
                isOptimized: true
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
    // Validate session before sensitive operation
    const currentUser = await validateSession();

    // Get only active (unsettled) expenses - those without a periodId
    // Using the active expenses collection which only contains unsettled expenses
    const expensesSnap = await getDocs(collection(db, 'rooms', roomId, 'expenses'));
    const expenses: Expense[] = expensesSnap.docs
        .filter(doc => !doc.data().periodId) // Extra safety: exclude any with periodId
        .map(doc => ({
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

    // Issue #11 Fix: Check for unconfirmed obligations before settlement
    // Get confirmations to check if all obligations have been confirmed
    const confirmationsSnap = await getDocs(collection(db, 'rooms', roomId, 'settlementConfirmations'));
    const confirmations: SettlementConfirmation[] = confirmationsSnap.docs.map(doc => {
        const data = doc.data();
        return {
            id: doc.id,
            roomId,
            obligationIds: data.obligationIds || [],
            debtorId: data.debtorId,
            debtorName: data.debtorName,
            creditorId: data.creditorId,
            creditorName: data.creditorName,
            amount: data.amount,
            confirmedBy: data.confirmedBy,
            confirmedAt: data.confirmedAt?.toDate()
        };
    });

    // Calculate stats WITH confirmations to see remaining balances
    const statsWithConfirmations = calculateMemberStats(members, expenses, confirmations);
    
    // Check if any member has remaining balance (unconfirmed obligations)
    const membersWithBalance = statsWithConfirmations.filter(s => Math.abs(s.balance) > 1.0); // ₹1 tolerance
    
    if (membersWithBalance.length > 0) {
        const unconfirmedDetails = membersWithBalance
            .map(s => `${s.memberName}: ${s.balance > 0 ? 'owed' : 'owes'} ₹${Math.abs(s.balance).toFixed(2)}`)
            .join(', ');
        
        throw new Error(
            `Cannot execute settlement: Some obligations are not confirmed. ` +
            `Unconfirmed balances: ${unconfirmedDetails}. ` +
            `Please ensure all payments are confirmed by creditors before settlement.`
        );
    }

    // Calculate final stats and obligations (without confirmations for snapshot)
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

    // M-04: Clean up pending obligations associated with settled expenses
    // Get all pending obligations and mark them as settled
    const pendingObligationsSnap = await getDocs(
        query(
            collection(db, 'rooms', roomId, 'obligations'),
            where('status', '!=', 'settled') // Settle anything not already fully settled
        )
    );

    for (const obligationDoc of pendingObligationsSnap.docs) {
        const obligationData = obligationDoc.data();
        // Check if this obligation's expense is being settled
        const isBeingSettled = expenses.some(e => e.id === obligationData.expenseId);
        if (isBeingSettled) {
            batch.update(obligationDoc.ref, {
                status: 'settled',
                settledAt: Timestamp.now(),
                settledInPeriod: periodRef.id
            });
        }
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
        query(
            collection(db, 'rooms', roomId, 'periods'),
            orderBy('executedAt', 'desc'),
            limit(50)  // L-03: Limit to 50 most recent periods
        ),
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
    // Validate session before sensitive operation
    const currentUser = await validateSession();

    // Sanitize inputs
    const sanitizedToUserName = sanitizeName(toUserName);
    const sanitizedMessage = message ? sanitizeNote(message) : null;
    const sanitizedFromUserName = sanitizeName(currentUser.displayName) || 'User';

    // Validate amount
    const sanitizedAmount = sanitizeAmount(totalAmount);
    if (!sanitizedAmount) {
        throw new Error('Invalid reminder amount');
    }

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
        fromUserName: sanitizedFromUserName,
        toUserId,
        toUserName: sanitizedToUserName,
        obligationIds,
        totalAmount: sanitizedAmount,
        sentAt: Timestamp.now(),
        message: sanitizedMessage,
        status: 'SENT'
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
        fromUserName: sanitizedFromUserName,
        toUserId,
        toUserName: sanitizedToUserName,
        obligationIds,
        totalAmount: sanitizedAmount,
        sentAt: new Date(),
        message: sanitizedMessage || undefined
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
            orderBy('sentAt', 'desc'),
            limit(20)  // L-03: Limit to 20 most recent reminders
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

// ============ SETTLEMENT CONFIRMATIONS ============

/**
 * Confirm payment receipt.
 * Only the creditor (person who is OWED money) can confirm they received payment.
 * 
 * This creates a SettlementConfirmation record for audit trail and allows
 * tracking partial settlements.
 * 
 * IMPORTANT: Uses memberId (not userId) for both debtorId and creditorId
 * to ensure consistent lookup with obligations/settlements.
 * 
 * @param roomId - Room where the settlement is happening
 * @param debtorId - The member ID of the person who paid (debtor)
 * @param debtorName - Display name of debtor
 * @param creditorMemberId - The member ID of the creditor (current user's member ID)
 * @param amount - Amount being confirmed
 * @param obligationIds - Optional specific obligations being settled
 * @param paymentReference - Optional payment reference (e.g., UPI transaction ID)
 * @param note - Optional note about the payment
 */
export const confirmSettlement = async (
    roomId: string,
    debtorId: string,
    debtorName: string,
    creditorMemberId: string,
    amount: number,
    obligationIds: string[] = [],
    paymentReference?: string,
    note?: string
): Promise<SettlementConfirmation> => {
    // Validate session before sensitive operation
    const currentUser = await validateSession();

    // Sanitize inputs
    const sanitizedDebtorName = sanitizeName(debtorName);
    const sanitizedNote = note ? sanitizeNote(note) : null;
    const sanitizedPaymentRef = paymentReference ? sanitizeDescription(paymentReference) : null;

    // The current user is the creditor (person confirming they received payment)
    const creditorUserId = currentUser.uid;
    const creditorName = sanitizeName(currentUser.displayName) || 'User';

    // Validate: creditor cannot confirm payment to themselves
    if (creditorMemberId === debtorId) {
        throw new Error('Cannot confirm payment to yourself');
    }

    // Validate and round amount
    const roundedAmount = sanitizeAmount(amount);
    if (!roundedAmount) {
        throw new Error('Invalid confirmation amount');
    }

    // Use a transaction to prevent race conditions (double confirmations)
    const result = await runTransaction(db, async (transaction) => {
        // Rate limiting: Check cooldown (use UID for rate limiting key to match security rules)
        const rateLimitRef = doc(db, 'rooms', roomId, 'rateLimits', `confirm_${currentUser.uid}_${debtorId}`);
        const rateLimitSnap = await transaction.get(rateLimitRef);

        if (rateLimitSnap.exists()) {
            const lastConfirmAt = rateLimitSnap.data().lastConfirmAt?.toDate();

            if (lastConfirmAt) {
                const cooldownMs = APP_CONFIG.CONFIRMATION_COOLDOWN_SECONDS * 1000;
                const timeSinceLastConfirm = Date.now() - lastConfirmAt.getTime();

                if (timeSinceLastConfirm < cooldownMs) {
                    const secondsRemaining = Math.ceil((cooldownMs - timeSinceLastConfirm) / 1000);
                    throw new Error(`Please wait ${secondsRemaining} second(s) before confirming again`);
                }
            }
        }

        const now = Timestamp.now();

        // Create a new document reference for the confirmation
        const confirmationRef = doc(collection(db, 'rooms', roomId, 'settlementConfirmations'));

        // Write confirmation record
        // IMPORTANT: Use memberId (creditorMemberId) not userId for consistent lookup
        transaction.set(confirmationRef, {
            roomId,
            obligationIds,
            debtorId,      // memberId of debtor
            debtorName: sanitizedDebtorName,
            creditorId: creditorMemberId,  // memberId of creditor (for lookup consistency)
            creditorUserId,                 // Firebase UID (for security/audit)
            creditorName,
            amount: roundedAmount,
            confirmedBy: creditorUserId,    // Firebase UID of who confirmed
            confirmedAt: now,
            paymentReference: sanitizedPaymentRef,
            note: sanitizedNote
        });

        // Update rate limit tracking
        transaction.set(rateLimitRef, { lastConfirmAt: now });

        return {
            id: confirmationRef.id,
            roomId,
            obligationIds,
            debtorId,
            debtorName: sanitizedDebtorName,
            creditorId: creditorMemberId,
            creditorName,
            amount: roundedAmount,
            confirmedBy: creditorUserId,
            confirmedAt: now.toDate(),
            paymentReference,
            note
        };
    });

    return result;
};

/**
 * Get all settlement confirmations for a room.
 */
export const getSettlementConfirmations = async (roomId: string): Promise<SettlementConfirmation[]> => {
    const confirmationsSnap = await getDocs(
        query(
            collection(db, 'rooms', roomId, 'settlementConfirmations'),
            orderBy('confirmedAt', 'desc')
        )
    );

    return confirmationsSnap.docs.map(doc => {
        const data = doc.data();
        return {
            id: doc.id,
            roomId,
            obligationIds: data.obligationIds || [],
            debtorId: data.debtorId,
            debtorName: data.debtorName,
            creditorId: data.creditorId,
            creditorName: data.creditorName,
            amount: data.amount,
            confirmedBy: data.confirmedBy,
            confirmedAt: data.confirmedAt?.toDate(),
            paymentReference: data.paymentReference,
            note: data.note
        };
    });
};

/**
 * Subscribe to settlement confirmations for a room.
 * Provides real-time updates when confirmations are added.
 */
export const subscribeToSettlementConfirmations = (
    roomId: string,
    callback: (confirmations: SettlementConfirmation[]) => void
) => {
    return onSnapshot(
        query(
            collection(db, 'rooms', roomId, 'settlementConfirmations'),
            orderBy('confirmedAt', 'desc'),
            limit(100)  // L-03: Limit to 100 most recent confirmations
        ),
        (snapshot) => {
            const confirmations = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    id: doc.id,
                    roomId,
                    obligationIds: data.obligationIds || [],
                    debtorId: data.debtorId,         // memberId
                    debtorName: data.debtorName,
                    creditorId: data.creditorId,      // memberId
                    creditorName: data.creditorName,
                    creditorUserId: data.creditorUserId, // Firebase UID
                    amount: data.amount,
                    confirmedBy: data.confirmedBy,    // Firebase UID
                    confirmedAt: data.confirmedAt?.toDate(),
                    paymentReference: data.paymentReference,
                    note: data.note
                };
            });
            callback(confirmations);
        }
    );
};

/**
 * Calculate confirmed amounts between creditor-debtor pairs.
 * Returns a map of `${debtorId}_${creditorId}` -> total confirmed amount
 */
export const calculateConfirmedAmounts = (
    confirmations: SettlementConfirmation[]
): Map<string, number> => {
    const confirmedMap = new Map<string, number>();

    for (const confirmation of confirmations) {
        const key = `${confirmation.debtorId}_${confirmation.creditorId}`;
        const current = confirmedMap.get(key) || 0;
        confirmedMap.set(key, current + confirmation.amount);
    }

    return confirmedMap;
};

/**
 * Get pending (unconfirmed) amount for a debtor-creditor pair.
 */
export const getPendingAmount = (
    debtorId: string,
    creditorId: string,
    totalOwed: number,
    confirmedAmounts: Map<string, number>
): number => {
    const key = `${debtorId}_${creditorId}`;
    const confirmed = confirmedAmounts.get(key) || 0;
    return Math.max(0, totalOwed - confirmed);
};
