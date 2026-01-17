# LuxeSplit - Obligation-Based Expense Management System

## Executive Summary

LuxeSplit is a modern expense-splitting application designed for shared living arrangements (roommates, flatmates, etc.). Unlike traditional expense splitters that use **net balance calculations**, LuxeSplit implements an **obligation-based debt model** that provides complete transparency, auditability, and accuracy in tracking who owes what to whom.

---

## Table of Contents

1. [Problem Statement](#problem-statement)
2. [Solution Architecture](#solution-architecture)
3. [Core Concepts](#core-concepts)
4. [Data Model](#data-model)
5. [Calculation Logic](#calculation-logic)
6. [User Interface](#user-interface)
7. [Technical Implementation](#technical-implementation)
8. [Advantages Over Traditional Approaches](#advantages-over-traditional-approaches)
9. [Future Enhancements](#future-enhancements)
10. [Open Questions for Discussion](#open-questions-for-discussion)

---

## Problem Statement

### The Issue with Traditional Net Balance Systems

Most expense-splitting apps calculate a single "net balance" per person:

```
Traditional Approach:
┌─────────────────────────────────────────┐
│ Person      │ Net Balance              │
├─────────────────────────────────────────┤
│ Vivek       │ +₹3,800                  │
│ Abhi        │ +₹200                    │
│ Gowtham     │ -₹1,200                  │
│ Chaithu     │ -₹1,200                  │
│ Purna       │ -₹1,200                  │
└─────────────────────────────────────────┘

Problems:
❌ Where did Vivek's +₹3,800 come from?
❌ Which expenses contribute to these balances?
❌ Why does Abhi show +₹200 when they didn't pay anything?
❌ Balances can "drift" when expenses from multiple payers are merged
```

### Real-World Scenario That Exposed the Bug

```
Expenses:
1. Rent: ₹5,000 paid by Vivek, split among 5 people
2. Current Bill: ₹1,000 paid by Vivek, split among 5 people

Expected Calculation:
- Total: ₹6,000 ÷ 5 = ₹1,200 per person
- Vivek paid: ₹6,000
- Vivek's share: ₹1,200
- Vivek should receive: ₹6,000 - ₹1,200 = ₹4,800

Actual (Buggy) Result: Vivek showed +₹3,800 (₹1,000 off!)
```

---

## Solution Architecture

### Obligation-Based Debt Model

Instead of calculating net balances, we create explicit **debt records** (obligations) for every expense.

```
Obligation-Based Approach:
┌──────────────────────────────────────────────────────────┐
│ Debtor    │ Creditor  │ Amount  │ Expense               │
├──────────────────────────────────────────────────────────┤
│ Gowtham   │ Vivek     │ ₹1,000  │ Rent                  │
│ Gowtham   │ Vivek     │ ₹200    │ Current Bill          │
│ Chaithu   │ Vivek     │ ₹1,000  │ Rent                  │
│ Chaithu   │ Vivek     │ ₹200    │ Current Bill          │
│ Purna     │ Vivek     │ ₹1,000  │ Rent                  │
│ Purna     │ Vivek     │ ₹200    │ Current Bill          │
│ Abhi      │ Vivek     │ ₹1,000  │ Rent                  │
│ Abhi      │ Vivek     │ ₹200    │ Current Bill          │
└──────────────────────────────────────────────────────────┘

Benefits:
✅ Every amount is traceable to a specific expense
✅ No merging or netting across different users
✅ Vivek's balance = Sum of all obligations where he's creditor = ₹4,800 ✓
```

---

## Core Concepts

### 1. Expense
A financial transaction where one or more people pay for something that benefits one or more people.

```typescript
interface Expense {
  id: string;
  roomId: string;
  itemName: string;           // "Rent", "Groceries", etc.
  totalAmount: number;        // Total expense amount
  date: string;
  payments: Payment[];        // Who paid and how much
  beneficiaries: string[];    // Who benefits from this expense
}
```

### 2. Obligation
A debt record representing that Person A owes Person B a specific amount for a specific expense.

```typescript
interface Obligation {
  id: string;
  debtorId: string;           // Who owes money
  debtorName: string;
  creditorId: string;         // Who is owed money
  creditorName: string;
  amount: number;             // Amount owed
  expenseId: string;          // Source expense (for traceability)
  expenseDescription: string;
  roomId: string;
}
```

### 3. Settlement
A grouped view of obligations between two people, showing the total amount and breakdown.

```typescript
interface Settlement {
  from: string;               // Debtor name
  fromId: string;
  to: string;                 // Creditor name
  toId: string;
  amount: number;             // Total to settle
  obligations: Obligation[];  // Detailed breakdown
}
```

---

## Data Model

### Entity Relationship Diagram

```
┌─────────────┐       ┌─────────────┐       ┌─────────────┐
│    Room     │       │   Member    │       │   Expense   │
├─────────────┤       ├─────────────┤       ├─────────────┤
│ id          │◄──────│ roomId      │       │ id          │
│ name        │       │ id          │◄──────│ roomId      │
│ memberCount │       │ name        │       │ itemName    │
│ isActive    │       │ createdAt   │       │ totalAmount │
│ createdAt   │       └─────────────┘       │ date        │
└─────────────┘              ▲              │ payments[]  │
                             │              │ beneficiaries│
                             │              └─────────────┘
                             │                     │
                             │                     ▼
                             │           ┌─────────────────┐
                             │           │   Obligation    │
                             │           │   (Computed)    │
                             │           ├─────────────────┤
                             └───────────│ debtorId        │
                                         │ creditorId      │
                                         │ amount          │
                                         │ expenseId       │
                                         └─────────────────┘
```

### Key Design Decision: Obligations Are Computed, Not Stored

Obligations are **derived dynamically** from expenses every time they're needed. This ensures:

1. **Single Source of Truth**: Expenses are the only stored data
2. **No Sync Issues**: Obligations always reflect current expense state
3. **Easy Corrections**: Editing an expense automatically updates all obligations
4. **Reduced Storage**: No need to store redundant obligation records

---

## Calculation Logic

### Step 1: Create Obligations from Expense

```
For each expense:
  1. Calculate share per beneficiary = totalAmount ÷ beneficiaries.length
  
  2. For each beneficiary:
     a. Calculate how much they paid (if they're also a payer)
     b. Calculate remaining owed = share - amountPaid
     
  3. For each payer who paid more than their share:
     a. Calculate excess = amountPaid - share
     b. This excess is distributed among beneficiaries who owe money
     
  4. Create obligation records: debtor → creditor with amount
```

### Step 2: Aggregate Member Stats

```
For each member:
  - owedBy = obligations where member is creditor (Surplus)
  - owesTo = obligations where member is debtor (Deficit)
  - balance = sum(owedBy) - sum(owesTo)  // Display only, not stored
```

### Step 3: Generate Settlements

```
Group obligations by (debtorId, creditorId) pair:
  - Combine all obligations between same two people
  - Preserve individual obligation details for drill-down
  - Sort by total amount descending
```

### Example Walkthrough

```
Expense: Rent ₹5,000
Payer: Vivek (₹5,000)
Beneficiaries: Vivek, Abhi, Gowtham, Chaithu, Purna

Step 1: Share = ₹5,000 ÷ 5 = ₹1,000

Step 2: Calculate each beneficiary's position
┌────────────┬──────────┬─────────┬────────────┐
│ Member     │ Share    │ Paid    │ Owes       │
├────────────┼──────────┼─────────┼────────────┤
│ Vivek      │ ₹1,000   │ ₹5,000  │ -₹4,000    │ (negative = is owed)
│ Abhi       │ ₹1,000   │ ₹0      │ ₹1,000     │
│ Gowtham    │ ₹1,000   │ ₹0      │ ₹1,000     │
│ Chaithu    │ ₹1,000   │ ₹0      │ ₹1,000     │
│ Purna      │ ₹1,000   │ ₹0      │ ₹1,000     │
└────────────┴──────────┴─────────┴────────────┘

Step 3: Create obligations
  Abhi → Vivek: ₹1,000 (for Rent)
  Gowtham → Vivek: ₹1,000 (for Rent)
  Chaithu → Vivek: ₹1,000 (for Rent)
  Purna → Vivek: ₹1,000 (for Rent)
```

---

## User Interface

### Screen Flow

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│    Login     │────▶│   Dashboard  │────▶│ Add Expense  │
└──────────────┘     └──────────────┘     └──────────────┘
                            │
                            ▼
                     ┌──────────────┐     ┌──────────────┐
                     │   Member     │────▶│  Settlement  │
                     │   Profile    │     │    Screen    │
                     └──────────────┘     └──────────────┘
```

### Dashboard Features

1. **Total Volume**: Sum of all expenses
2. **Position**: Current user's net balance (display only)
3. **Exposure Analytics**: Bar chart comparing "Should Pay" vs "Actually Paid"
4. **The Registry**: Clickable member list → navigates to Member Profile
5. **Recent Transactions**: Latest expenses

### Member Profile Features

```
┌─────────────────────────────────────────────────────────┐
│                    MEMBER PROFILE                        │
├─────────────────────────────────────────────────────────┤
│  ┌─────────┐  ┌─────────┐  ┌─────────┐                 │
│  │ Surplus │  │ Deficit │  │   Net   │                 │
│  │ ₹4,800  │  │   ₹0    │  │ ₹4,800  │                 │
│  └─────────┘  └─────────┘  └─────────┘                 │
│                                                         │
│  ▼ Benefits Given (Surplus)            ₹4,800          │
│    ├─ Rent                             ₹4,000          │
│    │   └─ Abhi → You: ₹1,000                           │
│    │   └─ Gowtham → You: ₹1,000                        │
│    │   └─ Chaithu → You: ₹1,000                        │
│    │   └─ Purna → You: ₹1,000                          │
│    └─ Current Bill                     ₹800            │
│        └─ Abhi → You: ₹200                             │
│        └─ Gowtham → You: ₹200                          │
│        └─ Chaithu → You: ₹200                          │
│        └─ Purna → You: ₹200                            │
│                                                         │
│  ▼ Benefits Received (Deficit)         ₹0              │
│    (No obligations)                                     │
│                                                         │
│  ─────────────────────────────────────────────────      │
│  Position Summary (Computed Live)                       │
│  Total Given:  ₹4,800                                   │
│  Total Owed:   ₹0                                       │
│  Net Position: ₹4,800                                   │
└─────────────────────────────────────────────────────────┘
```

### Settlement Screen Features

1. **Transfer Instructions**: Who pays whom and how much
2. **Expandable Breakdown**: Click to see which expenses contribute
3. **Balance Summary**: All members with obligation details
4. **Execute Settlement**: Archives expenses and resets ledger

---

## Technical Implementation

### Tech Stack

| Component | Technology |
|-----------|------------|
| Frontend | React + TypeScript |
| Styling | Tailwind CSS |
| State Management | React Context |
| Database | Firebase Firestore |
| Authentication | Firebase Auth (Anonymous) |
| Build Tool | Vite |
| Charts | Recharts |
| AI Features | Google Gemini (Smart Entry) |

### File Structure

```
luxesplit/
├── App.tsx                 # Main app with routing
├── store.tsx               # Global state management
├── types.ts                # TypeScript interfaces
├── firebase.ts             # Firebase configuration
├── services/
│   └── firestore.ts        # Database operations + calculations
├── screens/
│   ├── Login.tsx           # Authentication screen
│   ├── Dashboard.tsx       # Main overview
│   ├── Members.tsx         # Member management
│   ├── AddExpense.tsx      # Create new expense
│   ├── Settlement.tsx      # View & execute settlements
│   └── MemberProfile.tsx   # Individual member details
└── components/
    ├── Button.tsx          # Reusable button
    ├── Layout.tsx          # Mobile layout wrapper
    └── Typography.tsx      # Text components
```

### Key Functions

```typescript
// Creates obligation records from a single expense
createObligationsFromExpense(expense, members): Obligation[]

// Generates all obligations from all expenses
generateAllObligations(expenses, members): Obligation[]

// Calculates member stats with obligation details
calculateMemberStats(members, expenses): MemberStats[]

// Groups obligations into settlements
calculateSettlements(memberStats): Settlement[]
```

---

## Advantages Over Traditional Approaches

| Aspect | Net Balance | Obligation-Based |
|--------|-------------|------------------|
| **Transparency** | Single opaque number | Full expense breakdown |
| **Auditability** | Cannot trace source | Every amount links to expense |
| **Accuracy** | Prone to merge errors | Mathematically correct |
| **Debugging** | Difficult | Easy - check individual obligations |
| **Partial Payments** | Complex to implement | Natural fit |
| **Multi-Payer** | Often buggy | Handles correctly |
| **User Trust** | "Why do I owe this?" | "I owe ₹200 for electricity" |

---

## Future Enhancements

### High Priority

1. **Partial Settlements**
   - Allow settling specific obligations rather than all-or-nothing
   - Track payment history per obligation

2. **Settlement Receipts**
   - Generate PDF/image receipt when settlement executed
   - Include QR code for UPI payments

3. **Expense Categories**
   - Rent, Utilities, Groceries, Entertainment, etc.
   - Monthly breakdown by category

### Medium Priority

4. **Multi-Currency Support**
   - For shared trips with international expenses
   - Automatic conversion rates

5. **Recurring Expenses**
   - Monthly rent, subscriptions
   - Auto-create expense on schedule

6. **Notifications**
   - Push notifications for new expenses
   - Settlement reminders

### Low Priority (Nice to Have)

7. **Expense Attachments**
   - Upload receipt photos
   - OCR to auto-fill amount

8. **Export to Excel/CSV**
   - Monthly reports
   - Tax documentation

9. **Split Customization**
   - Percentage-based splits
   - Weighted splits (e.g., larger room = higher rent share)

---

## Open Questions for Discussion

### 1. Settlement Optimization

**Current**: Show all individual debtor→creditor pairs

**Alternative**: Minimize number of transactions using graph algorithms

```
Current Output:
  A → B: ₹500
  A → C: ₹300
  B → C: ₹200

Optimized Output:
  A → C: ₹500
  (B's debt to C is covered by A's payment to B)
```

**Question**: Should we implement transaction minimization? Trade-off: fewer payments but less intuitive.

---

### 2. Handling Unequal Splits

**Current**: All beneficiaries pay equal share

**Proposal**: Support custom split ratios

```
Rent ₹5,000 with custom split:
  - Master Bedroom (Vivek): 30% = ₹1,500
  - Regular Bedroom (Abhi, Gowtham): 25% each = ₹1,250
  - Small Bedroom (Chaithu, Purna): 10% each = ₹500
```

**Question**: How should the UI handle custom splits without overwhelming users?

---

### 3. Historical Data

**Current**: Settlement clears all expenses

**Proposal**: Archive instead of delete

**Question**: How long should we retain historical data? Storage implications?

---

### 4. Conflict Resolution

**Scenario**: Two people add different amounts for same expense

**Question**: Should we implement:
- Edit history with approval workflow?
- Comments/notes on expenses?
- Dispute resolution mechanism?

---

### 5. Offline Support

**Current**: Requires internet connection

**Question**: Should we implement offline-first with sync? What's the conflict resolution strategy?

---

## Feedback Template

Please use this template to provide feedback:

```
### Feature/Section: [Name]

**Current Behavior**: 
[What it does now]

**Suggested Change**: 
[What you think it should do]

**Reason**: 
[Why this would be better]

**Priority**: [High / Medium / Low]

**Notes**: 
[Any additional context]
```

---

## Glossary

| Term | Definition |
|------|------------|
| **Obligation** | A debt record: Person A owes Person B amount X for expense Y |
| **Creditor** | The person who is owed money (the payer) |
| **Debtor** | The person who owes money (the beneficiary who didn't pay) |
| **Surplus** | Total amount others owe to you |
| **Deficit** | Total amount you owe to others |
| **Net Position** | Surplus minus Deficit (display only, never stored) |
| **Settlement** | The act of paying off obligations to reach zero balance |
| **Beneficiary** | Person who benefits from an expense |

---

## Contact & Contribution

For questions, suggestions, or contributions:
- Create an issue in the repository
- Submit a pull request with proposed changes
- Reach out to the development team

---

*Last Updated: January 17, 2026*
*Version: 2.0 (Obligation-Based Model)*
