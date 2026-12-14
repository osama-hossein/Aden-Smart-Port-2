import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  type QueryConstraint,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase/client';
import { canReadRecord, canWriteCollection, type RlsSessionContext } from '../lib/rbac/rls';
import { redactRecordForRole } from '../security/permissions';
import {
  buildAdenSeedDataset,
  getSeedCounts,
  type SeedDataset,
} from '../lib/seedData';
import { UserRole, type FirestoreCollectionName } from '../types/database';

export const SIM_DB_STORAGE_KEY = 'aden-port-sim-db-v1';

export class PortServiceError extends Error {
  public readonly code: 'PERMISSION_DENIED' | 'NOT_FOUND' | 'VALIDATION_ERROR' | 'CONFLICT';
  public readonly collection: FirestoreCollectionName;

  constructor(
    code: 'PERMISSION_DENIED' | 'NOT_FOUND' | 'VALIDATION_ERROR' | 'CONFLICT',
    collectionName: FirestoreCollectionName,
    message: string
  ) {
    super(message);
    this.name = 'PortServiceError';
    this.code = code;
    this.collection = collectionName;
  }
}

export interface ListQueryOptions<T> {
  session: RlsSessionContext;
  page?: number;
  pageSize?: number;
  search?: string;
  searchFields?: (keyof T)[];
  filters?: Partial<Record<keyof T, unknown>>;
  sortBy?: keyof T;
  sortOrder?: 'asc' | 'desc';
  /** Force simulation store even if Firebase user is signed in (useful for unit tests). */
  preferLocal?: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  source: 'firestore' | 'simulation';
}

let inMemoryFallbackStore: SeedDataset | null = null;

export function readSimulationStore(): SeedDataset {
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = window.localStorage.getItem(SIM_DB_STORAGE_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as SeedDataset;
      } catch {
        // Corrupt local payload; rebuild cleanly
      }
    }
    const fresh = buildAdenSeedDataset();
    window.localStorage.setItem(SIM_DB_STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }

  if (!inMemoryFallbackStore) {
    inMemoryFallbackStore = buildAdenSeedDataset();
  }
  return inMemoryFallbackStore;
}

export function writeSimulationStore(dataset: SeedDataset): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(SIM_DB_STORAGE_KEY, JSON.stringify(dataset));
  } else {
    inMemoryFallbackStore = dataset;
  }
}

export function getSimulationCollectionCounts(): Record<FirestoreCollectionName, number> {
  return getSeedCounts(readSimulationStore());
}

function shouldUseLiveFirestore(preferLocal?: boolean): boolean {
  if (preferLocal) return false;
  return typeof window !== 'undefined' && Boolean(auth.currentUser);
}

function applyFiltersSearchSortAndPaginate<T extends Record<string, unknown>>(
  rawRecords: T[],
  collectionName: FirestoreCollectionName,
  options: ListQueryOptions<T>,
  source: 'firestore' | 'simulation'
): PaginatedResult<T> {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 20));

  // Enforce row-level security AND role-based field redaction BEFORE search/sort/return
  // so restricted roles cannot even discover masked fields via search probes
  let scoped = rawRecords
    .filter((item) => canReadRecord(collectionName, item, options.session))
    .map((item) => redactRecordForRole(collectionName, item, options.session));

  // Field equality filters
  if (options.filters) {
    for (const [key, expected] of Object.entries(options.filters)) {
      if (expected === undefined || expected === null || expected === '' || expected === 'all') {
        continue;
      }
      scoped = scoped.filter((item) => {
        const actual = item[key];
        if (Array.isArray(expected)) {
          return expected.includes(actual);
        }
        return actual === expected;
      });
    }
  }

  // Case-insensitive search across declared searchFields
  const q = options.search?.trim().toLowerCase();
  if (q && options.searchFields && options.searchFields.length > 0) {
    scoped = scoped.filter((item) =>
      options.searchFields!.some((field) => {
        const val = item[field as string];
        return typeof val === 'string' && val.toLowerCase().includes(q);
      })
    );
  }

  // Deterministic sort
  if (options.sortBy) {
    const key = options.sortBy as string;
    const dir = options.sortOrder === 'desc' ? -1 : 1;
    scoped = [...scoped].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (av === bv) return 0;
      if (av === undefined || av === null) return 1;
      if (bv === undefined || bv === null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return (av - bv) * dir;
      }
      return String(av).localeCompare(String(bv)) * dir;
    });
  }

  const total = scoped.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const items = scoped.slice(start, start + pageSize);

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
    source,
  };
}

export function createCollectionRepository<T extends { id: string }>(
  collectionName: FirestoreCollectionName,
  defaultSearchFields: (keyof T)[] = []
) {
  async function list(options: ListQueryOptions<T>): Promise<PaginatedResult<T>> {
    const searchFields = options.searchFields ?? defaultSearchFields;

    if (shouldUseLiveFirestore(options.preferLocal)) {
      try {
        const constraints: QueryConstraint[] = [];
        // Push trader / public scoping constraints down to Firestore query so security rules allow list
        if (options.session.role === 'trader_importer' && options.session.organizationId) {
          if (collectionName === 'documents') {
            constraints.push(where('organizationId', '==', options.session.organizationId));
          } else if (
            collectionName === 'shipments' ||
            collectionName === 'cargoItems' ||
            collectionName === 'containers' ||
            collectionName === 'clearanceWorkflows'
          ) {
            constraints.push(where('consigneeOrgId', '==', options.session.organizationId));
          } else if (collectionName === 'organizations') {
            constraints.push(where('id', '==', options.session.organizationId));
          }
        } else if (options.session.role === 'public_visitor') {
          if (collectionName === 'publicTracking') {
            constraints.push(where('publicTrackingApproved', '==', true));
          } else if (
            collectionName === 'vessels' ||
            collectionName === 'voyages' ||
            collectionName === 'portCalls' ||
            collectionName === 'terminals' ||
            collectionName === 'berths'
          ) {
            constraints.push(where('isPublicSchedule', '==', true));
          }
        }
        constraints.push(limit(200));

        const q = query(collection(db, collectionName), ...constraints);
        const snap = await getDocs(q);
        const rows = snap.docs.map(
          (d) => ({ ...d.data(), id: d.id }) as unknown as T & Record<string, unknown>
        );
        return applyFiltersSearchSortAndPaginate(
          rows,
          collectionName,
          { ...options, searchFields },
          'firestore'
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, collectionName);
      }
    }

    const store = readSimulationStore();
    const listItems = (store[collectionName] ?? []) as unknown as (T &
      Record<string, unknown>)[];
    return applyFiltersSearchSortAndPaginate(
      listItems,
      collectionName,
      { ...options, searchFields },
      'simulation'
    );
  }

  async function getById(
    id: string,
    session: RlsSessionContext,
    preferLocal?: boolean
  ): Promise<T> {
    if (!id || !/^[a-zA-Z0-9_\-]+$/.test(id)) {
      throw new PortServiceError(
        'VALIDATION_ERROR',
        collectionName,
        `Invalid document ID format for ${collectionName}`
      );
    }

    if (shouldUseLiveFirestore(preferLocal)) {
      try {
        const snap = await getDoc(doc(db, collectionName, id));
        if (!snap.exists()) {
          throw new PortServiceError(
            'NOT_FOUND',
            collectionName,
            `Record ${id} not found in ${collectionName}`
          );
        }
        const record = { ...snap.data(), id: snap.id } as unknown as T &
          Record<string, unknown>;
        if (!canReadRecord(collectionName, record, session)) {
          throw new PortServiceError(
            'PERMISSION_DENIED',
            collectionName,
            `Role ${session.role} cannot read ${collectionName}/${id}`
          );
        }
        return redactRecordForRole(collectionName, record, session);
      } catch (error) {
        if (error instanceof PortServiceError) throw error;
        handleFirestoreError(error, OperationType.GET, `${collectionName}/${id}`);
      }
    }

    const store = readSimulationStore();
    const rows = (store[collectionName] ?? []) as unknown as (T &
      Record<string, unknown>)[];
    const found = rows.find((item) => item.id === id);
    if (!found) {
      throw new PortServiceError(
        'NOT_FOUND',
        collectionName,
        `Record ${id} not found in ${collectionName}`
      );
    }
    if (!canReadRecord(collectionName, found, session)) {
      throw new PortServiceError(
        'PERMISSION_DENIED',
        collectionName,
        `Role ${session.role} cannot read ${collectionName}/${id}`
      );
    }
    return redactRecordForRole(collectionName, found, session);
  }

  async function create(
    payload: T,
    session: RlsSessionContext,
    preferLocal?: boolean
  ): Promise<T> {
    const raw = payload as unknown as Record<string, unknown>;
    if (!payload.id || !/^[a-zA-Z0-9_\-]+$/.test(payload.id)) {
      throw new PortServiceError(
        'VALIDATION_ERROR',
        collectionName,
        `Invalid document ID "${payload.id}"`
      );
    }
    if (!canWriteCollection(collectionName, 'create', session, raw)) {
      throw new PortServiceError(
        'PERMISSION_DENIED',
        collectionName,
        `Role ${session.role} is not authorized to create in ${collectionName}`
      );
    }

    if (shouldUseLiveFirestore(preferLocal)) {
      try {
        await setDoc(doc(db, collectionName, payload.id), raw);
        return payload;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `${collectionName}/${payload.id}`);
      }
    }

    const store = readSimulationStore();
    const rows = (store[collectionName] ?? []) as unknown as T[];
    if (rows.some((r) => r.id === payload.id)) {
      throw new PortServiceError(
        'CONFLICT',
        collectionName,
        `Document ${payload.id} already exists in ${collectionName}`
      );
    }
    const nextRows = [payload, ...rows];
    writeSimulationStore({ ...store, [collectionName]: nextRows });
    return payload;
  }

  async function update(
    id: string,
    patch: Partial<T>,
    session: RlsSessionContext,
    preferLocal?: boolean
  ): Promise<T> {
    if (!id || !/^[a-zA-Z0-9_\-]+$/.test(id)) {
      throw new PortServiceError(
        'VALIDATION_ERROR',
        collectionName,
        `Invalid document ID "${id}"`
      );
    }
    if (!canWriteCollection(collectionName, 'update', session, patch as Record<string, unknown>)) {
      throw new PortServiceError(
        'PERMISSION_DENIED',
        collectionName,
        `Role ${session.role} is not authorized to update ${collectionName}/${id}`
      );
    }

    const now = new Date().toISOString();
    const safePatch: Record<string, unknown> = {
      ...patch,
      updatedAt: now,
      updatedBy: session.userId,
    };

    if (shouldUseLiveFirestore(preferLocal)) {
      try {
        const ref = doc(db, collectionName, id);
        const firestorePatch: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(safePatch)) {
          firestorePatch[key] = value === undefined ? deleteField() : value;
        }
        await updateDoc(ref, firestorePatch);
        const updated = await getDoc(ref);
        return { ...updated.data(), id: updated.id } as unknown as T;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
      }
    }

    const store = readSimulationStore();
    const rows = (store[collectionName] ?? []) as unknown as T[];
    const idx = rows.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new PortServiceError(
        'NOT_FOUND',
        collectionName,
        `Record ${id} not found in ${collectionName}`
      );
    }
    const mergedRecord: Record<string, unknown> = {
      ...(rows[idx] as unknown as Record<string, unknown>),
      ...safePatch,
      id,
    };
    for (const [key, value] of Object.entries(safePatch)) {
      if (value === undefined) {
        delete mergedRecord[key];
      }
    }
    const merged = mergedRecord as unknown as T;
    const nextRows = [...rows];
    nextRows[idx] = merged;
    writeSimulationStore({ ...store, [collectionName]: nextRows });
    return merged;
  }

  async function remove(
    id: string,
    session: RlsSessionContext,
    preferLocal?: boolean
  ): Promise<void> {
    if (!id || !/^[a-zA-Z0-9_\-]+$/.test(id)) {
      throw new PortServiceError(
        'VALIDATION_ERROR',
        collectionName,
        `Invalid document ID "${id}"`
      );
    }
    if (
      session.role !== UserRole.SUPER_ADMIN ||
      !canWriteCollection(collectionName, 'delete', session)
    ) {
      throw new PortServiceError(
        'PERMISSION_DENIED',
        collectionName,
        `Only Super Admin is authorized to delete records from ${collectionName} (attempted by ${session.role})`
      );
    }

    if (shouldUseLiveFirestore(preferLocal)) {
      try {
        await deleteDoc(doc(db, collectionName, id));
        return;
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
      }
    }

    const store = readSimulationStore();
    const rows = (store[collectionName] ?? []) as unknown as T[];
    const exists = rows.some((r) => r.id === id);
    if (!exists) {
      throw new PortServiceError(
        'NOT_FOUND',
        collectionName,
        `Record ${id} not found in ${collectionName}`
      );
    }
    writeSimulationStore({
      ...store,
      [collectionName]: rows.filter((r) => r.id !== id),
    });
  }

  return {
    collectionName,
    list,
    getById,
    create,
    update,
    remove,
  };
}
