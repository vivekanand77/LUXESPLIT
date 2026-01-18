import React, { useState } from 'react';
import { useApp } from '../store';
import { Button } from '../components/Button';
import { Users, Loader2, CheckCircle, XCircle, ArrowLeft } from 'lucide-react';
import { findRoomByCode, createJoinRequestByCode } from '../services/firestore';
import { Room } from '../types';

export const JoinRoomByCodeScreen: React.FC = () => {
    const { setCurrentScreen, user } = useApp();
    const [roomCode, setRoomCode] = useState('');
    const [displayName, setDisplayName] = useState(user?.displayName || user?.email?.split('@')[0] || '');
    const [isSearching, setIsSearching] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [room, setRoom] = useState<Room | null>(null);
    const [error, setError] = useState('');
    const [requestSent, setRequestSent] = useState(false);

    const handleSearchRoom = async () => {
        if (!roomCode.trim()) {
            setError('Please enter a room code');
            return;
        }

        setIsSearching(true);
        setError('');
        setRoom(null);

        try {
            const result = await findRoomByCode(roomCode.trim());

            if (!result.valid) {
                setError(result.error || 'Room not found');
                setRoom(null);
            } else {
                setRoom(result.room!);
            }
        } catch (err: any) {
            setError(err.message || 'Failed to find room');
        } finally {
            setIsSearching(false);
        }
    };

    const handleSubmitRequest = async () => {
        if (!displayName.trim()) {
            setError('Please enter your name');
            return;
        }

        if (!room) {
            setError('Please search for a room first');
            return;
        }

        setIsSubmitting(true);
        setError('');

        try {
            await createJoinRequestByCode(room.roomCode, displayName.trim());
            setRequestSent(true);
        } catch (err: any) {
            setError(err.message || 'Failed to send join request');
            setIsSubmitting(false);
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !room) {
            handleSearchRoom();
        }
    };

    if (requestSent) {
        return (
            <div className="min-h-screen flex items-center justify-center p-6 bg-black">
                <div className="w-full max-w-md space-y-8 text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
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
                    <div className="p-6 glass rounded-3xl border border-white/5 animate-scale">
                        <p className="text-[10px] text-neutral-500 uppercase tracking-widest mb-3 font-bold">Room Details</p>
                        <p className="text-xl font-bold text-white tracking-tight">{room?.name}</p>
                        <p className="text-sm text-neutral-500 mt-1">{room?.memberCount} members</p>
                        <div className="mt-6 p-6 bg-white/5 rounded-2xl border border-white/5 shadow-inner">
                            <p className="text-[10px] text-neutral-600 uppercase tracking-[0.2em] mb-2 font-bold">Room Code</p>
                            <p className="text-3xl font-bold tracking-[0.3em] text-[#D4AF37] font-mono">{room?.roomCode}</p>
                        </div>
                    </div>
                    <Button variant="secondary" onClick={() => setCurrentScreen('login')}>
                        Back to Login
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-black">
            <div className="w-full max-w-md space-y-8">
                {/* Header */}
                <div className="text-center space-y-3">
                    <div className="w-24 h-24 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center mx-auto">
                        <Users size={44} className="text-[#D4AF37]" />
                    </div>
                    <div>
                        <p className="text-[10px] uppercase tracking-[0.3em] text-neutral-600 font-bold">Join Room</p>
                        <h1 className="text-3xl font-bold tracking-tight">Enter Room Code</h1>
                    </div>
                    <p className="text-neutral-500 text-sm">
                        Ask the room owner for the 6-character room code
                    </p>
                </div>

                {/* Room Code Input */}
                <div className="space-y-4">
                    <div>
                        <label className="text-sm text-neutral-400 block mb-2">Room Code</label>
                        <input
                            type="text"
                            placeholder="e.g., LUXE2K"
                            value={roomCode}
                            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                            onKeyPress={handleKeyPress}
                            className="w-full px-4 py-5 glass border border-white/10 rounded-2xl text-white text-center text-3xl font-bold tracking-[0.3em] uppercase placeholder:text-neutral-700 focus:outline-none focus:border-[#D4AF37]/50 transition-all shadow-inner"
                            maxLength={8}
                            autoFocus
                            disabled={!!room}
                        />
                    </div>

                    {!room && (
                        <Button onClick={handleSearchRoom} disabled={isSearching || !roomCode.trim()}>
                            {isSearching ? (
                                <>
                                    <Loader2 size={20} className="animate-spin" />
                                    <span>Searching...</span>
                                </>
                            ) : (
                                'Find Room'
                            )}
                        </Button>
                    )}
                </div>

                {/* Room Found */}
                {room && (
                    <div className="p-4 glass rounded-2xl border border-white/10 animate-scale">
                        <div className="flex items-center gap-2">
                            <CheckCircle size={20} className="text-green-500" />
                            <p className="text-sm text-green-400 font-medium">Room Found!</p>
                        </div>

                        <div className="mt-4">
                            <p className="text-xs text-neutral-500 uppercase tracking-widest mb-1">Room Name</p>
                            <p className="text-xl font-bold">{room.name}</p>
                        </div>

                        <div>
                            <p className="text-xs text-neutral-500 uppercase tracking-widest mb-1">Members</p>
                            <p className="text-sm text-neutral-400">{room.memberCount} members</p>
                        </div>

                        <div className="border-t border-white/5 pt-4 mt-4">
                            <label className="text-sm text-neutral-400 block mb-2">Your Display Name</label>
                            <input
                                type="text"
                                placeholder="How should others see you?"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                className="w-full px-4 py-3 bg-black/40 border border-white/10 rounded-xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D4AF37]/50 transition-colors"
                            />
                        </div>

                        <Button onClick={handleSubmitRequest} disabled={isSubmitting || !displayName.trim()}>
                            {isSubmitting ? (
                                <>
                                    <Loader2 size={20} className="animate-spin" />
                                    <span>Sending...</span>
                                </>
                            ) : (
                                'Request to Join'
                            )}
                        </Button>

                        <button
                            onClick={() => {
                                setRoom(null);
                                setRoomCode('');
                                setError('');
                            }}
                            className="w-full text-sm text-neutral-500 hover:text-white transition-colors"
                        >
                            Try a different code
                        </button>
                    </div>
                )}

                {/* Error */}
                {error && (
                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-2 animate-in fade-in">
                        <XCircle size={16} className="text-red-400 flex-shrink-0" />
                        <p className="text-red-400 text-xs">{error}</p>
                    </div>
                )}

                {/* Back Button */}
                <button
                    onClick={() => setCurrentScreen('login')}
                    className="w-full flex items-center justify-center gap-2 py-3 text-neutral-500 hover:text-white transition-colors"
                >
                    <ArrowLeft size={16} />
                    <span>Back to Login</span>
                </button>
            </div>
        </div>
    );
};
