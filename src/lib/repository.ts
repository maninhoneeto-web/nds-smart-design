import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  ClientRecord,
  EquipmentCatalogItem,
  PriceCatalogItem,
  ProjectRecord,
  ProposalRecord,
} from '../types/project';
import { createSampleProject } from '../engine/defaults';
import { db, handleFirestoreError, OperationType } from './firebase';

const LOCAL_KEYS = {
  projects: 'nds_sd_projects_v1',
  clients: 'nds_sd_clients_v1',
  equipment: 'nds_sd_equipment_v1',
  proposals: 'nds_sd_proposals_v1',
  priceCatalog: 'nds_sd_price_catalog_v1',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function sanitizeId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now().toString(36)}`;
}

// Strip undefined values so Firestore accepts payloads cleanly
function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export async function listProjects(uid: string | null): Promise<ProjectRecord[]> {
  if (!uid) {
    const local = readLocal<ProjectRecord[]>(LOCAL_KEYS.projects, []);
    if (local.length === 0) {
      const sample = createSampleProject('local');
      writeLocal(LOCAL_KEYS.projects, [sample]);
      return [sample];
    }
    return local;
  }
  const path = 'projects';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProjectRecord).sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function saveProjectLocal(project: ProjectRecord): ProjectRecord {
  const nowIso = new Date().toISOString();
  const safeId = sanitizeId(project.id);
  const record: ProjectRecord = {
    ...project,
    id: safeId,
    ownerId: project.ownerId || 'local',
    createdAtIso: project.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  const existing = readLocal<ProjectRecord[]>(LOCAL_KEYS.projects, []);
  const idx = existing.findIndex((p) => p.id === safeId);
  const next = idx >= 0 ? existing.map((p, i) => (i === idx ? record : p)) : [record, ...existing];
  writeLocal(LOCAL_KEYS.projects, next);
  return record;
}

export async function saveProject(uid: string | null, project: ProjectRecord, isCreate = false): Promise<ProjectRecord> {
  const nowIso = new Date().toISOString();
  const safeId = sanitizeId(project.id);
  const record: ProjectRecord = {
    ...project,
    id: safeId,
    ownerId: uid || 'local',
    createdAtIso: project.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  if (!uid) {
    const existing = readLocal<ProjectRecord[]>(LOCAL_KEYS.projects, []);
    const idx = existing.findIndex((p) => p.id === safeId);
    const next = idx >= 0 ? existing.map((p, i) => (i === idx ? record : p)) : [record, ...existing];
    writeLocal(LOCAL_KEYS.projects, next);
    return record;
  }

  const path = `projects/${safeId}`;
  try {
    const clean = stripUndefined(record);
    if (isCreate) {
      await setDoc(doc(db, 'projects', safeId), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, ownerId: _o, createdAt: _c, createdAtIso: _ci, updatedAt: _u, ...mutable } = clean;
      await updateDoc(doc(db, 'projects', safeId), {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeProject(uid: string | null, projectId: string): Promise<void> {
  if (!uid) {
    const existing = readLocal<ProjectRecord[]>(LOCAL_KEYS.projects, []);
    writeLocal(LOCAL_KEYS.projects, existing.filter((p) => p.id !== projectId));
    return;
  }
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listClients(uid: string | null): Promise<ClientRecord[]> {
  if (!uid) {
    return readLocal<ClientRecord[]>(LOCAL_KEYS.clients, []);
  }
  const path = 'clients';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClientRecord).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveClient(uid: string | null, client: ClientRecord, isCreate = false): Promise<ClientRecord> {
  const nowIso = new Date().toISOString();
  const safeId = sanitizeId(client.id);
  const record: ClientRecord = {
    ...client,
    id: safeId,
    ownerId: uid || 'local',
    createdAtIso: client.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  if (!uid) {
    const existing = readLocal<ClientRecord[]>(LOCAL_KEYS.clients, []);
    const idx = existing.findIndex((c) => c.id === safeId);
    const next = idx >= 0 ? existing.map((c, i) => (i === idx ? record : c)) : [record, ...existing];
    writeLocal(LOCAL_KEYS.clients, next);
    return record;
  }

  const path = `clients/${safeId}`;
  try {
    const clean = stripUndefined(record);
    if (isCreate) {
      await setDoc(doc(db, 'clients', safeId), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, ownerId: _o, createdAtIso: _ci, ...mutable } = clean;
      await updateDoc(doc(db, 'clients', safeId), {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeClient(uid: string | null, clientId: string): Promise<void> {
  if (!uid) {
    const existing = readLocal<ClientRecord[]>(LOCAL_KEYS.clients, []);
    writeLocal(LOCAL_KEYS.clients, existing.filter((c) => c.id !== clientId));
    return;
  }
  const path = `clients/${clientId}`;
  try {
    await deleteDoc(doc(db, 'clients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listEquipment(uid: string | null): Promise<EquipmentCatalogItem[]> {
  if (!uid) {
    return readLocal<EquipmentCatalogItem[]>(LOCAL_KEYS.equipment, []);
  }
  const path = 'equipment';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as EquipmentCatalogItem).sort((a, b) => a.model.localeCompare(b.model));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveEquipmentItem(
  uid: string | null,
  item: EquipmentCatalogItem,
  isCreate = false
): Promise<EquipmentCatalogItem> {
  const nowIso = new Date().toISOString();
  const safeId = sanitizeId(item.id);
  const record: EquipmentCatalogItem = {
    ...item,
    id: safeId,
    ownerId: uid || 'local',
    createdAtIso: item.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  if (!uid) {
    const existing = readLocal<EquipmentCatalogItem[]>(LOCAL_KEYS.equipment, []);
    const idx = existing.findIndex((e) => e.id === safeId);
    const next = idx >= 0 ? existing.map((e, i) => (i === idx ? record : e)) : [record, ...existing];
    writeLocal(LOCAL_KEYS.equipment, next);
    return record;
  }

  const path = `equipment/${safeId}`;
  try {
    const clean = stripUndefined(record);
    if (isCreate) {
      await setDoc(doc(db, 'equipment', safeId), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, ownerId: _o, createdAtIso: _ci, ...mutable } = clean;
      await updateDoc(doc(db, 'equipment', safeId), {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeEquipmentItem(uid: string | null, id: string): Promise<void> {
  if (!uid) {
    const existing = readLocal<EquipmentCatalogItem[]>(LOCAL_KEYS.equipment, []);
    writeLocal(LOCAL_KEYS.equipment, existing.filter((e) => e.id !== id));
    return;
  }
  const path = `equipment/${id}`;
  try {
    await deleteDoc(doc(db, 'equipment', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listProposals(uid: string | null): Promise<ProposalRecord[]> {
  if (!uid) {
    return readLocal<ProposalRecord[]>(LOCAL_KEYS.proposals, []);
  }
  const path = 'proposals';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProposalRecord).sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProposal(uid: string | null, proposal: ProposalRecord): Promise<ProposalRecord> {
  const nowIso = new Date().toISOString();
  const safeId = sanitizeId(proposal.id);
  const record: ProposalRecord = {
    ...proposal,
    id: safeId,
    ownerId: uid || 'local',
    createdAtIso: proposal.createdAtIso || nowIso,
  };

  if (!uid) {
    const existing = readLocal<ProposalRecord[]>(LOCAL_KEYS.proposals, []);
    writeLocal(LOCAL_KEYS.proposals, [record, ...existing]);
    return record;
  }

  const path = `proposals/${safeId}`;
  try {
    const payload = {
      ...stripUndefined(record),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'proposals', safeId), payload);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listPriceCatalog(uid: string | null): Promise<PriceCatalogItem[]> {
  if (!uid) {
    return readLocal<PriceCatalogItem[]>(LOCAL_KEYS.priceCatalog, []);
  }
  const path = 'priceCatalog';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PriceCatalogItem)
      .sort((a, b) => a.description.localeCompare(b.description));
  } catch (error) {
    console.warn('Falha ao ler priceCatalog na nuvem, usando cache local:', error);
    return readLocal<PriceCatalogItem[]>(LOCAL_KEYS.priceCatalog, []);
  }
}

export async function savePriceCatalogItem(
  uid: string | null,
  item: PriceCatalogItem,
  isCreate = false
): Promise<PriceCatalogItem> {
  const nowIso = new Date().toISOString();
  const safeId = sanitizeId(item.id);
  const record: PriceCatalogItem = {
    ...item,
    id: safeId,
    ownerId: uid || 'local',
    unitCost: Math.max(0, Number(item.unitCost) || 0),
    createdAtIso: item.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  // Always keep a fast local cache copy as well
  const localExisting = readLocal<PriceCatalogItem[]>(LOCAL_KEYS.priceCatalog, []);
  const localIdx = localExisting.findIndex((x) => x.id === safeId);
  const localNext =
    localIdx >= 0
      ? localExisting.map((x, i) => (i === localIdx ? record : x))
      : [record, ...localExisting];
  writeLocal(LOCAL_KEYS.priceCatalog, localNext);

  if (!uid) return record;

  const path = `priceCatalog/${safeId}`;
  try {
    const clean = stripUndefined(record);
    if (isCreate) {
      await setDoc(doc(db, 'priceCatalog', safeId), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, ownerId: _o, createdAtIso: _ci, ...mutable } = clean;
      await updateDoc(doc(db, 'priceCatalog', safeId), {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removePriceCatalogItem(uid: string | null, id: string): Promise<void> {
  const localExisting = readLocal<PriceCatalogItem[]>(LOCAL_KEYS.priceCatalog, []);
  writeLocal(
    LOCAL_KEYS.priceCatalog,
    localExisting.filter((x) => x.id !== id)
  );
  if (!uid) return;
  const path = `priceCatalog/${id}`;
  try {
    await deleteDoc(doc(db, 'priceCatalog', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
