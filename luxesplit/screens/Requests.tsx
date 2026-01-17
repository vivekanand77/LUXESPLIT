import React, { useState } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading } from '../components/Typography';
import { UserPlus, Loader2, Shield, Clock, UserCheck, UserX, ArrowLeft } from 'lucide-react';

export const RequestsScreen: React.FC = () => {
    const {
        pendingJoinRequests,
        approveJoinRequest,
        rejectJoinRequest,
        setCurrentScreen
    } = useApp();
    const [processingRequest, setProcessingRequest] = useState<string | null>(null);

    const handleApprove = async (requestId: string) => {
        setProcessingRequest(requestId);
        try {
            await approveJoinRequest(requestId);
        } finally {
            setProcessingRequest(null);
        }
    };

    const handleReject = async (requestId: string) => {
        setProcessingRequest(requestId);
        try {
            await rejectJoinRequest(requestId);
        } finally {
            setProcessingRequest(null);
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
            {/* Header */}
            <div className="flex flex-col items-center text-center space-y-3 pt-4">
                <div className="w-16 h-16 rounded-full bg-orange-500/10 flex items-center justify-center border border-orange-500/20">
                    <UserPlus size={32} className="text-orange-500" />
                </div>
                <div>
                    <Heading>Pending Requests</Heading>
                    <p className="text-neutral-500 text-sm mt-1">
                        {pendingJoinRequests.length} {pendingJoinRequests.length === 1 ? 'person' : 'people'} waiting for approval
                    </p>
                </div>
            </div>

            {/* Requests List */}
            <section className="space-y-4">
                {pendingJoinRequests.length === 0 ? (
                    <div className="p-8 bg-[#141414] rounded-2xl border border-white/5 text-center">
                        <p className="text-neutral-500">No pending requests at the moment</p>
                        <p className="text-xs text-neutral-600 mt-2">
                            Share an invite link to let people request to join
                        </p>
                    </div>
                ) : (
                    pendingJoinRequests.map((request) => (
                        <div
                            key={request.id}
                            className="p-6 bg-[#141414] rounded-2xl border border-orange-500/20 space-y-4"
                        >
                            {/* Request Info */}
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-full bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
                                        <span className="text-lg font-semibold text-orange-500">
                                            {request.userName.substring(0, 1).toUpperCase()}
                                        </span>
                                    </div>
                                    <div>
                                        <p className="text-lg font-semibold text-white">{request.userName}</p>
                                        <div className="flex items-center gap-2 mt-1.5">
                                            {request.isVerified ? (
                                                <div className="flex items-center gap-1.5 px-2 py-1 bg-green-500/10 rounded-md border border-green-500/20">
                                                    <Shield size={12} className="text-green-500" />
                                                    <span className="text-xs text-green-400 font-medium uppercase tracking-wide">Verified</span>
                                                </div>
                                            ) : (
                                                <div className="px-2 py-1 bg-neutral-800 rounded-md border border-neutral-700">
                                                    <span className="text-xs text-neutral-500 font-medium uppercase tracking-wide">Anonymous</span>
                                                </div>
                                            )}
                                            <span className="text-neutral-700">•</span>
                                            <div className="flex items-center gap-1">
                                                <Clock size={12} className="text-neutral-600" />
                                                <span className="text-xs text-neutral-500">
                                                    {request.requestedAt && new Date(request.requestedAt).toLocaleDateString('en-US', {
                                                        month: 'short',
                                                        day: 'numeric',
                                                        hour: '2-digit',
                                                        minute: '2-digit'
                                                    })}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Email/ID (if available) */}
                            {request.userId && (
                                <div className="p-3 bg-black/40 rounded-lg border border-white/5">
                                    <p className="text-[10px] text-neutral-600 uppercase tracking-widest mb-1">User ID</p>
                                    <p className="text-xs text-neutral-400 font-mono">{request.userId}</p>
                                </div>
                            )}

                            {/* Action Buttons */}
                            <div className="flex gap-3 pt-2">
                                <button
                                    onClick={() => handleApprove(request.id)}
                                    disabled={processingRequest === request.id}
                                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-green-500/20 text-green-400 rounded-xl hover:bg-green-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-green-500/20 hover:border-green-500/40"
                                >
                                    {processingRequest === request.id ? (
                                        <Loader2 size={18} className="animate-spin" />
                                    ) : (
                                        <>
                                            <UserCheck size={18} />
                                            <span className="font-semibold">Approve</span>
                                        </>
                                    )}
                                </button>
                                <button
                                    onClick={() => handleReject(request.id)}
                                    disabled={processingRequest === request.id}
                                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-red-500/20 text-red-400 rounded-xl hover:bg-red-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-red-500/20 hover:border-red-500/40"
                                >
                                    {processingRequest === request.id ? (
                                        <Loader2 size={18} className="animate-spin" />
                                    ) : (
                                        <>
                                            <UserX size={18} />
                                            <span className="font-semibold">Reject</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {/* Info Note */}
                            <div className="pt-2 border-t border-white/5">
                                <p className="text-xs text-neutral-600 text-center">
                                    {request.isVerified
                                        ? 'This user will be added as a verified member'
                                        : 'This user will be added as an anonymous member'}
                                </p>
                            </div>
                        </div>
                    ))
                )}
            </section>

            {/* Back Button */}
            <button
                onClick={() => setCurrentScreen('members')}
                className="w-full flex items-center justify-center gap-2 py-3 text-neutral-500 hover:text-white transition-colors"
            >
                <ArrowLeft size={16} />
                <span>Back to Members</span>
            </button>
        </div>
    );
};
