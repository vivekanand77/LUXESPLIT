import React, { useState, useMemo } from 'react';
import { useApp } from '../store';
import { Heading, SubHeading, CurrencyText } from '../components/Typography';
import { 
  Calendar, 
  User, 
  ChevronDown, 
  ChevronUp, 
  X, 
  Plus,
  Filter,
  Search,
  Clock,
  Users,
  Receipt
} from 'lucide-react';
import { Expense, Member } from '../types';

interface ExpenseDetailModalProps {
  expense: Expense;
  members: Member[];
  onClose: () => void;
}

const ExpenseDetailModal: React.FC<ExpenseDetailModalProps> = ({ expense, members, onClose }) => {
  const getMemberName = (memberId: string) => {
    return members.find(m => m.id === memberId)?.name || 'Unknown';
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal Content */}
      <div className="relative w-full max-w-md glass rounded-3xl border border-white/10 overflow-hidden animate-scale">
        {/* Header */}
        <div className="p-6 border-b border-white/10 flex items-start justify-between">
          <div className="flex-1 pr-4">
            <h2 className="text-xl font-bold text-white mb-1">{expense.itemName}</h2>
            <p className="text-xs text-neutral-500 flex items-center gap-1">
              <Calendar size={12} />
              {formatDate(expense.date)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors"
          >
            <X size={18} className="text-neutral-400" />
          </button>
        </div>

        {/* Amount */}
        <div className="p-6 border-b border-white/10 bg-[#D4AF37]/5">
          <span className="text-[10px] text-neutral-500 uppercase tracking-widest block mb-1">Total Amount</span>
          <Heading className="text-4xl text-[#D4AF37]">₹{expense.totalAmount.toLocaleString()}</Heading>
        </div>

        {/* Payers */}
        <div className="p-6 border-b border-white/10">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-full bg-[#D4AF37]/20 flex items-center justify-center">
              <Receipt size={14} className="text-[#D4AF37]" />
            </div>
            <span className="text-sm font-semibold text-white">Paid By</span>
          </div>
          <div className="space-y-2">
            {expense.payments.map((payment, idx) => (
              <div 
                key={idx}
                className="flex items-center justify-between p-3 rounded-xl bg-white/5"
              >
                <span className="text-sm text-white">{getMemberName(payment.memberId)}</span>
                <span className="text-sm font-bold text-[#D4AF37]">₹{payment.amount.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Beneficiaries */}
        <div className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
              <Users size={14} className="text-neutral-400" />
            </div>
            <span className="text-sm font-semibold text-white">Split Among</span>
            <span className="text-xs text-neutral-500">({expense.beneficiaries.length} members)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {expense.beneficiaries.map((beneficiaryId, idx) => {
              const perPersonShare = expense.totalAmount / expense.beneficiaries.length;
              return (
                <div 
                  key={idx}
                  className="px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                >
                  <span className="text-sm text-white">{getMemberName(beneficiaryId)}</span>
                  <span className="text-[10px] text-neutral-500 block">₹{perPersonShare.toFixed(0)} share</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Close button */}
        <div className="p-4 border-t border-white/10">
          <button
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export const ExpenseHistoryScreen: React.FC = () => {
  const { expenses, members, setCurrentScreen } = useApp();
  
  // Filter states
  const [selectedMember, setSelectedMember] = useState<string>('all');
  const [dateRange, setDateRange] = useState<'all' | 'week' | 'month' | 'custom'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');

  // Filter and sort expenses
  const filteredExpenses = useMemo(() => {
    let result = [...expenses];

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(exp => 
        exp.itemName.toLowerCase().includes(query)
      );
    }

    // Filter by member (payer or beneficiary)
    if (selectedMember !== 'all') {
      result = result.filter(exp => 
        exp.payments.some(p => p.memberId === selectedMember) ||
        exp.beneficiaries.includes(selectedMember)
      );
    }

    // Filter by date range
    if (dateRange !== 'all') {
      const now = new Date();
      let startDate = new Date();
      
      if (dateRange === 'week') {
        startDate.setDate(now.getDate() - 7);
      } else if (dateRange === 'month') {
        startDate.setMonth(now.getMonth() - 1);
      }

      result = result.filter(exp => new Date(exp.date) >= startDate);
    }

    // Sort
    result.sort((a, b) => {
      switch (sortOrder) {
        case 'newest':
          return new Date(b.date).getTime() - new Date(a.date).getTime();
        case 'oldest':
          return new Date(a.date).getTime() - new Date(b.date).getTime();
        case 'highest':
          return b.totalAmount - a.totalAmount;
        case 'lowest':
          return a.totalAmount - b.totalAmount;
        default:
          return 0;
      }
    });

    return result;
  }, [expenses, searchQuery, selectedMember, dateRange, sortOrder]);

  // Stats
  const totalFilteredAmount = filteredExpenses.reduce((sum, exp) => sum + exp.totalAmount, 0);

  const getMemberName = (memberId: string) => {
    return members.find(m => m.id === memberId)?.name || 'Unknown';
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
      });
    }
  };

  // Group expenses by date
  const groupedExpenses = useMemo(() => {
    const groups: { [key: string]: Expense[] } = {};
    
    filteredExpenses.forEach(expense => {
      const dateKey = new Date(expense.date).toDateString();
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(expense);
    });

    return Object.entries(groups).map(([dateKey, exps]) => ({
      date: dateKey,
      expenses: exps,
      total: exps.reduce((sum, e) => sum + e.totalAmount, 0)
    }));
  }, [filteredExpenses]);

  return (
    <div className="space-y-6 animate-screen pb-12">
      {/* Header Stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="p-5 glass rounded-2xl border border-white/5 animate-scale">
          <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Transactions</span>
          <Heading className="text-2xl mt-1">{filteredExpenses.length}</Heading>
        </div>
        <div className="p-5 glass rounded-2xl border border-white/5 animate-scale [animation-delay:100ms]">
          <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Total Value</span>
          <Heading className="text-2xl mt-1 text-[#D4AF37]">₹{totalFilteredAmount.toLocaleString()}</Heading>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative animate-scale [animation-delay:150ms]">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500" />
        <input
          type="text"
          placeholder="Search expenses..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-12 pr-12 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D4AF37]/50 transition-colors"
        />
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-lg transition-colors ${showFilters ? 'bg-[#D4AF37]/20 text-[#D4AF37]' : 'text-neutral-500 hover:text-white'}`}
        >
          <Filter size={16} />
        </button>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div className="glass rounded-2xl border border-white/10 p-4 space-y-4 animate-scale">
          {/* Member Filter */}
          <div>
            <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold mb-2 block">
              Filter by Member
            </label>
            <select
              value={selectedMember}
              onChange={(e) => setSelectedMember(e.target.value)}
              className="w-full p-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:border-[#D4AF37]/50"
            >
              <option value="all">All Members</option>
              {members.map(member => (
                <option key={member.id} value={member.id}>{member.name}</option>
              ))}
            </select>
          </div>

          {/* Date Range Filter */}
          <div>
            <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold mb-2 block">
              Date Range
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { value: 'all', label: 'All' },
                { value: 'week', label: '7 Days' },
                { value: 'month', label: '30 Days' },
              ].map(option => (
                <button
                  key={option.value}
                  onClick={() => setDateRange(option.value as any)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                    dateRange === option.value
                      ? 'bg-[#D4AF37] text-black'
                      : 'bg-white/5 text-neutral-400 hover:bg-white/10'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort Order */}
          <div>
            <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold mb-2 block">
              Sort By
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: 'newest', label: 'Newest First' },
                { value: 'oldest', label: 'Oldest First' },
                { value: 'highest', label: 'Highest Amount' },
                { value: 'lowest', label: 'Lowest Amount' },
              ].map(option => (
                <button
                  key={option.value}
                  onClick={() => setSortOrder(option.value as any)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                    sortOrder === option.value
                      ? 'bg-[#D4AF37] text-black'
                      : 'bg-white/5 text-neutral-400 hover:bg-white/10'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Clear Filters */}
          <button
            onClick={() => {
              setSelectedMember('all');
              setDateRange('all');
              setSortOrder('newest');
              setSearchQuery('');
            }}
            className="w-full py-2 text-xs text-neutral-500 hover:text-white transition-colors"
          >
            Clear All Filters
          </button>
        </div>
      )}

      {/* Expense List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <SubHeading>Transaction History</SubHeading>
          <span className="text-[9px] text-neutral-600 uppercase tracking-widest">Tap for details</span>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="glass rounded-3xl border border-white/5 p-12 text-center animate-scale">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white/5 flex items-center justify-center border border-white/10">
              <Receipt size={32} className="text-neutral-700" />
            </div>
            <SubHeading className="mb-2 text-white">No Expenses Found</SubHeading>
            <p className="text-neutral-600 text-xs max-w-[200px] mx-auto leading-relaxed">
              {expenses.length === 0 
                ? 'Start adding expenses to see them here.'
                : 'No expenses match your current filters.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedExpenses.map((group, groupIdx) => (
              <div key={group.date} className="space-y-2 animate-scale" style={{ animationDelay: `${200 + groupIdx * 50}ms` }}>
                {/* Date Header */}
                <div className="flex items-center justify-between px-2">
                  <span className="text-xs font-semibold text-neutral-400">
                    {formatDate(group.date)}
                  </span>
                  <span className="text-xs text-[#D4AF37]">
                    ₹{group.total.toLocaleString()}
                  </span>
                </div>

                {/* Expenses for this date */}
                <div className="space-y-[1px] bg-white/5 rounded-2xl border border-white/10 overflow-hidden">
                  {group.expenses.map((expense) => (
                    <button
                      key={expense.id}
                      onClick={() => setSelectedExpense(expense)}
                      className="w-full bg-[#141414]/40 p-4 flex items-center justify-between transition-all hover:bg-white/5 active:scale-[0.99] tap-highlight group"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/10 flex items-center justify-center shrink-0">
                          <Receipt size={18} className="text-[#D4AF37]" />
                        </div>
                        <div className="text-left min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white truncate">{expense.itemName}</p>
                          <p className="text-[10px] text-neutral-600 mt-0.5">
                            {expense.payments.map(p => getMemberName(p.memberId)).join(', ')}
                            {' • '}
                            {expense.beneficiaries.length} beneficiaries
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-3">
                        <CurrencyText value={expense.totalAmount} className="text-sm font-bold text-white" />
                        <p className="text-[9px] text-neutral-600 mt-0.5">
                          ₹{(expense.totalAmount / expense.beneficiaries.length).toFixed(0)}/person
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Floating Action Button */}
      <button
        onClick={() => setCurrentScreen('add-expense')}
        className="fixed bottom-24 right-6 w-14 h-14 bg-[#D4AF37] rounded-full flex items-center justify-center shadow-lg shadow-[#D4AF37]/30 hover:bg-[#C4A030] active:scale-95 transition-all z-50"
      >
        <Plus size={24} className="text-black" />
      </button>

      {/* Expense Detail Modal */}
      {selectedExpense && (
        <ExpenseDetailModal
          expense={selectedExpense}
          members={members}
          onClose={() => setSelectedExpense(null)}
        />
      )}
    </div>
  );
};
