
import React, { useState } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading } from '../components/Typography';
import { Button } from '../components/Button';
import { 
  Settings as SettingsIcon, 
  Shield, 
  Users, 
  Clock, 
  Bell, 
  ChevronRight,
  LogOut,
  ShieldCheck,
  User,
  Crown
} from 'lucide-react';

export const SettingsScreen: React.FC = () => {
  const { 
    user, 
    activeRoom, 
    isAnonymous, 
    currentRoomMember,
    upgradeAccount,
    setCurrentScreen
  } = useApp();

  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);

  const handleUpgradeToGoogle = async () => {
    setIsUpgrading(true);
    try {
      await upgradeAccount('google');
      setShowUpgradeModal(false);
    } catch (error) {
      console.error('Upgrade failed:', error);
    } finally {
      setIsUpgrading(false);
    }
  };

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
            <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
              isAnonymous ? 'bg-neutral-800' : 'bg-[#D4AF37]/10'
            }`}>
              {isAnonymous ? (
                <User size={24} className="text-neutral-500" />
              ) : (
                <ShieldCheck size={24} className="text-[#D4AF37]" />
              )}
            </div>
            <div className="flex-1">
              <p className="text-white font-medium">
                {user?.displayName || user?.email || 'Guest User'}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-bold ${
                  isAnonymous 
                    ? 'bg-yellow-500/20 text-yellow-500' 
                    : 'bg-green-500/20 text-green-500'
                }`}>
                  {isAnonymous ? 'Guest' : 'Verified'}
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
          
          {/* Upgrade Option (for anonymous users) */}
          {isAnonymous && (
            <button
              onClick={() => setShowUpgradeModal(true)}
              className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors border-b border-white/5"
            >
              <div className="flex items-center gap-3">
                <Shield size={18} className="text-[#D4AF37]" />
                <span className="text-sm text-white">Verify Account</span>
              </div>
              <ChevronRight size={16} className="text-neutral-500" />
            </button>
          )}
          
          {/* Sign Out */}
          <button
            onClick={() => setCurrentScreen('login')}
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
            {currentRoomMember?.role === 'OWNER' && (
              <div className="p-4 flex items-center gap-3 border-b border-white/5 bg-[#D4AF37]/5">
                <Crown size={18} className="text-[#D4AF37]" />
                <span className="text-sm text-[#D4AF37]">You own this room</span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Permissions Info */}
      <section className="space-y-4">
        <SubHeading>Permissions</SubHeading>
        
        <div className="bg-[#141414] rounded-2xl border border-white/5 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
              <Users size={16} className="text-neutral-400" />
            </div>
            <div>
              <p className="text-sm text-white font-medium">Add Expenses</p>
              <p className="text-xs text-neutral-500 mt-0.5">
                {isAnonymous ? 'Limited to 24h edit window' : 'Full access'}
              </p>
            </div>
          </div>
          
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
              <Clock size={16} className="text-neutral-400" />
            </div>
            <div>
              <p className="text-sm text-white font-medium">Execute Settlements</p>
              <p className="text-xs text-neutral-500 mt-0.5">
                {currentRoomMember?.role === 'OWNER' && !isAnonymous 
                  ? 'You can execute settlements' 
                  : 'Requires verified owner access'}
              </p>
            </div>
          </div>
          
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
              <Bell size={16} className="text-neutral-400" />
            </div>
            <div>
              <p className="text-sm text-white font-medium">Send Reminders</p>
              <p className="text-xs text-neutral-500 mt-0.5">
                {!isAnonymous ? 'You can send payment reminders' : 'Requires verified account'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Upgrade Modal */}
      {showUpgradeModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-6">
          <div className="bg-[#141414] rounded-2xl border border-white/10 p-6 max-w-sm w-full space-y-6">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-[#D4AF37]/10 flex items-center justify-center mx-auto mb-4">
                <Shield size={32} className="text-[#D4AF37]" />
              </div>
              <h3 className="text-lg font-bold text-white">Verify Your Account</h3>
              <p className="text-sm text-neutral-400 mt-2">
                Unlock full features including settlements and reminders.
              </p>
            </div>
            
            <div className="space-y-3">
              <Button 
                onClick={handleUpgradeToGoogle} 
                disabled={isUpgrading}
                className="w-full gap-2"
              >
                <ShieldCheck size={18} />
                Continue with Google
              </Button>
              
              <Button 
                variant="secondary" 
                onClick={() => setShowUpgradeModal(false)}
                className="w-full"
              >
                Maybe Later
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
