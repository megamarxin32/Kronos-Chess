import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { VariantDefinition } from './engine/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const BACKUP_INTERVAL_HOURS = 2;
export const BACKUP_INTERVAL_MS = BACKUP_INTERVAL_HOURS * 60 * 60 * 1000;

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function subscribeAuth(cb: (user: User | null) => void) {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

// Firestore does not allow nested arrays (e.g. number[][]), so we store 2D boards and coord pairs as native Maps/Objects.
function sanitizeForFirestore(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (Array.isArray(item)) {
        // Flatten nested arrays into indexed map { "0": ..., "1": ... }
        const obj: Record<string, unknown> = {};
        item.forEach((sub, idx) => {
          obj[String(idx)] = sanitizeForFirestore(sub);
        });
        return obj;
      }
      return sanitizeForFirestore(item);
    });
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = sanitizeForFirestore(v);
    }
  }
  return out;
}

function serializeVariantPayload(v: VariantDefinition): Record<string, unknown> {
  const boardMap: Record<string, Record<string, unknown> | null> = {};
  for (let r = 0; r < v.height; r++) {
    for (let c = 0; c < v.width; c++) {
      const cell = v.initialBoard[r]?.[c];
      if (cell) boardMap[`${r}_${c}`] = { defId: cell.defId, color: cell.color };
    }
  }

  const tilesMap: Record<string, Record<string, unknown>> = {};
  for (let r = 0; r < v.height; r++) {
    for (let c = 0; c < v.width; c++) {
      const tile = v.specialTiles[r]?.[c];
      if (tile && tile.type !== 'normal') {
        tilesMap[`${r}_${c}`] = tile.pairId
          ? { type: tile.type, pairId: tile.pairId }
          : { type: tile.type };
      }
    }
  }

  return {
    id: v.id,
    title: v.title.slice(0, 80),
    description: (v.description || '').slice(0, 300),
    category: v.category,
    authorName: (v.authorName || 'Creador').slice(0, 40),
    width: v.width,
    height: v.height,
    pieces: sanitizeForFirestore(v.pieces),
    boardMap,
    tilesMap,
    startZonesW: v.startZones.w.map(([r, c]) => ({ r, c })),
    startZonesB: v.startZones.b.map(([r, c]) => ({ r, c })),
    promoZonesW: v.promotionZones.w.map(([r, c]) => ({ r, c })),
    promoZonesB: v.promotionZones.b.map(([r, c]) => ({ r, c })),
    promotePool: v.promotionZones.promotePool,
    rules: sanitizeForFirestore(v.rules),
  };
}

function deserializeVariantPayload(
  payload: Record<string, any>,
  fallbackId: string
): VariantDefinition {
  const width = Number(payload.width) || 8;
  const height = Number(payload.height) || 8;
  const initialBoard: VariantDefinition['initialBoard'] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => null)
  );
  const specialTiles: VariantDefinition['specialTiles'] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => null)
  );

  if (payload.boardMap && typeof payload.boardMap === 'object') {
    for (const [key, cell] of Object.entries(payload.boardMap as Record<string, any>)) {
      const [rStr, cStr] = key.split('_');
      const r = Number(rStr);
      const c = Number(cStr);
      if (r >= 0 && r < height && c >= 0 && c < width && cell?.defId && cell?.color) {
        initialBoard[r][c] = { defId: cell.defId, color: cell.color };
      }
    }
  }

  if (payload.tilesMap && typeof payload.tilesMap === 'object') {
    for (const [key, tile] of Object.entries(payload.tilesMap as Record<string, any>)) {
      const [rStr, cStr] = key.split('_');
      const r = Number(rStr);
      const c = Number(cStr);
      if (r >= 0 && r < height && c >= 0 && c < width && tile?.type) {
        specialTiles[r][c] = tile.pairId ? { type: tile.type, pairId: tile.pairId } : { type: tile.type };
      }
    }
  }

  const toCoords = (arr: any[]): [number, number][] =>
    Array.isArray(arr) ? arr.map((item) => [Number(item.r), Number(item.c)]) : [];

  return {
    id: String(payload.id || fallbackId),
    title: String(payload.title || 'Variante Respaldada'),
    description: String(payload.description || ''),
    category: payload.category || 'Comunidad',
    authorName: String(payload.authorName || 'Creador'),
    authorId: String(payload.ownerId || 'cloud'),
    isPublic: Boolean(payload.isPublic),
    createdAt: Date.now(),
    width,
    height,
    pieces: payload.pieces || {},
    initialBoard,
    specialTiles,
    startZones: {
      w: toCoords(payload.startZonesW),
      b: toCoords(payload.startZonesB),
    },
    promotionZones: {
      w: toCoords(payload.promoZonesW),
      b: toCoords(payload.promoZonesB),
      promotePool: Array.isArray(payload.promotePool) ? payload.promotePool : ['queen'],
    },
    rules: payload.rules || {
      victoryMode: 'checkmate',
      allowCastling: true,
      allowEnPassant: true,
      allowDrops: false,
      maxTurns: 200,
      checksToWin: 3,
    },
  };
}

function sanitizeDocId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || `v_${Date.now()}`;
}

export interface CloudBackupRecord {
  backupId: string;
  variantCount: number;
  summary: string;
  createdAtMs: number;
}

export async function ensureCloudUserProfile(user: User, displayName: string): Promise<void> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (displayName || user.displayName || 'Jugador').slice(0, 64),
        backupIntervalHours: BACKUP_INTERVAL_HOURS,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function runCloudBackup(
  user: User,
  displayName: string,
  variants: VariantDefinition[]
): Promise<CloudBackupRecord> {
  await ensureCloudUserProfile(user, displayName);
  const bounded = variants.slice(0, 40);
  const variantIds: string[] = [];

  for (const v of bounded) {
    const safeId = sanitizeDocId(v.id);
    variantIds.push(safeId);
    const vPath = `users/${user.uid}/variants/${safeId}`;
    const vRef = doc(db, 'users', user.uid, 'variants', safeId);
    try {
      const existing = await getDoc(vRef);
      const payload = serializeVariantPayload({ ...v, id: safeId });
      if (!existing.exists()) {
        await setDoc(vRef, {
          id: safeId,
          ownerId: user.uid,
          title: v.title.slice(0, 80),
          description: (v.description || '').slice(0, 300),
          category: (v.category || 'Comunidad').slice(0, 32),
          width: v.width,
          height: v.height,
          payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(
          vRef,
          {
            id: safeId,
            ownerId: user.uid,
            title: v.title.slice(0, 80),
            description: (v.description || '').slice(0, 300),
            category: (v.category || 'Comunidad').slice(0, 32),
            width: v.width,
            height: v.height,
            payload,
            createdAt: existing.data().createdAt,
            updatedAt: serverTimestamp(),
          },
          { merge: false }
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, vPath);
    }
  }

  const backupId = `bkp_${Date.now()}`;
  const bkpPath = `users/${user.uid}/backups/${backupId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'backups', backupId), {
      backupId,
      ownerId: user.uid,
      variantCount: bounded.length,
      summary: `Respaldo automático de ${bounded.length} variante(s)`.slice(0, 200),
      variantIds,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, bkpPath);
  }

  const userPath = `users/${user.uid}`;
  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        displayName: (displayName || user.displayName || 'Jugador').slice(0, 64),
        backupIntervalHours: BACKUP_INTERVAL_HOURS,
        lastBackupAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  return {
    backupId,
    variantCount: bounded.length,
    summary: `Respaldo de ${bounded.length} variante(s)`,
    createdAtMs: Date.now(),
  };
}

export async function restoreCloudVariants(user: User): Promise<{
  variants: VariantDefinition[];
  backups: CloudBackupRecord[];
}> {
  const variantsPath = `users/${user.uid}/variants`;
  const backupsPath = `users/${user.uid}/backups`;
  const variants: VariantDefinition[] = [];
  const backups: CloudBackupRecord[] = [];

  try {
    const vSnap = await getDocs(collection(db, 'users', user.uid, 'variants'));
    vSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (data?.payload) {
        variants.push(deserializeVariantPayload(data.payload, docSnap.id));
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, variantsPath);
  }

  try {
    const bSnap = await getDocs(
      query(collection(db, 'users', user.uid, 'backups'), orderBy('createdAt', 'desc'), limit(8))
    );
    bSnap.forEach((docSnap) => {
      const d = docSnap.data();
      backups.push({
        backupId: String(d.backupId || docSnap.id),
        variantCount: Number(d.variantCount || 0),
        summary: String(d.summary || ''),
        createdAtMs: d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, backupsPath);
  }

  return { variants, backups };
}

export async function publishPublicVariantToFirestore(
  user: User,
  variant: VariantDefinition
): Promise<void> {
  const safeId = sanitizeDocId(variant.id);
  const path = `publicVariants/${safeId}`;
  try {
    const ref = doc(db, 'publicVariants', safeId);
    const snap = await getDoc(ref);
    const payload = serializeVariantPayload({ ...variant, id: safeId, isPublic: true });
    if (!snap.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: user.uid,
        authorName: (variant.authorName || user.displayName || 'Creador').slice(0, 40),
        title: variant.title.slice(0, 80),
        description: (variant.description || '').slice(0, 300),
        category: (variant.category || 'Comunidad').slice(0, 32),
        width: variant.width,
        height: variant.height,
        payload,
        createdAt: serverTimestamp(),
      });
    } else if (snap.data().ownerId === user.uid) {
      await setDoc(ref, {
        id: safeId,
        ownerId: user.uid,
        authorName: (variant.authorName || user.displayName || 'Creador').slice(0, 40),
        title: variant.title.slice(0, 80),
        description: (variant.description || '').slice(0, 300),
        category: (variant.category || 'Comunidad').slice(0, 32),
        width: variant.width,
        height: variant.height,
        payload,
        createdAt: snap.data().createdAt,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudVariant(user: User, variantId: string): Promise<void> {
  const safeId = sanitizeDocId(variantId);
  const path = `users/${user.uid}/variants/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'variants', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
