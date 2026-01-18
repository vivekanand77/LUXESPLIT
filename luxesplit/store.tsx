
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Member, Room, Expense, MemberStats, Settlement, Screen, RoomMember, JoinRequest, SettlementPeriod, PaymentReminder } from './types';

// Selected member for profile view
let selectedMemberIdForProfile: string | null = null;
export const setSelectedMemberForProfile = (id: string | null) => { selectedMemberIdForProfile = id; };
export const getSelectedMemberForProfile = () => selectedMemberIdForProfile;

import { auth } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  subscribeToRooms,
  subscribeToMemberRooms,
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
  transferOwnership as transferOwnershipInFirestore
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

  // Join requests (for owner)
  pendingJoinRequests: JoinRequest[];

  // Settlement periods (history)
  settlementPeriods: SettlementPeriod[];

  // Reminders
  reminders: PaymentReminder[];

  // Loading states
  isLoading: boolean;

  // Actions

  addExpense: (expense: Omit<Expense, 'id'>) => Promise<{ success: boolean; error?: string }>;
  addRoom: (name: string) => Promise<void>;
  executeSettlement: () => Promise<{ success: boolean; error?: string }>;

  // Room management
  approveJoinRequest: (requestId: string) => Promise<void>;
  rejectJoinRequest: (requestId: string) => Promise<void>;
  requestToJoinRoom: (roomCode: string, userName: string) => Promise<void>;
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
  const [settlementPeriods, setSettlementPeriods] = useState<SettlementPeriod[]>([]);
  const [reminders, setReminders] = useState<PaymentReminder[]>([]);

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
      return;
    }

    const allRooms = new Map<string, Room>();

    // Subscribe to owned rooms
    const unsubscribeOwned = subscribeToRooms((ownedRooms) => {
      // Add/update owned rooms
      ownedRooms.forEach(room => allRooms.set(room.id, room));
      setRooms(Array.from(allRooms.values()));
    });

    // Subscribe to member rooms (where user is not owner)
    const unsubscribeMember = subscribeToMemberRooms(user.uid, (memberRooms) => {
      // Add/update member rooms
      memberRooms.forEach(room => allRooms.set(room.id, room));
      setRooms(Array.from(allRooms.values()));
    });

    return () => {
      unsubscribeOwned();
      unsubscribeMember();
    };
  }, [user]);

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
      return;
    }

    console.log('[DEBUG] Subscribing to join requests for room:', activeRoom.id);
    const unsubscribe = subscribeToPendingJoinRequests(activeRoom.id, (requests) => {
      console.log('[DEBUG] Join requests received:', requests);
      setPendingJoinRequests(requests);
    });

    return unsubscribe;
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

  // Calculate stats whenever members or expenses change
  useEffect(() => {
    if (members.length > 0) {
      const stats = calculateMemberStats(members, expenses);
      setMemberStats(stats);
      setSettlements(calculateSettlements(stats));
      setOptimizedSettlements(calculateOptimizedSettlements(stats));
    } else {
      setMemberStats([]);
      setSettlements([]);
      setOptimizedSettlements([]);
    }
  }, [members, expenses]);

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
    setIsLoading(true);
    try {
      await addExpenseToFirestore(expense);
      return { success: true };
    } catch (error: any) {
      console.error('Failed to add expense:', error);
      return { success: false, error: error.message || 'Failed to add expense' };
    } finally {
      setIsLoading(false);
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
   * Approve a pending join request.
   */
  const approveJoinRequest = async (requestId: string) => {
    if (!activeRoom) return;

    setIsLoading(true);
    try {
      await approveJoinRequestInFirestore(activeRoom.id, requestId);
    } catch (error) {
      console.error('Failed to approve join request:', error);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Reject a pending join request.
   */
  const rejectJoinRequest = async (requestId: string) => {
    if (!activeRoom) return;

    setIsLoading(true);
    try {
      await rejectJoinRequestInFirestore(activeRoom.id, requestId);
    } catch (error) {
      console.error('Failed to reject join request:', error);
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
        pendingJoinRequests,
        settlementPeriods,
        reminders,
        isLoading,
        addExpense,
        addRoom,
        executeSettlement,
        approveJoinRequest,
        rejectJoinRequest,
        requestToJoinRoom,
        sendReminder,
        transferOwnership,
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
