
import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading, CurrencyText } from '../components/Typography';
import { Button } from '../components/Button';
import { ArrowRight, Receipt, Loader2, AlertTriangle, ChevronDown, ChevronUp, Lock, Bell, Check, Zap, List, CheckCircle2, CircleDollarSign, User } from 'lucide-react';
import { subscribeToSettlementConfirmations, confirmSettlement, calculateConfirmedAmounts, getPendingAmount } from '../services/firestore';
import { SettlementConfirmation, CreditorSettlementGroup, DebtorDetail, Settlement } from '../types';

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
    user,
    activeRoom,
    confirmations, // Use global confirmations
    allRoomMembers,
    showToast
  } = useApp();
  const [showConfirm, setShowConfirm] = useState(false);
  const [expandedSettlement, setExpandedSettlement] = useState<number | null>(null);
  const [expandedCreditor, setExpandedCreditor] = useState<string | null>(null);
  const [reminderSent, setReminderSent] = useState<Record<string, boolean>>({});
  const [useOptimized, setUseOptimized] = useState(true);
  const [confirmingPayment, setConfirmingPayment] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'personal' | 'creditor'>('personal'); // Toggle between personal and creditor-centric view

  // Calculate confirmed amounts map for UI display purposes (if we still want to show "Confirmed" labels)
  const confirmedAmountsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const conf of confirmations) {
      const key = `${conf.debtorId}_${conf.creditorId}`;
      map.set(key, (map.get(key) || 0) + conf.amount);
    }
    return map;
  }, [confirmations]);

  // Get current user's member ID
  const currentMemberId = currentRoomMember?.memberId;
  const currentUserId = user?.uid;

  // Use either optimized or full settlements based on toggle
  const activeSettlements = useOptimized ? optimizedSettlements : settlements;

  // Filter settlements to only show ones involving the current user
  const mySettlements = activeSettlements.filter(s =>
    s.fromId === currentMemberId || s.toId === currentMemberId
  );

  // Create creditor-centric grouping of all settlements
  const creditorGroups = useMemo((): CreditorSettlementGroup[] => {
    const groupMap = new Map<string, CreditorSettlementGroup>();

    for (const settlement of activeSettlements) {
      const { toId: creditorId, to: creditorName, fromId: debtorId, from: debtorName, amount, obligations } = settlement;

      if (!groupMap.has(creditorId)) {
        groupMap.set(creditorId, {
          creditorId,
          creditorName,
          totalOwed: 0,
          confirmedAmount: 0,
          remainingAmount: 0,
          debtors: []
        });
      }

      const group = groupMap.get(creditorId)!;
      const confirmedForPair = confirmedAmountsMap.get(`${debtorId}_${creditorId}`) || 0;

      // Since 'amount' from store is now 'Net' (gross - confirmed),
      // the remaining amount is exactly the 'amount' from the store.
      const remaining = amount;
      const gross = amount + confirmedForPair;

      group.totalOwed += gross;
      group.confirmedAmount += confirmedForPair;
      group.remainingAmount += remaining;

      group.debtors.push({
        debtorId,
        debtorName,
        amount: gross, // Show gross amount as what they originally owed
        confirmedAmount: confirmedForPair,
        remainingAmount: remaining,
        obligations: obligations || [],
        isConfirmed: remaining < 0.01
      });
    }

    return Array.from(groupMap.values()).sort((a, b) => b.remainingAmount - a.remainingAmount);
  }, [activeSettlements, confirmedAmountsMap]);

  // Get groups where current user is the creditor (can confirm payments)
  const myCreditorGroups = creditorGroups.filter(g => g.creditorId === currentMemberId);

  // Get current user's stats only
  const myStats = memberStats.find(s => s.memberId === currentMemberId);

  const handleExecuteSettlement = async () => {
    await executeSettlement();
    setShowConfirm(false);
  };

  const handleSendReminder = async (settlement: Settlement) => {
    if (!settlement.fromId || !settlement.toId) return;

    const key = `${settlement.fromId}-${settlement.toId}`;
    if (reminderSent[key]) return;

    // Look up the debtor's userId from their memberId
    // settlement.fromId is the memberId of the debtor (person who owes money)
    const debtorRoomMember = allRoomMembers.find(rm => rm.memberId === settlement.fromId);
    if (!debtorRoomMember) {
      showToast('Could not find member to send reminder to', 'error');
      return;
    }

    const obligationIds = settlement.obligations?.map(o => o.id) || [];
    const result = await sendReminder(
      debtorRoomMember.userId, // Use userId instead of memberId
      settlement.from,
      obligationIds,
      settlement.amount
    );

    if (result.success) {
      showToast(`Reminder sent to ${settlement.from}`, 'success');
      setReminderSent(prev => ({ ...prev, [key]: true }));
      setTimeout(() => {
        setReminderSent(prev => ({ ...prev, [key]: false }));
      }, 5000);
    } else {
      showToast(result.error || 'Failed to send reminder', 'error');
    }
  };

  const handleConfirmPayment = async (debtorId: string, debtorName: string, amount: number, obligationIds: string[]) => {
    if (!activeRoom?.id || !currentMemberId) return;

    const key = `${debtorId}_${currentMemberId}`;
    setConfirmingPayment(key);

    try {
      await confirmSettlement(
        activeRoom.id,
        debtorId,
        debtorName,
        currentMemberId,  // Pass creditor's member ID for consistent lookup
        amount,
        obligationIds
      );
    } catch (error) {
      console.error('Failed to confirm payment:', error);
    } finally {
      setConfirmingPayment(null);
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

  const toggleCreditorExpanded = (creditorId: string) => {
    setExpandedCreditor(expandedCreditor === creditorId ? null : creditorId);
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

      {/* View Mode Toggle - Personal vs Creditor View */}
      <div className="flex p-1 bg-white/5 rounded-2xl border border-white/10 mb-8 animate-scale">
        <button
          onClick={() => setViewMode('personal')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest transition-all tap-highlight flex items-center justify-center gap-2 ${viewMode === 'personal' ? 'bg-[#D4AF37] text-black shadow-lg shadow-[#D4AF37]/20 scale-[1.02]' : 'text-neutral-500 hover:text-white'}`}
        >
          <User size={14} />
          My Transfers
        </button>
        <button
          onClick={() => setViewMode('creditor')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest transition-all tap-highlight flex items-center justify-center gap-2 ${viewMode === 'creditor' ? 'bg-[#D4AF37] text-black shadow-lg shadow-[#D4AF37]/20 scale-[1.02]' : 'text-neutral-500 hover:text-white'}`}
        >
          <CircleDollarSign size={14} />
          Confirm Payments
        </button>
      </div>

      {/* PERSONAL VIEW - Your Transfers */}
      {viewMode === 'personal' && (
        <section className="space-y-4">
          {/* Toggle between optimized and detailed view */}
          <div className="flex items-center justify-between">
            <SubHeading>Your Transfers</SubHeading>
            <div className="flex items-center gap-2 bg-[#141414] rounded-lg p-1 border border-white/5">
              <button
                onClick={() => setUseOptimized(true)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${useOptimized
                  ? 'bg-[#D4AF37]/20 text-[#D4AF37]'
                  : 'text-neutral-500 hover:text-neutral-300'
                  }`}
              >
                <Zap size={12} />
                Smart
              </button>
              <button
                onClick={() => setUseOptimized(false)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${!useOptimized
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
            <div className="p-8 glass rounded-3xl border border-white/10 text-center animate-scale">
              <SubHeading className="mb-2 text-white">Registry Clear</SubHeading>
              <p className="text-neutral-500 text-sm">All obligations have been settled. Your registry is immaculate.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {mySettlements.map((s, idx) => (
                <div
                  key={idx}
                  className="glass p-6 rounded-3xl border border-white/10 space-y-4 ios-shadow animate-scale"
                  style={{ animationDelay: `${idx * 100}ms` }}
                >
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
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${reminderSent[`${s.fromId}-${s.toId}`]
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
      )}

      {/* CREDITOR VIEW - Confirm Payments You're Owed */}
      {viewMode === 'creditor' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <SubHeading>Payments Owed to You</SubHeading>
          </div>

          {myCreditorGroups.length === 0 || myCreditorGroups.every(g => g.remainingAmount < 0.01) ? (
            <div className="p-6 glass rounded-2xl border border-white/10 flex flex-col gap-2 animate-scale">
              <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-green-500/10 flex items-center justify-center">
                <CheckCircle2 size={24} className="text-green-400" />
              </div>
              <p className="text-neutral-500">
                {myCreditorGroups.length === 0
                  ? 'No one owes you money right now'
                  : 'All payments confirmed! 🎉'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {myCreditorGroups.map((group) => (
                <div key={group.creditorId} className="bg-[#141414] rounded-2xl border border-white/5 overflow-hidden">
                  {/* Creditor summary header */}
                  <div className="p-4 border-b border-white/5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-neutral-500 uppercase tracking-widest mb-1">Total Owed to You</p>
                        <CurrencyText value={group.totalOwed} className="text-xl font-bold text-white" />
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-neutral-500 mb-1">
                          {group.confirmedAmount > 0 ? 'Confirmed' : 'Pending'}
                        </p>
                        {group.confirmedAmount > 0 && (
                          <p className="text-sm text-green-400">
                            <CurrencyText value={group.confirmedAmount} className="text-green-400" /> received
                          </p>
                        )}
                        {group.remainingAmount > 0.01 && (
                          <p className="text-sm text-yellow-400">
                            <CurrencyText value={group.remainingAmount} className="text-yellow-400" /> pending
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Individual debtors */}
                  <div className="divide-y divide-white/5">
                    {group.debtors.map((debtor) => {
                      const pairKey = `${debtor.debtorId}_${group.creditorId}`;
                      const isConfirming = confirmingPayment === pairKey;
                      const hasPending = debtor.remainingAmount > 0.01;

                      return (
                        <div key={debtor.debtorId} className="p-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
                                <User size={18} className="text-neutral-400" />
                              </div>
                              <div>
                                <p className="font-medium text-white">{debtor.debtorName}</p>
                                <p className="text-xs text-neutral-500">
                                  Owes you <CurrencyText value={debtor.amount} className="text-neutral-400" />
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {debtor.isConfirmed ? (
                                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500/20 text-green-400 rounded-lg text-xs font-medium">
                                  <CheckCircle2 size={14} />
                                  Confirmed
                                </div>
                              ) : hasPending ? (
                                <button
                                  onClick={() => handleConfirmPayment(
                                    debtor.debtorId,
                                    debtor.debtorName,
                                    debtor.remainingAmount,
                                    debtor.obligations.map(o => o.id)
                                  )}
                                  disabled={isConfirming}
                                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#D4AF37]/20 text-[#D4AF37] hover:bg-[#D4AF37]/30 rounded-lg text-xs font-medium transition-all"
                                >
                                  {isConfirming ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : (
                                    <>
                                      <Check size={14} />
                                      Confirm <CurrencyText value={debtor.remainingAmount} className="text-[#D4AF37]" />
                                    </>
                                  )}
                                </button>
                              ) : null}
                            </div>
                          </div>

                          {/* Show partial confirmation progress */}
                          {debtor.confirmedAmount > 0 && debtor.remainingAmount > 0.01 && (
                            <div className="mt-3 bg-white/5 rounded-lg p-2">
                              <div className="flex justify-between text-xs mb-1">
                                <span className="text-neutral-500">Payment progress</span>
                                <span className="text-neutral-400">
                                  <CurrencyText value={debtor.confirmedAmount} className="text-neutral-400" /> / <CurrencyText value={debtor.amount} className="text-neutral-400" />
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-green-500 rounded-full transition-all"
                                  style={{ width: `${(debtor.confirmedAmount / debtor.amount) * 100}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Expandable obligation details */}
                          {debtor.obligations.length > 0 && (
                            <>
                              <button
                                onClick={() => toggleCreditorExpanded(`${group.creditorId}_${debtor.debtorId}`)}
                                className="w-full mt-3 py-2 flex items-center justify-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-300 transition-colors"
                              >
                                <span>View {debtor.obligations.length} expense{debtor.obligations.length > 1 ? 's' : ''}</span>
                                {expandedCreditor === `${group.creditorId}_${debtor.debtorId}`
                                  ? <ChevronUp size={14} />
                                  : <ChevronDown size={14} />}
                              </button>

                              {expandedCreditor === `${group.creditorId}_${debtor.debtorId}` && (
                                <div className="mt-2 space-y-1.5 animate-in slide-in-from-top-2 duration-200">
                                  {debtor.obligations.map((obligation, oIdx) => (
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
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Your Balance Summary - show in both views */}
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
