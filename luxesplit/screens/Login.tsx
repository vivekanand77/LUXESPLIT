
import React, { useState } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading } from '../components/Typography';
import { Button } from '../components/Button';
import { Plus, Loader2, ShieldCheck, User } from 'lucide-react';
import { signInWithGoogle } from '../services/auth';

export const LoginScreen: React.FC = () => {
  const { rooms, setCurrentScreen, setActiveRoom, user, isAuthLoading, signInAsGuest, addRoom, isLoading } = useApp();
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [isSigningInWithGoogle, setIsSigningInWithGoogle] = useState(false);

  const handleSelectRoom = (room: any) => {
    setActiveRoom(room);
    setCurrentScreen('dashboard');
  };

  const handleCreateRoom = async () => {
    if (!newRoomName.trim()) return;
    await addRoom(newRoomName.trim());
    setNewRoomName('');
    setShowCreateRoom(false);
    setCurrentScreen('dashboard');
  };

  const handleGuestAccess = async () => {
    if (!user) {
      await signInAsGuest();
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningInWithGoogle(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error('Google sign-in failed:', error);
    } finally {
      setIsSigningInWithGoogle(false);
    }
  };

  // Show loading while checking auth
  if (isAuthLoading) {
    return (
      <div className="flex flex-col h-full justify-center items-center">
        <Loader2 size={32} className="text-[#D4AF37] animate-spin" />
        <p className="text-neutral-500 mt-4 text-sm">Initializing...</p>
      </div>
    );
  }

  // If not logged in, show login options
  if (!user) {
    return (
      <div className="flex flex-col h-full justify-between max-w-md mx-auto">
        <div className="mt-20 flex flex-col items-center text-center">
          <span className="text-[10px] uppercase tracking-[0.4em] text-neutral-600 mb-4">Fintech Grade</span>
          <Heading className="text-4xl font-bold tracking-tighter mb-2">LUXESPLIT</Heading>
          <p className="text-neutral-500 max-w-[200px] text-sm leading-relaxed">
            Premium disciplined expense management.
          </p>
        </div>

        <div className="space-y-4 mb-12">
          {/* Google Sign In - Primary */}
          <Button onClick={handleGoogleSignIn} disabled={isLoading || isSigningInWithGoogle} className="gap-2">
            {isSigningInWithGoogle ? (
              <Loader2 size={20} className="animate-spin" />
            ) : (
              <>
                <ShieldCheck size={18} />
                <span>Continue with Google</span>
              </>
            )}
          </Button>
          
          {/* Guest Access - Secondary */}
          <Button variant="secondary" onClick={handleGuestAccess} disabled={isLoading} className="gap-2">
            {isLoading ? (
              <Loader2 size={20} className="animate-spin" />
            ) : (
              <>
                <User size={18} />
                <span>Enter as Guest</span>
              </>
            )}
          </Button>
          
          <div className="space-y-2 pt-4">
            <p className="text-center text-xs text-neutral-600">
              <span className="text-[#D4AF37]">Google sign-in</span> unlocks full features including settlements.
            </p>
            <p className="text-center text-xs text-neutral-600">
              Guests can add expenses but have limited room management.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full justify-between max-w-md mx-auto">
      <div className="mt-20 flex flex-col items-center text-center">
        <span className="text-[10px] uppercase tracking-[0.4em] text-neutral-600 mb-4">Fintech Grade</span>
        <Heading className="text-4xl font-bold tracking-tighter mb-2">LUXESPLIT</Heading>
        <p className="text-neutral-500 max-w-[200px] text-sm leading-relaxed">
          Premium disciplined expense management.
        </p>
      </div>

      <div className="space-y-6 mb-12">
        {rooms.length > 0 && (
          <div className="space-y-4">
            <SubHeading>Select Space</SubHeading>
            {rooms.map((room) => (
              <button
                key={room.id}
                onClick={() => handleSelectRoom(room)}
                className={`w-full p-5 rounded-2xl flex items-center justify-between transition-all bg-[#141414] border border-white/5 hover:border-[#D4AF37]/30 ${room.isActive ? 'border-[#D4AF37]/50 gold-glow' : ''}`}
              >
                <div className="text-left">
                  <p className="text-white font-semibold">{room.name}</p>
                  <p className="text-xs text-neutral-500 mt-1">{room.memberCount} active members</p>
                </div>
                <div className={`w-2 h-2 rounded-full ${room.isActive ? 'bg-[#D4AF37]' : 'bg-neutral-800'}`}></div>
              </button>
            ))}
          </div>
        )}

        {showCreateRoom ? (
          <div className="space-y-4 p-5 bg-[#141414] rounded-2xl border border-[#D4AF37]/30">
            <input
              type="text"
              placeholder="Room name (e.g., Skyline Penthouse)"
              className="w-full bg-transparent border-none text-white text-lg font-medium focus:ring-0 placeholder:text-neutral-700 p-0"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              autoFocus
            />
            <div className="flex gap-3">
              <Button onClick={handleCreateRoom} disabled={isLoading || !newRoomName.trim()}>
                {isLoading ? <Loader2 size={16} className="animate-spin" /> : 'Create'}
              </Button>
              <Button variant="secondary" onClick={() => setShowCreateRoom(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="secondary" className="gap-2" onClick={() => setShowCreateRoom(true)}>
            <Plus size={18} />
            <span>Create New Room</span>
          </Button>
        )}
      </div>
    </div>
  );
};
