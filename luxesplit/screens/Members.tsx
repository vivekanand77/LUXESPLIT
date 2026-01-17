
import React, { useState } from 'react';
import { useApp } from '../store';
import { SubHeading, CurrencyText } from '../components/Typography';
import { Plus, UserPlus, Loader2, X } from 'lucide-react';
import { Button } from '../components/Button';

export const MembersScreen: React.FC = () => {
  const { members, memberStats, addMember, isLoading } = useApp();
  const [showAddMember, setShowAddMember] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');

  const getBalance = (memberId: string) => {
    return memberStats.find(s => s.memberId === memberId)?.balance || 0;
  };

  const handleAddMember = async () => {
    if (!newMemberName.trim()) return;
    await addMember(newMemberName.trim());
    setNewMemberName('');
    setShowAddMember(false);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center justify-between">
        <SubHeading>Resident Members</SubHeading>
        <button
          className="p-2 bg-white/5 rounded-lg border border-white/10 text-[#D4AF37]"
          onClick={() => setShowAddMember(true)}
        >
          <UserPlus size={16} />
        </button>
      </div>

      {showAddMember && (
        <div className="p-4 bg-[#141414] rounded-xl border border-[#D4AF37]/30 space-y-4 animate-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-white">Add New Member</span>
            <button onClick={() => setShowAddMember(false)} className="text-neutral-500 hover:text-white">
              <X size={16} />
            </button>
          </div>
          <input
            type="text"
            placeholder="Member name"
            className="w-full bg-neutral-900 border border-white/10 rounded-lg px-4 py-3 text-white placeholder:text-neutral-600 focus:border-[#D4AF37]/50 focus:outline-none"
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            autoFocus
          />
          <Button onClick={handleAddMember} disabled={isLoading || !newMemberName.trim()}>
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : 'Add Member'}
          </Button>
        </div>
      )}

      <div className="space-y-3">
        {members.length === 0 ? (
          <p className="text-center text-neutral-600 py-8">No members yet. Add your first member!</p>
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

      {!showAddMember && (
        <button
          className="w-full p-6 border border-dashed border-white/10 rounded-xl flex flex-col items-center justify-center text-center gap-3 hover:border-[#D4AF37]/30 transition-colors"
          onClick={() => setShowAddMember(true)}
        >
          <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center border border-white/5">
            <Plus size={20} className="text-neutral-500" />
          </div>
          <div>
            <p className="text-sm font-medium text-neutral-400">Add New Member</p>
            <p className="text-xs text-neutral-600 mt-1">Expansion invitation required</p>
          </div>
        </button>
      )}
    </div>
  );
};
