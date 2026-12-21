const DB_NAME = 'nds_smart_plan_backgrounds';
const STORE_NAME = 'backgrounds';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export function getFloorPlanBgKey(projectId: string, sheetId?: string): string {
  if (!sheetId || sheetId === 'sheet-main') return projectId;
  return `${projectId}::${sheetId}`;
}

export async function saveFloorPlanBackground(
  projectId: string,
  dataUrl: string,
  sheetId?: string
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const key = getFloorPlanBgKey(projectId, sheetId);
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(dataUrl, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadFloorPlanBackground(
  projectId: string,
  sheetId?: string,
  fallbackToLegacy = true
): Promise<string | null> {
  const db = await openDb();
  if (!db) return null;
  const key = getFloorPlanBgKey(projectId, sheetId);
  const readKey = (k: string) =>
    new Promise<string | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(k);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });

  const primary = await readKey(key);
  if (primary) return primary;
  if (fallbackToLegacy && key !== projectId && sheetId === 'sheet-main') {
    return readKey(projectId);
  }
  return null;
}

export async function deleteFloorPlanBackground(
  projectId: string,
  sheetId?: string
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const key = getFloorPlanBgKey(projectId, sheetId);
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function copyFloorPlanBackground(
  projectId: string,
  fromSheetId: string,
  toSheetId: string
): Promise<string | null> {
  const dataUrl = await loadFloorPlanBackground(projectId, fromSheetId, fromSheetId === 'sheet-main');
  if (dataUrl) {
    await saveFloorPlanBackground(projectId, dataUrl, toSheetId);
  }
  return dataUrl;
}
