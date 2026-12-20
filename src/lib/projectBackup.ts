import { sanitizeBitrateMbps } from '../engine/calculations';
import { makeId } from '../engine/defaults';
import type { CompanyProfile, ProjectRecord } from '../types/project';
import { loadCompanyProfile, saveCompanyProfile } from './companyStore';
import { loadFloorPlanBackground, saveFloorPlanBackground } from './floorPlanBgStore';

export interface ProjectBackupBundle {
  format: 'NDS_SMART_DESIGN_BACKUP';
  version: 1;
  exportedAtIso: string;
  project: ProjectRecord;
  floorPlanBackgroundDataUrl: string | null;
  companyProfile?: CompanyProfile;
}

export async function exportFullProjectBundle(project: ProjectRecord): Promise<string> {
  const bg = await loadFloorPlanBackground(project.id);
  const bundle: ProjectBackupBundle = {
    format: 'NDS_SMART_DESIGN_BACKUP',
    version: 1,
    exportedAtIso: new Date().toISOString(),
    project: JSON.parse(JSON.stringify(project)) as ProjectRecord,
    floorPlanBackgroundDataUrl: bg,
    companyProfile: loadCompanyProfile(),
  };

  const json = JSON.stringify(bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = (project.projectTitle || 'projeto-nds')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const fileName = `${safeName || 'projeto-nds'}.nds.json`;

  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return fileName;
}

export async function importFullProjectBundle(
  file: File,
  ownerId: string | null
): Promise<{ project: ProjectRecord; hasBackground: boolean; bitrateFixedCount: number }> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Arquivo inválido: não foi possível ler o JSON do backup.');
  }

  const obj = parsed as Partial<ProjectBackupBundle>;
  if (!obj || obj.format !== 'NDS_SMART_DESIGN_BACKUP' || !obj.project || typeof obj.project !== 'object') {
    throw new Error('Arquivo não reconhecido como backup do NDS SMART DESIGN (.nds.json).');
  }

  const raw = obj.project as ProjectRecord;
  if (!raw.cameraGroups || !raw.cabling || !raw.switches || !raw.storage || !raw.floorPlan) {
    throw new Error('Backup incompleto: faltam seções obrigatórias do projeto.');
  }

  let bitrateFixedCount = 0;
  const fixedGroups = raw.cameraGroups.map((g) => {
    const clean = sanitizeBitrateMbps(g.bitrateMbps);
    if (clean !== g.bitrateMbps) bitrateFixedCount++;
    return { ...g, bitrateMbps: clean };
  });

  const fixedNodes = (raw.floorPlan.nodes || []).map((n) => {
    if (n.type !== 'camera' || n.bitrateMbps === undefined) return n;
    const clean = sanitizeBitrateMbps(n.bitrateMbps);
    if (clean !== n.bitrateMbps) bitrateFixedCount++;
    return { ...n, bitrateMbps: clean };
  });

  const nowIso = new Date().toISOString();
  const newId = makeId('prj');
  const importedProject: ProjectRecord = {
    ...raw,
    id: newId,
    ownerId: ownerId || 'local',
    cameraGroups: fixedGroups,
    floorPlan: { ...raw.floorPlan, nodes: fixedNodes },
    createdAt: undefined,
    updatedAt: undefined,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  let hasBackground = false;
  if (typeof obj.floorPlanBackgroundDataUrl === 'string' && obj.floorPlanBackgroundDataUrl.startsWith('data:image/')) {
    await saveFloorPlanBackground(newId, obj.floorPlanBackgroundDataUrl);
    hasBackground = true;
  }

  if (obj.companyProfile && typeof obj.companyProfile === 'object') {
    saveCompanyProfile({ ...loadCompanyProfile(), ...obj.companyProfile });
  }

  return { project: importedProject, hasBackground, bitrateFixedCount };
}
