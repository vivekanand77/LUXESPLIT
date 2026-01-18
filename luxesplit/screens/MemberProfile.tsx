
import React, { useState } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading, CurrencyText } from '../components/Typography';
import { Button } from '../components/Button';
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronUp,
  Receipt,
  ArrowRight
} from 'lucide-react';
import { MemberStats, Obligation } from '../types';

/**
 * MEMBER PROFILE SCREEN
 * 
 * This component displays a member's financial position using the obligation-based model.
 * 
 * IMPORTANT: All values are computed dynamically from obligation records.
 * NO net balances, deficits, or surpluses are stored in the database.
 * 
 * Why dynamic computation?
 * 1. Transparency: Every amount can be traced to specific expenses
 * 2. Accuracy: No risk of balance drift from merged/netted values
 * 3. Auditability: Complete history of who owes what and why
 * 4. Flexibility: Easy to add partial settlements without complex recalculations
 */

interface MemberProfileScreenProps {
  memberId: string;
  onBack: () => void;
}

export const MemberProfileScreen: React.FC<MemberProfileScreenProps> = ({ memberId, onBack }) => {
  const { memberStats, expenses } = useApp();
  const [expandedSection, setExpandedSection] = useState<'given' | 'received' | null>(null);
  const [expandedObligation, setExpandedObligation] = useState<string | null>(null);

  // Find the member's stats (contains dynamically computed obligations)
  const stats = memberStats.find(s => s.memberId === memberId);

  if (!stats) {
    return (
      <div className="p-8 text-center">
        <p className="text-neutral-500">Member not found</p>
        <Button onClick={onBack} className="mt-4">Go Back</Button>
      </div>
    );
  }

  /**
   * SURPLUS CALCULATION (Benefits Given)
   * 
   * Computed dynamically as: SUM of all amounts where this member is the CREDITOR
   * This represents money others owe to this member.
   * 
   * Source: stats.owedBy (obligations where creditorId === memberId)
   * These are NOT stored as a single balance - they are derived from individual obligations.
   */
  const totalSurplus = stats.owedBy.reduce((sum, o) => sum + o.amount, 0);

  /**
   * DEFICIT CALCULATION (Benefits Received)
   * 
   * Computed dynamically as: SUM of all amounts where this member is the DEBTOR
   * This represents money this member owes to others.
   * 
   * Source: stats.owesTo (obligations where debtorId === memberId)
   * These are NOT stored as a single balance - they are derived from individual obligations.
   */
  const totalDeficit = stats.owesTo.reduce((sum, o) => sum + o.amount, 0);

  /**
   * NET POSITION (Display Only)
   * 
   * This is ONLY for UI display purposes. It is NEVER stored in the database.
   * All settlement logic operates on individual obligations, not this net value.
   * 
   * Positive = Member is owed money (net creditor)
   * Negative = Member owes money (net debtor)
   */
  const netPosition = totalSurplus - totalDeficit;

  // Group obligations by expense for drill-down
  const groupObligationsByExpense = (obligations: Obligation[]) => {
    const grouped = new Map<string, { expense: string; obligations: Obligation[] }>();

    for (const o of obligations) {
      if (!grouped.has(o.expenseId)) {
        grouped.set(o.expenseId, { expense: o.expenseDescription, obligations: [] });
      }
      grouped.get(o.expenseId)!.obligations.push(o);
    }

    return Array.from(grouped.values());
  };

  const surplusByExpense = groupObligationsByExpense(stats.owedBy);
  const deficitByExpense = groupObligationsByExpense(stats.owesTo);

  const toggleSection = (section: 'given' | 'received') => {
    setExpandedSection(expandedSection === section ? null : section);
    setExpandedObligation(null);
  };

  const toggleObligation = (id: string) => {
    setExpandedObligation(expandedObligation === id ? null : id);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={onBack}
          className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors"
        >
          <ArrowLeft size={20} className="text-neutral-400" />
        </button>
        <div>
          <Heading>{stats.memberName}</Heading>
          <p className="text-neutral-500 text-sm">Financial Profile</p>
        </div>
      </div>

      {/* Summary Cards - Display Only, Never Stored */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-4 glass rounded-2xl border border-white/10 animate-scale">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp size={14} className="text-green-500" />
            <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold">Surplus</span>
          </div>
          <CurrencyText value={totalSurplus} className="text-lg font-bold text-green-500" />
        </div>

        <div className="p-4 glass rounded-2xl border border-white/10 animate-scale [animation-delay:100ms]">
          <div className="flex items-center gap-2 mb-2">
            <TrendingDown size={14} className="text-red-500" />
            <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold">Deficit</span>
          </div>
          <CurrencyText value={totalDeficit} className="text-lg font-bold text-red-500" />
        </div>

        <div className="p-4 glass rounded-2xl border border-[#D4AF37]/20 animate-scale [animation-delay:200ms]">
          <div className="flex items-center gap-2 mb-2">
            <Receipt size={14} className="text-[#D4AF37]" />
            <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold">Net</span>
          </div>
          <CurrencyText value={netPosition} className="text-lg font-bold" />
        </div>
      </div>

      {/* Notice about dynamic computation */}
      <div className="p-3 bg-blue-500/10 rounded-lg border border-blue-500/20">
        <p className="text-[10px] text-blue-400 text-center">
          💡 All values computed from individual obligations. Click any section to drill down.
        </p>
      </div>

      {/* A. Benefits Given (Surplus) - Where member is creditor */}
      <section className="space-y-3">
        <button
          onClick={() => toggleSection('given')}
          className="w-full flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-green-500/10 flex items-center justify-center">
              <TrendingUp size={16} className="text-green-500" />
            </div>
            <div className="text-left">
              <SubHeading>Benefits Given</SubHeading>
              <p className="text-[10px] text-neutral-600">
                {stats.owedBy.length} obligation{stats.owedBy.length !== 1 ? 's' : ''} from {surplusByExpense.length} expense{surplusByExpense.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CurrencyText value={totalSurplus} className="text-sm font-bold text-green-500" />
            {expandedSection === 'given' ? <ChevronUp size={16} className="text-neutral-500" /> : <ChevronDown size={16} className="text-neutral-500" />}
          </div>
        </button>

        {expandedSection === 'given' && (
          <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
            {stats.owedBy.length === 0 ? (
              <div className="p-4 bg-[#141414] rounded-xl border border-white/5 text-center">
                <p className="text-neutral-600 text-sm">No benefits given yet</p>
              </div>
            ) : (
              surplusByExpense.map((group) => (
                <div key={group.expense} className="bg-[#141414] rounded-xl border border-white/5 overflow-hidden">
                  <button
                    onClick={() => toggleObligation(group.expense)}
                    className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
                  >
                    <div className="text-left">
                      <p className="text-sm font-medium text-white">{group.expense}</p>
                      <p className="text-[10px] text-neutral-600">
                        {group.obligations.length} debtor{group.obligations.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <CurrencyText
                        value={group.obligations.reduce((sum, o) => sum + o.amount, 0)}
                        className="text-sm font-bold text-green-500"
                      />
                      {expandedObligation === group.expense ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </div>
                  </button>

                  {expandedObligation === group.expense && (
                    <div className="px-4 pb-4 space-y-2 bg-black/20">
                      {group.obligations.map((o, idx) => (
                        <div key={idx} className="flex items-center justify-between py-2 px-3 bg-white/5 rounded-lg">
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-neutral-300">{o.debtorName}</span>
                            <ArrowRight size={12} className="text-neutral-600" />
                            <span className="text-sm text-green-400">You</span>
                          </div>
                          <CurrencyText value={o.amount} className="text-sm font-medium text-green-500" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* B. Benefits Received (Deficit) - Where member is debtor */}
      <section className="space-y-3">
        <button
          onClick={() => toggleSection('received')}
          className="w-full flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-red-500/10 flex items-center justify-center">
              <TrendingDown size={16} className="text-red-500" />
            </div>
            <div className="text-left">
              <SubHeading>Benefits Received</SubHeading>
              <p className="text-[10px] text-neutral-600">
                {stats.owesTo.length} obligation{stats.owesTo.length !== 1 ? 's' : ''} from {deficitByExpense.length} expense{deficitByExpense.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CurrencyText value={totalDeficit} className="text-sm font-bold text-red-500" />
            {expandedSection === 'received' ? <ChevronUp size={16} className="text-neutral-500" /> : <ChevronDown size={16} className="text-neutral-500" />}
          </div>
        </button>

        {expandedSection === 'received' && (
          <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
            {stats.owesTo.length === 0 ? (
              <div className="p-4 bg-[#141414] rounded-xl border border-white/5 text-center">
                <p className="text-neutral-600 text-sm">No benefits received yet</p>
              </div>
            ) : (
              deficitByExpense.map((group) => (
                <div key={group.expense} className="bg-[#141414] rounded-xl border border-white/5 overflow-hidden">
                  <button
                    onClick={() => toggleObligation(`deficit_${group.expense}`)}
                    className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
                  >
                    <div className="text-left">
                      <p className="text-sm font-medium text-white">{group.expense}</p>
                      <p className="text-[10px] text-neutral-600">
                        {group.obligations.length} creditor{group.obligations.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <CurrencyText
                        value={group.obligations.reduce((sum, o) => sum + o.amount, 0)}
                        className="text-sm font-bold text-red-500"
                      />
                      {expandedObligation === `deficit_${group.expense}` ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </div>
                  </button>

                  {expandedObligation === `deficit_${group.expense}` && (
                    <div className="px-4 pb-4 space-y-2 bg-black/20">
                      {group.obligations.map((o, idx) => (
                        <div key={idx} className="flex items-center justify-between py-2 px-3 bg-white/5 rounded-lg">
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-red-400">You</span>
                            <ArrowRight size={12} className="text-neutral-600" />
                            <span className="text-sm text-neutral-300">{o.creditorName}</span>
                          </div>
                          <CurrencyText value={o.amount} className="text-sm font-medium text-red-500" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* D. Summary Section - DISPLAY ONLY, NEVER STORED */}
      <section className="space-y-4 pt-4 border-t border-white/5">
        <div className="flex items-center justify-between">
          <SubHeading>Position Summary</SubHeading>
          <span className="text-[9px] text-neutral-600 uppercase tracking-widest">Computed Live</span>
        </div>

        <div className="glass rounded-2xl border border-white/10 overflow-hidden animate-scale">
          <div className="p-4 flex items-center justify-between border-b border-white/5">
            <span className="text-sm text-neutral-400">Total Given (Surplus)</span>
            <CurrencyText value={totalSurplus} className="text-sm font-bold text-green-500" />
          </div>
          <div className="p-4 flex items-center justify-between border-b border-white/5">
            <span className="text-sm text-neutral-400">Total Owed (Deficit)</span>
            <CurrencyText value={totalDeficit} className="text-sm font-bold text-red-500" />
          </div>
          <div className="p-4 flex items-center justify-between bg-[#D4AF37]/5">
            <span className="text-sm text-white font-medium">Net Position</span>
            <CurrencyText value={netPosition} className="text-lg font-bold" />
          </div>
        </div>

        {/* Explanation of computation */}
        <div className="p-4 bg-white/5 rounded-xl border border-white/10">
          <p className="text-[10px] text-neutral-500 leading-relaxed">
            <strong className="text-neutral-400">How this is calculated:</strong><br />
            • Surplus = Sum of amounts where you are the creditor ({stats.owedBy.length} obligations)<br />
            • Deficit = Sum of amounts where you are the debtor ({stats.owesTo.length} obligations)<br />
            • Net = Surplus − Deficit (display only, not stored)
          </p>
        </div>
      </section>

      <Button onClick={onBack} variant="secondary" className="w-full">
        Back to Dashboard
      </Button>
    </div>
  );
};
