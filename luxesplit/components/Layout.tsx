
import React from 'react';
import { useApp } from '../store';
import { Users, Plus, LayoutDashboard, Receipt, LogOut } from 'lucide-react';

export const MobileLayout: React.FC<{ children: React.ReactNode; title?: string }> = ({ children, title }) => {
  const { currentScreen, setCurrentScreen } = useApp();

  const navItems = [
    { id: 'members', icon: Users, label: 'Members' },
    { id: 'add-expense', icon: Plus, label: 'Add' },
    { id: 'dashboard', icon: LayoutDashboard, label: 'Status' },
    { id: 'settlement', icon: Receipt, label: 'Settle' },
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

  return (
    <div className="flex flex-col h-screen bg-[#0A0A0A] text-white overflow-hidden max-w-md mx-auto relative border-x border-white/5">
      {/* Header */}
      <header className="px-6 pt-12 pb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">
          {title || "LUXESPLIT"}
        </h1>
        <button onClick={() => setCurrentScreen('login')} className="p-2 bg-white/5 rounded-full border border-white/10">
          <LogOut size={16} className="text-neutral-500" />
        </button>
      </header>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto px-6 pb-24">
        {children}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md px-6 pb-8 pt-4 bg-[#0A0A0A]/80 backdrop-blur-xl border-t border-white/5">
        <div className="flex items-center justify-between">
          {navItems.map((item) => {
            const isActive = currentScreen === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentScreen(item.id as any)}
                className={`flex flex-col items-center gap-1.5 transition-all ${isActive ? 'text-[#D4AF37]' : 'text-neutral-600'}`}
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
