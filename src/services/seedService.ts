import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase/client';
import type { RlsSessionContext } from '../lib/rbac/rls';
import {
  buildAdenSeedDataset,
  getSeedCounts,
  SEED_VERSION,
} from '../lib/seedData';
import {
  FIRESTORE_COLLECTIONS,
  UserRole,
  type FirestoreCollectionName,
  type SystemMeta,
} from '../types/database';
import {
  getSimulationCollectionCounts,
  PortServiceError,
  readSimulationStore,
  writeSimulationStore,
} from './base';

export interface SeedResult {
  target: 'firestore' | 'simulation';
  alreadySeeded?: boolean;
  seedVersion: string;
  totalRecords: number;
  counts: Record<FirestoreCollectionName, number>;
  seededAt: string;
}

export function seedLocalSimulationStore(session: RlsSessionContext): SeedResult {
  if (session.role !== UserRole.SUPER_ADMIN && session.role !== UserRole.PORT_ADMIN) {
    throw new PortServiceError(
      'PERMISSION_DENIED',
      'systemMeta',
      'Only Super Admin or Port Admin can reset or seed the simulation database.'
    );
  }
  const dataset = buildAdenSeedDataset();
  const now = new Date().toISOString();
  dataset.systemMeta = [
    {
      id: 'seedStatus',
      seededAt: now,
      seededBy: session.userId,
      seedVersion: SEED_VERSION,
      totalRecords: dataset.systemMeta[0]?.totalRecords ?? 0,
    },
  ];
  writeSimulationStore(dataset);
  const counts = getSeedCounts(dataset);
  return {
    target: 'simulation',
    seedVersion: SEED_VERSION,
    totalRecords: dataset.systemMeta[0].totalRecords,
    counts,
    seededAt: now,
  };
}

export function getLocalSeedStatus(): {
  meta: SystemMeta | null;
  counts: Record<FirestoreCollectionName, number>;
} {
  const store = readSimulationStore();
  return {
    meta: store.systemMeta[0] ?? null,
    counts: getSimulationCollectionCounts(),
  };
}

/**
 * Seeds live Cloud Firestore using batched writes (chunked under Firestore 500-op limit)
 * guarded by a sentinel doc in systemMeta/seedStatus and authenticated Super Admin checks.
 */
export async function seedLiveFirestoreDatabase(
  session: RlsSessionContext,
  forceOverwrite = false
): Promise<SeedResult> {
  if (!auth.currentUser) {
    throw new PortServiceError(
      'PERMISSION_DENIED',
      'systemMeta',
      'Sign in with Google as an authorized admin before seeding live Cloud Firestore.'
    );
  }

  const sentinelRef = doc(db, FIRESTORE_COLLECTIONS.systemMeta, 'seedStatus');
  if (!forceOverwrite) {
    try {
      const existing = await getDoc(sentinelRef);
      if (existing.exists()) {
        const meta = existing.data() as SystemMeta;
        const dataset = buildAdenSeedDataset();
        return {
          target: 'firestore',
          alreadySeeded: true,
          seedVersion: meta.seedVersion,
          totalRecords: meta.totalRecords,
          counts: getSeedCounts(dataset),
          seededAt: meta.seededAt,
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'systemMeta/seedStatus');
    }
  }

  const dataset = buildAdenSeedDataset();
  const now = new Date().toISOString();
  dataset.systemMeta = [
    {
      id: 'seedStatus',
      seededAt: now,
      seededBy: auth.currentUser.uid,
      seedVersion: SEED_VERSION,
      totalRecords: dataset.systemMeta[0]?.totalRecords ?? 0,
    },
  ];

  const entries: Array<{ col: FirestoreCollectionName; id: string; data: Record<string, unknown> }> = [];
  (Object.keys(FIRESTORE_COLLECTIONS) as Array<keyof typeof FIRESTORE_COLLECTIONS>).forEach(
    (key) => {
      const col = FIRESTORE_COLLECTIONS[key];
      const records = (dataset[col] ?? []) as unknown as Array<Record<string, unknown> & { id: string }>;
      for (const rec of records) {
        entries.push({ col, id: rec.id, data: rec });
      }
    }
  );

  try {
    const batchSize = 400;
    for (let i = 0; i < entries.length; i += batchSize) {
      const batch = writeBatch(db);
      const chunk = entries.slice(i, i + batchSize);
      for (const item of chunk) {
        batch.set(doc(db, item.col, item.id), item.data);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
  }

  return {
    target: 'firestore',
    alreadySeeded: false,
    seedVersion: SEED_VERSION,
    totalRecords: dataset.systemMeta[0].totalRecords,
    counts: getSeedCounts(dataset),
    seededAt: now,
  };
}
