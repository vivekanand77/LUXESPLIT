
import React, { useState } from 'react';
import { useApp } from '../store';
import { SubHeading, CurrencyText } from '../components/Typography';
import { Link, Copy, CheckCircle, Loader2, Shield, Clock, UserCheck, UserX, RefreshCw, Crown } from 'lucide-react';
import { Button } from '../components/Button';
import { migrateLegacyRoomCode } from '../services/firestore';

export const MembersScreen: React.FC = () => {
  const {
    members,
    memberStats,
    activeRoom,
    currentRoomMember,
    allRoomMembers,
    pendingJoinRequests,
    approveJoinRequest,
    rejectJoinRequest,
    isLoading,
    setActiveRoom,
    showToast
  } = useApp();
  const [showRoomCode, setShowRoomCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [processingRequest, setProcessingRequest] = useState<{ id: string; action: 'approve' | 'reject' } | null>(null);
  const [isMigrating, setIsMigrating] = useState(false);
  const [migratedCode, setMigratedCode] = useState<string | null>(null);

  const isOwner = currentRoomMember?.role === 'OWNER';

  // Get the actual room code (migrated code takes priority)
  const actualRoomCode = migratedCode || activeRoom?.roomCode;
  const isLegacyCode = !migratedCode && (!activeRoom?.roomCode || activeRoom.roomCode === 'LEGACY');

  const getBalance = (memberId: string) => {
    return memberStats.find(s => s.memberId === memberId)?.balance || 0;
  };

  const handleShowRoomCode = async () => {
    setShowRoomCode(true);

    // Auto-migrate if this is a legacy room
    if (activeRoom && isLegacyCode && isOwner) {
      setIsMigrating(true);
      try {
        const newCode = await migrateLegacyRoomCode(activeRoom.id);
        setMigratedCode(newCode);
        // Update the active room with the new code
        if (activeRoom) {
          setActiveRoom({ ...activeRoom, roomCode: newCode });
        }
      } catch (error: any) {
        console.error('Failed to migrate room code:', error);
        showToast(error.message || 'Failed to generate room code', 'error');
      } finally {
        setIsMigrating(false);
      }
    }
  };

  const handleCopyRoomCode = () => {
    const codeToCopy = actualRoomCode;
    if (codeToCopy && codeToCopy !== 'LEGACY') {
      navigator.clipboard.writeText(codeToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center justify-between">
        <SubHeading>Resident Members</SubHeading>
        {isOwner && (
          <button
            className="p-2 bg-white/5 rounded-lg border border-white/10 text-[#D4AF37] hover:bg-white/10 transition-colors"
            onClick={handleShowRoomCode}
          >
            <Link size={16} />
          </button>
        )}
      </div>

      {/* Room Code Display */}
      {showRoomCode && (
        <div className="p-6 glass rounded-3xl border border-[#D4AF37]/30 space-y-4 animate-scale">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-[0.2em]">Share Room Code</span>
            <button
              onClick={handleCopyRoomCode}
              disabled={isMigrating || !actualRoomCode || actualRoomCode === 'LEGACY'}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#D4AF37]/20 text-[#D4AF37] rounded-lg text-xs font-medium hover:bg-[#D4AF37]/30 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {copied ? (
                <>
                  <CheckCircle size={12} />
                  Copied!
                </>
              ) : (
                <>
                  <Copy size={12} />
                  Copy
                </>
              )}
            </button>
          </div>
          <div className="p-6 bg-white/5 rounded-2xl border border-white/5 text-center shadow-inner">
            {isMigrating ? (
              <div className="flex items-center justify-center gap-3">
                <Loader2 size={24} className="animate-spin text-[#D4AF37]" />
                <span className="text-neutral-400 font-medium">Generating code...</span>
              </div>
            ) : (
              <p className="text-4xl font-bold tracking-[0.3em] text-[#D4AF37] font-mono">
                {actualRoomCode || 'LEGACY'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 px-1">
            <Clock size={12} className="text-neutral-600" />
            <p className="text-[10px] text-neutral-600 font-medium">
              Valid for all entries. Each account is limited to one room.
            </p>
          </div>
        </div>
      )}

      {/* Pending Join Requests (Owners Only) */}
      {isOwner && pendingJoinRequests.length > 0 && (
        <div className="space-y-4">
          <SubHeading>Pending Requests ({pendingJoinRequests.length})</SubHeading>
          {pendingJoinRequests.map((request) => (
            <div
              key={request.id}
              className="p-4 bg-[#141414] rounded-xl border border-orange-500/20 space-y-3"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
                    <span className="text-xs font-semibold text-orange-500">
                      {request.userName.substring(0, 1).toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium text-white">{request.userName}</p>
                    <div className="flex items-center gap-2 mt-1">
                      {request.isVerified ? (
                        <div className="flex items-center gap-1">
                          <Shield size={10} className="text-green-500" />
                          <span className="text-[10px] text-green-400 uppercase tracking-wider">Verified</span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-neutral-600 uppercase tracking-wider">Anonymous</span>
                      )}
                      <span className="text-neutral-700">•</span>
                      <div className="flex items-center gap-1">
                        <Clock size={10} className="text-neutral-600" />
                        <span className="text-[10px] text-neutral-600">
                          {request.requestedAt && new Date(request.requestedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                {(() => {
                  const hasVoted = request.approvedBy?.includes(useApp().user?.uid || '');
                  const canVote = !hasVoted;

                  return (
                    <button
                      onClick={async () => {
                        if (processingRequest) return; // Prevent multiple clicks
                        setProcessingRequest({ id: request.id, action: 'approve' });
                        try {
                          await approveJoinRequest(request.id);
                          showToast('Member approved!', 'success');
                        } catch (err: any) {
                          console.error('Error approving:', err);
                          showToast(err.message || 'Failed to approve', 'error');
                        } finally {
                          setProcessingRequest(null);
                        }
                      }}
                      disabled={processingRequest?.id === request.id || (!isOwner && hasVoted)}
                      className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${hasVoted && !isOwner
                        ? 'bg-neutral-800 text-neutral-400'
                        : 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                        }`}
                    >
                      {processingRequest?.id === request.id && processingRequest?.action === 'approve' ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <>
                          {hasVoted && !isOwner ? <div className="flex items-center gap-2"><CheckCircle size={14} /><span>Voted</span></div> :
                            <div className="flex items-center gap-2"><UserCheck size={14} /><span>{isOwner ? 'Approve' : 'Vote'}</span></div>}
                        </>
                      )}
                    </button>
                  );
                })()}

                <button
                  onClick={async () => {
                    if (processingRequest) return;
                    setProcessingRequest({ id: request.id, action: 'reject' });
                    try {
                      await rejectJoinRequest(request.id);
                      showToast('Join request rejected', 'warning');
                    } catch (err: any) {
                      console.error('Error rejecting:', err);
                      showToast(err.message || 'Failed to reject', 'error');
                    } finally {
                      setProcessingRequest(null);
                    }
                  }}
                  disabled={processingRequest?.id === request.id}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {processingRequest?.id === request.id && processingRequest?.action === 'reject' ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <>
                      <UserX size={14} />
                      <span className="text-xs font-medium">Reject</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Member List */}
      <div className="space-y-3">
        {members.length === 0 ? (
          <p className="text-center text-neutral-600 py-8">No members yet. Generate an invite link to add members!</p>
        ) : (
          members.map((member) => {
            const balance = getBalance(member.id);
            const roomMember = allRoomMembers.find(rm => rm.memberId === member.id);
            const role = roomMember?.role || 'MEMBER';
            const isExMember = role === 'FROZEN';

            // Determine role display string
            let roleDisplay = 'Verified Member';
            if (role === 'OWNER') roleDisplay = 'Owner';
            else if (role === 'FROZEN') roleDisplay = 'Ex-Member';
            else if (role === 'ANONYMOUS_MEMBER') roleDisplay = 'Guest Member';

            return (
              <div
                key={member.id}
                className={`w-full p-5 glass rounded-3xl flex items-center justify-between border border-white/10 animate-scale tap-highlight transition-opacity duration-300 ${isExMember ? 'opacity-60' : ''}`}
              >
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center border border-white/10 overflow-hidden shadow-inner ${isExMember ? 'bg-neutral-900' : 'bg-white/5'}`}>
                    <span className={`text-sm font-bold ${isExMember ? 'text-neutral-600' : 'text-neutral-300'}`}>
                      {member.name.substring(0, 1)}
                    </span>
                  </div>
                  <div>
                    <p className={`font-semibold tracking-tight ${isExMember ? 'text-neutral-500' : 'text-white'}`}>{member.name}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      {role === 'OWNER' ? (
                        <Crown size={10} className="text-[#D4AF37]" />
                      ) : isExMember ? (
                        <UserX size={10} className="text-neutral-600" />
                      ) : (
                        <Shield size={10} className="text-[#D4AF37]/40" />
                      )}
                      <p className={`text-[9px] uppercase tracking-widest font-bold ${isExMember ? 'text-neutral-700' : 'text-neutral-600'}`}>
                        {roleDisplay}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <CurrencyText value={balance} className={`text-xl font-bold ${isExMember ? 'text-neutral-600' : ''}`} />
                  <p className={`text-[9px] uppercase tracking-widest mt-1 font-bold ${isExMember ? 'text-neutral-800' : (balance >= 0 ? 'text-[#D4AF37]/60' : 'text-neutral-700')}`}>
                    {balance >= 0 ? 'Surplus' : 'Deficit'}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Room Code CTA (only for owners) */}
      {isOwner && !showRoomCode && (
        <button
          className="w-full p-6 border border-dashed border-white/10 rounded-xl flex flex-col items-center justify-center text-center gap-3 hover:border-[#D4AF37]/30 transition-colors"
          onClick={handleShowRoomCode}
        >
          <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center border border-white/5">
            <Link size={20} className="text-neutral-500" />
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-400">Show Room Code</p>
            <p className="text-xs text-neutral-600 mt-1">Share code to invite members</p>
          </div>
        </button>
      )}
    </div>
  );
};
