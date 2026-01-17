
import React, { useState } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading, CurrencyText } from '../components/Typography';
import { Button } from '../components/Button';
import { ArrowRight, Receipt, Loader2, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';

export const SettlementScreen: React.FC = () => {
  const { settlements, executeSettlement, isLoading, memberStats } = useApp();
  const [showConfirm, setShowConfirm] = useState(false);
  const [expandedSettlement, setExpandedSettlement] = useState<number | null>(null);

  const handleExecuteSettlement = async () => {
    await executeSettlement();
    setShowConfirm(false);
  };

  // Check if there are any imbalances to settle
  const hasImbalances = memberStats.some(s => Math.abs(s.balance) > 0.01);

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
        <SubHeading>Transfer Instructions</SubHeading>
        {settlements.length === 0 ? (
          <div className="p-8 bg-[#141414] rounded-2xl border border-white/5 text-center">
            <p className="text-neutral-500">
              {hasImbalances
                ? 'Calculating optimal settlements...'
                : 'All balances are settled! 🎉'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {settlements.map((s, idx) => (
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
                  <div className="mt-4 flex justify-center pt-4 border-t border-white/5">
                    <p className="text-sm">Pay <CurrencyText value={s.amount} className="font-bold text-white" /> directly</p>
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

      {/* Member Balance Summary */}
      {memberStats.length > 0 && (
        <section className="space-y-4">
          <SubHeading>Balance Summary</SubHeading>
          <div className="space-y-2">
            {memberStats.map((stats) => (
              <div key={stats.memberId} className="bg-[#141414] rounded-xl border border-white/5 overflow-hidden">
                <div className="flex items-center justify-between p-4">
                  <div>
                    <span className="text-sm text-white">{stats.memberName}</span>
                    <p className="text-[10px] text-neutral-600 mt-0.5">
                      Paid ₹{stats.totalSpends.toFixed(0)} • Share ₹{stats.totalExpense.toFixed(0)}
                    </p>
                  </div>
                  <CurrencyText value={stats.balance} className="text-sm font-bold" />
                </div>
                
                {/* Show obligation details */}
                {(stats.owesTo.length > 0 || stats.owedBy.length > 0) && (
                  <div className="px-4 pb-3 space-y-1">
                    {stats.owesTo.length > 0 && (
                      <p className="text-[10px] text-red-400">
                        Owes: {stats.owesTo.map(o => `₹${o.amount} to ${o.creditorName}`).join(', ')}
                      </p>
                    )}
                    {stats.owedBy.length > 0 && (
                      <p className="text-[10px] text-green-400">
                        Owed: {stats.owedBy.map(o => `₹${o.amount} by ${o.debtorName}`).join(', ')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="space-y-6 pt-6">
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
              className={settlements.length > 0 ? 'gold-glow' : 'opacity-50 cursor-not-allowed'}
              onClick={() => setShowConfirm(true)}
              disabled={settlements.length === 0}
            >
              Execute Settlement
            </Button>
          </>
        )}
      </div>
    </div>
  );
};
