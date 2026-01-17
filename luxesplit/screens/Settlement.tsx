
import React, { useState } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading, CurrencyText } from '../components/Typography';
import { Button } from '../components/Button';
import { ArrowRight, Receipt, Loader2, AlertTriangle, ChevronDown, ChevronUp, Lock, Bell, Check, Zap, List } from 'lucide-react';

export const SettlementScreen: React.FC = () => {
  const { 
    settlements, 
    optimizedSettlements,
    executeSettlement, 
    isLoading, 
    memberStats, 
    canExecuteSettlement,
    canSendReminder,
    sendReminder,
    currentRoomMember,
    user
  } = useApp();
  const [showConfirm, setShowConfirm] = useState(false);
  const [expandedSettlement, setExpandedSettlement] = useState<number | null>(null);
  const [reminderSent, setReminderSent] = useState<Record<string, boolean>>({});
  const [useOptimized, setUseOptimized] = useState(true); // Default to optimized view

  // Get current user's member ID
  const currentMemberId = currentRoomMember?.memberId;
  
  // Use either optimized or full settlements based on toggle
  const activeSettlements = useOptimized ? optimizedSettlements : settlements;
  
  // Filter settlements to only show ones involving the current user
  const mySettlements = activeSettlements.filter(s => 
    s.fromId === currentMemberId || s.toId === currentMemberId
  );
  
  // Get current user's stats only
  const myStats = memberStats.find(s => s.memberId === currentMemberId);

  const handleExecuteSettlement = async () => {
    await executeSettlement();
    setShowConfirm(false);
  };

  const handleSendReminder = async (settlement: typeof settlements[0]) => {
    if (!settlement.fromId || !settlement.toId) return;
    
    const key = `${settlement.fromId}-${settlement.toId}`;
    if (reminderSent[key]) return;
    
    const obligationIds = settlement.obligations?.map(o => o.id) || [];
    const result = await sendReminder(
      settlement.fromId, 
      settlement.from, // Using name as we have it
      obligationIds,
      settlement.amount
    );
    
    if (result.success) {
      setReminderSent(prev => ({ ...prev, [key]: true }));
      // Reset after 5 seconds to allow re-sending
      setTimeout(() => {
        setReminderSent(prev => ({ ...prev, [key]: false }));
      }, 5000);
    }
  };

  // Check if there are any imbalances for the current user
  const hasImbalances = myStats && Math.abs(myStats.balance) > 0.01;
  
  // Check if user can execute settlement
  const settlementPermission = canExecuteSettlement();
  const userCanSettle = settlementPermission.allowed;
  const isOwner = currentRoomMember?.role === 'OWNER';

  const toggleExpanded = (idx: number) => {
    setExpandedSettlement(expandedSettlement === idx ? null : idx);
  };

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
      <div className="flex flex-col items-center text-center space-y-3 pt-4">
        <div className="w-16 h-16 rounded-full bg-[#D4AF37]/10 flex items-center justify-center border border-[#D4AF37]/20">
          <Receipt size={32} className="text-[#D4AF37]" />
        </div>
        <div>
          <Heading>Clearance Plan</Heading>
          <p className="text-neutral-500 text-sm mt-1">Traceable obligation-based settlements</p>
        </div>
      </div>

      <section className="space-y-4">
        {/* Toggle between optimized and detailed view */}
        <div className="flex items-center justify-between">
          <SubHeading>Your Transfers</SubHeading>
          <div className="flex items-center gap-2 bg-[#141414] rounded-lg p-1 border border-white/5">
            <button
              onClick={() => setUseOptimized(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                useOptimized 
                  ? 'bg-[#D4AF37]/20 text-[#D4AF37]' 
                  : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              <Zap size={12} />
              Smart
            </button>
            <button
              onClick={() => setUseOptimized(false)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                !useOptimized 
                  ? 'bg-[#D4AF37]/20 text-[#D4AF37]' 
                  : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              <List size={12} />
              Detailed
            </button>
          </div>
        </div>
        
        {/* Show optimization info */}
        {useOptimized && optimizedSettlements.length < settlements.length && (
          <div className="px-4 py-2 bg-green-500/10 rounded-lg border border-green-500/20">
            <p className="text-xs text-green-400">
              ⚡ Optimized from {settlements.length} to {optimizedSettlements.length} transactions
            </p>
          </div>
        )}
        
        {mySettlements.length === 0 ? (
          <div className="p-8 bg-[#141414] rounded-2xl border border-white/5 text-center">
            <p className="text-neutral-500">
              {hasImbalances
                ? 'Calculating your settlements...'
                : 'You\'re all settled! 🎉'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {mySettlements.map((s, idx) => (
              <div key={idx} className="bg-[#141414] rounded-2xl border border-white/5 relative overflow-hidden">
                {/* Main settlement info */}
                <div className="p-6">
                  <div className="flex items-center justify-between relative z-10">
                    <div className="space-y-1">
                      <p className="text-xs text-neutral-500 uppercase tracking-widest font-bold">From</p>
                      <p className="text-lg font-semibold text-white">{s.from}</p>
                    </div>
                    <div className="flex flex-col items-center gap-1 opacity-40">
                      <ArrowRight size={20} className="text-[#D4AF37]" />
                      <CurrencyText value={s.amount} hideSymbol className="text-xs text-neutral-500 font-bold" />
                    </div>
                    <div className="text-right space-y-1">
                      <p className="text-xs text-neutral-500 uppercase tracking-widest font-bold">To</p>
                      <p className="text-lg font-semibold text-white">{s.to}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between pt-4 border-t border-white/5">
                    <p className="text-sm">Pay <CurrencyText value={s.amount} className="font-bold text-white" /> directly</p>
                    {/* Reminder button */}
                    {canSendReminder().allowed && s.fromId && s.toId && (
                      <button
                        onClick={() => handleSendReminder(s)}
                        disabled={reminderSent[`${s.fromId}-${s.toId}`]}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                          reminderSent[`${s.fromId}-${s.toId}`]
                            ? 'bg-green-500/20 text-green-400'
                            : 'bg-[#D4AF37]/10 text-[#D4AF37] hover:bg-[#D4AF37]/20'
                        }`}
                      >
                        {reminderSent[`${s.fromId}-${s.toId}`] ? (
                          <>
                            <Check size={12} />
                            Sent
                          </>
                        ) : (
                          <>
                            <Bell size={12} />
                            Remind
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable obligation details */}
                {s.obligations && s.obligations.length > 0 && (
                  <>
                    <button
                      onClick={() => toggleExpanded(idx)}
                      className="w-full px-6 py-3 bg-white/5 flex items-center justify-between text-xs text-neutral-400 hover:bg-white/10 transition-colors"
                    >
                      <span className="uppercase tracking-widest font-medium">
                        View breakdown ({s.obligations.length} expense{s.obligations.length > 1 ? 's' : ''})
                      </span>
                      {expandedSettlement === idx ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                    
                    {expandedSettlement === idx && (
                      <div className="px-6 py-4 bg-black/20 space-y-2 animate-in slide-in-from-top-2 duration-200">
                        <p className="text-[10px] text-neutral-600 uppercase tracking-widest mb-3">
                          Obligation Sources
                        </p>
                        {s.obligations.map((obligation, oIdx) => (
                          <div 
                            key={oIdx} 
                            className="flex items-center justify-between py-2 px-3 bg-white/5 rounded-lg"
                          >
                            <span className="text-sm text-neutral-300">{obligation.expenseDescription}</span>
                            <CurrencyText value={obligation.amount} className="text-sm font-medium" />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Your Balance Summary */}
      {myStats && (
        <section className="space-y-4">
          <SubHeading>Your Balance</SubHeading>
          <div className="bg-[#141414] rounded-xl border border-white/5 overflow-hidden">
            <div className="flex items-center justify-between p-4">
              <div>
                <span className="text-sm text-white">{myStats.memberName}</span>
                <p className="text-[10px] text-neutral-600 mt-0.5">
                  Paid ₹{myStats.totalSpends.toFixed(0)} • Your Share ₹{myStats.totalExpense.toFixed(0)}
                </p>
              </div>
              <CurrencyText value={myStats.balance} className="text-lg font-bold" />
            </div>
            
            {/* Show obligation details */}
            {(myStats.owesTo.length > 0 || myStats.owedBy.length > 0) && (
              <div className="px-4 pb-4 space-y-2 border-t border-white/5 pt-3">
                {myStats.owesTo.length > 0 && (
                  <div>
                    <p className="text-[10px] text-neutral-500 uppercase tracking-widest mb-1">You Owe</p>
                    {myStats.owesTo.map((o, idx) => (
                      <p key={idx} className="text-sm text-red-400">
                        ₹{o.amount.toFixed(0)} to {o.creditorName}
                      </p>
                    ))}
                  </div>
                )}
                {myStats.owedBy.length > 0 && (
                  <div>
                    <p className="text-[10px] text-neutral-500 uppercase tracking-widest mb-1">Owed To You</p>
                    {myStats.owedBy.map((o, idx) => (
                      <p key={idx} className="text-sm text-green-400">
                        ₹{o.amount.toFixed(0)} by {o.debtorName}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      <div className="space-y-6 pt-6">
        {/* Permission warning */}
        {!userCanSettle && mySettlements.length > 0 && (
          <div className="p-4 bg-yellow-500/10 rounded-xl border border-yellow-500/30 space-y-2">
            <div className="flex items-start gap-3">
              <Lock size={18} className="text-yellow-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-white">Settlement Restricted</p>
                <p className="text-xs text-neutral-400 mt-1">
                  {!isOwner 
                    ? 'Only room owners can execute settlements. Contact your room owner.'
                    : settlementPermission.reason || 'You do not have permission to execute settlements.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {showConfirm ? (
          <div className="p-6 bg-orange-500/10 rounded-xl border border-orange-500/30 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle size={20} className="text-orange-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-white">Are you sure?</p>
                <p className="text-xs text-neutral-400 mt-1">
                  This will archive all current expenses and reset all balances to zero. This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <Button onClick={handleExecuteSettlement} disabled={isLoading}>
                {isLoading ? <Loader2 size={16} className="animate-spin" /> : 'Yes, Execute'}
              </Button>
              <Button variant="secondary" onClick={() => setShowConfirm(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="p-4 bg-white/5 rounded-xl border border-white/10 text-center">
              <p className="text-[10px] text-neutral-500 uppercase tracking-[0.2em] font-medium leading-relaxed">
                Upon clicking settle, the room balance ledger will be archived and reset to zero.
              </p>
            </div>
            <Button
              className={mySettlements.length > 0 && userCanSettle ? 'gold-glow' : 'opacity-50 cursor-not-allowed'}
              onClick={() => setShowConfirm(true)}
              disabled={mySettlements.length === 0 || !userCanSettle}
            >
              {!userCanSettle && <Lock size={14} className="mr-2" />}
              Execute Settlement
            </Button>
          </>
        )}
      </div>
    </div>
  );
};
