import type { FloorNode, FloorPlanState, FloorRoomType, FloorWall } from '../types/project';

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

export function hasFloorPlanContent(fp: FloorPlanState, bgDataUrl?: string | null): boolean {
  return (
    Boolean(bgDataUrl) ||
    (fp.walls && fp.walls.length > 0) ||
    (fp.nodes && fp.nodes.length > 0) ||
    (fp.cables && fp.cables.length > 0) ||
    (fp.texts && fp.texts.length > 0)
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
  const radiusPx = Math.max(30, Math.min(640, (node.fovRangeM || 14) * pxPerM));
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
