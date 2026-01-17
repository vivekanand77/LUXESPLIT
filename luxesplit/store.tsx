
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Member, Room, Expense, MemberStats, Settlement, Screen } from './types';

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
  executeSettlement as executeSettlementInFirestore
} from './services/firestore';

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

  // Loading states
  isLoading: boolean;

  // Actions
  addMember: (name: string) => Promise<void>;
  addExpense: (expense: Omit<Expense, 'id'>) => Promise<void>;
  addRoom: (name: string) => Promise<void>;
  executeSettlement: () => Promise<void>;
  signInAsGuest: () => Promise<void>;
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

  // Actions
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

  const executeSettlement = async () => {
    if (!activeRoom) return;
    setIsLoading(true);
    try {
      await executeSettlementInFirestore(activeRoom.id);
    } catch (error) {
      console.error('Failed to execute settlement:', error);
    } finally {
      setIsLoading(false);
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
        isLoading,
        addMember,
        addExpense,
        addRoom,
        executeSettlement,
        signInAsGuest,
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
