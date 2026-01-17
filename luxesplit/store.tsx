
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Member, Room, Expense, MemberStats, Settlement, Screen, RoomMember, JoinRequest, SettlementPeriod, PaymentReminder } from './types';

// Selected member for profile view
let selectedMemberIdForProfile: string | null = null;
export const setSelectedMemberForProfile = (id: string | null) => { selectedMemberIdForProfile = id; };
export const getSelectedMemberForProfile = () => selectedMemberIdForProfile;

import { auth } from './firebase';
import { signInAnonymously, onAuthStateChanged, User } from 'firebase/auth';
import {
  subscribeToRooms,
  subscribeToMembers,
  subscribeToExpenses,
  createRoom as createRoomInFirestore,
  addMember as addMemberToFirestore,
  addExpense as addExpenseToFirestore,
  calculateMemberStats,
  calculateSettlements,
  executeSettlement as executeSettlementInFirestore,
  // New imports for enhanced features
  subscribeToRoomMember,
  subscribeToPendingJoinRequests,
  subscribeToSettlementPeriods,
  subscribeToReminders,
  approveJoinRequest as approveJoinRequestInFirestore,
  rejectJoinRequest as rejectJoinRequestInFirestore,
  createJoinRequest as createJoinRequestInFirestore,
  sendPaymentReminder as sendPaymentReminderInFirestore,
  updateMemberVerificationStatus
} from './services/firestore';
import { 
  upgradeToGoogle, 
  upgradeToEmail, 
  signInWithGoogle,
  getUserDisplayName 
} from './services/auth';
import { 
  isAnonymousUser, 
  canExecuteSettlement, 
  canManageJoinRequests,
  canSendReminder 
} from './services/permissions';

interface AppState {
  // Auth
  user: User | null;
  isAuthLoading: boolean;
  isAnonymous: boolean;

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
  
  // Role-based access
  currentRoomMember: RoomMember | null;
  
  // Join requests (for owner)
  pendingJoinRequests: JoinRequest[];
  
  // Settlement periods (history)
  settlementPeriods: SettlementPeriod[];
  
  // Reminders
  reminders: PaymentReminder[];

  // Loading states
  isLoading: boolean;

  // Actions
  addMember: (name: string) => Promise<void>;
  addExpense: (expense: Omit<Expense, 'id'>) => Promise<void>;
  addRoom: (name: string) => Promise<void>;
  executeSettlement: () => Promise<{ success: boolean; error?: string }>;
  signInAsGuest: () => Promise<void>;
  
  // New actions
  upgradeAccount: (method: 'google' | 'email', email?: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  approveJoinRequest: (requestId: string) => Promise<void>;
  rejectJoinRequest: (requestId: string) => Promise<void>;
  requestToJoinRoom: (roomId: string, userName: string) => Promise<void>;
  sendReminder: (toUserId: string, toUserName: string, obligationIds: string[], totalAmount: number, message?: string) => Promise<{ success: boolean; error?: string }>;
  
  // Permission checks
  canExecuteSettlement: () => { allowed: boolean; reason?: string };
  canManageJoinRequests: () => { allowed: boolean; reason?: string };
  canSendReminder: () => { allowed: boolean; reason?: string };
}

const AppContext = createContext<AppState | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // Navigation
  const [currentScreen, setCurrentScreen] = useState<Screen>('login');
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);

  // Data
  const [members, setMembers] = useState<Member[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Computed values
  const [memberStats, setMemberStats] = useState<MemberStats[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  
  // Role-based state
  const [currentRoomMember, setCurrentRoomMember] = useState<RoomMember | null>(null);
  const [pendingJoinRequests, setPendingJoinRequests] = useState<JoinRequest[]>([]);
  const [settlementPeriods, setSettlementPeriods] = useState<SettlementPeriod[]>([]);
  const [reminders, setReminders] = useState<PaymentReminder[]>([]);

  // Derived state
  const isAnonymous = isAnonymousUser(user);

  // Listen to auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setIsAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  // Subscribe to rooms when authenticated
  useEffect(() => {
    if (!user) {
      setRooms([]);
      return;
    }

    const unsubscribe = subscribeToRooms((rooms) => {
      setRooms(rooms);
    });

    return unsubscribe;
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

    const unsubscribe = subscribeToRoomMember(activeRoom.id, user.uid, (member) => {
      setCurrentRoomMember(member);
    });

    return unsubscribe;
  }, [activeRoom?.id, user?.uid]);
  
  // Subscribe to pending join requests (for owners)
  useEffect(() => {
    if (!activeRoom || !user || currentRoomMember?.role !== 'OWNER') {
      setPendingJoinRequests([]);
      return;
    }

    const unsubscribe = subscribeToPendingJoinRequests(activeRoom.id, (requests) => {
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
    } else {
      setMemberStats([]);
      setSettlements([]);
    }
  }, [members, expenses]);

  // ============ ACTIONS ============
  
  const signInAsGuest = async () => {
    setIsLoading(true);
    try {
      await signInAnonymously(auth);
    } catch (error) {
      console.error('Failed to sign in as guest:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  /**
   * Upgrade anonymous account to verified (Google or Email).
   * Preserves Firebase UID so all data remains intact.
   */
  const upgradeAccount = async (
    method: 'google' | 'email',
    email?: string,
    password?: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user) {
      return { success: false, error: 'No user logged in' };
    }
    
    if (!user.isAnonymous) {
      return { success: false, error: 'Account is already verified' };
    }
    
    setIsLoading(true);
    try {
      if (method === 'google') {
        await upgradeToGoogle(user);
      } else if (method === 'email' && email && password) {
        await upgradeToEmail(user, email, password);
      } else {
        return { success: false, error: 'Invalid upgrade method or missing credentials' };
      }
      
      // Update verification status in all rooms user is a member of
      if (activeRoom) {
        await updateMemberVerificationStatus(activeRoom.id, user.uid, true);
      }
      
      return { success: true };
    } catch (error: any) {
      console.error('Failed to upgrade account:', error);
      return { success: false, error: error.message || 'Failed to upgrade account' };
    } finally {
      setIsLoading(false);
    }
  };

  const addMember = async (name: string) => {
    if (!activeRoom) return;
    setIsLoading(true);
    try {
      await addMemberToFirestore(activeRoom.id, name);
    } catch (error) {
      console.error('Failed to add member:', error);
    } finally {
      setIsLoading(false);
    }
  };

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

  const addExpense = async (expense: Omit<Expense, 'id'>) => {
    setIsLoading(true);
    try {
      await addExpenseToFirestore(expense);
    } catch (error) {
      console.error('Failed to add expense:', error);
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
   * Request to join a room.
   */
  const requestToJoinRoom = async (roomId: string, userName: string) => {
    setIsLoading(true);
    try {
      await createJoinRequestInFirestore(roomId, userName);
    } catch (error) {
      console.error('Failed to create join request:', error);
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
  
  // ============ PERMISSION CHECK WRAPPERS ============
  
  const checkCanExecuteSettlement = () => canExecuteSettlement(user, currentRoomMember);
  const checkCanManageJoinRequests = () => canManageJoinRequests(user, currentRoomMember);
  const checkCanSendReminder = () => canSendReminder(user, currentRoomMember);

  return (
    <AppContext.Provider
      value={{
        user,
        isAuthLoading,
        isAnonymous,
        currentScreen,
        setCurrentScreen,
        activeRoom,
        setActiveRoom,
        members,
        expenses,
        rooms,
        memberStats,
        settlements,
        currentRoomMember,
        pendingJoinRequests,
        settlementPeriods,
        reminders,
        isLoading,
        addMember,
        addExpense,
        addRoom,
        executeSettlement,
        signInAsGuest,
        upgradeAccount,
        approveJoinRequest,
        rejectJoinRequest,
        requestToJoinRoom,
        sendReminder,
        canExecuteSettlement: checkCanExecuteSettlement,
        canManageJoinRequests: checkCanManageJoinRequests,
        canSendReminder: checkCanSendReminder,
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
