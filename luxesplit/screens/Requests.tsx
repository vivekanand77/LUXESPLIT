import React, { useState } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading, CurrencyText } from '../components/Typography';
import { UserPlus, Loader2, Shield, Clock, UserCheck, UserX, ArrowLeft, DoorOpen, Bell, AlertTriangle } from 'lucide-react';

export const RequestsScreen: React.FC = () => {
    const {
        pendingJoinRequests,
        pendingLeaveRequests,
        reminders,
        approveJoinRequest,
        rejectJoinRequest,
        approveLeaveRequest,
        rejectLeaveRequest,
        setCurrentScreen,
        showToast
    } = useApp();
    // Track which request AND which action is processing (for join requests)
    const [processingJoinAction, setProcessingJoinAction] = useState<{ requestId: string; action: 'approve' | 'reject' } | null>(null);
    // Track which leave request is processing
    const [processingLeaveAction, setProcessingLeaveAction] = useState<{ requestId: string; action: 'approve' | 'reject' } | null>(null);

    const handleApprove = async (requestId: string) => {
        setProcessingJoinAction({ requestId, action: 'approve' });
        try {
            await approveJoinRequest(requestId);
            showToast('Member approved successfully', 'success');
        } catch (error: any) {
            console.error('Approve failed:', error);
            showToast(error.message || 'Failed to approve request', 'error');
        } finally {
            setProcessingJoinAction(null);
        }
    };

    const handleReject = async (requestId: string) => {
        setProcessingJoinAction({ requestId, action: 'reject' });
        try {
            await rejectJoinRequest(requestId);
            showToast('Join request rejected', 'warning');
        } catch (error: any) {
            console.error('Reject failed:', error);
            showToast(error.message || 'Failed to reject request', 'error');
        } finally {
            setProcessingJoinAction(null);
        }
    };

    const handleApproveLeave = async (requestId: string) => {
        setProcessingLeaveAction({ requestId, action: 'approve' });
        try {
            await approveLeaveRequest(requestId);
            showToast('Member removed from room', 'success');
        } catch (error: any) {
            console.error('Approve leave failed:', error);
            showToast(error.message || 'Failed to approve leave request', 'error');
        } finally {
            setProcessingLeaveAction(null);
        }
    };

    const handleRejectLeave = async (requestId: string) => {
        setProcessingLeaveAction({ requestId, action: 'reject' });
        try {
            await rejectLeaveRequest(requestId);
            showToast('Leave request rejected', 'info');
        } catch (error: any) {
            console.error('Reject leave failed:', error);
            showToast(error.message || 'Failed to reject leave request', 'error');
        } finally {
            setProcessingLeaveAction(null);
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
                    <div className="p-12 glass rounded-3xl border border-white/10 text-center animate-scale">
                        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white/5 flex items-center justify-center border border-white/10 animate-pulse">
                            <UserCheck size={32} className="text-neutral-700" />
                        </div>
                        <SubHeading className="mb-2 text-white">Queue Clear</SubHeading>
                        <p className="text-neutral-600 text-xs max-w-[200px] mx-auto leading-relaxed">
                            No pending join requests. Share your room code to invite members.
                        </p>
                    </div>
                ) : (
                    pendingJoinRequests.map((request) => (
                        <div
                            key={request.id}
                            className="p-6 glass rounded-2xl border border-[#D4AF37]/20 space-y-4 animate-scale"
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
                                    disabled={processingJoinAction?.requestId === request.id}
                                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-green-500/20 text-green-400 rounded-xl hover:bg-green-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-green-500/20 hover:border-green-500/40"
                                >
                                    {processingJoinAction?.requestId === request.id && processingJoinAction?.action === 'approve' ? (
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
                                    disabled={processingJoinAction?.requestId === request.id}
                                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-red-500/20 text-red-400 rounded-xl hover:bg-red-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-red-500/20 hover:border-red-500/40"
                                >
                                    {processingJoinAction?.requestId === request.id && processingJoinAction?.action === 'reject' ? (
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

            {/* Leave Requests Section */}
            {pendingLeaveRequests.length > 0 && (
                <section className="space-y-4">
                    <SubHeading>Leave Requests</SubHeading>
                    <p className="text-xs text-neutral-500">
                        {pendingLeaveRequests.length} {pendingLeaveRequests.length === 1 ? 'member' : 'members'} want to leave
                    </p>

                    {pendingLeaveRequests.map((request) => (
                        <div
                            key={request.id}
                            className="p-5 glass rounded-2xl border border-red-500/20 space-y-4 animate-scale"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                                    <DoorOpen size={20} className="text-red-500" />
                                </div>
                                <div>
                                    <p className="text-white font-medium">{request.userName}</p>
                                    <div className="flex items-center gap-2 mt-1">
                                        <Clock size={12} className="text-neutral-600" />
                                        <span className="text-xs text-neutral-500">
                                            {request.requestedAt && new Date(request.requestedAt).toLocaleDateString('en-US', {
                                                month: 'short',
                                                day: 'numeric'
                                            })}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {request.reason && (
                                <div className="p-3 bg-black/40 rounded-lg border border-white/5">
                                    <p className="text-[10px] text-neutral-600 uppercase tracking-widest mb-1">Reason</p>
                                    <p className="text-xs text-neutral-400">{request.reason}</p>
                                </div>
                            )}

                            <div className="flex gap-3">
                                <button
                                    onClick={() => handleApproveLeave(request.id)}
                                    disabled={processingLeaveAction?.requestId === request.id}
                                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-500/20 text-red-400 rounded-xl hover:bg-red-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-red-500/20"
                                >
                                    {processingLeaveAction?.requestId === request.id && processingLeaveAction?.action === 'approve' ? (
                                        <Loader2 size={16} className="animate-spin" />
                                    ) : (
                                        <>
                                            <UserCheck size={16} />
                                            <span className="text-sm font-medium">Remove Member</span>
                                        </>
                                    )}
                                </button>
                                <button
                                    onClick={() => handleRejectLeave(request.id)}
                                    disabled={processingLeaveAction?.requestId === request.id}
                                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-neutral-800 text-neutral-400 rounded-xl hover:bg-neutral-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-neutral-700"
                                >
                                    {processingLeaveAction?.requestId === request.id && processingLeaveAction?.action === 'reject' ? (
                                        <Loader2 size={16} className="animate-spin" />
                                    ) : (
                                        <>
                                            <UserX size={16} />
                                            <span className="text-sm font-medium">Keep</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    ))}
                </section>
            )}

            {/* Payment Reminders Section */}
            {reminders.length > 0 && (
                <section className="space-y-4">
                    <SubHeading>Payment Reminders</SubHeading>
                    <p className="text-xs text-neutral-500">
                        {reminders.length} {reminders.length === 1 ? 'reminder' : 'reminders'} for pending payments
                    </p>

                    {reminders.map((reminder) => (
                        <div
                            key={reminder.id}
                            className="p-5 glass rounded-2xl border border-[#D4AF37]/20 space-y-4 animate-scale"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center">
                                    <Bell size={20} className="text-[#D4AF37]" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-white font-medium">{reminder.fromUserName}</p>
                                    <p className="text-xs text-neutral-500 mt-0.5">sent you a payment reminder</p>
                                </div>
                            </div>

                            <div className="p-4 bg-[#D4AF37]/5 rounded-lg border border-[#D4AF37]/10">
                                <div className="flex items-center gap-2 mb-2">
                                    <AlertTriangle size={14} className="text-[#D4AF37]" />
                                    <p className="text-xs text-[#D4AF37] uppercase tracking-widest font-bold">Amount Due</p>
                                </div>
                                <CurrencyText value={reminder.totalAmount} className="text-2xl font-bold text-white" />
                                <p className="text-xs text-neutral-400 mt-2">
                                    Please pay this amount to <span className="text-white font-medium">{reminder.fromUserName}</span> as soon as possible.
                                </p>
                            </div>

                            {reminder.message && (
                                <div className="p-3 bg-black/40 rounded-lg border border-white/5">
                                    <p className="text-[10px] text-neutral-600 uppercase tracking-widest mb-1">Message</p>
                                    <p className="text-xs text-neutral-400">{reminder.message}</p>
                                </div>
                            )}

                            <div className="flex items-center gap-2 text-xs text-neutral-600">
                                <Clock size={12} />
                                <span>
                                    {reminder.sentAt && new Date(reminder.sentAt).toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit'
                                    })}
                                </span>
                            </div>
                        </div>
                    ))}
                </section>
            )}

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
