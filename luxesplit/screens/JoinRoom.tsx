
import React, { useState, useEffect } from 'react';
import { useApp } from '../store';
import { Heading } from '../components/Typography';
import { Button } from '../components/Button';
import { UserPlus, Users, Loader2, CheckCircle, Clock, Shield, Mail } from 'lucide-react';
import { validateInvite, createJoinRequest } from '../services/firestore';
import { signInWithGoogle, signInWithEmail, createAccountWithEmail } from '../services/auth';
import { RoomInvite, Room } from '../types';

export const JoinRoomScreen: React.FC = () => {
    const { setCurrentScreen, user, isAuthLoading } = useApp();
    const [inviteId, setInviteId] = useState('');
    const [isValidating, setIsValidating] = useState(true);
    const [invite, setInvite] = useState<RoomInvite | null>(null);
    const [room, setRoom] = useState<Room | null>(null);
    const [error, setError] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [requestSent, setRequestSent] = useState(false);
    
    // Auth state for inline login
    const [isSigningIn, setIsSigningIn] = useState(false);
    const [showEmailForm, setShowEmailForm] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isNewAccount, setIsNewAccount] = useState(false);
    const [authError, setAuthError] = useState('');

    // Extract invite ID and optional roomId from URL on mount
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const invId = params.get('invite');
        const roomIdParam = params.get('room');

        if (!invId) {
            setError('No invite link provided');
            setIsValidating(false);
            return;
        }

        setInviteId(invId);
        
        // Store roomId hint for later validation
        if (roomIdParam) {
            sessionStorage.setItem('pendingRoomIdHint', roomIdParam);
        }
    }, []);
    
    // Validate invite only when user is authenticated
    useEffect(() => {
        if (isAuthLoading) return; // Still loading auth state
        if (!inviteId) return; // No invite ID yet
        if (invite) return; // Already validated
        if (error && error !== 'No invite link provided') return; // Already have an error
        
        // User must be signed in to validate invite (Firestore rules require auth)
        if (!user) {
            // Wait for user to sign in
            setIsValidating(false);
            return;
        }
        
        const roomIdHint = sessionStorage.getItem('pendingRoomIdHint') || undefined;
        validateInviteLink(inviteId, roomIdHint);
    }, [user, isAuthLoading, inviteId, invite, error]);

    // Pre-fill display name when user changes
    useEffect(() => {
        if (user?.displayName) {
            setDisplayName(user.displayName);
        } else if (user?.email) {
            setDisplayName(user.email.split('@')[0]);
        }
    }, [user]);

    const validateInviteLink = async (invId: string, roomIdHint?: string) => {
        setIsValidating(true);
        setError('');

        const result = await validateInvite(invId, roomIdHint);

        if (!result.valid) {
            setError(result.error || 'Invalid invite link');
            setIsValidating(false);
            return;
        }

        setInvite(result.invite!);
        setRoom(result.room!);
        setIsValidating(false);
    };

    const handleGoogleSignIn = async () => {
        setIsSigningIn(true);
        setAuthError('');
        try {
            await signInWithGoogle();
        } catch (err: any) {
            setAuthError(err.message || 'Failed to sign in with Google');
        } finally {
            setIsSigningIn(false);
        }
    };

    const handleEmailAuth = async () => {
        if (!email.trim() || !password.trim()) {
            setAuthError('Please enter email and password');
            return;
        }
        
        setIsSigningIn(true);
        setAuthError('');
        
        try {
            if (isNewAccount) {
                await createAccountWithEmail(email.trim(), password);
            } else {
                await signInWithEmail(email.trim(), password);
            }
        } catch (err: any) {
            if (err.code === 'auth/user-not-found') {
                setAuthError('No account found. Create a new account.');
            } else if (err.code === 'auth/wrong-password') {
                setAuthError('Incorrect password');
            } else if (err.code === 'auth/email-already-in-use') {
                setAuthError('Email already in use. Try signing in.');
            } else {
                setAuthError(err.message || 'Authentication failed');
            }
        } finally {
            setIsSigningIn(false);
        }
    };
    
    const handleEmailSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await handleEmailAuth();
    };

    const handleSubmitRequest = async () => {
        if (!displayName.trim()) {
            setError('Please enter your name');
            return;
        }

        setIsSubmitting(true);
        setError('');

        try {
            await createJoinRequest(inviteId, displayName.trim());
            setRequestSent(true);
        } catch (err: any) {
            setError(err.message || 'Failed to send join request');
            setIsSubmitting(false);
        }
    };

    // Loading state (validating invite or checking auth)
    if (isValidating || isAuthLoading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center p-6">
                <Loader2 size={40} className="text-[#D4AF37] animate-spin" />
                <p className="text-neutral-500 mt-4 text-sm">
                    {isAuthLoading ? 'Checking authentication...' : 'Validating invite...'}
                </p>
            </div>
        );
    }

    // Error state (invalid invite)
    if (error && !room) {
        return (
            <div className="min-h-screen flex items-center justify-center p-6">
                <div className="w-full max-w-md space-y-8 text-center">
                    <div className="w-20 h-20 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto">
                        <Clock size={36} className="text-red-500" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight mb-2">Invalid Invite</h1>
                        <p className="text-neutral-500 text-sm">{error}</p>
                    </div>
                    <Button onClick={() => setCurrentScreen('login')}>
                        Back to Login
                    </Button>
                </div>
            </div>
        );
    }

    // Need to sign in first to validate invite
    if (!user && !room && inviteId) {
        return (
            <div className="min-h-screen flex items-center justify-center p-6">
                <div className="w-full max-w-md space-y-8">
                    {/* Icon */}
                    <div className="flex justify-center">
                        <div className="w-24 h-24 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center">
                            <UserPlus size={44} className="text-[#D4AF37]" />
                        </div>
                    </div>

                    {/* Title */}
                    <div className="text-center space-y-3">
                        <div className="space-y-1">
                            <p className="text-[10px] uppercase tracking-[0.3em] text-neutral-600 font-bold">You're Invited</p>
                            <h1 className="text-3xl font-bold tracking-tight">Join LuxeSplit Room</h1>
                        </div>
                        <p className="text-neutral-500 text-sm">
                            Sign in to view and accept this invite
                        </p>
                    </div>

                    {/* Auth Options */}
                    <div className="space-y-4">
                        {authError && (
                            <div className="p-3 bg-red-500/10 rounded-lg border border-red-500/20 text-center">
                                <p className="text-sm text-red-400">{authError}</p>
                            </div>
                        )}
                        
                        {!showEmailForm ? (
                            <div className="space-y-3">
                                <button
                                    onClick={handleGoogleSignIn}
                                    disabled={isSigningIn}
                                    className="w-full py-4 bg-white text-black font-bold rounded-xl hover:bg-neutral-100 transition-colors disabled:opacity-50 flex items-center justify-center gap-3"
                                >
                                    {isSigningIn ? (
                                        <Loader2 size={20} className="animate-spin" />
                                    ) : (
                                        <>
                                            <svg className="w-5 h-5" viewBox="0 0 24 24">
                                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                                            </svg>
                                            Continue with Google
                                        </>
                                    )}
                                </button>
                                
                                <button
                                    onClick={() => setShowEmailForm(true)}
                                    className="w-full py-4 bg-[#141414] border border-white/10 text-white font-bold rounded-xl hover:bg-[#1a1a1a] transition-colors flex items-center justify-center gap-3"
                                >
                                    <Mail size={20} />
                                    Continue with Email
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleEmailSubmit} className="space-y-4">
                                <div className="space-y-3">
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="Email"
                                        className="w-full px-4 py-3 bg-[#141414] border border-white/10 rounded-xl focus:border-[#D4AF37] focus:outline-none transition-colors"
                                        required
                                    />
                                    <input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="Password"
                                        className="w-full px-4 py-3 bg-[#141414] border border-white/10 rounded-xl focus:border-[#D4AF37] focus:outline-none transition-colors"
                                        required
                                    />
                                </div>
                                
                                <button
                                    type="submit"
                                    disabled={isSigningIn}
                                    className="w-full py-4 bg-[#D4AF37] text-black font-bold rounded-xl hover:bg-[#E5C158] transition-colors disabled:opacity-50 flex items-center justify-center"
                                >
                                    {isSigningIn ? (
                                        <Loader2 size={20} className="animate-spin" />
                                    ) : (
                                        isNewAccount ? 'Create Account' : 'Sign In'
                                    )}
                                </button>
                                
                                <div className="flex justify-between text-sm">
                                    <button
                                        type="button"
                                        onClick={() => setIsNewAccount(!isNewAccount)}
                                        className="text-neutral-400 hover:text-white transition-colors"
                                    >
                                        {isNewAccount ? 'Have an account?' : 'Need an account?'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowEmailForm(false)}
                                        className="text-neutral-400 hover:text-white transition-colors"
                                    >
                                        Back
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                    
                    <Button variant="secondary" onClick={() => setCurrentScreen('login')}>
                        Back to Home
                    </Button>
                </div>
            </div>
        );
    }

    // Success state - request sent
    if (requestSent) {
        return (
            <div className="min-h-screen flex items-center justify-center p-6">
                <div className="w-full max-w-md space-y-8 text-center">
                    <div className="w-20 h-20 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center mx-auto">
                        <CheckCircle size={36} className="text-green-500" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight mb-2">Request Sent!</h1>
                        <p className="text-neutral-500 text-sm">
                            Your join request has been sent to the room owner.
                            You'll receive access once it's approved.
                        </p>
                    </div>
                    <div className="p-4 bg-[#141414] rounded-xl border border-white/5">
                        <p className="text-xs text-neutral-500 uppercase tracking-widest mb-2">Room Details</p>
                        <p className="text-lg font-bold">{room?.name}</p>
                        <p className="text-sm text-neutral-400 mt-1">{room?.memberCount} members</p>
                    </div>
                    <Button variant="secondary" onClick={() => setCurrentScreen('login')}>
                        Back to Login
                    </Button>
                </div>
            </div>
        );
    }

    // Main join form
    return (
        <div className="min-h-screen flex items-center justify-center p-6">
            <div className="w-full max-w-md space-y-8">
                {/* Icon */}
                <div className="flex justify-center">
                    <div className="w-24 h-24 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center">
                        <Users size={44} className="text-[#D4AF37]" />
                    </div>
                </div>

                {/* Title */}
                <div className="text-center space-y-3">
                    <div className="space-y-1">
                        <p className="text-[10px] uppercase tracking-[0.3em] text-neutral-600 font-bold">Join Room</p>
                        <h1 className="text-3xl font-bold tracking-tight">{room?.name}</h1>
                    </div>
                    <p className="text-neutral-500 text-sm">
                        You've been invited by {invite?.createdByName}
                    </p>
                </div>

                {/* Room Info Card */}
                <div className="bg-[#141414] rounded-2xl border border-white/5 p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <p className="text-[10px] uppercase tracking-widest text-neutral-600 mb-1">Members</p>
                            <div className="flex items-center gap-2">
                                <Users size={16} className="text-[#D4AF37]" />
                                <span className="text-lg font-bold">{room?.memberCount}</span>
                            </div>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase tracking-widest text-neutral-600 mb-1">Expires</p>
                            <div className="flex items-center gap-2">
                                <Clock size={16} className="text-[#D4AF37]" />
                                <span className="text-sm">{invite?.expiresAt && new Date(invite.expiresAt).toLocaleDateString()}</span>
                            </div>
                        </div>
                    </div>

                    {user && !user.isAnonymous && (
                        <div className="flex items-center gap-2 p-3 bg-green-500/10 rounded-lg border border-green-500/20">
                            <Shield size={16} className="text-green-500" />
                            <span className="text-xs text-green-400">Verified Account</span>
                        </div>
                    )}
                </div>

                {/* Authentication Section - Show if not logged in */}
                {!user ? (
                    <div className="space-y-4">
                        <div className="text-center">
                            <p className="text-sm text-neutral-400 mb-4">Sign in to request access</p>
                        </div>
                        
                        {!showEmailForm ? (
                            <div className="space-y-3">
                                <button
                                    onClick={handleGoogleSignIn}
                                    disabled={isSigningIn}
                                    className="w-full py-4 bg-white text-black font-bold rounded-xl hover:bg-neutral-100 transition-colors disabled:opacity-50 flex items-center justify-center gap-3"
                                >
                                    {isSigningIn ? (
                                        <Loader2 size={20} className="animate-spin" />
                                    ) : (
                                        <>
                                            <svg className="w-5 h-5" viewBox="0 0 24 24">
                                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                                            </svg>
                                            Continue with Google
                                        </>
                                    )}
                                </button>
                                
                                <button
                                    onClick={() => setShowEmailForm(true)}
                                    className="w-full py-4 bg-[#141414] border border-white/10 text-white font-bold rounded-xl hover:bg-[#1a1a1a] transition-colors flex items-center justify-center gap-3"
                                >
                                    <Mail size={20} />
                                    Continue with Email
                                </button>
                            </div>
                        ) : (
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
                                
                                {authError && (
                                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl">
                                        <p className="text-red-400 text-xs text-center">{authError}</p>
                                    </div>
                                )}
                                
                                <button
                                    onClick={handleEmailAuth}
                                    disabled={isSigningIn}
                                    className="w-full py-4 bg-[#D4AF37] text-black font-bold rounded-xl hover:bg-[#C4A030] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {isSigningIn ? <Loader2 size={20} className="animate-spin" /> : (isNewAccount ? 'Create Account' : 'Sign In')}
                                </button>
                                
                                <div className="flex justify-between text-xs">
                                    <button
                                        onClick={() => setIsNewAccount(!isNewAccount)}
                                        className="text-[#D4AF37]"
                                    >
                                        {isNewAccount ? 'Already have an account?' : 'Create new account'}
                                    </button>
                                    <button
                                        onClick={() => {
                                            setShowEmailForm(false);
                                            setAuthError('');
                                        }}
                                        className="text-neutral-500"
                                    >
                                        Back
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    /* Join Form - Show if logged in */
                    <div className="space-y-4">
                        <div>
                            <label className="text-sm text-neutral-400 block mb-2">Your Display Name</label>
                            <input
                                type="text"
                                placeholder="How should others see you?"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                className="w-full px-4 py-3 bg-[#141414] border border-white/10 rounded-xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D4AF37]/50 transition-colors"
                                autoFocus
                            />
                        </div>

                        {error && (
                            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl">
                                <p className="text-red-400 text-xs text-center">{error}</p>
                            </div>
                        )}

                        <button
                            onClick={handleSubmitRequest}
                            disabled={isSubmitting || !displayName.trim()}
                            className="w-full py-4 bg-[#D4AF37] text-black font-bold rounded-xl hover:bg-[#C4A030] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                        >
                            {isSubmitting ? (
                                <Loader2 size={20} className="animate-spin" />
                            ) : (
                                <>
                                    <UserPlus size={20} />
                                    <span>Request to Join</span>
                                </>
                            )}
                        </button>

                        <p className="text-center text-xs text-neutral-600">
                            Your request will be reviewed by the room owner
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};
