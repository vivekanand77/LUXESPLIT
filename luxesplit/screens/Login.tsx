
import React, { useState } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading } from '../components/Typography';
import { Button } from '../components/Button';
import { Plus, Loader2, ShieldCheck, UserPlus, Clock, CheckCircle, XCircle, Mail, Phone, ArrowLeft, LogOut } from 'lucide-react';
import { signInWithGoogle, signInWithEmail, createAccountWithEmail } from '../services/auth';

export const LoginScreen: React.FC = () => {
  const { rooms, setCurrentScreen, setActiveRoom, user, isAuthLoading, addRoom, isLoading, requestToJoinRoom, signOut } = useApp();
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [showJoinRoom, setShowJoinRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [isSigningInWithGoogle, setIsSigningInWithGoogle] = useState(false);
  const [joinRequestStatus, setJoinRequestStatus] = useState<'idle' | 'pending' | 'sent'>('idle');
  
  // Email login state
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [isNewAccount, setIsNewAccount] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [isEmailLoading, setIsEmailLoading] = useState(false);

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

  const handleJoinRoom = async () => {
    if (!joinRoomId.trim() || !user) return;
    setJoinRequestStatus('pending');
    try {
      await requestToJoinRoom(joinRoomId.trim(), user.displayName || user.email || 'User');
      setJoinRequestStatus('sent');
    } catch (error) {
      console.error('Failed to send join request:', error);
      setJoinRequestStatus('idle');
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

  const handleEmailSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      setEmailError('Please enter email and password');
      return;
    }
    
    setEmailError('');
    setIsEmailLoading(true);
    
    try {
      if (isNewAccount) {
        await createAccountWithEmail(email.trim(), password);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (error: any) {
      console.error('Email sign-in failed:', error);
      if (error.code === 'auth/user-not-found') {
        setEmailError('No account found. Create a new account.');
      } else if (error.code === 'auth/wrong-password') {
        setEmailError('Incorrect password');
      } else if (error.code === 'auth/email-already-in-use') {
        setEmailError('Email already in use. Try signing in.');
      } else if (error.code === 'auth/weak-password') {
        setEmailError('Password must be at least 6 characters');
      } else if (error.code === 'auth/invalid-email') {
        setEmailError('Invalid email address');
      } else {
        setEmailError(error.message || 'Sign in failed');
      }
    } finally {
      setIsEmailLoading(false);
    }
  };

  const resetEmailForm = () => {
    setShowEmailLogin(false);
    setEmail('');
    setPassword('');
    setEmailError('');
    setIsNewAccount(false);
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
    // Email login form
    if (showEmailLogin) {
      return (
        <div className="flex flex-col h-full justify-between max-w-md mx-auto">
          <div className="mt-20 flex flex-col items-center text-center">
            <button 
              onClick={resetEmailForm}
              className="absolute left-6 top-12 p-2 bg-white/5 rounded-full border border-white/10"
            >
              <ArrowLeft size={18} className="text-neutral-400" />
            </button>
            <span className="text-[10px] uppercase tracking-[0.4em] text-neutral-600 mb-4">Fintech Grade</span>
            <Heading className="text-4xl font-bold tracking-tighter mb-2">LUXESPLIT</Heading>
            <p className="text-neutral-500 max-w-[200px] text-sm leading-relaxed">
              {isNewAccount ? 'Create your account' : 'Sign in with email'}
            </p>
          </div>

          <div className="space-y-4 mb-12">
            <div className="space-y-3">
              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 bg-[#141414] border border-white/10 rounded-xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D4AF37]/50"
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 bg-[#141414] border border-white/10 rounded-xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D4AF37]/50"
              />
              
              {emailError && (
                <p className="text-red-500 text-xs text-center">{emailError}</p>
              )}
            </div>
            
            <Button onClick={handleEmailSignIn} disabled={isEmailLoading} className="gap-2">
              {isEmailLoading ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <>
                  <Mail size={18} />
                  <span>{isNewAccount ? 'Create Account' : 'Sign In'}</span>
                </>
              )}
            </Button>
            
            <button 
              onClick={() => setIsNewAccount(!isNewAccount)}
              className="w-full text-center text-sm text-neutral-500 hover:text-[#D4AF37] transition-colors"
            >
              {isNewAccount ? 'Already have an account? Sign in' : "Don't have an account? Create one"}
            </button>
          </div>
        </div>
      );
    }

    // Main login options
    return (
      <div className="flex flex-col h-full justify-between max-w-md mx-auto">
        <div className="mt-20 flex flex-col items-center text-center">
          <span className="text-[10px] uppercase tracking-[0.4em] text-neutral-600 mb-4">Fintech Grade</span>
          <Heading className="text-4xl font-bold tracking-tighter mb-2">LUXESPLIT</Heading>
          <p className="text-neutral-500 max-w-[200px] text-sm leading-relaxed">
            Premium disciplined expense management.
          </p>
        </div>

        <div className="space-y-3 mb-12">
          {/* Google Sign In */}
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
          
          {/* Email Sign In */}
          <Button variant="secondary" onClick={() => setShowEmailLogin(true)} className="gap-2">
            <Mail size={18} />
            <span>Continue with Email</span>
          </Button>
          
          <p className="text-center text-xs text-neutral-600 pt-4">
            Sign in to create or join expense rooms with your roommates.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full justify-between max-w-md mx-auto">
      <div className="mt-12 flex flex-col items-center text-center">
        <span className="text-[10px] uppercase tracking-[0.4em] text-neutral-600 mb-4">Fintech Grade</span>
        <Heading className="text-4xl font-bold tracking-tighter mb-2">LUXESPLIT</Heading>
        <p className="text-neutral-500 max-w-[200px] text-sm leading-relaxed">
          Welcome, {user.displayName || user.email}
        </p>
      </div>

      <div className="space-y-6 mb-12">
        {/* Your Rooms */}
        {rooms.length > 0 && (
          <div className="space-y-4">
            <SubHeading>Your Rooms</SubHeading>
            {rooms.map((room) => (
              <button
                key={room.id}
                onClick={() => handleSelectRoom(room)}
                className={`w-full p-5 rounded-2xl flex items-center justify-between transition-all bg-[#141414] border border-white/5 hover:border-[#D4AF37]/30 ${room.isActive ? 'border-[#D4AF37]/50 gold-glow' : ''}`}
              >
                <div className="text-left">
                  <p className="text-white font-semibold">{room.name}</p>
                  <p className="text-xs text-neutral-500 mt-1">{room.memberCount} members</p>
                </div>
                <div className={`w-2 h-2 rounded-full ${room.isActive ? 'bg-[#D4AF37]' : 'bg-neutral-800'}`}></div>
              </button>
            ))}
          </div>
        )}

        {/* Sign Out */}
        <button
          onClick={signOut}
          className="w-full flex items-center justify-center gap-2 py-3 text-neutral-500 hover:text-red-400 transition-colors text-sm"
        >
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>

        {/* If user already has a room, just show their room - no create/join options */}
        {rooms.length > 0 ? (
          <p className="text-center text-xs text-neutral-600 pt-2">
            Each account can only have one room. Select your room above.
          </p>
        ) : showCreateRoom ? (
          <div className="space-y-4 p-5 bg-[#141414] rounded-2xl border border-[#D4AF37]/30">
            <p className="text-xs text-neutral-500 uppercase tracking-widest">New Room</p>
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
        ) : showJoinRoom ? (
          <div className="space-y-4 p-5 bg-[#141414] rounded-2xl border border-[#D4AF37]/30">
            {joinRequestStatus === 'sent' ? (
              <div className="text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-green-500/10 flex items-center justify-center mx-auto">
                  <CheckCircle size={24} className="text-green-500" />
                </div>
                <p className="text-sm text-white">Request Sent!</p>
                <p className="text-xs text-neutral-500">
                  The room owner will review your request. You'll get access once approved.
                </p>
                <Button variant="secondary" onClick={() => { setShowJoinRoom(false); setJoinRequestStatus('idle'); setJoinRoomId(''); }}>
                  Done
                </Button>
              </div>
            ) : (
              <>
                <p className="text-xs text-neutral-500 uppercase tracking-widest">Join Existing Room</p>
                <input
                  type="text"
                  placeholder="Enter Room ID"
                  className="w-full bg-transparent border-none text-white text-lg font-medium focus:ring-0 placeholder:text-neutral-700 p-0 font-mono"
                  value={joinRoomId}
                  onChange={(e) => setJoinRoomId(e.target.value)}
                  autoFocus
                />
                <p className="text-[10px] text-neutral-600">
                  Ask the room owner for the Room ID
                </p>
                <div className="flex gap-3">
                  <Button onClick={handleJoinRoom} disabled={isLoading || !joinRoomId.trim() || joinRequestStatus === 'pending'}>
                    {joinRequestStatus === 'pending' ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      'Request to Join'
                    )}
                  </Button>
                  <Button variant="secondary" onClick={() => { setShowJoinRoom(false); setJoinRoomId(''); }}>
                    Cancel
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <Button className="gap-2" onClick={() => setShowCreateRoom(true)}>
              <Plus size={18} />
              <span>Create New Room</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
