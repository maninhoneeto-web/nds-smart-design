import type { FloorNode, FloorPlanSheet, FloorPlanState, FloorRoomType, FloorWall } from '../types/project';

export const SHEET_DEFAULT_ID = 'sheet-main';

export interface RoomPreset {
  id: FloorRoomType;
  label: string;
  color: string;
  stroke: string;
}

export const ROOM_PRESETS: RoomPreset[] = [
  { id: 'comum', label: 'Ambiente Comum', color: '#F1F5F9', stroke: '#334155' },
  { id: 'tecnica', label: 'Área Técnica / CPD', color: '#DBEAFE', stroke: '#1D4ED8' },
  { id: 'escritorio', label: 'Escritório / Adm', color: '#E0F2FE', stroke: '#0369A1' },
  { id: 'circulacao', label: 'Circulação / Hall', color: '#F8FAFC', stroke: '#475569' },
  { id: 'deposito', label: 'Depósito / Estoque', color: '#FEF3C7', stroke: '#B45309' },
  { id: 'estacionamento', label: 'Estacionamento / Pátio', color: '#E2E8F0', stroke: '#334155' },
  { id: 'externa', label: 'Área Externa', color: '#DCFCE7', stroke: '#15803D' },
];

export function getRoomPreset(type?: FloorRoomType): RoomPreset {
  return ROOM_PRESETS.find((r) => r.id === type) || ROOM_PRESETS[0];
}

export function extractSheetFromState(
  fp: FloorPlanState,
  id: string = SHEET_DEFAULT_ID,
  name: string = 'Térreo'
): FloorPlanSheet {
  return {
    id,
    name,
    width: fp.width || 1100,
    height: fp.height || 660,
    scaleMetersPerPx: fp.scaleMetersPerPx ?? null,
    gridSizePx: fp.gridSizePx || 20,
    snapToGrid: fp.snapToGrid ?? true,
    orthoLock: fp.orthoLock ?? false,
    iconScale: fp.iconScale,
    fovMode: fp.fovMode,
    legendVisible: fp.legendVisible,
    legendPosition: fp.legendPosition,
    renderStyle: fp.renderStyle,
    wallThicknessPx: fp.wallThicknessPx,
    showDimensions: fp.showDimensions,
    backgroundFileName: fp.backgroundFileName,
    walls: fp.walls || [],
    nodes: fp.nodes || [],
    cables: fp.cables || [],
    texts: fp.texts || [],
    props: fp.props || [],
    layers: fp.layers || {
      background: true,
      walls: true,
      cameras: true,
      fov: true,
      cables: true,
      infra: true,
      grid: true,
      labels: true,
      props: true,
      dimensions: true,
    },
  };
}

export function getFloorPlanSheets(fp: FloorPlanState): FloorPlanSheet[] {
  if (Array.isArray(fp.sheets) && fp.sheets.length > 0) {
    return fp.sheets;
  }
  return [extractSheetFromState(fp, fp.activeSheetId || SHEET_DEFAULT_ID, 'Planta Principal')];
}

export function getActiveSheetId(fp: FloorPlanState): string {
  const sheets = getFloorPlanSheets(fp);
  if (fp.activeSheetId && sheets.some((s) => s.id === fp.activeSheetId)) {
    return fp.activeSheetId;
  }
  return sheets[0].id;
}

export function buildFloorPlanStateFromSheets(
  sheets: FloorPlanSheet[],
  activeSheetId: string
): FloorPlanState {
  const safeSheets = sheets.length > 0 ? sheets : [makeBlankSheet(SHEET_DEFAULT_ID, 'Térreo')];
  const active = safeSheets.find((s) => s.id === activeSheetId) || safeSheets[0];
  return {
    width: active.width,
    height: active.height,
    scaleMetersPerPx: active.scaleMetersPerPx,
    gridSizePx: active.gridSizePx,
    snapToGrid: active.snapToGrid,
    orthoLock: active.orthoLock,
    iconScale: active.iconScale,
    fovMode: active.fovMode,
    legendVisible: active.legendVisible,
    legendPosition: active.legendPosition,
    renderStyle: active.renderStyle,
    wallThicknessPx: active.wallThicknessPx,
    showDimensions: active.showDimensions,
    backgroundFileName: active.backgroundFileName,
    walls: active.walls,
    nodes: active.nodes,
    cables: active.cables,
    texts: active.texts,
    props: active.props || [],
    layers: active.layers,
    sheets: safeSheets,
    activeSheetId: active.id,
  };
}

export function syncActiveSheetIntoFloorPlan(fp: FloorPlanState): FloorPlanState {
  const sheets = getFloorPlanSheets(fp);
  const activeId = getActiveSheetId(fp);
  const updatedSheets = sheets.map((s) =>
    s.id === activeId ? extractSheetFromState(fp, s.id, s.name) : s
  );
  return {
    ...fp,
    sheets: updatedSheets,
    activeSheetId: activeId,
  };
}

export function makeBlankSheet(id: string, name: string, width = 1100, height = 660): FloorPlanSheet {
  return {
    id,
    name,
    width,
    height,
    scaleMetersPerPx: 0.04,
    gridSizePx: 20,
    snapToGrid: true,
    orthoLock: false,
    iconScale: 0.62,
    fovMode: 'selected',
    legendVisible: true,
    legendPosition: 'bottom-left',
    renderStyle: 'technical',
    wallThicknessPx: 6,
    showDimensions: false,
    walls: [],
    nodes: [],
    cables: [],
    texts: [],
    props: [],
    layers: {
      background: true,
      walls: true,
      cameras: true,
      fov: true,
      cables: true,
      infra: true,
      grid: true,
      labels: true,
      props: true,
      dimensions: true,
    },
  };
}

export function hasFloorPlanSheetContent(sheet: FloorPlanSheet, bgDataUrl?: string | null): boolean {
  return Boolean(
    bgDataUrl ||
      (sheet.walls && sheet.walls.length > 0) ||
      (sheet.nodes && sheet.nodes.length > 0) ||
      (sheet.cables && sheet.cables.length > 0) ||
      (sheet.texts && sheet.texts.length > 0) ||
      (sheet.props && sheet.props.length > 0)
  );
}

export function hasFloorPlanContent(
  fp: FloorPlanState,
  bgDataUrl?: string | null,
  sheetBgMap?: Record<string, string | null | undefined>
): boolean {
  if (Array.isArray(fp.sheets) && fp.sheets.length > 0) {
    return fp.sheets.some((s, idx) =>
      hasFloorPlanSheetContent(s, sheetBgMap ? sheetBgMap[s.id] : idx === 0 ? bgDataUrl : null)
    );
  }
  return Boolean(
    bgDataUrl ||
      (fp.walls && fp.walls.length > 0) ||
      (fp.nodes && fp.nodes.length > 0) ||
      (fp.cables && fp.cables.length > 0) ||
      (fp.texts && fp.texts.length > 0) ||
      (fp.props && fp.props.length > 0)
  );
}

export function raySegmentIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number | null {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const denom = dx * vy - dy * vx;
  if (Math.abs(denom) < 1e-6) return null;
  const wx = x1 - ox;
  const wy = y1 - oy;
  const t = (wx * vy - wy * vx) / denom;
  const u = (wx * dy - wy * dx) / denom;
  if (t >= 0 && u >= 0 && u <= 1) return t;
  return null;
}

export function getWallSegments(walls: FloorWall[]): { x1: number; y1: number; x2: number; y2: number }[] {
  const segs: { x1: number; y1: number; x2: number; y2: number }[] = [];
  walls.forEach((w) => {
    if (w.kind === 'wall') {
      segs.push({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
    } else {
      const minX = Math.min(w.x1, w.x2);
      const maxX = Math.max(w.x1, w.x2);
      const minY = Math.min(w.y1, w.y2);
      const maxY = Math.max(w.y1, w.y2);
      segs.push({ x1: minX, y1: minY, x2: maxX, y2: minY });
      segs.push({ x1: maxX, y1: minY, x2: maxX, y2: maxY });
      segs.push({ x1: maxX, y1: maxY, x2: minX, y2: maxY });
      segs.push({ x1: minX, y1: maxY, x2: minX, y2: minY });
    }
  });
  return segs;
}

export function buildFovPath(
  node: FloorNode,
  scaleMetersPerPx: number | null,
  wallSegs: { x1: number; y1: number; x2: number; y2: number }[]
): { path: string; handleX: number; handleY: number; radiusPx: number } {
  const pxPerM = scaleMetersPerPx && scaleMetersPerPx > 0 ? 1 / scaleMetersPerPx : 25;
  const radiusPx = Math.max(18, Math.min(640, (node.fovRangeM || 5) * pxPerM));
  const halfAngle = Math.min(180, Math.max(8, (node.fovAngleDeg || 85) / 2));
  const startRad = ((node.rotationDeg - halfAngle) * Math.PI) / 180;
  const endRad = ((node.rotationDeg + halfAngle) * Math.PI) / 180;
  const centerRad = (node.rotationDeg * Math.PI) / 180;

  const steps = 28;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = startRad + ((endRad - startRad) * i) / steps;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let bestT = radiusPx;
    for (let s = 0; s < wallSegs.length; s++) {
      const seg = wallSegs[s];
      const t = raySegmentIntersect(node.x, node.y, dx, dy, seg.x1, seg.y1, seg.x2, seg.y2);
      if (t !== null && t > 2 && t < bestT) bestT = t;
    }
    pts.push(`${(node.x + dx * bestT).toFixed(1)},${(node.y + dy * bestT).toFixed(1)}`);
  }

  const path =
    halfAngle >= 179
      ? `M ${pts[0]} L ${pts.join(' L ')} Z`
      : `M ${node.x.toFixed(1)},${node.y.toFixed(1)} L ${pts.join(' L ')} Z`;

  return {
    path,
    handleX: node.x + Math.cos(centerRad) * radiusPx,
    handleY: node.y + Math.sin(centerRad) * radiusPx,
    radiusPx,
  };
}

export function formatCameraShortCode(node: FloorNode, cameraIndex: number): string {
  const m = node.code.match(/^(?:CAM|C)-?0*(\d+)$/i);
  const num = m ? Number(m[1]) : cameraIndex + 1;
  return `C${String(num).padStart(2, '0')}`;
}
