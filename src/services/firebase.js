import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function handleFirestoreError(error, operationType, path) {
  const code = String(error?.code || '').toLowerCase();
  const rawMessage = error instanceof Error ? error.message : String(error);
  const current = auth.currentUser;
  const errInfo = {
    error: rawMessage,
    operationType,
    path,
    authInfo: {
      userId: current?.uid || null,
      email: current?.email || null,
      emailVerified: current?.emailVerified ?? null,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));

  if (code.includes('permission-denied')) {
    throw new Error('Cloud sync permission was denied. Verify your Google account email and security rules.');
  }
  if (code.includes('unauthenticated')) {
    throw new Error('Please sign in again to sync with cloud storage.');
  }
  if (code.includes('unavailable') || rawMessage.includes('offline')) {
    throw new Error('Cloud storage is temporarily unreachable. Please retry in a moment.');
  }
  if (code.includes('resource-exhausted')) {
    throw new Error('Cloud storage quota is temporarily busy. Please try again shortly.');
  }
  throw new Error('Unable to sync this change with cloud storage right now.');
}

export async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore client is offline. Verify Firebase configuration.');
    }
    return false;
  }
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function getAuthToken(forceRefresh = false) {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function signInWithGoogle() {
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (error) {
    const code = String(error?.code || '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google sign-in was cancelled before completion.', { cause: error });
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Sign-in popup was blocked by your browser. Allow popups for this site and try again.', {
        cause: error,
      });
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'This domain is not yet authorized in Firebase Authentication. Add this hostname to Authorized Domains in Firebase Console.',
        { cause: error },
      );
    }
    throw error;
  }
}

export async function signOutUser() {
  return signOut(auth);
}

export async function ensureUserProfile(user) {
  if (!user?.uid) return null;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        userId: user.uid,
        displayName: (user.displayName || 'ArtMind Collector').slice(0, 120),
        email: (user.email || '').slice(0, 254),
        preferredCategories: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return payload;
    }
    return snap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserFavorites(uid) {
  if (!uid) return [];
  const path = `users/${uid}/favorites`;
  try {
    const q = query(
      collection(db, 'users', uid, 'favorites'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(500),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addUserFavorite(uid, artwork) {
  if (!uid || !artwork?.id) return;
  const path = `users/${uid}/favorites/${artwork.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'favorites', artwork.id), {
      userId: uid,
      artworkId: artwork.id,
      title: (String(artwork.title || '').trim() || 'Untitled').slice(0, 300),
      artist: (String(artwork.artist || '').trim() || 'Unknown Artist').slice(0, 200),
      category: (String(artwork.category || '').trim() || 'Fine Art').slice(0, 100),
      style: (String(artwork.style || '').trim() || 'Fine Art').slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeUserFavorite(uid, artworkId) {
  if (!uid || !artworkId) return;
  const path = `users/${uid}/favorites/${artworkId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'favorites', artworkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserHistory(uid) {
  if (!uid) return [];
  const path = `users/${uid}/history`;
  try {
    const q = query(
      collection(db, 'users', uid, 'history'),
      where('userId', '==', uid),
      orderBy('viewedAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordUserHistory(uid, artwork) {
  if (!uid || !artwork?.id) return;
  const path = `users/${uid}/history/${artwork.id}`;
  const ref = doc(db, 'users', uid, 'history', artwork.id);
  try {
    const snap = await getDoc(ref);
    const safeTitle = (String(artwork.title || '').trim() || 'Untitled').slice(0, 300);
    const safeCategory = (String(artwork.category || '').trim() || 'Fine Art').slice(0, 100);
    const safeStyle = (String(artwork.style || '').trim() || 'Fine Art').slice(0, 120);
    if (snap.exists()) {
      await updateDoc(ref, {
        title: safeTitle,
        category: safeCategory,
        style: safeStyle,
        viewCount: increment(1),
        viewedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        artworkId: artwork.id,
        title: safeTitle,
        category: safeCategory,
        style: safeStyle,
        viewCount: 1,
        viewedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserCollections(uid) {
  if (!uid) return [];
  const path = `users/${uid}/collections`;
  try {
    const q = query(
      collection(db, 'users', uid, 'collections'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserCollection(uid, { name, notes = '', artworkIds = [] }) {
  if (!uid) return null;
  const colId = `col-${Date.now().toString(36)}`;
  const path = `users/${uid}/collections/${colId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'collections', colId), {
      userId: uid,
      name: String(name).trim().slice(0, 120),
      notes: String(notes).trim().slice(0, 500),
      artworkIds: artworkIds.slice(0, 50),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return colId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserCollectionArtworks(uid, collectionId, artworkIds) {
  if (!uid || !collectionId) return;
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'collections', collectionId), {
      artworkIds: artworkIds.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserCollection(uid, collectionId) {
  if (!uid || !collectionId) return;
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'collections', collectionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserAnalyses(uid) {
  if (!uid) return [];
  const path = `users/${uid}/analyses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'analyses'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserAnalysis(uid, record) {
  if (!uid) return null;
  const analysisId = `ana-${Date.now().toString(36)}`;
  const path = `users/${uid}/analyses/${analysisId}`;
  const cleanFileName = String(record.fileName || '').trim() || 'uploaded-painting';
  const cleanStyle = String(record.likelyStyle || '').trim() || 'Unknown';
  const cleanCategory = String(record.likelyCategory || '').trim() || 'Fine Art';
  const cleanExplanation =
    String(record.explanation || '').trim() || 'Visual style classification analysis recorded.';
  try {
    await setDoc(doc(db, 'users', uid, 'analyses', analysisId), {
      userId: uid,
      fileName: cleanFileName.slice(0, 200),
      likelyStyle: cleanStyle.slice(0, 160),
      likelyCategory: cleanCategory.slice(0, 120),
      explanation: cleanExplanation.slice(0, 2000),
      similarArtworkIds: (record.similarArtworkIds || []).slice(0, 10),
      createdAt: serverTimestamp(),
    });
    return analysisId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
