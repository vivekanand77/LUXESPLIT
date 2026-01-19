
import React, { useState, useEffect } from 'react';
import { useApp } from '../store';
import { SubHeading } from '../components/Typography';
import { Button } from '../components/Button';
import { Check, Sparkles, Loader2, Plus, Minus, AlertCircle, X, Calendar } from 'lucide-react';
import { parseSmartExpense } from '../services/smartEntry';
import { Payment } from '../types';

export const AddExpenseScreen: React.FC = () => {
  const { activeMembers: members, setCurrentScreen, addExpense, activeRoom, showToast } = useApp();
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState('');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<string[]>([]);
  const [isSmartMode, setIsSmartMode] = useState(false);
  const [smartInput, setSmartInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Issue #3 Fix: Sync beneficiaries when members load or change
  // Initialize empty and update when members become available
  useEffect(() => {
    if (members.length > 0 && beneficiaries.length === 0) {
      // Only auto-populate if beneficiaries haven't been manually set
      setBeneficiaries(members.map(m => m.id));
    }
  }, [members]);

  // Date state - defaults to today
  const [expenseDate, setExpenseDate] = useState<string>(new Date().toISOString().split('T')[0]);

  const targetAmount = parseFloat(amount) || 0;
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);
  const isBalanced = Math.abs(totalPaid - targetAmount) < 0.01;
  const isValid = targetAmount > 0 && description.length > 0 && beneficiaries.length > 0 && payments.length > 0 && isBalanced;

  const toggleBeneficiary = (id: string) => {
    setBeneficiaries(prev =>
      prev.includes(id) ? prev.filter(b => b !== id) : [...prev, id]
    );
  };

  const addPayer = (memberId: string) => {
    if (payments.find(p => p.memberId === memberId)) return;

    // Auto-fill logic: if this is the first payer added and amount exists, fill it
    const newAmount = (payments.length === 0 && targetAmount > 0) ? targetAmount : 0;
    setPayments([...payments, { memberId, amount: newAmount }]);
  };

  const removePayer = (memberId: string) => {
    setPayments(payments.filter(p => p.memberId !== memberId));
  };

  const updatePayerAmount = (memberId: string, value: string) => {
    const numValue = parseFloat(value) || 0;
    setPayments(payments.map(p =>
      p.memberId === memberId ? { ...p, amount: numValue } : p
    ));
  };

  const [smartError, setSmartError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Issue #5 Fix: Local submitting state to prevent double-taps
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSmartEntry = async () => {
    if (!smartInput) return;
    setIsProcessing(true);
    setSmartError(null);

    try {
      // Use secure Firebase Function for AI parsing
      const data = await parseSmartExpense(
        smartInput,
        members.map(m => m.name)
      );

      // Apply parsed data to form
      if (data.amount) setAmount(data.amount.toString());
      if (data.description) setDescription(data.description);

      // Map payers
      if (data.payers && Array.isArray(data.payers)) {
        const mappedPayments: Payment[] = [];
        for (const payer of data.payers) {
          const foundMember = members.find(m => m.name.toLowerCase() === payer.name?.toLowerCase());
          if (foundMember) {
            mappedPayments.push({ memberId: foundMember.id, amount: payer.amount || 0 });
          }
        }
        if (mappedPayments.length > 0) setPayments(mappedPayments);
      }

      // Map beneficiaries
      const foundBeneficiaries = members
        .filter(m => data.beneficiaryNames?.some((bn: string) => bn.toLowerCase() === m.name.toLowerCase()))
        .map(m => m.id);

      if (foundBeneficiaries.length > 0) {
        setBeneficiaries(foundBeneficiaries);
      } else if (data.beneficiaryNames?.includes("everyone")) {
        setBeneficiaries(members.map(m => m.id));
      }

      setIsSmartMode(false);
    } catch (error) {
      console.error("Smart Entry failed", error);
      setSmartError(error instanceof Error ? error.message : 'Failed to process. Please try manually.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSubmit = async () => {
    // Issue #5 Fix: Prevent double-submission
    if (!isValid || !activeRoom || isSubmitting) return;
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const result = await addExpense({
      roomId: activeRoom.id,
      itemName: description,
      totalAmount: targetAmount,
      date: new Date(expenseDate).toISOString(),
      payments,
      beneficiaries
    });

      if (result.success) {
        showToast('Expense authorized successfully!', 'success');
        setCurrentScreen('dashboard');
      } else {
        setSubmitError(result.error || 'Failed to add expense');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const getMemberName = (id: string) => members.find(m => m.id === id)?.name || 'Unknown';

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-12">
      <div className="flex items-center justify-between">
        <SubHeading>Transaction Entry</SubHeading>
        <button
          onClick={() => setIsSmartMode(!isSmartMode)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all ${isSmartMode ? 'bg-[#D4AF37] border-[#D4AF37] text-black font-bold' : 'border-white/10 text-neutral-500'}`}
        >
          <Sparkles size={14} />
          <span className="text-[10px] uppercase tracking-wider">Smart Entry</span>
        </button>
      </div>

      {isSmartMode ? (
        <div className="space-y-4 bg-[#141414] p-6 rounded-2xl border border-[#D4AF37]/30 gold-glow animate-in zoom-in-95 duration-300">
          {/* Header with back button */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#D4AF37] uppercase tracking-widest font-semibold">Smart Entry Mode</span>
            <button
              onClick={() => {
                setIsSmartMode(false);
                setSmartInput('');
                setSmartError(null);
              }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full border border-white/10 text-neutral-400 hover:text-white hover:border-white/30 transition-all"
            >
              <X size={14} />
              <span className="text-xs">Cancel</span>
            </button>
          </div>

          <textarea
            className="w-full bg-transparent border-none text-white text-lg font-medium focus:ring-0 placeholder:text-neutral-700 p-0 resize-none h-24"
            placeholder="e.g. Alex paid 4500 for rent, split between Alex, Sam and Jordan..."
            value={smartInput}
            onChange={(e) => setSmartInput(e.target.value)}
            autoFocus
          />

          {/* Error message */}
          {smartError && (
            <div className="flex items-center gap-2 text-red-400 text-xs bg-red-500/10 p-3 rounded-lg">
              <AlertCircle size={14} />
              <span>{smartError}</span>
            </div>
          )}

          <div className="flex gap-3">
            <Button onClick={handleSmartEntry} disabled={isProcessing || !smartInput} className="flex-1">
              {isProcessing ? <Loader2 size={20} className="animate-spin" /> : "Analyze & Populate"}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <section className="space-y-6 bg-[#141414] p-6 rounded-2xl border border-white/5">
            <div className="space-y-1">
              <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-semibold">Purpose</label>
              <input
                type="text"
                placeholder="Monthly Provisioning"
                className="w-full bg-transparent border-none text-white text-xl font-medium focus:ring-0 placeholder:text-neutral-700 p-0"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="h-[0.5px] bg-white/10"></div>
            <div className="space-y-1">
              <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-semibold">Total Amount</label>
              <div className="flex items-center gap-2">
                <span className="text-3xl font-bold text-[#D4AF37]">₹</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  className="w-full bg-transparent border-none text-white text-4xl font-bold focus:ring-0 placeholder:text-neutral-800 p-0"
                  value={amount}
                  onChange={(e) => {
                    // Only allow numbers and decimal point
                    const value = e.target.value.replace(/[^0-9.]/g, '');
                    // Prevent multiple decimal points
                    const parts = value.split('.');
                    if (parts.length > 2) return;
                    setAmount(value);
                  }}
                />
              </div>
            </div>
            <div className="h-[0.5px] bg-white/10"></div>
            <div className="space-y-1">
              <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-semibold">Date</label>
              <div className="flex items-center gap-3">
                <Calendar size={20} className="text-[#D4AF37]" />
                <input
                  type="date"
                  className="flex-1 bg-transparent border-none text-white text-lg font-medium focus:ring-0 p-0 [color-scheme:dark]"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  max={new Date().toISOString().split('T')[0]}
                />
              </div>
            </div>
          </section>

          {/* Payers Section - Multiple Payers Support */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <SubHeading>Who Paid?</SubHeading>
              {targetAmount > 0 && (
                <span className={`text-xs font-semibold ${isBalanced ? 'text-green-500' : 'text-orange-500'}`}>
                  ₹{totalPaid.toFixed(0)} / ₹{targetAmount.toFixed(0)}
                </span>
              )}
            </div>

            {/* Select payer buttons */}
            <div className="flex flex-wrap gap-2">
              {members.map(member => {
                const isPayer = payments.find(p => p.memberId === member.id);
                return (
                  <button
                    key={member.id}
                    onClick={() => isPayer ? removePayer(member.id) : addPayer(member.id)}
                    className={`px-4 py-2 rounded-full border text-xs font-semibold transition-all ${isPayer
                      ? 'border-[#D4AF37] text-[#D4AF37] bg-[#D4AF37]/5'
                      : 'border-white/5 bg-[#141414] text-neutral-500'
                      }`}
                  >
                    {isPayer ? <Minus size={12} className="inline mr-1" /> : <Plus size={12} className="inline mr-1" />}
                    {member.name}
                  </button>
                );
              })}
            </div>

            {/* Payment amount inputs */}
            {payments.length > 0 && (
              <div className="space-y-3">
                {payments.map(payment => (
                  <div key={payment.memberId} className="flex items-center gap-3 bg-[#141414] p-4 rounded-xl border border-white/5">
                    <div className="flex-1">
                      <span className="text-sm text-white font-medium">{getMemberName(payment.memberId)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[#D4AF37]">₹</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        className="w-24 bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-white text-right focus:border-[#D4AF37]/50 focus:outline-none"
                        value={payment.amount || ''}
                        onChange={(e) => {
                          // Only allow numbers and decimal point
                          const value = e.target.value.replace(/[^0-9.]/g, '');
                          const parts = value.split('.');
                          if (parts.length > 2) return;
                          updatePayerAmount(payment.memberId, value);
                        }}
                        placeholder="0"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Validation warning */}
            {targetAmount > 0 && payments.length > 0 && !isBalanced && (
              <div className="flex items-center gap-2 text-orange-500 text-xs bg-orange-500/10 p-3 rounded-lg">
                <AlertCircle size={14} />
                <span>Payment total must equal ₹{targetAmount.toFixed(0)} (currently ₹{totalPaid.toFixed(0)})</span>
              </div>
            )}
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <SubHeading>Beneficiaries</SubHeading>
              <div className="flex gap-2">
                <button
                  onClick={() => setBeneficiaries(members.map(m => m.id))}
                  className="text-[10px] text-[#D4AF37] uppercase tracking-widest font-bold hover:opacity-70 transition-opacity"
                >
                  Everyone
                </button>
                <span className="text-neutral-800 text-[10px]">|</span>
                <button
                  onClick={() => setBeneficiaries([])}
                  className="text-[10px] text-neutral-600 uppercase tracking-widest font-bold hover:opacity-70 transition-opacity"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {members.map(member => (
                <button
                  key={member.id}
                  onClick={() => toggleBeneficiary(member.id)}
                  className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${beneficiaries.includes(member.id)
                    ? 'border-[#D4AF37]/40 bg-[#D4AF37]/5'
                    : 'border-white/5 bg-[#141414]'
                    }`}
                >
                  <div className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${beneficiaries.includes(member.id) ? 'bg-[#D4AF37]' : 'bg-neutral-800 border border-white/5'
                    }`}>
                    {beneficiaries.includes(member.id) && <Check size={12} className="text-black" />}
                  </div>
                  <span className={`text-sm font-medium ${beneficiaries.includes(member.id) ? 'text-white' : 'text-neutral-500'}`}>
                    {member.name}
                  </span>
                </button>
              ))}
            </div>
            {beneficiaries.length > 0 && targetAmount > 0 && (
              <p className="text-xs text-neutral-500 text-center">
                Each pays: ₹{Math.round((targetAmount / beneficiaries.length) * 100) / 100}
              </p>
            )}
          </section>

          {/* Submit Error Display */}
          {submitError && (
            <div className="flex items-center gap-2 text-red-400 text-xs bg-red-500/10 p-4 rounded-xl border border-red-500/20">
              <AlertCircle size={16} />
              <span>{submitError}</span>
            </div>
          )}

          {/* Validation Feedback */}
          {!isValid && (
            <div className="space-y-2 mb-4">
              {description.length === 0 && (
                <p className="text-xs text-orange-500 flex items-center gap-1.5">
                  <AlertCircle size={12} />
                  <span>Please enter a specific purpose (e.g. "Dinner", "Groceries")</span>
                </p>
              )}
              {targetAmount === 0 && (
                <p className="text-xs text-orange-500 flex items-center gap-1.5">
                  <AlertCircle size={12} />
                  <span>Please enter a total amount greater than 0</span>
                </p>
              )}
              {payments.length === 0 && (
                <p className="text-xs text-orange-500 flex items-center gap-1.5">
                  <AlertCircle size={12} />
                  <span>Select who paid for this expense</span>
                </p>
              )}
              {beneficiaries.length === 0 && (
                <p className="text-xs text-orange-500 flex items-center gap-1.5">
                  <AlertCircle size={12} />
                  <span>Select who this expense is for (beneficiaries)</span>
                </p>
              )}
              {!isBalanced && targetAmount > 0 && (
                <p className="text-xs text-orange-500 flex items-center gap-1.5">
                  <AlertCircle size={12} />
                  <span>Split mismatch: Paid ₹{totalPaid} vs Total ₹{targetAmount}</span>
                </p>
              )}
            </div>
          )}

          <Button
            disabled={!isValid || isSubmitting}
            className={(!isValid || isSubmitting) ? 'opacity-30 cursor-not-allowed grayscale' : 'gold-glow'}
            onClick={handleSubmit}
          >
            {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : 'Authorize Entry'}
          </Button>
        </>
      )}
    </div>
  );
};
