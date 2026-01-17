
import React, { useState } from 'react';
import { useApp } from '../store';
import { SubHeading, CurrencyText } from '../components/Typography';
import { Link, Copy, CheckCircle, Loader2, Shield, Clock, UserCheck, UserX } from 'lucide-react';
import { Button } from '../components/Button';
import { createRoomInvite } from '../services/firestore';

export const MembersScreen: React.FC = () => {
  const {
    members,
    memberStats,
    activeRoom,
    currentRoomMember,
    pendingJoinRequests,
    approveJoinRequest,
    rejectJoinRequest,
    isLoading
  } = useApp();
  const [inviteLink, setInviteLink] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [processingRequest, setProcessingRequest] = useState<string | null>(null);

  const isOwner = currentRoomMember?.role === 'OWNER';

  const getBalance = (memberId: string) => {
    return memberStats.find(s => s.memberId === memberId)?.balance || 0;
  };

  const handleGenerateInvite = async () => {
    if (!activeRoom) return;

    setIsGenerating(true);
    try {
      const invite = await createRoomInvite(activeRoom.id);
      // Include roomId in URL for faster validation (no full room scan needed)
      const url = `${window.location.origin}/?invite=${invite.id}&room=${activeRoom.id}`;
      setInviteLink(url);
    } catch (error: any) {
      console.error('Failed to generate invite:', error);
      alert(error.message || 'Failed to generate invite link');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyInvite = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center justify-between">
        <SubHeading>Resident Members</SubHeading>
        {isOwner && (
          <button
            className="p-2 bg-white/5 rounded-lg border border-white/10 text-[#D4AF37] hover:bg-white/10 transition-colors"
            onClick={handleGenerateInvite}
            disabled={isGenerating}
          >
            {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Link size={16} />}
          </button>
        )}
      </div>

      {/* Invite Link Display */}
      {inviteLink && (
        <div className="p-4 bg-[#141414] rounded-xl border border-[#D4AF37]/30 space-y-3 animate-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-white">Invite Link Generated</span>
            <button
              onClick={handleCopyInvite}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#D4AF37]/20 text-[#D4AF37] rounded-lg text-xs font-medium hover:bg-[#D4AF37]/30 transition-colors"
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
          <div className="p-3 bg-black/40 rounded-lg border border-white/5">
            <p className="text-xs text-neutral-400 font-mono break-all">{inviteLink}</p>
          </div>
          <p className="text-[10px] text-neutral-600">
            Share this link with people you want to invite. Link expires in 7 days.
          </p>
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
                        setProcessingRequest(request.id);
                        try {
                          await approveJoinRequest(request.id);
                        } catch (err) {
                          console.error('Error approving:', err);
                        } finally {
                          setProcessingRequest(null);
                        }
                      }}
                      disabled={processingRequest === request.id || (!isOwner && hasVoted)}
                      className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${hasVoted && !isOwner
                          ? 'bg-neutral-800 text-neutral-400'
                          : 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                        }`}
                    >
                      {processingRequest === request.id ? (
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
                    setProcessingRequest(request.id);
                    try {
                      await rejectJoinRequest(request.id);
                    } catch (err) {
                      console.error('Error rejecting:', err);
                    } finally {
                      setProcessingRequest(null);
                    }
                  }}
                  disabled={processingRequest === request.id}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {processingRequest === request.id ? (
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
            return (
              <div
                key={member.id}
                className="w-full p-4 bg-[#141414] rounded-xl flex items-center justify-between border border-white/5"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-neutral-800 flex items-center justify-center border border-white/10">
                    <span className="text-xs font-semibold text-neutral-400">
                      {member.name.substring(0, 1)}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium text-white">{member.name}</p>
                    <p className="text-[10px] text-neutral-600 uppercase tracking-wider mt-0.5">Verified Account</p>
                  </div>
                </div>
                <div className="text-right">
                  <CurrencyText value={balance} className="text-lg" />
                  <p className="text-[10px] text-neutral-600 uppercase tracking-widest mt-0.5">
                    {balance >= 0 ? 'Surplus' : 'Deficit'}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Invite CTA (only for owners) */}
      {isOwner && !inviteLink && (
        <button
          className="w-full p-6 border border-dashed border-white/10 rounded-xl flex flex-col items-center justify-center text-center gap-3 hover:border-[#D4AF37]/30 transition-colors"
          onClick={handleGenerateInvite}
          disabled={isGenerating}
        >
          <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center border border-white/5">
            {isGenerating ? <Loader2 size={20} className="animate-spin text-neutral-500" /> : <Link size={20} className="text-neutral-500" />}
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-400">Generate Invite Link</p>
            <p className="text-xs text-neutral-600 mt-1">Invite-only member addition</p>
          </div>
        </button>
      )}
    </div>
  );
};
