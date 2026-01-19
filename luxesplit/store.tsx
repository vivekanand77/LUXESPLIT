
import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import {
  Room, Member, Expense, MemberStats, Settlement, RoomMember, Screen,
  JoinRequest, SettlementPeriod, PaymentReminder, LeaveRequest,
  Toast, ToastType, SettlementConfirmation
} from './types';

// Selected member for profile view
let selectedMemberIdForProfile: string | null = null;
export const setSelectedMemberForProfile = (id: string | null) => { selectedMemberIdForProfile = id; };
export const getSelectedMemberForProfile = () => selectedMemberIdForProfile;

import { auth } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  subscribeToRooms,
  subscribeToMemberRooms,
  subscribeToUserRoom,
  subscribeToMembers,
  subscribeToExpenses,
  createRoom as createRoomInFirestore,
  addExpense as addExpenseToFirestore,
  calculateMemberStats,
  calculateSettlements,
  calculateOptimizedSettlements,
  executeSettlement as executeSettlementInFirestore,
  // New imports for enhanced features
  subscribeToRoomMember,
  subscribeToAllRoomMembers,
  subscribeToPendingJoinRequests,
  subscribeToSettlementPeriods,
  subscribeToReminders,
  approveJoinRequest as approveJoinRequestInFirestore,
  rejectJoinRequest as rejectJoinRequestInFirestore,
  createJoinRequestByCode,
  sendPaymentReminder as sendPaymentReminderInFirestore,
  updateMemberVerificationStatus,
  transferOwnership as transferOwnershipInFirestore,
  createLeaveRequest as createLeaveRequestInFirestore,
  subscribeToLeaveRequests,
  approveLeaveRequest as approveLeaveRequestInFirestore,
  rejectLeaveRequest as rejectLeaveRequestInFirestore,
  subscribeToSettlementConfirmations
} from './services/firestore';
import {
  signInWithGoogle,
  getUserDisplayName,
  signOut as signOutFromAuth
} from './services/auth';
import {
  canExecuteSettlement,
  canManageJoinRequests,
  canSendReminder
} from './services/permissions';

interface AppState {
  // Auth
  user: User | null;
  isAuthLoading: boolean;

  // Navigation
  currentScreen: Screen;
  setCurrentScreen: (screen: Screen) => void;

  // Data
  activeRoom: Room | null;
  setActiveRoom: (room: Room | null) => void;
  members: Member[];
  expenses: Expense[];
  rooms: Room[];
  memberStats: MemberStats[];
  settlements: Settlement[];
  optimizedSettlements: Settlement[];

  // Role-based access
  currentRoomMember: RoomMember | null;
  allRoomMembers: RoomMember[];  // All members with their userIds for transfers
  activeMembers: Member[]; // Only non-frozen members for selectors

  // Join requests (for owner)
  pendingJoinRequests: JoinRequest[];

  // Leave requests (for owner)
  pendingLeaveRequests: LeaveRequest[];

  // Settlement periods (history)
  settlementPeriods: SettlementPeriod[];

  // Reminders
  reminders: PaymentReminder[];

  // Settlement Confirmations
  confirmations: SettlementConfirmation[];

  // Loading states
  isLoading: boolean;

  // Toasts
  toasts: Toast[];
  showToast: (message: string, type?: ToastType, duration?: number) => void;
  removeToast: (id: string) => void;

  // Actions

  addExpense: (expense: Omit<Expense, 'id'>) => Promise<{ success: boolean; error?: string }>;
  addRoom: (name: string) => Promise<void>;
  executeSettlement: () => Promise<{ success: boolean; error?: string }>;

  // Room management
  approveJoinRequest: (requestId: string) => Promise<void>;
  rejectJoinRequest: (requestId: string) => Promise<void>;
  requestToJoinRoom: (roomCode: string, userName: string) => Promise<void>;
  requestToLeaveRoom: (reason?: string) => Promise<void>;
  approveLeaveRequest: (requestId: string) => Promise<void>;
  rejectLeaveRequest: (requestId: string) => Promise<void>;
  sendReminder: (toUserId: string, toUserName: string, obligationIds: string[], totalAmount: number, message?: string) => Promise<{ success: boolean; error?: string }>;
  transferOwnership: (newOwnerId: string) => Promise<{ success: boolean; error?: string }>;

  // Permission checks
  canExecuteSettlement: () => { allowed: boolean; reason?: string };
  canManageJoinRequests: () => { allowed: boolean; reason?: string };
  canSendReminder: () => { allowed: boolean; reason?: string };

  // Auth
  signOut: () => Promise<void>;
}

const AppContext = createContext<AppState | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // Navigation - check for invite link in URL
  const getInitialScreen = (): Screen => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('invite')) {
      return 'join-room';
    }
    return 'login';
  };

  const [currentScreen, setCurrentScreen] = useState<Screen>(getInitialScreen);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const activeRoomRef = useRef<Room | null>(null);

  // Sync ref with state
  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  // Data
  const [members, setMembers] = useState<Member[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Computed values
  const [memberStats, setMemberStats] = useState<MemberStats[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [optimizedSettlements, setOptimizedSettlements] = useState<Settlement[]>([]);

  // Role-based state
  const [currentRoomMember, setCurrentRoomMember] = useState<RoomMember | null>(null);
  const [allRoomMembers, setAllRoomMembers] = useState<RoomMember[]>([]);
  const [pendingJoinRequests, setPendingJoinRequests] = useState<JoinRequest[]>([]);
  const [pendingLeaveRequests, setPendingLeaveRequests] = useState<LeaveRequest[]>([]);
  const [settlementPeriods, setSettlementPeriods] = useState<SettlementPeriod[]>([]);
  const [reminders, setReminders] = useState<PaymentReminder[]>([]);
  const [confirmations, setConfirmations] = useState<SettlementConfirmation[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [activeMembers, setActiveMembers] = useState<Member[]>([]);

  // Listen to auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setIsAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  // Subscribe to rooms when authenticated
  // Query BOTH owned rooms AND rooms where user is a member
  useEffect(() => {
    if (!user) {
      setRooms([]);
      setActiveRoom(null);
      return;
    }

    // Subscribe to owned rooms (reactive)
    const unsubscribeOwned = subscribeToRooms((ownedRooms) => {
      setRooms(prev => {
        const otherRooms = prev.filter(p => p.ownerId !== user.uid);
        return [...ownedRooms, ...otherRooms];
      });

      // Auto-select if nothing is active
      if (ownedRooms.length > 0) {
        setActiveRoom(prev => prev || ownedRooms[0]);
      }
    });

    // PRIMARY: Subscribe to user's room via userRooms collection (canonical source of truth)
    // This is a direct document subscription - no collectionGroup, no complex queries
    const unsubscribeUserRoom = subscribeToUserRoom(user.uid, (userRoom) => {
      console.log('[DEBUG] User room subscription fired:', userRoom?.name || 'null');
      
      if (userRoom) {
        // User has a room membership
        setRooms(prev => {
          const owned = prev.filter(p => p.ownerId === user.uid);
          // Only add if not already owned (avoid duplicates)
          if (owned.find(r => r.id === userRoom.id)) {
            return owned;
          }
          return [...owned, userRoom];
        });

        // Auto-select and navigate to dashboard
        setActiveRoom(prev => {
          if (!prev) {
            console.log('[DEBUG] Auto-selecting user room:', userRoom.name);
            setCurrentScreen('dashboard');
            return userRoom;
          }
          return prev;
        });
      }
    });

    // FALLBACK: Also keep the collectionGroup subscription for legacy/backup
    const unsubscribeMember = subscribeToMemberRooms(user.uid, (memberRooms) => {
      console.log('[DEBUG] Member rooms (collectionGroup) subscription fired:', memberRooms.length, 'rooms');
      
      // Only use this if userRoom subscription hasn't provided data
      if (memberRooms.length > 0) {
        setRooms(prev => {
          const owned = prev.filter(p => p.ownerId === user.uid);
          // Merge, avoiding duplicates
          const newRooms = memberRooms.filter(mr => !owned.find(o => o.id === mr.id));
          return [...owned, ...newRooms];
        });

        setActiveRoom(prev => {
          if (!prev) {
            console.log('[DEBUG] Auto-selecting from collectionGroup:', memberRooms[0].name);
            setCurrentScreen('dashboard');
            return memberRooms[0];
          }
          return prev;
        });
      }
    });

    return () => {
      unsubscribeOwned();
      unsubscribeUserRoom();
      unsubscribeMember();
    };
  }, [user]);

  // Unified effect to clear activeRoom if it's no longer in our rooms list
  useEffect(() => {
    if (activeRoom && rooms.length > 0) {
      const stillMember = rooms.find(r => r.id === activeRoom.id);
      if (!stillMember) {
        console.log('[DEBUG] Active room not in member list, clearing');
        setActiveRoom(null);
        setCurrentScreen('login');
      }
    } else if (activeRoom && rooms.length === 0 && !isAuthLoading) {
      console.log('[DEBUG] No rooms available, clearing activeRoom');
      setActiveRoom(null);
      setCurrentScreen('login');
    }
  }, [rooms, activeRoom?.id, isAuthLoading]);

  // Subscribe to members when room is selected
  useEffect(() => {
    if (!activeRoom) {
      setMembers([]);
      return;
    }

    const unsubscribe = subscribeToMembers(activeRoom.id, (members) => {
      setMembers(members);
    });

    return unsubscribe;
  }, [activeRoom?.id]);

  // Subscribe to expenses when room is selected
  useEffect(() => {
    if (!activeRoom) {
      setExpenses([]);
      return;
    }

    const unsubscribe = subscribeToExpenses(activeRoom.id, (expenses) => {
      setExpenses(expenses);
    });

    return unsubscribe;
  }, [activeRoom?.id]);

  // Subscribe to current user's room membership
  useEffect(() => {
    if (!activeRoom || !user) {
      setCurrentRoomMember(null);
      return;
    }

    console.log('[DEBUG] Subscribing to room member:', activeRoom.id, user.uid);
    const unsubscribe = subscribeToRoomMember(activeRoom.id, user.uid, (member) => {
      console.log('[DEBUG] Room member received:', member);
      setCurrentRoomMember(member);

      // If member is null, it means they were removed from the room
      if (!member && activeRoomRef.current) {
        console.log('[DEBUG] User removed from room, clearing state');
        setActiveRoom(null);
        setCurrentScreen('login');
        showToast('You have been removed from the room', 'info');
      }
    });

    return unsubscribe;
  }, [activeRoom?.id, user?.uid]);

  // Subscribe to all room members (for ownership transfer)
  useEffect(() => {
    if (!activeRoom) {
      setAllRoomMembers([]);
      return;
    }

    const unsubscribe = subscribeToAllRoomMembers(activeRoom.id, (members) => {
      setAllRoomMembers(members);
    });

    return unsubscribe;
  }, [activeRoom?.id]);

  // Subscribe to pending join requests (for owners)
  useEffect(() => {
    console.log('[DEBUG] Join requests effect:', {
      hasRoom: !!activeRoom,
      hasUser: !!user,
      memberRole: currentRoomMember?.role
    });

    if (!activeRoom || !user || currentRoomMember?.role !== 'OWNER') {
      setPendingJoinRequests([]);
      setPendingLeaveRequests([]);
      return;
    }

    console.log('[DEBUG] Subscribing to join requests for room:', activeRoom.id);
    const unsubscribeJoin = subscribeToPendingJoinRequests(activeRoom.id, (requests) => {
      console.log('[DEBUG] Join requests received:', requests);
      setPendingJoinRequests(requests);
    });

    const unsubscribeLeave = subscribeToLeaveRequests(activeRoom.id, (requests) => {
      console.log('[DEBUG] Leave requests received:', requests);
      setPendingLeaveRequests(requests);
    });

    return () => {
      unsubscribeJoin();
      unsubscribeLeave();
    };
  }, [activeRoom?.id, user?.uid, currentRoomMember?.role]);

  // Subscribe to settlement periods
  useEffect(() => {
    if (!activeRoom) {
      setSettlementPeriods([]);
      return;
    }

    const unsubscribe = subscribeToSettlementPeriods(activeRoom.id, (periods) => {
      setSettlementPeriods(periods);
    });

    return unsubscribe;
  }, [activeRoom?.id]);

  // Subscribe to reminders for current user
  useEffect(() => {
    if (!activeRoom || !user) {
      setReminders([]);
      return;
    }

    const unsubscribe = subscribeToReminders(activeRoom.id, user.uid, (reminders) => {
      setReminders(reminders);
    });

    return unsubscribe;
  }, [activeRoom?.id, user?.uid]);

  // Subscribe to settlement confirmations
  useEffect(() => {
    if (!activeRoom) {
      setConfirmations([]);
      return;
    }

    const unsubscribe = subscribeToSettlementConfirmations(activeRoom.id, (newConfirmations) => {
      setConfirmations(newConfirmations);
    });

    return unsubscribe;
  }, [activeRoom?.id]);

  // Calculate stats whenever members, expenses or confirmations change
  useEffect(() => {
    if (members.length > 0) {
      const stats = calculateMemberStats(members, expenses, confirmations);
      setMemberStats(stats);
      setSettlements(calculateSettlements(stats));
      setOptimizedSettlements(calculateOptimizedSettlements(stats));
    } else {
      setMemberStats([]);
      setSettlements([]);
      setOptimizedSettlements([]);
    }
  }, [members, expenses, confirmations]); // Issue #13 Fix: Add confirmations to dependency array

  // Updated: Keep activeMembers in sync with allRoomMembers status
  useEffect(() => {
    const frozenMemberIds = new Set(
      allRoomMembers
        .filter(rm => rm.role === 'FROZEN')
        .map(rm => rm.memberId)
    );

    setActiveMembers(members.filter(m => !frozenMemberIds.has(m.id)));
  }, [members, allRoomMembers]);

  // ============ ACTIONS ============



  const addRoom = async (name: string) => {
    setIsLoading(true);
    try {
      const newRoom = await createRoomInFirestore(name);
      setActiveRoom(newRoom);
    } catch (error) {
      console.error('Failed to create room:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const addExpense = async (expense: Omit<Expense, 'id'>): Promise<{ success: boolean; error?: string }> => {
    // Generate an optimistic ID
    const tempId = 'temp-' + Math.random().toString(36).substring(2, 9);
    const optimisticExpense: Expense = { ...expense, id: tempId, createdAt: new Date() };

    // Save previous state for rollback
    const previousExpenses = [...expenses];
    setExpenses(prev => [optimisticExpense, ...prev]);

    try {
      const result = await addExpenseToFirestore(expense);
      // Replace optimistic expense with real one (if needed, though Firestore subscription should handle this)
      // For now, we rely on the realtime subscription to replace it, but we can proactively clean up
      return { success: true };
    } catch (error: any) {
      console.error('Failed to add expense:', error);
      // Rollback
      setExpenses(previousExpenses);
      return { success: false, error: error.message || 'Failed to add expense' };
    }
  };

  /**
   * Execute settlement with permission checks.
   * Only verified OWNER can execute.
   */
  const executeSettlement = async (): Promise<{ success: boolean; error?: string }> => {
    if (!activeRoom) {
      return { success: false, error: 'No active room' };
    }

    // Check permissions
    const permission = canExecuteSettlement(user, currentRoomMember);
    if (!permission.allowed) {
      return { success: false, error: permission.reason };
    }

    setIsLoading(true);
    try {
      await executeSettlementInFirestore(activeRoom.id, getUserDisplayName(user));
      return { success: true };
    } catch (error: any) {
      console.error('Failed to execute settlement:', error);
      return { success: false, error: error.message || 'Failed to execute settlement' };
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Approve a pending join request (owner instant approval).
   */
  const approveJoinRequest = async (requestId: string) => {
    if (!activeRoom) throw new Error('No active room');

    // Optimistic remove
    const previousRequests = [...pendingJoinRequests];
    setPendingJoinRequests(prev => prev.filter(r => r.id !== requestId));

    try {
      await approveJoinRequestInFirestore(activeRoom.id, requestId);
    } catch (error) {
      console.error('Failed to approve join request:', error);
      // Rollback
      setPendingJoinRequests(previousRequests);
      throw error; // Re-throw for UI to handle
    }
  };

  /**
   * Reject a pending join request.
   */
  const rejectJoinRequest = async (requestId: string) => {
    if (!activeRoom) throw new Error('No active room');

    setIsLoading(true);
    try {
      await rejectJoinRequestInFirestore(activeRoom.id, requestId);
    } catch (error) {
      console.error('Failed to reject join request:', error);
      throw error; // Re-throw for UI to handle
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Request to join a room using room code.
   */
  const requestToJoinRoom = async (roomCode: string, userName: string) => {
    setIsLoading(true);
    try {
      await createJoinRequestByCode(roomCode, userName);
    } catch (error) {
      console.error('Failed to create join request:', error);
      throw error; // Re-throw so caller can handle
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Request to leave the current room (for non-owners).
   */
  const requestToLeaveRoom = async (reason?: string) => {
    if (!activeRoom) throw new Error('No active room');

    setIsLoading(true);
    try {
      await createLeaveRequestInFirestore(activeRoom.id, reason);
    } catch (error) {
      console.error('Failed to create leave request:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Approve a leave request (owner only).
   */
  const approveLeaveRequest = async (requestId: string) => {
    if (!activeRoom) throw new Error('No active room');

    setIsLoading(true);
    try {
      await approveLeaveRequestInFirestore(activeRoom.id, requestId);
    } catch (error) {
      console.error('Failed to approve leave request:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Reject a leave request (owner only).
   */
  const rejectLeaveRequest = async (requestId: string) => {
    if (!activeRoom) throw new Error('No active room');

    setIsLoading(true);
    try {
      await rejectLeaveRequestInFirestore(activeRoom.id, requestId);
    } catch (error) {
      console.error('Failed to reject leave request:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Send a payment reminder.
   */
  const sendReminder = async (
    toUserId: string,
    toUserName: string,
    obligationIds: string[],
    totalAmount: number,
    message?: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!activeRoom) {
      return { success: false, error: 'No active room' };
    }

    const permission = canSendReminder(user, currentRoomMember);
    if (!permission.allowed) {
      return { success: false, error: permission.reason };
    }

    setIsLoading(true);
    try {
      await sendPaymentReminderInFirestore(activeRoom.id, toUserId, toUserName, obligationIds, totalAmount, message);
      return { success: true };
    } catch (error: any) {
      console.error('Failed to send reminder:', error);
      return { success: false, error: error.message || 'Failed to send reminder' };
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Transfer room ownership to another member.
   */
  const transferOwnership = async (newOwnerId: string): Promise<{ success: boolean; error?: string }> => {
    if (!activeRoom) {
      return { success: false, error: 'No active room' };
    }

    if (currentRoomMember?.role !== 'OWNER') {
      return { success: false, error: 'Only the owner can transfer ownership' };
    }

    setIsLoading(true);
    try {
      await transferOwnershipInFirestore(activeRoom.id, newOwnerId);
      return { success: true };
    } catch (error: any) {
      console.error('Failed to transfer ownership:', error);
      return { success: false, error: error.message || 'Failed to transfer ownership' };
    } finally {
      setIsLoading(false);
    }
  };

  // ============ PERMISSION CHECK WRAPPERS ============

  const checkCanExecuteSettlement = () => canExecuteSettlement(user, currentRoomMember);
  const checkCanManageJoinRequests = () => canManageJoinRequests(user, currentRoomMember);
  const checkCanSendReminder = () => canSendReminder(user, currentRoomMember);

  // ============ TOAST ACTIONS ============

  const showToast = (message: string, type: ToastType = 'info', duration: number = 3000) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: Toast = { id, message, type, duration };
    setToasts(prev => [...prev, newToast]);

    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const signOut = async () => {
    await signOutFromAuth();
    setActiveRoom(null);
    setCurrentScreen('login');
    // Clear invite from URL if present
    if (window.location.search.includes('invite=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  return (
    <AppContext.Provider
      value={{
        user,
        isAuthLoading,
        currentScreen,
        setCurrentScreen,
        activeRoom,
        setActiveRoom,
        members,
        expenses,
        rooms,
        memberStats,
        settlements,
        optimizedSettlements,
        currentRoomMember,
        allRoomMembers,
        activeMembers,
        pendingJoinRequests,
        pendingLeaveRequests,
        settlementPeriods,
        reminders,
        isLoading,
        addExpense,
        addRoom,
        executeSettlement,
        approveJoinRequest,
        rejectJoinRequest,
        requestToJoinRoom,
        requestToLeaveRoom,
        approveLeaveRequest,
        rejectLeaveRequest,
        sendReminder,
        transferOwnership,
        confirmations,
        toasts,
        showToast,
        removeToast,
        canExecuteSettlement: checkCanExecuteSettlement,
        canManageJoinRequests: checkCanManageJoinRequests,
        canSendReminder: checkCanSendReminder,
        signOut,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};
