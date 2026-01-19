
import React from 'react';
import { useApp } from '../store';
import { Heading, SubHeading } from '../components/Typography';
import { Button } from '../components/Button';
import {
  Settings as SettingsIcon,
  Users,
  Clock,
  Bell,
  ChevronRight,
  LogOut,
  ShieldCheck,
  Crown,
  Copy,
  Check,
  ArrowRightLeft,
  AlertTriangle,
  Loader2,
  DoorOpen
} from 'lucide-react';
import { auth } from '../firebase';

export const SettingsScreen: React.FC = () => {
  const {
    user,
    activeRoom,
    activeMembers,
    currentRoomMember,
    allRoomMembers,
    transferOwnership,
    requestToLeaveRoom,
    setCurrentScreen,
    showToast
  } = useApp();

  const [showTransferModal, setShowTransferModal] = React.useState(false);
  const [selectedNewOwner, setSelectedNewOwner] = React.useState<string | null>(null);
  const [isTransferring, setIsTransferring] = React.useState(false);
  const [transferError, setTransferError] = React.useState<string | null>(null);
  const [isRequestingLeave, setIsRequestingLeave] = React.useState(false);
  const [leaveRequestSent, setLeaveRequestSent] = React.useState(false);
  const [leaveError, setLeaveError] = React.useState<string | null>(null);

  const handleSignOut = async () => {
    await auth.signOut();
    setCurrentScreen('login');
  };

  const handleCopyRoomId = () => {
    if (activeRoom?.id) {
      navigator.clipboard.writeText(activeRoom.id);
      showToast('Room ID copied to clipboard', 'success');
    }
  };

  // Issue #2 Fix: Use allRoomMembers with userId instead of activeMembers with memberId
  // allRoomMembers has userId (Firebase Auth UID) which is what transferOwnership expects
  // Filter out current user and frozen members, and ensure uniqueness by userId
  const otherRoomMembers = allRoomMembers
    .filter(rm => rm.userId !== user?.uid && rm.role !== 'FROZEN')
    // Ensure uniqueness by userId (in case of duplicate subscriptions)
    .filter((member, index, self) => 
      index === self.findIndex(m => m.userId === member.userId)
    );

  const handleTransferOwnership = async () => {
    if (!selectedNewOwner) return;

    setIsTransferring(true);
    setTransferError(null);

    const result = await transferOwnership(selectedNewOwner);

    if (result.success) {
      showToast('Ownership transferred successfully', 'success');
      setShowTransferModal(false);
      setSelectedNewOwner(null);
    } else {
      showToast(result.error || 'Failed to transfer ownership', 'error');
      setTransferError(result.error || 'Failed to transfer ownership');
    }

    setIsTransferring(false);
  };

  const handleRequestToLeave = async () => {
    setIsRequestingLeave(true);
    setLeaveError(null);

    try {
      await requestToLeaveRoom();
      showToast('Leave request submitted to owner', 'success');
      setLeaveRequestSent(true);
    } catch (error: any) {
      console.error('Leave request failed:', error);
      showToast(error.message || 'Failed to submit leave request', 'error');
      setLeaveError(error.message || 'Failed to submit leave request');
    } finally {
      setIsRequestingLeave(false);
    }
  };

  const isOwner = currentRoomMember?.role === 'OWNER';

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
      {/* Header */}
      <div className="flex flex-col items-center text-center space-y-3 pt-4">
        <div className="w-16 h-16 rounded-full bg-[#D4AF37]/10 flex items-center justify-center border border-[#D4AF37]/20">
          <SettingsIcon size={32} className="text-[#D4AF37]" />
        </div>
        <div>
          <Heading>Settings</Heading>
          <p className="text-neutral-500 text-sm mt-1">Account & room configuration</p>
        </div>
      </div>

      {/* Account Section */}
      <section className="space-y-4">
        <SubHeading>Account</SubHeading>

        <div className="bg-[#141414] rounded-2xl border border-white/5 overflow-hidden">
          {/* Account Info */}
          <div className="p-5 flex items-center gap-4 border-b border-white/5">
            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-[#D4AF37]/10">
              <ShieldCheck size={24} className="text-[#D4AF37]" />
            </div>
            <div className="flex-1">
              <p className="text-white font-medium">
                {user?.displayName || user?.email || 'User'}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-bold bg-green-500/20 text-green-500">
                  Verified
                </span>
                {currentRoomMember && (
                  <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-bold ${currentRoomMember.role === 'OWNER'
                    ? 'bg-[#D4AF37]/20 text-[#D4AF37]'
                    : 'bg-white/10 text-neutral-400'
                    }`}>
                    {currentRoomMember.role.replace('_', ' ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Sign Out */}
          <button
            onClick={handleSignOut}
            className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
          >
            <div className="flex items-center gap-3">
              <LogOut size={18} className="text-neutral-500" />
              <span className="text-sm text-neutral-400">Sign Out</span>
            </div>
            <ChevronRight size={16} className="text-neutral-500" />
          </button>
        </div>
      </section>

      {/* Room Section */}
      {activeRoom && (
        <section className="space-y-4">
          <SubHeading>Current Room</SubHeading>

          <div className="bg-[#141414] rounded-2xl border border-white/5 overflow-hidden">
            <div className="p-5 border-b border-white/5">
              <p className="text-white font-medium">{activeRoom.name}</p>
              <p className="text-xs text-neutral-500 mt-1">
                {activeRoom.memberCount} members
              </p>
            </div>

            {/* Room Owner Info */}
            {isOwner && (
              <div className="p-4 flex items-center gap-3 border-b border-white/5 bg-[#D4AF37]/5">
                <Crown size={18} className="text-[#D4AF37]" />
                <span className="text-sm text-[#D4AF37]">You own this room</span>
              </div>
            )}

            {/* Room Code for sharing */}
            {isOwner && (
              <div className="p-5 border-b border-white/5">
                <p className="text-xs text-neutral-500 uppercase tracking-widest mb-3">Room Code</p>
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <p className="text-3xl font-bold tracking-wider text-[#D4AF37] font-mono">
                      {activeRoom.roomCode || 'LEGACY'}
                    </p>
                    <p className="text-xs text-neutral-600 mt-2">
                      Share this code with people you want to invite
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(activeRoom.roomCode || '');
                      showToast('Room code copied', 'success');
                    }}
                    className="px-4 py-2 bg-[#D4AF37]/10 text-[#D4AF37] rounded-lg hover:bg-[#D4AF37]/20 transition-colors text-sm font-medium"
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}

            {/* Room ID for sharing */}
            {isOwner && (
              <button
                onClick={handleCopyRoomId}
                className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Copy size={18} className="text-neutral-500" />
                  <div>
                    <span className="text-sm text-white">
                      Copy Room ID
                    </span>
                    <p className="text-[10px] text-neutral-600 font-mono mt-0.5">
                      {activeRoom.id}
                    </p>
                  </div>
                </div>
              </button>
            )}

            {/* Transfer Ownership Button - Only for owner */}
            {isOwner && otherRoomMembers.length > 0 && (
              <button
                onClick={() => setShowTransferModal(true)}
                className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors border-t border-white/5"
              >
                <div className="flex items-center gap-3">
                  <ArrowRightLeft size={18} className="text-orange-500" />
                  <div>
                    <span className="text-sm text-white">Transfer Ownership</span>
                    <p className="text-[10px] text-neutral-600 mt-0.5">
                      Required before leaving the room
                    </p>
                  </div>
                </div>
                <ChevronRight size={16} className="text-neutral-500" />
              </button>
            )}

            {/* Leave Room Button - Only for non-owners */}
            {!isOwner && (
              <div className="border-t border-white/5">
                {leaveRequestSent ? (
                  <div className="p-4 flex items-start gap-3 bg-orange-500/5">
                    <Clock size={18} className="text-orange-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm text-orange-400 font-medium">Leave request pending</p>
                      <p className="text-xs text-neutral-500 mt-1">
                        Waiting for room owner to approve your request
                      </p>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={handleRequestToLeave}
                    disabled={isRequestingLeave}
                    className="w-full p-4 flex items-center justify-between hover:bg-red-500/5 transition-colors disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      {isRequestingLeave ? (
                        <Loader2 size={18} className="text-red-500 animate-spin" />
                      ) : (
                        <DoorOpen size={18} className="text-red-500" />
                      )}
                      <div>
                        <span className="text-sm text-red-400">Request to Leave Room</span>
                        <p className="text-[10px] text-neutral-600 mt-0.5">
                          Requires owner approval
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-neutral-500" />
                  </button>
                )}
                {leaveError && (
                  <div className="px-4 pb-4">
                    <p className="text-xs text-red-400">{leaveError}</p>
                  </div>
                )}
              </div>
            )}

            {/* Warning for owner with no other members */}
            {isOwner && otherRoomMembers.length === 0 && (
              <div className="p-4 flex items-start gap-3 border-t border-white/5 bg-orange-500/5">
                <AlertTriangle size={18} className="text-orange-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-orange-400">
                  You cannot leave this room as the owner. Add other members first to transfer ownership.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Transfer Ownership Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-6">
          <div className="bg-[#1a1a1a] rounded-2xl border border-white/10 max-w-md w-full p-6 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-orange-500/10 flex items-center justify-center mx-auto">
                <ArrowRightLeft size={24} className="text-orange-500" />
              </div>
              <h3 className="text-lg font-semibold text-white">Transfer Ownership</h3>
              <p className="text-sm text-neutral-500">
                Select a member to become the new room owner. You will become a regular member.
              </p>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {/* Issue #2 Fix: Use userId for key and selection since transferOwnership expects userId */}
              {otherRoomMembers.map((member) => {
                const isSelected = selectedNewOwner === member.userId;
                return (
                  <button
                    key={member.userId}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedNewOwner(member.userId);
                    }}
                    className={`w-full p-4 rounded-xl flex items-center justify-between transition-all ${
                      isSelected
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 border'
                        : 'bg-white/5 border border-white/5 hover:border-white/20'
                    }`}
                  >
                    <span className="text-white font-medium">{member.name}</span>
                    {isSelected && (
                      <Check size={18} className="text-[#D4AF37]" />
                    )}
                  </button>
                );
              })}
            </div>

            {transferError && (
              <div className="p-3 bg-red-500/10 rounded-lg border border-red-500/20">
                <p className="text-xs text-red-400">{transferError}</p>
              </div>
            )}

            <div className="flex gap-3">
              <Button
                variant="secondary"
                onClick={() => { setShowTransferModal(false); setSelectedNewOwner(null); setTransferError(null); }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleTransferOwnership}
                disabled={!selectedNewOwner || isTransferring}
                className="flex-1 bg-orange-500 hover:bg-orange-600"
              >
                {isTransferring ? 'Transferring...' : 'Transfer'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Permissions Info */}
      <section className="space-y-4">
        <SubHeading>Your Permissions</SubHeading>

        <div className="bg-[#141414] rounded-2xl border border-white/5 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
              <Users size={16} className="text-neutral-400" />
            </div>
            <div>
              <p className="text-sm text-white font-medium">Add Expenses</p>
              <p className="text-xs text-neutral-500 mt-0.5">Full access</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
              <Clock size={16} className="text-neutral-400" />
            </div>
            <div>
              <p className="text-sm text-white font-medium">Execute Settlements</p>
              <p className="text-xs text-neutral-500 mt-0.5">
                {isOwner ? 'You can execute settlements' : 'Owner only'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
              <Bell size={16} className="text-neutral-400" />
            </div>
            <div>
              <p className="text-sm text-white font-medium">Send Reminders</p>
              <p className="text-xs text-neutral-500 mt-0.5">You can send payment reminders</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
