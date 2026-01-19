
import React from 'react';
import { useApp } from '../store';
import { Users, Plus, LayoutDashboard, Receipt, LogOut, Settings, Bell, Wallet } from 'lucide-react';
import { JoinRequestsPanel } from './JoinRequestsPanel';
import { ToastContainer } from './Toast';

export const MobileLayout: React.FC<{ children: React.ReactNode; title?: string }> = ({ children, title }) => {
  const { currentScreen, setCurrentScreen, currentRoomMember, pendingJoinRequests } = useApp();

  const navItems = [
    { id: 'members', icon: Users, label: 'Members' },
    { id: 'expenses', icon: Receipt, label: 'Expenses' },
    { id: 'add-expense', icon: Plus, label: 'Add' },
    { id: 'dashboard', icon: LayoutDashboard, label: 'Status' },
    { id: 'settlement', icon: Wallet, label: 'Settle' },
  ];

  if (currentScreen === 'login') {
    return (
      <div className="flex flex-col h-screen bg-[#0A0A0A] overflow-hidden">
        <main className="flex-1 overflow-y-auto px-6 py-12">
          {children}
        </main>
      </div>
    );
  }

  const isOwner = currentRoomMember?.role === 'OWNER';
  const pendingCount = pendingJoinRequests.length;

  return (
    <div className="flex flex-col h-screen bg-[#0A0A0A] text-white overflow-hidden max-w-md mx-auto relative border-x border-white/5">
      {/* Header */}
      <header className="px-6 pt-12 pb-6 flex items-center justify-between sticky top-0 z-[60] glass border-b border-white/5">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight">
            {title || "LUXESPLIT"}
          </h1>
          {/* Role badge */}
          {currentRoomMember && (
            <span className={`text-[8px] px-2 py-0.5 rounded-full uppercase tracking-wider font-bold ${currentRoomMember.role === 'OWNER'
              ? 'bg-[#D4AF37]/20 text-[#D4AF37]'
              : currentRoomMember.role === 'FROZEN'
                ? 'bg-red-500/20 text-red-500'
                : 'bg-white/10 text-neutral-400'
              }`}>
              {currentRoomMember.role.replace('_', ' ')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* Requests notification bell (owners only) */}
          {isOwner && (
            <button
              onClick={() => setCurrentScreen('requests')}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 hover:border-orange-500/30 transition-all relative tap-highlight active:scale-90"
            >
              <Bell size={18} className={pendingCount > 0 ? 'text-orange-500' : 'text-neutral-400'} />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-orange-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                  {pendingCount}
                </span>
              )}
            </button>
          )}
          <button
            onClick={() => setCurrentScreen('settings')}
            className="p-2 bg-white/5 rounded-full border border-white/10 hover:bg-white/10 transition-colors tap-highlight active:scale-90"
          >
            <Settings size={16} className="text-neutral-500" />
          </button>
          <button
            onClick={() => setCurrentScreen('login')}
            className="p-2 bg-white/5 rounded-full border border-white/10 hover:bg-white/10 transition-colors tap-highlight active:scale-90"
          >
            <LogOut size={16} className="text-neutral-500" />
          </button>
        </div>
      </header>

      {/* Join Requests Panel (for owners) */}
      <JoinRequestsPanel />

      {/* Global Toast Notifications */}
      <ToastContainer />

      {/* Main content */}
      <main className="flex-1 overflow-y-auto px-6 pb-24 pt-4">
        {children}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md px-6 pb-8 pt-4 glass border-t border-white/5 z-[60]">
        <div className="flex items-center justify-between">
          {navItems.map((item) => {
            const isActive = currentScreen === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentScreen(item.id as any)}
                className={`flex flex-col items-center gap-1.5 transition-all tap-highlight ${isActive ? 'text-[#D4AF37] scale-110' : 'text-neutral-600'}`}
              >
                <item.icon size={22} strokeWidth={isActive ? 2.5 : 2} />
                <span className="text-[10px] font-medium uppercase tracking-wider">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
