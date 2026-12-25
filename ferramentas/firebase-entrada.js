export { initializeApp } from 'firebase/app';
export { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver, onAuthStateChanged, GoogleAuthProvider, EmailAuthProvider, signInWithPopup, reauthenticateWithPopup, reauthenticateWithCredential, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, deleteUser, connectAuthEmulator } from 'firebase/auth';
export { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, collection, doc, getDoc, getDocs, getDocsFromServer, setDoc, updateDoc, deleteDoc, onSnapshot, arrayUnion, arrayRemove, deleteField, writeBatch, waitForPendingWrites, terminate, clearIndexedDbPersistence, Bytes, connectFirestoreEmulator } from 'firebase/firestore';
export { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
export { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
