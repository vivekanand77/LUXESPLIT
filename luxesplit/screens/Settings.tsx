
import React from 'react';
import { useApp } from '../store';
import { Heading, SubHeading } from '../components/Typography';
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
  Check
} from 'lucide-react';
import { auth } from '../firebase';

export const SettingsScreen: React.FC = () => {
  const { 
    user, 
    activeRoom, 
    currentRoomMember,
    setCurrentScreen
  } = useApp();

  const [copied, setCopied] = React.useState(false);

  const handleSignOut = async () => {
    await auth.signOut();
    setCurrentScreen('login');
  };

  const handleCopyRoomId = () => {
    if (activeRoom?.id) {
      navigator.clipboard.writeText(activeRoom.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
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
                  <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-bold ${
                    currentRoomMember.role === 'OWNER' 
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
            
            {/* Room ID for sharing */}
            {isOwner && (
              <button
                onClick={handleCopyRoomId}
                className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-3">
                  {copied ? (
                    <Check size={18} className="text-green-500" />
                  ) : (
                    <Copy size={18} className="text-neutral-500" />
                  )}
                  <div>
                    <span className="text-sm text-white">
                      {copied ? 'Copied!' : 'Copy Room ID'}
                    </span>
                    <p className="text-[10px] text-neutral-600 font-mono mt-0.5">
                      {activeRoom.id}
                    </p>
                  </div>
                </div>
              </button>
            )}
          </div>
        </section>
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
