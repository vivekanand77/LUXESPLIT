# Firestore Index Issue - SOLUTION

## Problem Found ✅

The browser console shows this error:
```
FirebaseError: [code=failed-precondition]: 
The query requires an index. 
```

**Root Cause**: The `subscribeToPendingJoinRequests` function queries Firestore with:
- Filter: `where('status', '==', 'PENDING')`
- Order: `orderBy('requestedAt', 'desc')`

This combination requires a **composite index** that doesn't exist yet.

## Quick Fix (2 Options)

### Option 1: Deploy Index via Firebase CLI (Recommended)

1. **Deploy the index**:
   ```bash
   cd c:\Users\chand\Desktop\LUXESPLIT\luxesplit
   npx firebase deploy --only firestore:indexes
   ```

2. **Wait 2-5 minutes** for Firestore to build the index

3. **Refresh your browser** - pending requests will appear!

### Option 2: Create Index via Console (Manual)

1. **Open the link from console error** (or click below):
   ```
   https://console.firebase.google.com/project/luxesplit-bf331/firestore/indexes
   ```

2. Click **"Create Index"** from the error message link

3. It will pre-fill:
   - Collection: `joinRequests`
   - Field 1: `status` (Ascending)
   - Field 2: `requestedAt` (Descending)

4. Click **"Create"**

5. **Wait 2-5 minutes** for building

6. **Refresh browser** when done

## Why This Happened

Firestore auto-creates single-field indexes but NOT composite indexes (multiple fields). Since we query by TWO fields:
1. Filter by `status`  
2. Order by `requestedAt`

...we need a manual index.

## Files Created

I've created `firestore.indexes.json` with the required indexes. This file will automatically deploy indexes when you run:
```bash
npx firebase deploy --only firestore:indexes
```

##After Index is Built

The pending join requests section will:
- ✅ Show up automatically in Members screen
- ✅ Update in real-time
- ✅ Display approve/reject buttons

**Current Status**: Index building in progress (takes 2-5 min after deploy)

---

**TL;DR**: Run `npx firebase deploy --only firestore:indexes` then wait 2-5 minutes and refresh!
