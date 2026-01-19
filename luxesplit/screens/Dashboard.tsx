
import React from 'react';
import { useApp, setSelectedMemberForProfile } from '../store';
import { Heading, SubHeading, CurrencyText } from '../components/Typography';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, Legend, Tooltip } from 'recharts';
import { ChevronRight } from 'lucide-react';

export const DashboardScreen: React.FC = () => {
  const { members, expenses, memberStats, setCurrentScreen, currentRoomMember } = useApp();

  const totalExpense = expenses.reduce((acc, curr) => acc + curr.totalAmount, 0);

  // Find current user's balance using their memberId from currentRoomMember
  // Issue #1 Fix: Use currentRoomMember.memberId to find correct stats, not memberStats[0]
  const currentUserStats = currentRoomMember
    ? memberStats.find(stats => stats.memberId === currentRoomMember.memberId)
    : null;
  const userBalance = currentUserStats?.balance || 0;

  // Chart data showing expense vs spends for each member
  const data = memberStats.map(stats => ({
    name: stats.memberName.substring(0, 3),
    expense: stats.totalExpense,
    spends: stats.totalSpends,
    balance: stats.balance
  }));

  // Navigate to member profile
  const handleMemberClick = (memberId: string) => {
    setSelectedMemberForProfile(memberId);
    setCurrentScreen('member-profile');
  };

  return (
    <div className="space-y-10 animate-screen pb-12">
      <div className="grid grid-cols-2 gap-4">
        <div className="p-6 glass rounded-2xl border border-white/5 flex flex-col gap-2 ios-shadow animate-scale">
          <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Total Volume</span>
          <Heading className="text-3xl">₹{totalExpense.toLocaleString()}</Heading>
        </div>
        <div className="p-6 glass rounded-2xl border border-white/5 flex flex-col gap-2 ios-shadow animate-scale [animation-delay:100ms]">
          <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Position</span>
          <CurrencyText value={userBalance} className="text-3xl" />
        </div>
      </div>

      <section className="space-y-6">
        <div className="flex items-center justify-between">
          <SubHeading>Exposure Analytics</SubHeading>
          <span className="text-[10px] text-neutral-600 font-bold uppercase tracking-widest">Active Cycle</span>
        </div>
        <div className="h-[200px] w-full glass rounded-3xl border border-white/5 p-6 flex items-center justify-center ios-shadow animate-scale [animation-delay:200ms]">
          {data.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} barGap={2}>
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#404040', fontSize: 10, fontWeight: 600 }}
                />
                <YAxis hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1a1a1a',
                    border: '1px solid #333',
                    borderRadius: '8px',
                    fontSize: '12px'
                  }}
                  itemStyle={{ color: '#a3a3a3' }}
                  labelStyle={{ color: '#ffffff', fontWeight: 'bold' }}
                  formatter={(value: number) => [`₹${value.toFixed(0)}`, '']}
                />
                <Bar dataKey="expense" name="Should Pay" radius={[2, 2, 0, 0]} barSize={20} fill="#404040" />
                <Bar dataKey="spends" name="Actually Paid" radius={[2, 2, 0, 0]} barSize={20}>
                  {data.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.balance >= 0 ? '#D4AF37' : '#8B7355'} fillOpacity={0.9} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-neutral-600 text-sm">No expenses recorded yet</p>
          )}
        </div>
        <div className="flex justify-center gap-6 text-[10px] text-neutral-500">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-[#404040]"></div>
            <span>Should Pay</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-[#D4AF37]"></div>
            <span>Actually Paid</span>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <SubHeading>The Registry</SubHeading>
          <span className="text-[9px] text-neutral-600 uppercase tracking-widest">Tap for details</span>
        </div>
        <div className="space-y-[1px] bg-white/5 rounded-3xl border border-white/10 overflow-hidden ios-shadow animate-scale [animation-delay:300ms]">
          {memberStats.length === 0 ? (
            <div className="bg-[#141414]/40 p-12 text-center glass animate-scale">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white/5 flex items-center justify-center border border-white/10 animate-pulse">
                <ChevronRight size={32} className="text-neutral-700 rotate-90" />
              </div>
              <SubHeading className="mb-2 text-white">Registry Empty</SubHeading>
              <p className="text-neutral-600 text-xs max-w-[200px] mx-auto leading-relaxed">Add members and record expenses to populate the registry.</p>
            </div>
          ) : (
            memberStats.map((stats) => (
              <button
                key={stats.memberId}
                onClick={() => handleMemberClick(stats.memberId)}
                className="w-full bg-[#141414]/40 p-5 flex items-center justify-between transition-all hover:bg-white/5 active:scale-[0.98] tap-highlight group"
              >
                <div className="text-left">
                  <p className="text-sm font-semibold text-white tracking-tight">{stats.memberName}</p>
                  <p className="text-[9px] text-neutral-600 uppercase tracking-widest mt-0.5">
                    Paid ₹{stats.totalSpends.toFixed(0)} • Share ₹{stats.totalExpense.toFixed(0)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <CurrencyText value={stats.balance} className="text-sm font-bold" />
                    <p className={`text-[8px] uppercase tracking-tighter mt-0.5 font-bold ${stats.balance >= 0 ? 'text-[#D4AF37]/60' : 'text-neutral-700'}`}>
                      {stats.balance >= 0 ? 'Net Positive' : 'Outstanding'}
                    </p>
                  </div>
                  <ChevronRight size={16} className="text-neutral-600 group-hover:text-[#D4AF37] transition-colors" />
                </div>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Recent Expenses */}
      {expenses.length > 0 && (
        <section className="space-y-4">
          <SubHeading>Recent Transactions</SubHeading>
          <div className="space-y-2">
            {expenses.slice(0, 5).map((expense, idx) => (
              <div
                key={expense.id}
                className="glass p-4 rounded-2xl border border-white/5 flex items-center justify-between animate-scale"
                style={{ animationDelay: `${400 + (idx * 50)}ms` }}
              >
                <div>
                  <p className="text-sm font-medium text-white">{expense.itemName}</p>
                  <p className="text-[10px] text-neutral-600 mt-0.5">
                    {new Date(expense.date).toLocaleDateString()} • {expense.beneficiaries.length} beneficiaries
                  </p>
                </div>
                <CurrencyText value={expense.totalAmount} className="text-sm font-bold text-white" />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
