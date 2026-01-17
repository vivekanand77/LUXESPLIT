/**
 * Database Reset Script for LuxeSplit
 * 
 * To clear all data from your Firestore database:
 * 
 * Option 1: Firebase Console (Recommended for production)
 * ========================================================
 * 1. Go to https://console.firebase.google.com
 * 2. Select your project
 * 3. Go to Firestore Database
 * 4. Click on "..." menu next to each collection (rooms)
 * 5. Select "Delete collection"
 * 6. Confirm deletion
 * 
 * Option 2: Firebase CLI
 * =======================
 * Run this command in your terminal:
 * 
 *   firebase firestore:delete --all-collections --project YOUR_PROJECT_ID
 * 
 * Option 3: Run this script in browser console (development only)
 * ================================================================
 * Open your app in browser, open DevTools console, and paste:
 */

// Paste this in browser console when logged in as admin:
/*
const deleteCollection = async (collectionPath) => {
  const { collection, getDocs, deleteDoc, doc } = await import('firebase/firestore');
  const { db } = await import('./firebase');
  
  const snapshot = await getDocs(collection(db, collectionPath));
  const deletePromises = snapshot.docs.map(d => deleteDoc(doc(db, collectionPath, d.id)));
  await Promise.all(deletePromises);
  console.log(`Deleted ${snapshot.docs.length} documents from ${collectionPath}`);
};

// Delete all rooms (this will delete everything)
await deleteCollection('rooms');
console.log('Database cleared!');
*/

/**
 * IMPORTANT: After clearing the database
 * =======================================
 * 1. Sign out from the app
 * 2. Clear browser storage (localStorage, sessionStorage)
 * 3. Sign in fresh with Google
 * 4. Create a new room - you will automatically become the OWNER
 * 5. Share the Room ID with others who want to join
 * 6. Others sign in with Google and use "Join Existing Room" with the Room ID
 * 7. You (as owner) will see join requests in the app and can approve them
 */

export {};
