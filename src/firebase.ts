import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  getDocs,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AccountProfile,
  IpoApplication,
  IpoEvent,
  UpiMasterItem,
} from './types/ipo';
import { getTodayIso } from './data/seedData';

const app = initializeApp(firebaseConfig);

function initDb() {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = initDb();
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (
    !firebaseConfig.projectId ||
    !firebaseConfig.apiKey ||
    !firebaseConfig.firestoreDatabaseId
  ) {
    console.error('Please check your Firebase configuration.');
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    console.warn('Device is offline; Firestore will sync when reconnected.');
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('permission') || msg.includes('insufficient')) {
        // Expected because /test/connection is denied by security rules; confirms backend is reachable.
        return;
      }
      if (msg.includes('the client is offline')) {
        console.warn(
          'Firestore could not reach the backend yet; continuing in offline mode until connected.'
        );
      }
    }
  }
}
testConnection();

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function sanitizeIsoDate(val: string | undefined): string {
  if (val && ISO_DATE_RE.test(val)) return val;
  return getTodayIso();
}

function sanitizeDocId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `id-${Date.now()}`;
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutFirebaseUser(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };
export type { User };

export async function ensureUserWorkspaceDoc(
  uid: string,
  initialCapitalRs: number
): Promise<number> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  if (!snap.exists()) {
    const clampedCapital = Math.max(
      0,
      Math.min(10000000000, Number(initialCapitalRs) || 0)
    );
    try {
      await setDoc(ref, {
        ownerId: uid,
        customTotalCapitalRs: clampedCapital,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return clampedCapital;
  }
  const data = snap.data();
  return typeof data?.customTotalCapitalRs === 'number'
    ? data.customTotalCapitalRs
    : 0;
}

export async function saveCustomTotalCapitalToCloud(
  uid: string,
  customTotalCapitalRs: number
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const clampedCapital = Math.max(
    0,
    Math.min(10000000000, Number(customTotalCapitalRs) || 0)
  );
  try {
    await setDoc(ref, {
      ownerId: uid,
      customTotalCapitalRs: clampedCapital,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUpiMasterItemToCloud(
  uid: string,
  item: UpiMasterItem
): Promise<void> {
  const cleanUpi = item.upiId.trim().slice(0, 100);
  if (cleanUpi.length < 3) return;
  const cleanId = sanitizeDocId(item.id);
  const path = `users/${uid}/upiMaster/${cleanId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'upiMaster', cleanId), {
      id: cleanId,
      ownerId: uid,
      upiId: cleanUpi,
      bankName: (item.bankName.trim() || 'Linked Bank').slice(0, 100),
      totalCapitalLimitRs: Math.max(
        0,
        Math.min(10000000000, Number(item.totalCapitalLimitRs) || 0)
      ),
      createdAt: sanitizeIsoDate(item.createdAt),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUpiMasterItemFromCloud(
  uid: string,
  id: string
): Promise<void> {
  const cleanId = sanitizeDocId(id);
  const path = `users/${uid}/upiMaster/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'upiMaster', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAccountProfileToCloud(
  uid: string,
  item: AccountProfile
): Promise<void> {
  const cleanUpi = item.upiId.trim().slice(0, 100);
  if (cleanUpi.length < 3) return;
  const cleanId = sanitizeDocId(item.id);
  const path = `users/${uid}/accounts/${cleanId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'accounts', cleanId), {
      id: cleanId,
      ownerId: uid,
      nickname: (item.nickname.trim() || 'Account').slice(0, 100),
      broker: (item.broker.trim() || 'Broker').slice(0, 60),
      upiId: cleanUpi,
      createdAt: sanitizeIsoDate(item.createdAt),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAccountProfileFromCloud(
  uid: string,
  id: string
): Promise<void> {
  const cleanId = sanitizeDocId(id);
  const path = `users/${uid}/accounts/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'accounts', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCustomIpoEventToCloud(
  uid: string,
  item: IpoEvent
): Promise<void> {
  const cleanId = sanitizeDocId(item.id);
  const path = `users/${uid}/customIpos/${cleanId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'customIpos', cleanId), {
      id: cleanId,
      ownerId: uid,
      name: (item.name.trim() || 'IPO').slice(0, 150),
      symbol: (item.symbol.trim() || 'IPO').slice(0, 30),
      board: item.board === 'SME' ? 'SME' : 'Mainboard',
      issuePrice: Math.max(1, Math.min(1000000, Number(item.issuePrice) || 1)),
      lotSize: Math.max(1, Math.min(1000000, Number(item.lotSize) || 1)),
      gmpRs: Math.max(-100000, Math.min(1000000, Number(item.gmpRs) || 0)),
      listingPriceRs: Math.max(
        0,
        Math.min(1000000, Number(item.listingPriceRs) || 0)
      ),
      registrar: (item.registrar?.trim() || 'Link Intime / KFinTech').slice(
        0,
        100
      ),
      openDate: sanitizeIsoDate(item.openDate),
      closeDate: sanitizeIsoDate(item.closeDate),
      allotmentDate: sanitizeIsoDate(item.allotmentDate),
      refundDate: sanitizeIsoDate(item.refundDate),
      listingDate: sanitizeIsoDate(item.listingDate),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomIpoEventFromCloud(
  uid: string,
  id: string
): Promise<void> {
  const cleanId = sanitizeDocId(id);
  const path = `users/${uid}/customIpos/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customIpos', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveIpoApplicationToCloud(
  uid: string,
  item: IpoApplication
): Promise<void> {
  const cleanUpi = item.upiIdUsed.trim().slice(0, 100);
  if (cleanUpi.length < 3) return;
  const cleanId = sanitizeDocId(item.id);
  const path = `users/${uid}/applications/${cleanId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'applications', cleanId), {
      id: cleanId,
      ownerId: uid,
      ipoId: sanitizeDocId(item.ipoId),
      accountId: sanitizeDocId(item.accountId),
      upiIdUsed: cleanUpi,
      category: item.category,
      lotsApplied: Math.max(1, Math.min(10000, Number(item.lotsApplied) || 1)),
      lotsAllotted: Math.max(
        0,
        Math.min(10000, Number(item.lotsAllotted) || 0)
      ),
      status: item.status,
      appliedDate: sanitizeIsoDate(item.appliedDate),
      exitPriceRs: Math.max(
        0,
        Math.min(1000000, Number(item.exitPriceRs) || 0)
      ),
      remarks: (item.remarks ?? '').slice(0, 300),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteIpoApplicationFromCloud(
  uid: string,
  id: string
): Promise<void> {
  const cleanId = sanitizeDocId(id);
  const path = `users/${uid}/applications/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'applications', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function migrateLocalWorkspaceIfCloudEmpty(
  uid: string,
  localData: {
    upiMaster: UpiMasterItem[];
    accounts: AccountProfile[];
    customIpos: IpoEvent[];
    applications: IpoApplication[];
  }
): Promise<void> {
  const upiPath = `users/${uid}/upiMaster`;
  const accPath = `users/${uid}/accounts`;
  const appPath = `users/${uid}/applications`;

  try {
    const [upiSnap, accSnap, appSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'users', uid, 'upiMaster'),
          where('ownerId', '==', uid),
          limit(1)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'accounts'),
          where('ownerId', '==', uid),
          limit(1)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'applications'),
          where('ownerId', '==', uid),
          limit(1)
        )
      ),
    ]);

    const cloudIsEmpty =
      upiSnap.empty && accSnap.empty && appSnap.empty;

    if (!cloudIsEmpty) return;

    for (const u of localData.upiMaster) {
      await saveUpiMasterItemToCloud(uid, u);
    }
    for (const a of localData.accounts) {
      await saveAccountProfileToCloud(uid, a);
    }
    for (const ipo of localData.customIpos) {
      if (!ipo.isLiveSynced || (ipo.listingPriceRs && ipo.listingPriceRs > 0)) {
        await saveCustomIpoEventToCloud(uid, ipo);
      }
    }
    for (const appItem of localData.applications) {
      await saveIpoApplicationToCloud(uid, appItem);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `${upiPath} | ${accPath} | ${appPath}`
    );
  }
}

export function subscribeToUserCloudWorkspace(
  uid: string,
  callbacks: {
    onCapitalChange: (capitalRs: number) => void;
    onUpiMasterChange: (items: UpiMasterItem[]) => void;
    onAccountsChange: (items: AccountProfile[]) => void;
    onCustomIposChange: (items: IpoEvent[]) => void;
    onApplicationsChange: (items: IpoApplication[]) => void;
  }
): Unsubscribe {
  const unsubUser = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (typeof data.customTotalCapitalRs === 'number') {
          callbacks.onCapitalChange(data.customTotalCapitalRs);
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  );

  const unsubUpi = onSnapshot(
    query(
      collection(db, 'users', uid, 'upiMaster'),
      where('ownerId', '==', uid),
      limit(100)
    ),
    (snap) => {
      const items: UpiMasterItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id),
          upiId: String(data.upiId),
          bankName: String(data.bankName),
          totalCapitalLimitRs: Number(data.totalCapitalLimitRs) || 0,
          createdAt: String(data.createdAt),
        };
      });
      callbacks.onUpiMasterChange(items);
    },
    (error) => {
      handleFirestoreError(
        error,
        OperationType.LIST,
        `users/${uid}/upiMaster`
      );
    }
  );

  const unsubAccounts = onSnapshot(
    query(
      collection(db, 'users', uid, 'accounts'),
      where('ownerId', '==', uid),
      limit(100)
    ),
    (snap) => {
      const items: AccountProfile[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id),
          nickname: String(data.nickname),
          broker: String(data.broker),
          upiId: String(data.upiId),
          createdAt: String(data.createdAt),
        };
      });
      callbacks.onAccountsChange(items);
    },
    (error) => {
      handleFirestoreError(
        error,
        OperationType.LIST,
        `users/${uid}/accounts`
      );
    }
  );

  const unsubCustomIpos = onSnapshot(
    query(
      collection(db, 'users', uid, 'customIpos'),
      where('ownerId', '==', uid),
      limit(100)
    ),
    (snap) => {
      const items: IpoEvent[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id),
          name: String(data.name),
          symbol: String(data.symbol),
          board: data.board === 'SME' ? 'SME' : 'Mainboard',
          issuePrice: Number(data.issuePrice) || 1,
          lotSize: Number(data.lotSize) || 1,
          gmpRs: Number(data.gmpRs) || 0,
          listingPriceRs:
            Number(data.listingPriceRs) > 0
              ? Number(data.listingPriceRs)
              : undefined,
          registrar: String(data.registrar),
          openDate: String(data.openDate),
          closeDate: String(data.closeDate),
          allotmentDate: String(data.allotmentDate),
          refundDate: String(data.refundDate),
          listingDate: String(data.listingDate),
        };
      });
      callbacks.onCustomIposChange(items);
    },
    (error) => {
      handleFirestoreError(
        error,
        OperationType.LIST,
        `users/${uid}/customIpos`
      );
    }
  );

  const unsubApps = onSnapshot(
    query(
      collection(db, 'users', uid, 'applications'),
      where('ownerId', '==', uid),
      limit(100)
    ),
    (snap) => {
      const items: IpoApplication[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id),
          ipoId: String(data.ipoId),
          accountId: String(data.accountId),
          upiIdUsed: String(data.upiIdUsed),
          category: data.category,
          lotsApplied: Number(data.lotsApplied) || 1,
          lotsAllotted: Number(data.lotsAllotted) || 0,
          status: data.status,
          appliedDate: String(data.appliedDate),
          exitPriceRs:
            Number(data.exitPriceRs) > 0 ? Number(data.exitPriceRs) : undefined,
          remarks: data.remarks ? String(data.remarks) : undefined,
        };
      });
      callbacks.onApplicationsChange(items);
    },
    (error) => {
      handleFirestoreError(
        error,
        OperationType.LIST,
        `users/${uid}/applications`
      );
    }
  );

  return () => {
    unsubUser();
    unsubUpi();
    unsubAccounts();
    unsubCustomIpos();
    unsubApps();
  };
}
