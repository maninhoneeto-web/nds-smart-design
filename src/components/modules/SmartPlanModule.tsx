import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  Building2,
  Cable,
  Camera,
  CheckSquare,
  Copy,
  Eraser,
  FileDown,
  FilePlus2,
  FlipHorizontal2,
  Grid,
  Hand,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Network,
  Pencil,
  Plus,
  Redo2,
  RefreshCw,
  RotateCw,
  Ruler,
  Scan,
  Server,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CABLE_COLORS, makeId } from '../../engine/defaults';
import {
  CABLE_CHANNEL_LIMIT_M,
  CABLE_PERMANENT_LIMIT_M,
} from '../../engine/calculations';
import {
  copyFloorPlanBackground,
  deleteFloorPlanBackground,
  loadFloorPlanBackground,
  saveFloorPlanBackground,
} from '../../lib/floorPlanBgStore';
import {
  buildFloorPlanStateFromSheets,
  getActiveSheetId,
  getFloorPlanSheets,
  makeBlankSheet,
  syncActiveSheetIntoFloorPlan,
} from '../../lib/floorPlanUtils';
import { formatIntBR, formatNumberBR } from '../../lib/formatters';
import { compressImageFileToDataUrl } from '../../lib/imageUtils';
import { exportFloorPlanPdf } from '../../lib/pdfExport';
import type {
  CableCategory,
  CameraType,
  FloorCable,
  FloorFovMode,
  FloorLegendPosition,
  FloorMarkerStyle,
  FloorNode,
  FloorPhotoShape,
  FloorPlanLayers,
  FloorPlanSheet,
  FloorPlanState,
  FloorProp,
  FloorRenderStyle,
  FloorRoomType,
  FloorSymbolKind,
  FloorTextNote,
  FloorTextureType,
  FloorWall,
  ProjectRecord,
} from '../../types/project';
import {
  FLOOR_TEXTURES,
  FloorPropSvg,
  FloorTextureDefs,
  RoomDimensionsSvg,
  SYMBOL_CATALOG,
  SymbolPreviewSvg,
  getFloorTexturePatternId,
  getSymbolCatalogItem,
  inferFloorTexture,
  snapOpeningToNearestWall,
} from '../shared/FloorPlanArchitecturalSvg';
import {
  DEFAULT_ICON_SCALE,
  FloorPlanMarkerSvg,
  LegendMiniIcon,
  MARKER_COLOR_SWATCHES,
} from '../shared/FloorPlanMarkerSvg';
import {
  FloorPlanWizardModal,
  type GeneratedHumanizedPlan,
} from '../shared/FloorPlanWizardModal';
import { btnPrimaryCls, btnSecondaryCls, inputCls } from '../shared/UiPrimitives';

type ToolId =
  | 'select'
  | 'pan'
  | 'scale'
  | 'wall'
  | 'room'
  | 'camera'
  | 'switch'
  | 'rack'
  | 'nvr'
  | 'point'
  | 'electrical'
  | 'cable'
  | 'measure'
  | 'text'
  | 'eraser';

type RoomCorner = 'nw' | 'ne' | 'sw' | 'se';

interface Pt {
  x: number;
  y: number;
}

const ROOM_PRESETS: { id: FloorRoomType; label: string; color: string; stroke: string }[] = [
  { id: 'comum', label: 'Ambiente Comum', color: '#F1F5F9', stroke: '#334155' },
  { id: 'tecnica', label: 'Área Técnica / CPD', color: '#DBEAFE', stroke: '#1D4ED8' },
  { id: 'escritorio', label: 'Escritório / Adm', color: '#E0F2FE', stroke: '#0369A1' },
  { id: 'circulacao', label: 'Circulação / Hall', color: '#F8FAFC', stroke: '#475569' },
  { id: 'deposito', label: 'Depósito / Estoque', color: '#FEF3C7', stroke: '#B45309' },
  { id: 'estacionamento', label: 'Estacionamento / Pátio', color: '#E2E8F0', stroke: '#334155' },
  { id: 'externa', label: 'Área Externa', color: '#DCFCE7', stroke: '#15803D' },
];

const DEFAULT_BLANK_PX_PER_M = 40; // Crisp integer grid: 0.5 m = 20 px, 1.0 m = 40 px
const MAX_HISTORY = 40;

function getRoomPreset(type?: FloorRoomType) {
  return ROOM_PRESETS.find((r) => r.id === type) || ROOM_PRESETS[0];
}

// Compute ray-segment intersection distance t along ray (ox,oy)+t*(dx,dy)
function raySegmentIntersect(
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

function getWallSegments(walls: FloorWall[]): { x1: number; y1: number; x2: number; y2: number }[] {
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

// Builds an SVG path for a camera's FOV cone, occluded by drawn vector walls
function buildFovPath(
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

function polylineLengthPx(points: Pt[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) {
    sum += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return sum;
}

function calcCableMeters(
  lengthPx: number,
  scaleMetersPerPx: number | null,
  verticalDropM: number,
  terminationAllowanceM: number
): number {
  const mPerPx = scaleMetersPerPx || 0.04;
  return Number((lengthPx * mPerPx + verticalDropM * 2 + terminationAllowanceM * 2).toFixed(1));
}

function applySlack(baseMeters: number, slackPercent: number): number {
  const factor = 1 + Math.max(0, slackPercent || 0) / 100;
  return Number((baseMeters * factor).toFixed(1));
}

function applyOrthoLock(origin: Pt, target: Pt): Pt {
  const dx = Math.abs(target.x - origin.x);
  const dy = Math.abs(target.y - origin.y);
  return dx >= dy ? { x: target.x, y: origin.y } : { x: origin.x, y: target.y };
}

function nextCode(nodes: FloorNode[], prefix: string): string {
  const nums = nodes
    .map((n) => {
      const m = n.code.match(new RegExp(`^${prefix}-(\\d+)$`));
      return m ? Number(m[1]) : 0;
    })
    .filter((n) => n > 0);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return `${prefix}-${String(next).padStart(2, '0')}`;
}

function parseLocalePositive(value: string): number | null {
  const n = Number(value.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function cloneFp(fp: FloorPlanState): FloorPlanState {
  return JSON.parse(JSON.stringify(fp)) as FloorPlanState;
}

export function SmartPlanModule({
  project,
  onChangeFloorPlan,
  onSyncProjectFromPlan,
  onChangeSlackPercent,
  onOpenPdfCenter,
  onSheetBackgroundChange,
}: {
  project: ProjectRecord;
  onChangeFloorPlan: (next: FloorPlanState) => void;
  onSyncProjectFromPlan: () => void;
  onChangeSlackPercent?: (slackPercent: number) => void;
  onOpenPdfCenter?: () => void;
  onSheetBackgroundChange?: (sheetId: string, dataUrl: string | null) => void;
}) {
  const fp = project.floorPlan;
  const sheets = useMemo(() => getFloorPlanSheets(fp), [fp]);
  const activeSheetId = useMemo(() => getActiveSheetId(fp), [fp]);
  const activeSheetIndex = Math.max(0, sheets.findIndex((s) => s.id === activeSheetId));
  const activeSheet = sheets[activeSheetIndex] || sheets[0];
  const isFirstSheet = activeSheetIndex === 0;
  const mPerPx = fp.scaleMetersPerPx && fp.scaleMetersPerPx > 0 ? fp.scaleMetersPerPx : 0.04;
  const pxPerM = 1 / mPerPx;
  const slackPercent = Math.max(0, project.cabling.slackPercent || 0);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tool, setTool] = useState<ToolId>('select');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedCableId, setSelectedCableId] = useState<string | null>(null);
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null);
  const [allSelected, setAllSelected] = useState(false);
  const [hoveredEraseKey, setHoveredEraseKey] = useState<string | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<'plan' | 'library'>('plan');
  const [wizardOpen, setWizardOpen] = useState(false);

  // Sheet rename / delete / clear confirmation modals
  const [renamingSheetId, setRenamingSheetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteSheetConfirmId, setDeleteSheetConfirmId] = useState<string | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pt>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [bgDataUrl, setBgDataUrl] = useState<string | null>(null);
  const [importingBg, setImportingBg] = useState(false);
  const [shiftPressed, setShiftPressed] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);

  const [cableColor, setCableColor] = useState(CABLE_COLORS[0].value);
  const [cableCategory, setCableCategory] = useState<CableCategory | 'Fibra Óptica'>(project.cabling.category);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Blank floor plan modal
  const [blankModalOpen, setBlankModalOpen] = useState(false);
  const [blankWidthM, setBlankWidthM] = useState('20');
  const [blankHeightM, setBlankHeightM] = useState('12');
  const [blankGridM, setBlankGridM] = useState<'0.5' | '1'>('1');

  // Resize floor plan inputs (in meters)
  const [planWidthInput, setPlanWidthInput] = useState(() => formatNumberBR(fp.width * mPerPx, 1));
  const [planHeightInput, setPlanHeightInput] = useState(() => formatNumberBR(fp.height * mPerPx, 1));

  // Interactive draft states
  const [draftStart, setDraftStart] = useState<Pt | null>(null);
  const [cursorPt, setCursorPt] = useState<Pt | null>(null);
  const [draftCablePts, setDraftCablePts] = useState<Pt[]>([]);
  const [draftCableFromId, setDraftCableFromId] = useState<string | null>(null);
  const [scalePoints, setScalePoints] = useState<Pt[]>([]);
  const [scaleMetersInput, setScaleMetersInput] = useState('5');
  const [measurePts, setMeasurePts] = useState<Pt[]>([]);
  const [roomLabelInput, setRoomLabelInput] = useState('Sala');
  const [roomTypeInput, setRoomTypeInput] = useState<FloorRoomType>('comum');
  const [textDraft, setTextDraft] = useState('');

  // Undo / Redo stacks (isolated per project.id and per sheetId)
  const undoBySheetRef = useRef<Record<string, FloorPlanState[]>>({});
  const redoBySheetRef = useRef<Record<string, FloorPlanState[]>>({});
  const [undoStack, setUndoStack] = useState<FloorPlanState[]>([]);
  const [redoStack, setRedoStack] = useState<FloorPlanState[]>([]);
  const dragSnapshotRef = useRef<FloorPlanState | null>(null);
  const dragMovedRef = useRef(false);
  const eraserStrokeActiveRef = useRef(false);
  const dragAllRef = useRef<{ startSvg: Pt; orig: FloorPlanState } | null>(null);

  // Dragging refs
  const dragNodeRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const rotateNodeRef = useRef<{ id: string } | null>(null);
  const dragWallRef = useRef<{
    id: string;
    mode: 'move' | 'p1' | 'p2' | RoomCorner;
    startSvg: Pt;
    orig: FloorWall;
  } | null>(null);
  const dragTextRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const dragPropRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const resizePropRef = useRef<{ id: string; corner: 'nw' | 'ne' | 'sw' | 'se'; orig: FloorProp } | null>(null);
  const panStartRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  // Pending camera from tray to place on click
  const [pendingTrayGroupId, setPendingTrayGroupId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice((prev) => (prev === msg ? null : prev)), 3500);
  }, []);

  const fitToView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Sync dimension inputs when floor plan dimensions or scale change
  useEffect(() => {
    setPlanWidthInput(formatNumberBR(fp.width * mPerPx, 1));
    setPlanHeightInput(formatNumberBR(fp.height * mPerPx, 1));
  }, [fp.width, fp.height, mPerPx]);

  // Strict isolation whenever switching active project
  useEffect(() => {
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    setSelectedPropId(null);
    setAllSelected(false);
    setHoveredEraseKey(null);
    setDraftStart(null);
    setDraftCablePts([]);
    setDraftCableFromId(null);
    setScalePoints([]);
    setMeasurePts([]);
    setPendingTrayGroupId(null);
    undoBySheetRef.current = {};
    redoBySheetRef.current = {};
    setUndoStack([]);
    setRedoStack([]);
    setBlankModalOpen(false);
    setWizardOpen(false);
    setClearModalOpen(false);
    setDeleteSheetConfirmId(null);
    setRenamingSheetId(null);
    setCableCategory(project.cabling.category);
    setTool('select');
    setPan({ x: 0, y: 0 });
    setZoom(1);
    const timer = window.setTimeout(() => fitToView(), 40);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  // Reset selections & restore per-sheet Undo/Redo when switching active sheet
  useEffect(() => {
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    setSelectedPropId(null);
    setAllSelected(false);
    setHoveredEraseKey(null);
    setDraftStart(null);
    setDraftCablePts([]);
    setDraftCableFromId(null);
    setScalePoints([]);
    setMeasurePts([]);
    setUndoStack(undoBySheetRef.current[activeSheetId] || []);
    setRedoStack(redoBySheetRef.current[activeSheetId] || []);
  }, [activeSheetId]);

  // Re-fit smoothly when toggling fullscreen
  useEffect(() => {
    const timer = window.setTimeout(() => fitToView(), 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen]);

  // Load persisted background image for current sheet from IndexedDB
  useEffect(() => {
    let active = true;
    setBgDataUrl(null);
    loadFloorPlanBackground(project.id, activeSheetId, isFirstSheet).then((url) => {
      if (active) setBgDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [project.id, activeSheetId, isFirstSheet]);

  const emitFloorPlan = useCallback(
    (next: FloorPlanState) => {
      onChangeFloorPlan(syncActiveSheetIntoFloorPlan(next));
    },
    [onChangeFloorPlan]
  );

  const commitFloorPlan = useCallback(
    (next: FloorPlanState) => {
      const snapCurr = cloneFp(fp);
      setUndoStack((prev) => {
        const updated = [...prev.slice(-(MAX_HISTORY - 1)), snapCurr];
        undoBySheetRef.current[activeSheetId] = updated;
        return updated;
      });
      setRedoStack([]);
      redoBySheetRef.current[activeSheetId] = [];
      emitFloorPlan(next);
    },
    [activeSheetId, emitFloorPlan, fp]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    const nextUndo = undoStack.slice(0, -1);
    const nextRedo = [...redoStack.slice(-(MAX_HISTORY - 1)), cloneFp(fp)];
    undoBySheetRef.current[activeSheetId] = nextUndo;
    redoBySheetRef.current[activeSheetId] = nextRedo;
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
    emitFloorPlan(previous);
    setAllSelected(false);
    showToast('Ação desfeita.');
  }, [activeSheetId, emitFloorPlan, fp, redoStack, showToast, undoStack]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const nextRedo = redoStack.slice(0, -1);
    const nextUndo = [...undoStack.slice(-(MAX_HISTORY - 1)), cloneFp(fp)];
    redoBySheetRef.current[activeSheetId] = nextRedo;
    undoBySheetRef.current[activeSheetId] = nextUndo;
    setRedoStack(nextRedo);
    setUndoStack(nextUndo);
    emitFloorPlan(next);
    setAllSelected(false);
    showToast('Ação refeita.');
  }, [activeSheetId, emitFloorPlan, fp, redoStack, showToast, undoStack]);

  // Multi-floor-plan sheet actions
  const suggestNextSheetName = (existing: FloorPlanSheet[]) => {
    const presets = ['Térreo', '1º Andar', 'Estacionamento', 'Perímetro', '2º Andar', 'Cobertura', 'Área Externa'];
    const used = new Set(existing.map((s) => s.name.trim().toLowerCase()));
    const pick = presets.find((p) => !used.has(p.toLowerCase()));
    return pick || `Planta ${existing.length + 1}`;
  };

  const handleSwitchSheet = (targetId: string) => {
    if (targetId === activeSheetId) return;
    const synced = syncActiveSheetIntoFloorPlan(fp);
    const nextSheets = getFloorPlanSheets(synced);
    onChangeFloorPlan(buildFloorPlanStateFromSheets(nextSheets, targetId));
    setRenamingSheetId(null);
    window.setTimeout(() => fitToView(), 40);
  };

  const handleAddSheet = () => {
    const synced = syncActiveSheetIntoFloorPlan(fp);
    const currentSheets = getFloorPlanSheets(synced);
    const newSheet = makeBlankSheet(makeId('sheet'), suggestNextSheetName(currentSheets), 1100, 660);
    const nextSheets = [...currentSheets, newSheet];
    onChangeFloorPlan(buildFloorPlanStateFromSheets(nextSheets, newSheet.id));
    setRenamingSheetId(newSheet.id);
    setRenameDraft(newSheet.name);
    showToast(`Planta "${newSheet.name}" criada.`);
    window.setTimeout(() => fitToView(), 40);
  };

  const handleDuplicateSheet = async (sourceId: string) => {
    const synced = syncActiveSheetIntoFloorPlan(fp);
    const currentSheets = getFloorPlanSheets(synced);
    const sourceIdx = currentSheets.findIndex((s) => s.id === sourceId);
    const source = currentSheets[sourceIdx];
    if (!source) return;
    const newId = makeId('sheet');
    const cloned: FloorPlanSheet = {
      ...(JSON.parse(JSON.stringify(source)) as FloorPlanSheet),
      id: newId,
      name: `${source.name} (Cópia)`,
    };
    const copiedBg = await copyFloorPlanBackground(project.id, sourceId, newId);
    if (copiedBg) onSheetBackgroundChange?.(newId, copiedBg);
    const nextSheets = [...currentSheets, cloned];
    onChangeFloorPlan(buildFloorPlanStateFromSheets(nextSheets, newId));
    showToast(`Planta "${cloned.name}" duplicada.`);
  };

  const handleCommitRenameSheet = () => {
    if (!renamingSheetId) return;
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingSheetId(null);
      return;
    }
    const synced = syncActiveSheetIntoFloorPlan(fp);
    const nextSheets = getFloorPlanSheets(synced).map((s) =>
      s.id === renamingSheetId ? { ...s, name: trimmed } : s
    );
    onChangeFloorPlan(buildFloorPlanStateFromSheets(nextSheets, activeSheetId));
    setRenamingSheetId(null);
    showToast(`Planta renomeada para "${trimmed}".`);
  };

  const handleConfirmDeleteSheet = async () => {
    if (!deleteSheetConfirmId) return;
    const synced = syncActiveSheetIntoFloorPlan(fp);
    const currentSheets = getFloorPlanSheets(synced);
    if (currentSheets.length <= 1) {
      setDeleteSheetConfirmId(null);
      showToast('O projeto precisa manter pelo menos uma planta.');
      return;
    }
    const removedIdx = currentSheets.findIndex((s) => s.id === deleteSheetConfirmId);
    const removedName = currentSheets[removedIdx]?.name || 'Planta';
    await deleteFloorPlanBackground(project.id, deleteSheetConfirmId);
    onSheetBackgroundChange?.(deleteSheetConfirmId, null);
    delete undoBySheetRef.current[deleteSheetConfirmId];
    delete redoBySheetRef.current[deleteSheetConfirmId];
    const remaining = currentSheets.filter((s) => s.id !== deleteSheetConfirmId);
    const nextActiveId = activeSheetId === deleteSheetConfirmId ? remaining[0].id : activeSheetId;
    onChangeFloorPlan(buildFloorPlanStateFromSheets(remaining, nextActiveId));
    setDeleteSheetConfirmId(null);
    showToast(`Planta "${removedName}" excluída.`);
  };

  const handleClearCurrentPlan = async (includeBackground: boolean) => {
    if (includeBackground) {
      await deleteFloorPlanBackground(project.id, activeSheetId);
      setBgDataUrl(null);
      onSheetBackgroundChange?.(activeSheetId, null);
    }
    commitFloorPlan({
      ...fp,
      backgroundFileName: includeBackground ? undefined : fp.backgroundFileName,
      walls: [],
      nodes: [],
      cables: [],
      texts: [],
      props: [],
    });
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    setSelectedPropId(null);
    setAllSelected(false);
    setClearModalOpen(false);
    showToast(
      includeBackground
        ? 'Planta limpa (desenhos e fundo removidos). Use Ctrl+Z para restaurar os desenhos.'
        : 'Desenhos limpos (imagem de fundo mantida). Use Ctrl+Z para desfazer.'
    );
  };

  const snap = useCallback(
    (pt: Pt): Pt => {
      if (!fp.snapToGrid) return { x: Math.round(pt.x), y: Math.round(pt.y) };
      const g = fp.gridSizePx || 25;
      return { x: Math.round(pt.x / g) * g, y: Math.round(pt.y / g) * g };
    },
    [fp.gridSizePx, fp.snapToGrid]
  );

  const handleSelectAll = useCallback(() => {
    const propsCount = fp.props?.length || 0;
    const totalItems = fp.nodes.length + fp.walls.length + fp.cables.length + fp.texts.length + propsCount;
    if (totalItems === 0) {
      showToast('A planta atual não possui itens para selecionar.');
      return;
    }
    setTool('select');
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    setSelectedPropId(null);
    setAllSelected(true);
    showToast(`${totalItems} item(ns) selecionados. Arraste para mover todos ou pressione Del para apagar.`);
  }, [fp.cables.length, fp.nodes.length, fp.props?.length, fp.texts.length, fp.walls.length, showToast]);

  const handleDeleteSelected = useCallback(() => {
    if (allSelected) {
      const propsCount = fp.props?.length || 0;
      const total = fp.nodes.length + fp.walls.length + fp.cables.length + fp.texts.length + propsCount;
      if (total === 0) {
        setAllSelected(false);
        return false;
      }
      commitFloorPlan({
        ...fp,
        nodes: [],
        walls: [],
        cables: [],
        texts: [],
        props: [],
      });
      setAllSelected(false);
      showToast(`${total} item(ns) removidos. Use Ctrl+Z para desfazer.`);
      return true;
    }
    if (selectedNodeId) {
      commitFloorPlan({
        ...fp,
        nodes: fp.nodes.filter((n) => n.id !== selectedNodeId),
        cables: fp.cables.filter((c) => c.fromNodeId !== selectedNodeId && c.toNodeId !== selectedNodeId),
      });
      setSelectedNodeId(null);
      return true;
    }
    if (selectedCableId) {
      commitFloorPlan({ ...fp, cables: fp.cables.filter((c) => c.id !== selectedCableId) });
      setSelectedCableId(null);
      return true;
    }
    if (selectedWallId) {
      commitFloorPlan({ ...fp, walls: fp.walls.filter((w) => w.id !== selectedWallId) });
      setSelectedWallId(null);
      return true;
    }
    if (selectedTextId) {
      commitFloorPlan({ ...fp, texts: fp.texts.filter((t) => t.id !== selectedTextId) });
      setSelectedTextId(null);
      return true;
    }
    if (selectedPropId) {
      commitFloorPlan({ ...fp, props: (fp.props || []).filter((p) => p.id !== selectedPropId) });
      setSelectedPropId(null);
      return true;
    }
    return false;
  }, [allSelected, commitFloorPlan, fp, selectedCableId, selectedNodeId, selectedPropId, selectedTextId, selectedWallId, showToast]);

  // Continuous eraser helper (records 1 Undo snapshot per stroke)
  const eraseElement = useCallback(
    (kind: 'node' | 'wall' | 'cable' | 'text' | 'prop', id: string) => {
      if (!dragSnapshotRef.current) {
        dragSnapshotRef.current = cloneFp(fp);
      }
      dragMovedRef.current = true;
      if (kind === 'node') {
        emitFloorPlan({
          ...fp,
          nodes: fp.nodes.filter((n) => n.id !== id),
          cables: fp.cables.filter((c) => c.fromNodeId !== id && c.toNodeId !== id),
        });
        if (selectedNodeId === id) setSelectedNodeId(null);
      } else if (kind === 'wall') {
        emitFloorPlan({ ...fp, walls: fp.walls.filter((w) => w.id !== id) });
        if (selectedWallId === id) setSelectedWallId(null);
      } else if (kind === 'cable') {
        emitFloorPlan({ ...fp, cables: fp.cables.filter((c) => c.id !== id) });
        if (selectedCableId === id) setSelectedCableId(null);
      } else if (kind === 'prop') {
        emitFloorPlan({ ...fp, props: (fp.props || []).filter((p) => p.id !== id) });
        if (selectedPropId === id) setSelectedPropId(null);
      } else {
        emitFloorPlan({ ...fp, texts: fp.texts.filter((t) => t.id !== id) });
        if (selectedTextId === id) setSelectedTextId(null);
      }
      setHoveredEraseKey(null);
    },
    [emitFloorPlan, fp, selectedCableId, selectedNodeId, selectedPropId, selectedTextId, selectedWallId]
  );

  const handleDuplicateSelected = useCallback(() => {
    const offset = fp.gridSizePx || 25;
    if (selectedNodeId) {
      const orig = fp.nodes.find((n) => n.id === selectedNodeId);
      if (!orig) return;
      const prefix =
        orig.type === 'camera'
          ? 'CAM'
          : orig.type === 'switch'
          ? 'SW'
          : orig.type === 'rack'
          ? 'RACK'
          : orig.type === 'nvr'
          ? 'NVR'
          : orig.type === 'electrical'
          ? 'EL'
          : 'PT';
      const copy: FloorNode = {
        ...orig,
        id: makeId('node'),
        code: nextCode(fp.nodes, prefix),
        x: orig.x + offset,
        y: orig.y + offset,
        label: `${orig.label} (Cópia)`,
      };
      commitFloorPlan({ ...fp, nodes: [...fp.nodes, copy] });
      setSelectedNodeId(copy.id);
      showToast(`${copy.code} duplicado.`);
      return;
    }
    if (selectedWallId) {
      const orig = fp.walls.find((w) => w.id === selectedWallId);
      if (!orig) return;
      const copy: FloorWall = {
        ...orig,
        id: makeId('w'),
        x1: orig.x1 + offset,
        y1: orig.y1 + offset,
        x2: orig.x2 + offset,
        y2: orig.y2 + offset,
        label: orig.label ? `${orig.label} (Cópia)` : undefined,
      };
      commitFloorPlan({ ...fp, walls: [...fp.walls, copy] });
      setSelectedWallId(copy.id);
      showToast(copy.kind === 'room' ? 'Ambiente duplicado.' : 'Parede duplicada.');
      return;
    }
    if (selectedPropId) {
      const orig = (fp.props || []).find((p) => p.id === selectedPropId);
      if (!orig) return;
      const copy: FloorProp = {
        ...orig,
        id: makeId('prop'),
        x: orig.x + offset,
        y: orig.y + offset,
      };
      commitFloorPlan({ ...fp, props: [...(fp.props || []), copy] });
      setSelectedPropId(copy.id);
      showToast('Objeto duplicado.');
      return;
    }
    if (selectedTextId) {
      const orig = fp.texts.find((t) => t.id === selectedTextId);
      if (!orig) return;
      const copy: FloorTextNote = {
        ...orig,
        id: makeId('txt'),
        x: orig.x + offset,
        y: orig.y + offset,
      };
      commitFloorPlan({ ...fp, texts: [...fp.texts, copy] });
      setSelectedTextId(copy.id);
      showToast('Texto duplicado.');
    }
  }, [commitFloorPlan, fp, selectedNodeId, selectedPropId, selectedTextId, selectedWallId, showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftPressed(true);
      if (e.key === ' ' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        setSpacePressed(true);
      }

      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        handleSelectAll();
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (e.key === 'Escape') {
        if (allSelected) {
          setAllSelected(false);
        } else if (draftStart || draftCablePts.length > 0 || scalePoints.length > 0 || measurePts.length > 0 || tool !== 'select') {
          setTool('select');
          setDraftStart(null);
          setDraftCablePts([]);
          setDraftCableFromId(null);
          setScalePoints([]);
          setMeasurePts([]);
          setPendingTrayGroupId(null);
          setHoveredEraseKey(null);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (handleDeleteSelected()) {
          e.preventDefault();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftPressed(false);
      if (e.key === ' ') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    allSelected,
    draftCablePts.length,
    draftStart,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleRedo,
    handleSelectAll,
    handleUndo,
    isFullscreen,
    measurePts.length,
    scalePoints.length,
    tool,
  ]);

  const wallSegs = useMemo(() => getWallSegments(fp.walls), [fp.walls]);

  const legendVisible = fp.legendVisible ?? true;
  const legendPos: FloorLegendPosition = fp.legendPosition ?? 'bottom-left';
  const legendAtTop = legendVisible && (legendPos === 'top-left' || legendPos === 'top-right');
  const legendAtBottom = legendVisible && (legendPos === 'bottom-left' || legendPos === 'bottom-right');
  const canvasPadX = 28;
  const canvasPadTop = legendAtTop ? 104 : 26;
  const canvasPadBottom = legendAtBottom ? 106 : 26;
  const svgVbX = -canvasPadX;
  const svgVbY = -canvasPadTop;
  const svgVbW = fp.width + canvasPadX * 2;
  const svgVbH = fp.height + canvasPadTop + canvasPadBottom;

  const clientToSvg = (clientX: number, clientY: number): Pt => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return { x: transformed.x, y: transformed.y };
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    const scaleX = svgVbW / rect.width;
    const scaleY = svgVbH / rect.height;
    return {
      x: svgVbX + (clientX - rect.left) * scaleX,
      y: svgVbY + (clientY - rect.top) * scaleY,
    };
  };

  // Unpositioned camera tray counts cameras placed across ALL sheets
  const placedCamCountByGroup = useMemo(() => {
    const map: Record<string, number> = {};
    sheets.forEach((s) => {
      const targetNodes = s.id === activeSheetId ? fp.nodes : s.nodes;
      targetNodes
        .filter((n) => n.type === 'camera' && n.cameraGroupId)
        .forEach((n) => {
          const gid = n.cameraGroupId!;
          map[gid] = (map[gid] || 0) + 1;
        });
    });
    return map;
  }, [activeSheetId, fp.nodes, sheets]);

  const unpositionedGroups = project.cameraGroups
    .map((g) => ({
      group: g,
      remaining: Math.max(0, g.quantity - (placedCamCountByGroup[g.id] || 0)),
    }))
    .filter((x) => x.remaining > 0);

  const propsList = fp.props || [];
  const isHumanized = fp.renderStyle === 'humanized';
  const wallThick = fp.wallThicknessPx ?? (isHumanized ? 6 : 4);
  const showProps = (fp.layers.props ?? true) && isHumanized;
  const showDims = Boolean(fp.showDimensions) && (fp.layers.dimensions ?? true);

  const selectedNode = fp.nodes.find((n) => n.id === selectedNodeId) || null;
  const selectedCable = fp.cables.find((c) => c.id === selectedCableId) || null;
  const selectedWall = fp.walls.find((w) => w.id === selectedWallId) || null;
  const selectedText = fp.texts.find((t) => t.id === selectedTextId) || null;
  const selectedProp = propsList.find((p) => p.id === selectedPropId) || null;

  const camNodes = useMemo(() => fp.nodes.filter((n) => n.type === 'camera'), [fp.nodes]);
  const swNodes = useMemo(() => fp.nodes.filter((n) => n.type === 'switch'), [fp.nodes]);
  const infraTargets = useMemo(
    () => fp.nodes.filter((n) => n.type === 'switch' || n.type === 'rack' || n.type === 'nvr'),
    [fp.nodes]
  );

  // Automatic real vs. estimated orthogonal distance per camera to its switch/rack
  const cameraLinkSummaries = useMemo(() => {
    return camNodes.map((cam) => {
      const drawn = fp.cables.find(
        (c) =>
          (c.fromNodeId === cam.id && infraTargets.some((t) => t.id === c.toNodeId)) ||
          (c.toNodeId === cam.id && infraTargets.some((t) => t.id === c.fromNodeId))
      );
      if (drawn) {
        const targetId = drawn.fromNodeId === cam.id ? drawn.toNodeId : drawn.fromNodeId;
        const targetNode = fp.nodes.find((n) => n.id === targetId);
        const withSlackM =
          drawn.category === 'Fibra Óptica'
            ? drawn.estimatedLengthM
            : applySlack(drawn.estimatedLengthM, slackPercent);
        return {
          cam,
          targetNode: targetNode || null,
          source: 'drawn' as const,
          isFiber: drawn.category === 'Fibra Óptica',
          baseM: drawn.estimatedLengthM,
          withSlackM,
          warn90: drawn.category !== 'Fibra Óptica' && withSlackM > CABLE_PERMANENT_LIMIT_M,
          crit100: drawn.category !== 'Fibra Óptica' && withSlackM > CABLE_CHANNEL_LIMIT_M,
          routePts: drawn.points,
        };
      }

      // Match associated switch node (by index/code or nearest switch/rack)
      let target: FloorNode | null = null;
      if (cam.switchId) {
        const swIdx = project.switches.findIndex((s) => s.id === cam.switchId);
        if (swIdx >= 0 && swNodes[swIdx]) target = swNodes[swIdx];
      }
      if (!target && infraTargets.length > 0) {
        target = infraTargets.reduce((best, cur) => {
          const dBest = Math.abs(best.x - cam.x) + Math.abs(best.y - cam.y);
          const dCur = Math.abs(cur.x - cam.x) + Math.abs(cur.y - cam.y);
          return dCur < dBest ? cur : best;
        });
      }

      if (!target) {
        return {
          cam,
          targetNode: null,
          source: 'none' as const,
          isFiber: false,
          baseM: 0,
          withSlackM: 0,
          warn90: false,
          crit100: false,
          routePts: [] as Pt[],
        };
      }

      const manhattanPx = Math.abs(target.x - cam.x) + Math.abs(target.y - cam.y);
      const baseM = calcCableMeters(
        manhattanPx,
        fp.scaleMetersPerPx,
        project.cabling.verticalDropM,
        project.cabling.terminationAllowanceM
      );
      const withSlackM = applySlack(baseM, slackPercent);
      return {
        cam,
        targetNode: target,
        source: 'estimated' as const,
        isFiber: false,
        baseM,
        withSlackM,
        warn90: withSlackM > CABLE_PERMANENT_LIMIT_M,
        crit100: withSlackM > CABLE_CHANNEL_LIMIT_M,
        routePts: [
          { x: cam.x, y: cam.y },
          { x: target.x, y: cam.y },
          { x: target.x, y: target.y },
        ],
      };
    });
  }, [
    camNodes,
    fp.cables,
    fp.nodes,
    fp.scaleMetersPerPx,
    infraTargets,
    project.cabling.terminationAllowanceM,
    project.cabling.verticalDropM,
    project.switches,
    slackPercent,
    swNodes,
  ]);

  const over90Count = cameraLinkSummaries.filter((s) => s.warn90).length;

  // Detect any elements outside current floor plan bounds (after shrinking)
  const outOfBoundsCount = useMemo(() => {
    let count = 0;
    fp.nodes.forEach((n) => {
      if (n.x < 0 || n.y < 0 || n.x > fp.width || n.y > fp.height) count++;
    });
    fp.walls.forEach((w) => {
      if (
        w.x1 < 0 || w.y1 < 0 || w.x1 > fp.width || w.y1 > fp.height ||
        w.x2 < 0 || w.y2 < 0 || w.x2 > fp.width || w.y2 > fp.height
      ) {
        count++;
      }
    });
    fp.texts.forEach((t) => {
      if (t.x < 0 || t.y < 0 || t.x > fp.width || t.y > fp.height) count++;
    });
    return count;
  }, [fp.height, fp.nodes, fp.texts, fp.walls, fp.width]);

  const handleImportFile = async (file: File) => {
    setImportingBg(true);
    try {
      let dataUrl = '';
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url
        ).toString();
        const arrayBuf = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: arrayBuf }).promise;
        const page = await pdf.getPage(1);
        const vpBase = page.getViewport({ scale: 1 });
        const targetScale = Math.min(2, 1600 / vpBase.width);
        const viewport = page.getViewport({ scale: targetScale });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Contexto canvas indisponível');
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        dataUrl = canvas.toDataURL('image/png');
      } else {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Falha ao ler imagem'));
          reader.readAsDataURL(file);
        });
      }
      await saveFloorPlanBackground(project.id, dataUrl, activeSheetId);
      setBgDataUrl(dataUrl);
      onSheetBackgroundChange?.(activeSheetId, dataUrl);
      commitFloorPlan({ ...fp, backgroundFileName: file.name, layers: { ...fp.layers, background: true } });
      showToast(`Planta "${file.name}" importada na aba "${activeSheet.name}". Agora calibre a escala em 2 cliques.`);
      setTool('scale');
      setScalePoints([]);
    } catch (err) {
      showToast(`Erro ao importar arquivo: ${err instanceof Error ? err.message : 'formato inválido'}`);
    } finally {
      setImportingBg(false);
    }
  };

  const handleRemoveBg = async () => {
    await deleteFloorPlanBackground(project.id, activeSheetId);
    setBgDataUrl(null);
    onSheetBackgroundChange?.(activeSheetId, null);
    commitFloorPlan({ ...fp, backgroundFileName: undefined });
  };

  const handleCreateBlankPlan = async () => {
    const wM = parseLocalePositive(blankWidthM);
    const hM = parseLocalePositive(blankHeightM);
    if (!wM || !hM || wM < 2 || hM < 2 || wM > 500 || hM > 500) {
      showToast('Informe dimensões válidas entre 2 m e 500 m.');
      return;
    }
    const gridM = blankGridM === '0.5' ? 0.5 : 1;
    const widthPx = Math.round(wM * DEFAULT_BLANK_PX_PER_M);
    const heightPx = Math.round(hM * DEFAULT_BLANK_PX_PER_M);
    const gridSizePx = Math.round(gridM * DEFAULT_BLANK_PX_PER_M);

    await deleteFloorPlanBackground(project.id, activeSheetId);
    setBgDataUrl(null);
    onSheetBackgroundChange?.(activeSheetId, null);

    const blankPlan: FloorPlanState = {
      ...fp,
      width: widthPx,
      height: heightPx,
      scaleMetersPerPx: 1 / DEFAULT_BLANK_PX_PER_M,
      gridSizePx,
      snapToGrid: true,
      orthoLock: true,
      iconScale: DEFAULT_ICON_SCALE,
      fovMode: 'selected',
      legendVisible: true,
      legendPosition: 'bottom-left',
      renderStyle: 'technical',
      wallThicknessPx: 6,
      showDimensions: false,
      backgroundFileName: undefined,
      walls: [],
      nodes: [],
      cables: [],
      texts: [],
      props: [],
      layers: {
        background: false,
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
    undoBySheetRef.current[activeSheetId] = [];
    redoBySheetRef.current[activeSheetId] = [];
    setUndoStack([]);
    setRedoStack([]);
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    setSelectedPropId(null);
    setAllSelected(false);
    setDraftStart(null);
    setDraftCablePts([]);
    setDraftCableFromId(null);
    setBlankModalOpen(false);
    emitFloorPlan(blankPlan);
    window.setTimeout(() => fitToView(), 40);
    showToast(`Planta "${activeSheet.name}" redefinida em branco: ${formatNumberBR(wM, 1)} × ${formatNumberBR(hM, 1)} m (grade ${formatNumberBR(gridM, 1)} m).`);
  };

  const handleApplyPlanDimensions = () => {
    const wM = parseLocalePositive(planWidthInput);
    const hM = parseLocalePositive(planHeightInput);
    if (!wM || !hM || wM < 2 || hM < 2 || wM > 500 || hM > 500) {
      showToast('Dimensões da planta devem ficar entre 2 m e 500 m.');
      return;
    }
    const newW = Math.round(wM * pxPerM);
    const newH = Math.round(hM * pxPerM);
    if (newW === fp.width && newH === fp.height) return;
    commitFloorPlan({ ...fp, width: newW, height: newH });
    window.setTimeout(() => fitToView(), 40);
    showToast(`Área da planta atualizada para ${formatNumberBR(wM, 1)} × ${formatNumberBR(hM, 1)} m.`);
  };

  const applyGridSizeM = (gridM: 0.5 | 1) => {
    const nextGridPx = Math.max(8, Math.round(gridM * pxPerM));
    commitFloorPlan({ ...fp, gridSizePx: nextGridPx });
    showToast(`Grade ajustada para ${formatNumberBR(gridM, 1)} m.`);
  };

  const applyScaleCalibration = () => {
    if (scalePoints.length !== 2) return;
    const distPx = Math.hypot(scalePoints[1].x - scalePoints[0].x, scalePoints[1].y - scalePoints[0].y);
    const meters = parseLocalePositive(scaleMetersInput);
    if (distPx < 5 || !meters) {
      showToast('Informe uma distância real válida em metros.');
      return;
    }
    const newScale = meters / distPx;
    const updatedCables = fp.cables.map((c) => ({
      ...c,
      estimatedLengthM:
        c.category === 'Fibra Óptica'
          ? Number((c.lengthPx * newScale + project.cabling.verticalDropM).toFixed(1))
          : calcCableMeters(
              c.lengthPx,
              newScale,
              project.cabling.verticalDropM,
              project.cabling.terminationAllowanceM
            ),
    }));
    commitFloorPlan({ ...fp, scaleMetersPerPx: newScale, cables: updatedCables });
    setScalePoints([]);
    setTool('select');
    showToast(`Escala calibrada: ${formatNumberBR(1 / newScale, 1)} px = 1 metro.`);
  };

  const placeNodeAt = (type: FloorNode['type'], rawPt: Pt, groupId?: string) => {
    const pt = snap(rawPt);
    const grp = groupId
      ? project.cameraGroups.find((g) => g.id === groupId)
      : type === 'camera'
      ? project.cameraGroups[0]
      : undefined;
    const prefix =
      type === 'camera'
        ? 'CAM'
        : type === 'switch'
        ? 'SW'
        : type === 'rack'
        ? 'RACK'
        : type === 'nvr'
        ? 'NVR'
        : type === 'electrical'
        ? 'EL'
        : 'PT';
    const code = nextCode(fp.nodes, prefix);
    const defaultSw = project.switches[0];
    const node: FloorNode = {
      id: makeId('node'),
      code,
      type,
      x: pt.x,
      y: pt.y,
      rotationDeg: type === 'camera' ? 45 : 0,
      fovAngleDeg: grp?.fovAngleDeg || 85,
      fovRangeM: type === 'camera' ? (grp?.fovRangeM && grp.fovRangeM <= 12 ? grp.fovRangeM : 5) : 0,
      cameraGroupId: grp?.id,
      cameraType: grp?.cameraType || 'Bullet',
      switchId: type === 'camera' ? defaultSw?.id : undefined,
      powerWatts: type === 'camera' ? grp?.powerWatts || 12 : undefined,
      bitrateMbps: type === 'camera' ? grp?.bitrateMbps || 4 : undefined,
      markerStyle: 'icon',
      label:
        type === 'camera'
          ? grp?.name || code
          : type === 'switch'
          ? `Switch ${code}`
          : type === 'rack'
          ? `Rack ${code}`
          : type === 'nvr'
          ? `NVR ${code}`
          : type === 'electrical'
          ? `Tomada ${code}`
          : `Ponto Rede ${code}`,
    };
    commitFloorPlan({ ...fp, nodes: [...fp.nodes, node] });
    setSelectedNodeId(node.id);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    if (pendingTrayGroupId) {
      const placedNow = (placedCamCountByGroup[pendingTrayGroupId] || 0) + 1;
      const targetQty = project.cameraGroups.find((g) => g.id === pendingTrayGroupId)?.quantity || 0;
      if (placedNow >= targetQty) setPendingTrayGroupId(null);
    }
  };

  const finishCableToNode = (targetNode: FloorNode) => {
    if (!draftCableFromId || draftCableFromId === targetNode.id) return;
    const allPts = [...draftCablePts, { x: targetNode.x, y: targetNode.y }];
    const lenPx = polylineLengthPx(allPts);
    const estM =
      cableCategory === 'Fibra Óptica'
        ? Number((lenPx * mPerPx + project.cabling.verticalDropM).toFixed(1))
        : calcCableMeters(lenPx, fp.scaleMetersPerPx, project.cabling.verticalDropM, project.cabling.terminationAllowanceM);
    const withSlackM = cableCategory === 'Fibra Óptica' ? estM : applySlack(estM, slackPercent);
    const num = fp.cables.length + 1;
    const cable: FloorCable = {
      id: makeId('cab'),
      code: `CAB-${String(num).padStart(2, '0')}`,
      fromNodeId: draftCableFromId,
      toNodeId: targetNode.id,
      points: allPts,
      color: cableCategory === 'Fibra Óptica' ? '#DC2626' : cableColor,
      category: cableCategory,
      lengthPx: lenPx,
      estimatedLengthM: estM,
    };
    commitFloorPlan({ ...fp, cables: [...fp.cables, cable] });
    setDraftCablePts([]);
    setDraftCableFromId(null);
    setSelectedCableId(cable.id);
    setSelectedNodeId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    if (cableCategory !== 'Fibra Óptica' && withSlackM > CABLE_CHANNEL_LIMIT_M) {
      showToast(`${cable.code} criado (${formatNumberBR(withSlackM, 1)} m c/ folga) — ALERTA: excede 100 m!`);
    } else if (cableCategory !== 'Fibra Óptica' && withSlackM > CABLE_PERMANENT_LIMIT_M) {
      showToast(`${cable.code} criado (${formatNumberBR(withSlackM, 1)} m c/ folga) — Atenção: excede 90 m.`);
    } else {
      showToast(`${cable.code} criado (${formatNumberBR(withSlackM, 1)} m c/ folga).`);
    }
  };

  const orthoActive = Boolean(fp.orthoLock || shiftPressed);

  const getDraftTargetPt = (rawPt: Pt): Pt => {
    const snapped = snap(rawPt);
    if (tool === 'wall' && draftStart && orthoActive) {
      return applyOrthoLock(draftStart, snapped);
    }
    if (tool === 'cable' && draftCablePts.length > 0 && orthoActive) {
      return applyOrthoLock(draftCablePts[draftCablePts.length - 1], snapped);
    }
    return snapped;
  };

  const beginDragSnapshot = () => {
    dragSnapshotRef.current = cloneFp(fp);
    dragMovedRef.current = false;
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || tool === 'pan' || spacePressed) {
      panStartRef.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
      return;
    }
    if (tool === 'eraser') {
      eraserStrokeActiveRef.current = true;
      dragSnapshotRef.current = cloneFp(fp);
      dragMovedRef.current = false;
      return;
    }
    const raw = clientToSvg(e.clientX, e.clientY);
    const pt = getDraftTargetPt(raw);

    if (tool === 'select') {
      setSelectedNodeId(null);
      setSelectedCableId(null);
      setSelectedWallId(null);
      setSelectedTextId(null);
      setSelectedPropId(null);
      setAllSelected(false);
      return;
    }
    if (tool === 'scale') {
      if (scalePoints.length >= 2) setScalePoints([raw]);
      else setScalePoints([...scalePoints, raw]);
      return;
    }
    if (tool === 'measure') {
      if (measurePts.length >= 2) setMeasurePts([raw]);
      else setMeasurePts([...measurePts, raw]);
      return;
    }
    if (tool === 'wall' || tool === 'room') {
      if (!draftStart) {
        setDraftStart(snap(raw));
      } else {
        if (Math.hypot(pt.x - draftStart.x, pt.y - draftStart.y) < 4) return;
        const preset = getRoomPreset(roomTypeInput);
        const wall: FloorWall = {
          id: makeId('w'),
          x1: draftStart.x,
          y1: draftStart.y,
          x2: pt.x,
          y2: pt.y,
          kind: tool,
          label: tool === 'room' ? roomLabelInput.trim() || 'Ambiente' : undefined,
          color: tool === 'room' ? preset.color : undefined,
          roomType: tool === 'room' ? roomTypeInput : undefined,
        };
        commitFloorPlan({ ...fp, walls: [...fp.walls, wall] });
        setDraftStart(null);
        if (tool === 'room') {
          setSelectedWallId(wall.id);
        }
      }
      return;
    }
    if (tool === 'camera' || tool === 'switch' || tool === 'rack' || tool === 'nvr' || tool === 'point' || tool === 'electrical') {
      placeNodeAt(tool, raw, pendingTrayGroupId || undefined);
      return;
    }
    if (tool === 'cable' && draftCableFromId) {
      setDraftCablePts([...draftCablePts, pt]);
      return;
    }
    if (tool === 'text') {
      const txt = textDraft.trim() || 'Nota Técnica';
      const newNote: FloorTextNote = {
        id: makeId('txt'),
        x: snap(raw).x,
        y: snap(raw).y,
        text: txt,
        fontSize: 12,
        rotationDeg: 0,
        color: '#334155',
      };
      commitFloorPlan({ ...fp, texts: [...fp.texts, newNote] });
      setTextDraft('');
      setSelectedTextId(newNote.id);
      setTool('select');
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (panStartRef.current) {
      const dx = e.clientX - panStartRef.current.sx;
      const dy = e.clientY - panStartRef.current.sy;
      setPan({ x: panStartRef.current.ox + dx, y: panStartRef.current.oy + dy });
      return;
    }
    const raw = clientToSvg(e.clientX, e.clientY);
    const pt = getDraftTargetPt(raw);
    setCursorPt(pt);

    if (dragAllRef.current) {
      const { startSvg, orig } = dragAllRef.current;
      const dx = snap({ x: raw.x - startSvg.x, y: 0 }).x;
      const dy = snap({ x: 0, y: raw.y - startSvg.y }).y;
      if (dx !== 0 || dy !== 0) {
        dragMovedRef.current = true;
        emitFloorPlan({
          ...fp,
          nodes: orig.nodes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy })),
          walls: orig.walls.map((w) => ({
            ...w,
            x1: w.x1 + dx,
            y1: w.y1 + dy,
            x2: w.x2 + dx,
            y2: w.y2 + dy,
          })),
          cables: orig.cables.map((c) => ({
            ...c,
            points: c.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
          })),
          texts: orig.texts.map((t) => ({ ...t, x: t.x + dx, y: t.y + dy })),
          props: (orig.props || []).map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
        });
      }
      return;
    }

    if (dragNodeRef.current) {
      const { id, offsetX, offsetY } = dragNodeRef.current;
      const target = snap({ x: raw.x - offsetX, y: raw.y - offsetY });
      dragMovedRef.current = true;
      const updatedNodes = fp.nodes.map((n) => (n.id === id ? { ...n, x: target.x, y: target.y } : n));
      const updatedCables = fp.cables.map((c) => {
        if (c.fromNodeId !== id && c.toNodeId !== id) return c;
        const pts = [...c.points];
        if (c.fromNodeId === id) pts[0] = { x: target.x, y: target.y };
        if (c.toNodeId === id) pts[pts.length - 1] = { x: target.x, y: target.y };
        const lenPx = polylineLengthPx(pts);
        return {
          ...c,
          points: pts,
          lengthPx: lenPx,
          estimatedLengthM:
            c.category === 'Fibra Óptica'
              ? Number((lenPx * mPerPx + project.cabling.verticalDropM).toFixed(1))
              : calcCableMeters(
                  lenPx,
                  fp.scaleMetersPerPx,
                  project.cabling.verticalDropM,
                  project.cabling.terminationAllowanceM
                ),
        };
      });
      emitFloorPlan({ ...fp, nodes: updatedNodes, cables: updatedCables });
      return;
    }

    if (rotateNodeRef.current) {
      const { id } = rotateNodeRef.current;
      const node = fp.nodes.find((n) => n.id === id);
      if (node) {
        dragMovedRef.current = true;
        let deg = Math.round(((Math.atan2(raw.y - node.y, raw.x - node.x) * 180) / Math.PI + 360) % 360);
        if (shiftPressed) deg = Math.round(deg / 15) * 15;
        emitFloorPlan({
          ...fp,
          nodes: fp.nodes.map((n) => (n.id === id ? { ...n, rotationDeg: deg % 360 } : n)),
        });
      }
      return;
    }

    if (dragWallRef.current) {
      const { id, mode, startSvg, orig } = dragWallRef.current;
      dragMovedRef.current = true;
      const snappedRaw = snap(raw);

      if (mode === 'move') {
        const dx = snap({ x: raw.x - startSvg.x, y: 0 }).x;
        const dy = snap({ x: 0, y: raw.y - startSvg.y }).y;
        const updated: FloorWall = {
          ...orig,
          x1: orig.x1 + dx,
          y1: orig.y1 + dy,
          x2: orig.x2 + dx,
          y2: orig.y2 + dy,
        };
        emitFloorPlan({ ...fp, walls: fp.walls.map((w) => (w.id === id ? updated : w)) });
      } else if (mode === 'p1') {
        const p1 = orthoActive ? applyOrthoLock({ x: orig.x2, y: orig.y2 }, snappedRaw) : snappedRaw;
        emitFloorPlan({
          ...fp,
          walls: fp.walls.map((w) => (w.id === id ? { ...w, x1: p1.x, y1: p1.y } : w)),
        });
      } else if (mode === 'p2') {
        const p2 = orthoActive ? applyOrthoLock({ x: orig.x1, y: orig.y1 }, snappedRaw) : snappedRaw;
        emitFloorPlan({
          ...fp,
          walls: fp.walls.map((w) => (w.id === id ? { ...w, x2: p2.x, y2: p2.y } : w)),
        });
      } else {
        // Room corner resize
        let minX = Math.min(orig.x1, orig.x2);
        let maxX = Math.max(orig.x1, orig.x2);
        let minY = Math.min(orig.y1, orig.y2);
        let maxY = Math.max(orig.y1, orig.y2);
        const minSize = Math.max(12, fp.gridSizePx * 0.5);
        if (mode === 'nw' || mode === 'sw') minX = Math.min(snappedRaw.x, maxX - minSize);
        if (mode === 'ne' || mode === 'se') maxX = Math.max(snappedRaw.x, minX + minSize);
        if (mode === 'nw' || mode === 'ne') minY = Math.min(snappedRaw.y, maxY - minSize);
        if (mode === 'sw' || mode === 'se') maxY = Math.max(snappedRaw.y, minY + minSize);
        emitFloorPlan({
          ...fp,
          walls: fp.walls.map((w) =>
            w.id === id ? { ...w, x1: minX, y1: minY, x2: maxX, y2: maxY } : w
          ),
        });
      }
      return;
    }

    if (dragTextRef.current) {
      const { id, offsetX, offsetY } = dragTextRef.current;
      dragMovedRef.current = true;
      const target = snap({ x: raw.x - offsetX, y: raw.y - offsetY });
      emitFloorPlan({
        ...fp,
        texts: fp.texts.map((t) => (t.id === id ? { ...t, x: target.x, y: target.y } : t)),
      });
      return;
    }

    if (resizePropRef.current) {
      const { id, orig } = resizePropRef.current;
      dragMovedRef.current = true;
      const rad = -((orig.rotationDeg || 0) * Math.PI) / 180;
      const dx = raw.x - orig.x;
      const dy = raw.y - orig.y;
      const localX = dx * Math.cos(rad) - dy * Math.sin(rad);
      const localY = dx * Math.sin(rad) + dy * Math.cos(rad);
      const safePxPerM = Math.max(1, pxPerM);
      const nextW = Math.min(15, Math.max(0.3, Math.round(((Math.abs(localX) * 2) / safePxPerM) * 20) / 20));
      const nextH = Math.min(15, Math.max(0.15, Math.round(((Math.abs(localY) * 2) / safePxPerM) * 20) / 20));
      emitFloorPlan({
        ...fp,
        props: (fp.props || []).map((p) => (p.id === id ? { ...p, widthM: nextW, heightM: nextH } : p)),
      });
      return;
    }

    if (dragPropRef.current) {
      const { id, offsetX, offsetY } = dragPropRef.current;
      dragMovedRef.current = true;
      const target = snap({ x: raw.x - offsetX, y: raw.y - offsetY });
      const activeProp = (fp.props || []).find((p) => p.id === id);
      const snappedOpening = activeProp
        ? snapOpeningToNearestWall(target.x, target.y, activeProp.kind, activeProp.rotationDeg || 0, fp.walls, 22)
        : null;
      emitFloorPlan({
        ...fp,
        props: (fp.props || []).map((p) =>
          p.id === id
            ? snappedOpening?.snapped
              ? { ...p, x: snappedOpening.x, y: snappedOpening.y, rotationDeg: snappedOpening.rotationDeg }
              : { ...p, x: target.x, y: target.y }
            : p
        ),
      });
    }
  };

  const handleSvgPointerUp = () => {
    if (dragMovedRef.current && dragSnapshotRef.current) {
      const snapPrev = dragSnapshotRef.current;
      setUndoStack((prev) => {
        const updated = [...prev.slice(-(MAX_HISTORY - 1)), snapPrev];
        undoBySheetRef.current[activeSheetId] = updated;
        return updated;
      });
      setRedoStack([]);
      redoBySheetRef.current[activeSheetId] = [];
    }
    dragSnapshotRef.current = null;
    dragMovedRef.current = false;
    eraserStrokeActiveRef.current = false;
    dragAllRef.current = null;
    dragNodeRef.current = null;
    rotateNodeRef.current = null;
    dragWallRef.current = null;
    dragTextRef.current = null;
    dragPropRef.current = null;
    resizePropRef.current = null;
    panStartRef.current = null;
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: FloorNode) => {
    e.stopPropagation();
    if (tool === 'eraser') {
      eraserStrokeActiveRef.current = true;
      eraseElement('node', node.id);
      return;
    }
    if (tool === 'cable') {
      if (!draftCableFromId) {
        setDraftCableFromId(node.id);
        setDraftCablePts([{ x: node.x, y: node.y }]);
      } else {
        finishCableToNode(node);
      }
      return;
    }
    if (tool === 'select') {
      if (allSelected) {
        beginDragSnapshot();
        dragAllRef.current = { startSvg: clientToSvg(e.clientX, e.clientY), orig: cloneFp(fp) };
        return;
      }
      setSelectedNodeId(node.id);
      setSelectedCableId(null);
      setSelectedWallId(null);
      setSelectedTextId(null);
      setSelectedPropId(null);
      const raw = clientToSvg(e.clientX, e.clientY);
      beginDragSnapshot();
      dragNodeRef.current = { id: node.id, offsetX: raw.x - node.x, offsetY: raw.y - node.y };
    }
  };

  const handleWallPointerDown = (
    e: React.PointerEvent,
    w: FloorWall,
    mode: 'move' | 'p1' | 'p2' | RoomCorner
  ) => {
    if (tool === 'eraser') {
      e.stopPropagation();
      eraserStrokeActiveRef.current = true;
      eraseElement('wall', w.id);
      return;
    }
    if (tool !== 'select') return;
    e.stopPropagation();
    if (allSelected) {
      beginDragSnapshot();
      dragAllRef.current = { startSvg: clientToSvg(e.clientX, e.clientY), orig: cloneFp(fp) };
      return;
    }
    setSelectedWallId(w.id);
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedTextId(null);
    setSelectedPropId(null);
    beginDragSnapshot();
    dragWallRef.current = {
      id: w.id,
      mode,
      startSvg: clientToSvg(e.clientX, e.clientY),
      orig: { ...w },
    };
  };

  const handleTextPointerDown = (e: React.PointerEvent, t: FloorTextNote) => {
    if (tool === 'eraser') {
      e.stopPropagation();
      eraserStrokeActiveRef.current = true;
      eraseElement('text', t.id);
      return;
    }
    if (tool !== 'select') return;
    e.stopPropagation();
    if (allSelected) {
      beginDragSnapshot();
      dragAllRef.current = { startSvg: clientToSvg(e.clientX, e.clientY), orig: cloneFp(fp) };
      return;
    }
    setSelectedTextId(t.id);
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedPropId(null);
    const raw = clientToSvg(e.clientX, e.clientY);
    beginDragSnapshot();
    dragTextRef.current = { id: t.id, offsetX: raw.x - t.x, offsetY: raw.y - t.y };
  };

  const handlePropPointerDown = (e: React.PointerEvent, p: FloorProp) => {
    if (tool === 'eraser') {
      e.stopPropagation();
      eraserStrokeActiveRef.current = true;
      eraseElement('prop', p.id);
      return;
    }
    if (tool !== 'select') return;
    e.stopPropagation();
    if (allSelected) {
      beginDragSnapshot();
      dragAllRef.current = { startSvg: clientToSvg(e.clientX, e.clientY), orig: cloneFp(fp) };
      return;
    }
    setSelectedPropId(p.id);
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    const raw = clientToSvg(e.clientX, e.clientY);
    beginDragSnapshot();
    dragPropRef.current = { id: p.id, offsetX: raw.x - p.x, offsetY: raw.y - p.y };
  };

  const updateSelectedNode = (patch: Partial<FloorNode>) => {
    if (!selectedNodeId) return;
    commitFloorPlan({
      ...fp,
      nodes: fp.nodes.map((n) => (n.id === selectedNodeId ? { ...n, ...patch } : n)),
    });
  };

  const updateSelectedCable = (patch: Partial<FloorCable>) => {
    if (!selectedCableId) return;
    commitFloorPlan({
      ...fp,
      cables: fp.cables.map((c) => (c.id === selectedCableId ? { ...c, ...patch } : c)),
    });
  };

  const updateSelectedWall = (patch: Partial<FloorWall>) => {
    if (!selectedWallId) return;
    commitFloorPlan({
      ...fp,
      walls: fp.walls.map((w) => (w.id === selectedWallId ? { ...w, ...patch } : w)),
    });
  };

  const updateSelectedText = (patch: Partial<FloorTextNote>) => {
    if (!selectedTextId) return;
    commitFloorPlan({
      ...fp,
      texts: fp.texts.map((t) => (t.id === selectedTextId ? { ...t, ...patch } : t)),
    });
  };

  const updateSelectedProp = (patch: Partial<FloorProp>) => {
    if (!selectedPropId) return;
    commitFloorPlan({
      ...fp,
      props: (fp.props || []).map((p) => (p.id === selectedPropId ? { ...p, ...patch } : p)),
    });
  };

  const handleAddProp = (kind: FloorSymbolKind) => {
    const item = getSymbolCatalogItem(kind);
    const center = snap({ x: fp.width / 2, y: fp.height / 2 });
    const jitter = ((fp.props?.length || 0) % 5) * Math.max(12, Math.round(fp.gridSizePx * 0.5));
    const prop: FloorProp = {
      id: makeId('prop'),
      kind,
      x: Math.min(fp.width - 40, center.x + jitter),
      y: Math.min(fp.height - 40, center.y + jitter),
      widthM: item.defaultWidthM,
      heightM: item.defaultHeightM,
      rotationDeg: 0,
      label: item.label,
    };
    const wasTech = fp.renderStyle !== 'humanized';
    commitFloorPlan({
      ...fp,
      renderStyle: 'humanized',
      wallThicknessPx: fp.wallThicknessPx ?? 6,
      showDimensions: fp.showDimensions ?? true,
      props: [...(fp.props || []), prop],
      layers: { ...fp.layers, props: true, dimensions: fp.layers.dimensions ?? true },
    });
    setSelectedPropId(prop.id);
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    setTool('select');
    showToast(
      wasTech
        ? `${item.label} inserido! Estilo alternado para Humanizado.`
        : `${item.label} inserido. Arraste para posicionar.`
    );
  };

  const handleSetRenderStyle = (style: FloorRenderStyle) => {
    emitFloorPlan({
      ...fp,
      renderStyle: style,
      wallThicknessPx: style === 'humanized' ? fp.wallThicknessPx ?? 6 : fp.wallThicknessPx,
      showDimensions: style === 'humanized' ? fp.showDimensions ?? true : fp.showDimensions,
      layers: {
        ...fp.layers,
        props: fp.layers.props ?? true,
        dimensions: fp.layers.dimensions ?? true,
      },
    });
  };

  const handleToggleDimensions = () => {
    const next = !(Boolean(fp.showDimensions) && (fp.layers.dimensions ?? true));
    emitFloorPlan({
      ...fp,
      showDimensions: next,
      layers: { ...fp.layers, dimensions: next },
    });
  };

  const handleGenerateWizardPlan = async (result: GeneratedHumanizedPlan) => {
    if (result.target === 'new_sheet') {
      const synced = syncActiveSheetIntoFloorPlan(fp);
      const currentSheets = getFloorPlanSheets(synced);
      const newId = makeId('sheet');
      const newSheet: FloorPlanSheet = {
        ...result.plan,
        id: newId,
        name: result.sheetName,
      };
      const nextSheets = [...currentSheets, newSheet];
      onChangeFloorPlan(buildFloorPlanStateFromSheets(nextSheets, newId));
      setRightPanelTab('library');
      showToast(`Planta humanizada "${newSheet.name}" criada! Adicione câmeras ou móveis 2D.`);
      window.setTimeout(() => fitToView(), 60);
      return;
    }

    await deleteFloorPlanBackground(project.id, activeSheetId);
    setBgDataUrl(null);
    onSheetBackgroundChange?.(activeSheetId, null);
    commitFloorPlan({
      ...fp,
      ...result.plan,
    });
    setSelectedNodeId(null);
    setSelectedCableId(null);
    setSelectedWallId(null);
    setSelectedTextId(null);
    setSelectedPropId(null);
    setAllSelected(false);
    setRightPanelTab('library');
    showToast(`Planta "${activeSheet.name}" gerada por medidas no estilo Humanizado.`);
    window.setTimeout(() => fitToView(), 60);
  };

  const toggleLayer = (key: keyof FloorPlanLayers) => {
    const currentVal = key === 'props' || key === 'dimensions' ? (fp.layers[key] ?? true) : fp.layers[key];
    const nextVal = !currentVal;
    emitFloorPlan({
      ...fp,
      ...(key === 'dimensions' ? { showDimensions: nextVal } : {}),
      layers: { ...fp.layers, [key]: nextVal },
    });
  };

  const totalPlanCablesM = fp.cables.reduce((acc, c) => acc + c.estimatedLengthM, 0);

  const measureDistM =
    measurePts.length === 2
      ? Math.hypot(measurePts[1].x - measurePts[0].x, measurePts[1].y - measurePts[0].y) * mPerPx
      : null;

  const tools: { id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'select', label: 'Selecionar / Mover', icon: MousePointer2 },
    { id: 'pan', label: 'Mover Tela (Pan)', icon: Hand },
    { id: 'scale', label: 'Calibrar Escala', icon: Ruler },
    { id: 'wall', label: 'Parede', icon: Minus },
    { id: 'room', label: 'Ambiente', icon: Square },
    { id: 'camera', label: 'Câmera IP', icon: Camera },
    { id: 'switch', label: 'Switch PoE', icon: Network },
    { id: 'rack', label: 'Rack', icon: Server },
    { id: 'nvr', label: 'NVR', icon: Server },
    { id: 'point', label: 'Ponto Rede', icon: Plus },
    { id: 'electrical', label: 'Ponto Elétrico', icon: Zap },
    { id: 'cable', label: 'Traçar Cabo', icon: Cable },
    { id: 'measure', label: 'Medir Dist.', icon: Ruler },
    { id: 'text', label: 'Texto', icon: Type },
    { id: 'eraser', label: 'Borracha (Apagar)', icon: Eraser },
  ];

  const handleExport = async (format: 'a4' | 'a3') => {
    const ok = await exportFloorPlanPdf(
      [{ name: activeSheet.name, sheet: activeSheet, svgEl: svgRef.current }],
      project,
      format
    );
    if (ok) showToast(`Planta "${activeSheet.name}" exportada em PDF ${format.toUpperCase()}.`);
    else showToast('Não foi possível gerar o PDF da planta.');
  };

  const selectedCameraSummary = selectedNode?.type === 'camera'
    ? cameraLinkSummaries.find((s) => s.cam.id === selectedNode.id) || null
    : null;

  const planWidthM = fp.width * mPerPx;
  const planHeightM = fp.height * mPerPx;
  const hasExistingContent =
    fp.walls.length > 0 ||
    fp.nodes.length > 0 ||
    fp.cables.length > 0 ||
    fp.texts.length > 0 ||
    propsList.length > 0 ||
    Boolean(bgDataUrl);

  const selectedWallLengthM =
    selectedWall && selectedWall.kind === 'wall'
      ? Math.hypot(selectedWall.x2 - selectedWall.x1, selectedWall.y2 - selectedWall.y1) * mPerPx
      : 0;

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#F4F6FA] p-3 flex flex-col gap-3 overflow-hidden'
          : 'space-y-3 min-w-0 max-w-full overflow-x-clip'
      }
    >
      {/* Top workflow bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] min-w-0">
          <span className="font-display text-sm font-bold text-[#0B1B34]">NDS Smart Plan</span>
          <span className="text-slate-300 hidden sm:inline">|</span>
          <span className="text-slate-600 whitespace-nowrap"><strong className="text-[#0284C7]">1.</strong> Planta/Escala</span>
          <span className="text-slate-300">→</span>
          <span className="text-slate-600 whitespace-nowrap"><strong className="text-[#0284C7]">2.</strong> Desenhar</span>
          <span className="text-slate-300">→</span>
          <span className="text-slate-600 whitespace-nowrap"><strong className="text-[#0284C7]">3.</strong> Cabear</span>
          <span className="text-slate-300">→</span>
          <span className="text-slate-600 whitespace-nowrap"><strong className="text-[#0284C7]">4.</strong> PDF</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          <button
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] hover:bg-[#0369A1] text-white px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
            onClick={() => setWizardOpen(true)}
            title="Gerar planta humanizada 2D rapidamente informando medidas e pisos dos ambientes"
          >
            <Building2 className="w-3.5 h-3.5" />
            Criar por Medidas
          </button>

          {/* Segmented style toggle: Técnico | Humanizado */}
          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => handleSetRenderStyle('technical')}
              className={`px-2 py-1.5 font-semibold cursor-pointer transition-colors ${
                !isHumanized ? 'bg-[#0B1B34] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Visual técnico limpo para engenharia"
            >
              Técnico
            </button>
            <button
              type="button"
              onClick={() => handleSetRenderStyle('humanized')}
              className={`px-2 py-1.5 font-semibold border-l border-slate-300 cursor-pointer transition-colors ${
                isHumanized ? 'bg-[#0B1B34] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Planta humanizada com pisos texturizados, paredes grossas e móveis 2D"
            >
              Humanizado
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleDimensions}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              showDims
                ? 'bg-sky-50 text-[#0369A1] border-[#0284C7]'
                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
            }`}
            title="Exibir ou ocultar cotas automáticas em metros"
          >
            <Ruler className="w-3.5 h-3.5" />
            Cotas
          </button>

          <button
            className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`}
            onClick={() => setBlankModalOpen(true)}
            title="Criar uma nova planta em branco definindo largura, comprimento e grade"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Em Branco
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/png,image/jpeg,image/jpg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
          <button
            className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`}
            onClick={() => fileInputRef.current?.click()}
            disabled={importingBg}
            title="Importar planta baixa em PDF, PNG ou JPG"
          >
            <Upload className="w-3.5 h-3.5" />
            {importingBg ? 'Importando…' : 'Importar'}
          </button>
          <button
            className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 hover:border-red-300`}
            onClick={() => setClearModalOpen(true)}
            title="Limpar desenhos ou tudo da planta atual"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Limpar
          </button>
          <button
            className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`}
            onClick={() => {
              onSyncProjectFromPlan();
              showToast('Cálculos do projeto atualizados com todas as plantas!');
            }}
            title="Sincronizar câmeras, switches e distâncias de todas as plantas com o projeto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sincronizar
          </button>
          <button className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`} onClick={() => handleExport('a4')}>
            <FileDown className="w-3.5 h-3.5" />
            PDF A4
          </button>
          <button className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`} onClick={() => handleExport('a3')}>
            <FileDown className="w-3.5 h-3.5" />
            PDF A3
          </button>
          {onOpenPdfCenter ? (
            <button className={`${btnPrimaryCls} px-2.5 py-1.5 text-xs`} onClick={onOpenPdfCenter}>
              <FileDown className="w-3.5 h-3.5" />
              Exportar PDF
            </button>
          ) : null}
        </div>
      </div>

      {/* Multi-floor-plan tabs bar (unlimited sheets) */}
      <div className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 flex items-center gap-1.5 overflow-x-auto shrink-0">
        {sheets.map((s) => {
          const isActive = s.id === activeSheetId;
          const isRenaming = renamingSheetId === s.id;
          return (
            <div
              key={s.id}
              onClick={() => !isRenaming && handleSwitchSheet(s.id)}
              onDoubleClick={() => {
                setRenamingSheetId(s.id);
                setRenameDraft(s.name);
              }}
              className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
              title="Clique para alternar · Duplo clique para renomear"
            >
              {isRenaming ? (
                <input
                  autoFocus
                  value={renameDraft}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={handleCommitRenameSheet}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitRenameSheet();
                    if (e.key === 'Escape') setRenamingSheetId(null);
                  }}
                  className="w-28 px-1.5 py-0.5 rounded bg-white text-[#0B1B34] border border-sky-400 text-xs font-semibold outline-none"
                />
              ) : (
                <>
                  <span className="max-w-[140px] truncate">{s.name}</span>
                  <span
                    className={`text-[10px] font-mono px-1 rounded ${
                      isActive ? 'bg-white/15 text-sky-200' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {s.nodes.filter((n) => n.type === 'camera').length}
                  </span>
                  {isActive ? (
                    <span className="inline-flex items-center gap-0.5 ml-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenamingSheetId(s.id);
                          setRenameDraft(s.name);
                        }}
                        className="p-0.5 rounded hover:bg-white/20 text-sky-200 hover:text-white cursor-pointer"
                        title="Renomear planta"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDuplicateSheet(s.id);
                        }}
                        className="p-0.5 rounded hover:bg-white/20 text-sky-200 hover:text-white cursor-pointer"
                        title="Duplicar planta"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {sheets.length > 1 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteSheetConfirmId(s.id);
                          }}
                          className="p-0.5 rounded hover:bg-red-500/80 text-sky-200 hover:text-white cursor-pointer"
                          title="Excluir planta"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      ) : null}
                    </span>
                  ) : null}
                </>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={handleAddSheet}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-dashed border-[#0284C7] text-[#0284C7] hover:bg-sky-50 text-xs font-semibold shrink-0 cursor-pointer"
          title="Adicionar nova aba de planta baixa"
        >
          <Plus className="w-3.5 h-3.5" />
          Nova Planta
        </button>
      </div>

      {statusNotice ? (
        <div
          role="status"
          className="fixed top-4 right-4 z-[60] max-w-sm bg-[#0B1B34] text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-sky-400/30 flex items-center gap-3"
        >
          <span className="leading-snug">{statusNotice}</span>
          <button
            type="button"
            className="text-sky-300 hover:text-white text-[11px] font-semibold shrink-0 cursor-pointer"
            onClick={() => setStatusNotice(null)}
          >
            Fechar
          </button>
        </div>
      ) : null}

      {outOfBoundsCount > 0 ? (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 text-xs px-3.5 py-2 rounded-md flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            {formatIntBR(outOfBoundsCount)} elemento(s) estão fora da área atual ({formatNumberBR(planWidthM, 1)} × {formatNumberBR(planHeightM, 1)} m). Nenhum item foi apagado — aumente as dimensões para exibi-los novamente.
          </span>
        </div>
      ) : null}

      {/* Main 3-column interactive workspace */}
      <div className={`grid grid-cols-1 xl:grid-cols-[72px_minmax(0,1fr)_312px] gap-3 items-stretch min-w-0 ${isFullscreen ? 'flex-1 min-h-0' : ''}`}>
        {/* Left compact toolbar */}
        <div className="bg-white border border-slate-200 rounded-lg p-1.5 flex xl:flex-col gap-1 overflow-x-auto xl:overflow-y-auto">
          {tools.map((t) => {
            const Icon = t.icon;
            const active = tool === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTool(t.id);
                  setDraftStart(null);
                  setDraftCablePts([]);
                  setDraftCableFromId(null);
                  if (t.id !== 'scale') setScalePoints([]);
                  if (t.id !== 'measure') setMeasurePts([]);
                }}
                title={t.label}
                className={`flex flex-col items-center justify-center rounded-md px-2 py-2 text-[10px] font-medium transition-colors shrink-0 cursor-pointer ${
                  active ? 'bg-[#0B1B34] text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1B34]'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="max-w-[56px] truncate">{t.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>

        {/* Center interactive floor plan canvas */}
        <div className={`bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden min-w-0 ${isFullscreen ? 'min-h-0 h-full' : 'min-h-[580px]'}`}>
          {/* Sub-bar with controls */}
          <div className="px-2.5 py-1.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-1.5 text-xs shrink-0 min-w-0">
            <div className="text-slate-600 flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
              {tool === 'scale' && (
                <span>
                  Clique em <strong>2 pontos</strong> com distância conhecida ({scalePoints.length}/2).
                  {scalePoints.length === 2 ? (
                    <span className="inline-flex items-center gap-1.5 ml-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        className="w-16 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-xs bg-white"
                        value={scaleMetersInput}
                        onChange={(e) => setScaleMetersInput(e.target.value)}
                      />
                      <span>m</span>
                      <button
                        className="px-2 py-0.5 rounded bg-[#0284C7] text-white font-medium cursor-pointer"
                        onClick={applyScaleCalibration}
                      >
                        Aplicar Escala
                      </button>
                    </span>
                  ) : null}
                </span>
              )}
              {tool === 'room' && (
                <span className="flex flex-wrap items-center gap-2">
                  <span>Clique nos 2 cantos:</span>
                  <input
                    className="w-28 rounded border border-slate-300 px-2 py-0.5 text-xs bg-white"
                    value={roomLabelInput}
                    onChange={(e) => setRoomLabelInput(e.target.value)}
                    placeholder="Nome"
                  />
                  <select
                    className="rounded border border-slate-300 px-1.5 py-0.5 text-xs bg-white"
                    value={roomTypeInput}
                    onChange={(e) => setRoomTypeInput(e.target.value as FloorRoomType)}
                  >
                    {ROOM_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </span>
              )}
              {tool === 'wall' && (
                <span>
                  Clique no início e no fim da parede · Segure <strong>Shift</strong> ou ative <strong>Orto 90°</strong> para travar em ângulo reto.
                </span>
              )}
              {tool === 'cable' && (
                <span>
                  {!draftCableFromId
                    ? 'Clique no equipamento de origem (ex.: câmera) para iniciar o cabo.'
                    : 'Clique no trajeto pela planta e finalize no equipamento de destino (ex.: switch).'}
                </span>
              )}
              {tool === 'measure' && (
                <span>
                  {measureDistM !== null
                    ? `Distância medida: ${formatNumberBR(measureDistM, 2)} m (clique para medir novamente).`
                    : `Clique em 2 pontos para medir (${measurePts.length}/2).`}
                </span>
              )}
              {tool === 'text' && (
                <span className="flex items-center gap-2">
                  Texto:
                  <input
                    className="w-40 rounded border border-slate-300 px-2 py-0.5 text-xs bg-white"
                    value={textDraft}
                    onChange={(e) => setTextDraft(e.target.value)}
                    placeholder="Ex.: Portaria Principal"
                  />
                  <span>e clique na planta.</span>
                </span>
              )}
              {tool === 'select' && (
                <span>
                  {allSelected ? (
                    <strong className="text-[#0284C7]">
                      Tudo selecionado ({fp.nodes.length + fp.walls.length + fp.cables.length + fp.texts.length + propsList.length} itens) — arraste para mover o conjunto ou pressione Del para apagar.
                    </strong>
                  ) : (
                    <>
                      Arraste para mover · <kbd className="font-mono bg-white border border-slate-300 rounded px-1">Ctrl+A</kbd> tudo · <kbd className="font-mono bg-white border border-slate-300 rounded px-1">Ctrl+Z/Y</kbd> · <kbd className="font-mono bg-white border border-slate-300 rounded px-1">Ctrl+D</kbd> · <kbd className="font-mono bg-white border border-slate-300 rounded px-1">Del</kbd>
                    </>
                  )}
                </span>
              )}
              {tool === 'eraser' && (
                <span className="text-red-700 font-semibold">
                  Modo Borracha: clique ou arraste sobre paredes, móveis, câmeras, cabos ou textos para apagar (Ctrl+Z desfaz).
                </span>
              )}
              {(tool === 'camera' || tool === 'switch' || tool === 'rack' || tool === 'nvr' || tool === 'point' || tool === 'electrical') && (
                <span>
                  Clique na planta para inserir{' '}
                  <strong>
                    {tool === 'electrical'
                      ? 'PONTO ELÉTRICO'
                      : tool === 'point'
                      ? 'PONTO DE REDE (RJ45)'
                      : tool.toUpperCase()}
                  </strong>
                  {pendingTrayGroupId ? ' (vinculado ao grupo pendente).' : '.'}
                </span>
              )}
              {tool === 'pan' && <span>Arraste para navegar pela planta.</span>}
            </div>

            <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
              <button
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Desfazer (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Refazer (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleSelectAll}
                className={`px-1.5 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                  allSelected
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
                title="Selecionar tudo na planta atual (Ctrl+A)"
              >
                <CheckSquare className="w-3 h-3" />
                Tudo
              </button>
              {(selectedNodeId || selectedWallId || selectedTextId || selectedPropId) ? (
                <button
                  onClick={handleDuplicateSelected}
                  className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                  title="Duplicar selecionado (Ctrl+D)"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              ) : null}

              <span className="w-px h-4 bg-slate-300 mx-0.5" />

              <button
                onClick={() => emitFloorPlan({ ...fp, snapToGrid: !fp.snapToGrid })}
                className={`px-2 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                  fp.snapToGrid ? 'bg-[#0B1B34] text-white border-[#0B1B34]' : 'bg-white text-slate-600 border-slate-300'
                }`}
                title="Alinhar à grade"
              >
                <Grid className="w-3 h-3" />
                Snap
              </button>
              <button
                onClick={() => emitFloorPlan({ ...fp, orthoLock: !fp.orthoLock })}
                className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                  fp.orthoLock ? 'bg-[#0284C7] text-white border-[#0284C7]' : 'bg-white text-slate-600 border-slate-300'
                }`}
                title="Travar paredes e trechos em 90°"
              >
                Orto 90°
              </button>

              <span className="w-px h-4 bg-slate-300 mx-0.5" />

              <button
                onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))}
                className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                title="Diminuir zoom"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums text-[11px] w-11 text-center">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}
                className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                title="Aumentar zoom"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => fitToView()}
                className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                title="Enquadrar toda a planta na tela"
              >
                <Scan className="w-3 h-3" />
                Enquadrar
              </button>
              <button
                onClick={() => setIsFullscreen((v) => !v)}
                className={`px-2 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  isFullscreen ? 'bg-[#0B1B34] text-white border-[#0B1B34]' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
                title={isFullscreen ? 'Sair da tela cheia (Esc)' : 'Expandir editor em tela cheia'}
              >
                {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                {isFullscreen ? 'Reduzir' : 'Tela Cheia'}
              </button>
            </div>
          </div>

          {/* SVG Viewport */}
          <div
            ref={viewportRef}
            className="flex-1 overflow-hidden bg-slate-100 relative min-h-[460px]"
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.12 : -0.12;
              setZoom((z) => Math.min(4, Math.max(0.25, Number((z + delta).toFixed(2)))));
            }}
          >
            {/* Subtle corner badge showing real floor plan dimensions */}
            <div className="absolute top-2 left-2 z-10 bg-white/90 border border-slate-200 rounded px-2 py-0.5 text-[10px] font-mono text-slate-700 pointer-events-none">
              {formatNumberBR(planWidthM, 1)} × {formatNumberBR(planHeightM, 1)} m · {formatNumberBR(pxPerM, 1)} px/m
              {orthoActive ? ' · ORTO 90°' : ''}
            </div>

            <div
              className="w-full h-full flex items-center justify-center p-2"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
            >
              <svg
                ref={svgRef}
                viewBox={`${svgVbX} ${svgVbY} ${svgVbW} ${svgVbH}`}
                className={`w-full h-auto max-h-full bg-white shadow-sm border border-slate-300 select-none ${
                  tool === 'pan' || spacePressed
                    ? 'cursor-grab'
                    : tool === 'select'
                    ? 'cursor-default'
                    : 'cursor-crosshair'
                }`}
                onPointerDown={handleSvgPointerDown}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                onPointerLeave={handleSvgPointerUp}
              >
                <defs>
                  <pattern id="sp-grid" width={fp.gridSizePx} height={fp.gridSizePx} patternUnits="userSpaceOnUse">
                    <path
                      d={`M ${fp.gridSizePx} 0 L 0 0 0 ${fp.gridSizePx}`}
                      fill="none"
                      stroke="#CBD5E1"
                      strokeOpacity={bgDataUrl ? 0.28 : isHumanized ? 0.28 : 0.72}
                      strokeWidth={bgDataUrl ? 0.65 : 0.85}
                    />
                  </pattern>
                  <clipPath id="sp-plan-clip">
                    <rect x="0" y="0" width={fp.width} height={fp.height} />
                  </clipPath>
                  <FloorTextureDefs prefix="sp" />
                </defs>

                {/* Background Layer */}
                {fp.layers.background && bgDataUrl ? (
                  <image
                    href={bgDataUrl}
                    x="0"
                    y="0"
                    width={fp.width}
                    height={fp.height}
                    preserveAspectRatio="xMidYMid meet"
                    opacity="0.88"
                  />
                ) : null}

                {/* Grid Layer */}
                {fp.layers.grid ? <rect x="0" y="0" width={fp.width} height={fp.height} fill="url(#sp-grid)" /> : null}
                <rect x="0" y="0" width={fp.width} height={fp.height} fill="none" stroke="#E2E8F0" strokeWidth="1" pointerEvents="none" />

                {/* Walls & Rooms Layer */}
                {fp.layers.walls
                  ? fp.walls.map((w) => {
                      const isSel = selectedWallId === w.id || allSelected;
                      const isEraseHover = tool === 'eraser' && hoveredEraseKey === `wall:${w.id}`;
                      if (w.kind === 'room') {
                        const x = Math.min(w.x1, w.x2);
                        const y = Math.min(w.y1, w.y2);
                        const rw = Math.abs(w.x2 - w.x1);
                        const rh = Math.abs(w.y2 - w.y1);
                        const preset = getRoomPreset(w.roomType);
                        const tex = w.floorTexture || inferFloorTexture(w.roomType);
                        const fill = isEraseHover
                          ? 'rgba(220,38,38,0.16)'
                          : bgDataUrl
                          ? 'rgba(241,245,249,0.22)'
                          : isHumanized
                          ? `url(#${getFloorTexturePatternId('sp', tex)})`
                          : w.color || preset.color;
                        const stroke = isEraseHover
                          ? '#DC2626'
                          : isSel
                          ? '#0284C7'
                          : isHumanized
                          ? '#1E293B'
                          : preset.stroke;
                        const corners: { id: RoomCorner; cx: number; cy: number; cursor: string }[] = [
                          { id: 'nw', cx: x, cy: y, cursor: 'nwse-resize' },
                          { id: 'ne', cx: x + rw, cy: y, cursor: 'nesw-resize' },
                          { id: 'sw', cx: x, cy: y + rh, cursor: 'nesw-resize' },
                          { id: 'se', cx: x + rw, cy: y + rh, cursor: 'nwse-resize' },
                        ];
                        return (
                          <g key={w.id}>
                            <rect
                              x={x}
                              y={y}
                              width={rw}
                              height={rh}
                              fill={fill}
                              stroke={stroke}
                              strokeWidth={isEraseHover || isSel ? Math.max(wallThick, 3.5) + 1.5 : isHumanized ? wallThick : 2.5}
                              strokeLinejoin="miter"
                              strokeDasharray={allSelected && !isEraseHover ? '6 3' : undefined}
                              className={
                                tool === 'eraser'
                                  ? 'cursor-crosshair'
                                  : tool === 'select'
                                  ? 'cursor-move'
                                  : undefined
                              }
                              onPointerEnter={() => {
                                if (tool === 'eraser') {
                                  if (eraserStrokeActiveRef.current) eraseElement('wall', w.id);
                                  else setHoveredEraseKey(`wall:${w.id}`);
                                }
                              }}
                              onPointerLeave={() => {
                                if (hoveredEraseKey === `wall:${w.id}`) setHoveredEraseKey(null);
                              }}
                              onPointerDown={(e) => handleWallPointerDown(e, w, 'move')}
                            />
                            {selectedWallId === w.id && !allSelected ? (
                              <>
                                {corners.map((c) => (
                                  <rect
                                    key={c.id}
                                    x={c.cx - 5.5}
                                    y={c.cy - 5.5}
                                    width={11}
                                    height={11}
                                    rx="2"
                                    fill="#0284C7"
                                    stroke="#FFFFFF"
                                    strokeWidth="1.8"
                                    style={{ cursor: c.cursor }}
                                    onPointerDown={(e) => handleWallPointerDown(e, w, c.id)}
                                  />
                                ))}
                                <g transform={`translate(${x + rw / 2}, ${y + rh + 14})`} pointerEvents="none">
                                  <rect x="-44" y="-9" width="88" height="14" rx="3" fill="#0B1B34" />
                                  <text
                                    y="1"
                                    textAnchor="middle"
                                    fontSize="8.5"
                                    fontWeight="600"
                                    fill="#FFFFFF"
                                    fontFamily="IBM Plex Mono, monospace"
                                  >
                                    {formatNumberBR(rw * mPerPx, 1)} × {formatNumberBR(rh * mPerPx, 1)} m
                                  </text>
                                </g>
                              </>
                            ) : null}
                          </g>
                        );
                      }

                      const segLenM = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * mPerPx;
                      const mx = (w.x1 + w.x2) / 2;
                      const my = (w.y1 + w.y2) / 2;
                      return (
                        <g key={w.id}>
                          {/* Wide hit target for easy selection/dragging/erasing */}
                          <line
                            x1={w.x1}
                            y1={w.y1}
                            x2={w.x2}
                            y2={w.y2}
                            stroke="transparent"
                            strokeWidth="14"
                            strokeLinecap="round"
                            className={
                              tool === 'eraser'
                                ? 'cursor-crosshair'
                                : tool === 'select'
                                ? 'cursor-move'
                                : undefined
                            }
                            onPointerEnter={() => {
                              if (tool === 'eraser') {
                                if (eraserStrokeActiveRef.current) eraseElement('wall', w.id);
                                else setHoveredEraseKey(`wall:${w.id}`);
                              }
                            }}
                            onPointerLeave={() => {
                              if (hoveredEraseKey === `wall:${w.id}`) setHoveredEraseKey(null);
                            }}
                            onPointerDown={(e) => handleWallPointerDown(e, w, 'move')}
                          />
                          <line
                            x1={w.x1}
                            y1={w.y1}
                            x2={w.x2}
                            y2={w.y2}
                            stroke={isEraseHover ? '#DC2626' : isSel ? '#0284C7' : '#1E293B'}
                            strokeWidth={isEraseHover || isSel ? Math.max(wallThick, 4.2) + 1.5 : wallThick}
                            strokeLinecap={isHumanized ? 'square' : 'round'}
                            pointerEvents="none"
                          />
                          {selectedWallId === w.id && !allSelected ? (
                            <>
                              <circle
                                cx={w.x1}
                                cy={w.y1}
                                r="6.5"
                                fill="#0284C7"
                                stroke="#FFFFFF"
                                strokeWidth="2"
                                className="cursor-grab"
                                onPointerDown={(e) => handleWallPointerDown(e, w, 'p1')}
                              />
                              <circle
                                cx={w.x2}
                                cy={w.y2}
                                r="6.5"
                                fill="#0284C7"
                                stroke="#FFFFFF"
                                strokeWidth="2"
                                className="cursor-grab"
                                onPointerDown={(e) => handleWallPointerDown(e, w, 'p2')}
                              />
                              <g transform={`translate(${mx}, ${my - 12})`} pointerEvents="none">
                                <rect x="-26" y="-9" width="52" height="14" rx="3" fill="#0B1B34" />
                                <text
                                  y="1"
                                  textAnchor="middle"
                                  fontSize="8.5"
                                  fontWeight="600"
                                  fill="#FFFFFF"
                                  fontFamily="IBM Plex Mono, monospace"
                                >
                                  {formatNumberBR(segLenM, 2)} m
                                </text>
                              </g>
                            </>
                          ) : null}
                        </g>
                      );
                    })
                  : null}

                {/* 2D Architecture & Furniture Props Layer (above floors/walls, below cables & cameras) */}
                {showProps && propsList.length > 0 ? (
                  <g>
                    {propsList.map((prop) => {
                      const isSel = selectedPropId === prop.id || allSelected;
                      const isEraseHover = tool === 'eraser' && hoveredEraseKey === `prop:${prop.id}`;
                      return (
                        <g
                          key={prop.id}
                          transform={`translate(${prop.x}, ${prop.y})`}
                          className={
                            tool === 'eraser'
                              ? 'cursor-crosshair'
                              : tool === 'select'
                              ? 'cursor-move'
                              : undefined
                          }
                          onPointerEnter={() => {
                            if (tool === 'eraser') {
                              if (eraserStrokeActiveRef.current) eraseElement('prop', prop.id);
                              else setHoveredEraseKey(`prop:${prop.id}`);
                            }
                          }}
                          onPointerLeave={() => {
                            if (hoveredEraseKey === `prop:${prop.id}`) setHoveredEraseKey(null);
                          }}
                          onPointerDown={(e) => handlePropPointerDown(e, prop)}
                        >
                          <FloorPropSvg
                            prop={prop}
                            pxPerM={pxPerM}
                            selected={isSel}
                            eraseHover={isEraseHover}
                          />
                          {selectedPropId === prop.id && !allSelected && tool === 'select' ? (() => {
                            const pwHalf = Math.max(12, prop.widthM * pxPerM) / 2 + 4;
                            const phHalf = Math.max(6, prop.heightM * pxPerM) / 2 + 4;
                            const corners: { key: 'nw' | 'ne' | 'sw' | 'se'; cx: number; cy: number; cursor: string }[] = [
                              { key: 'nw', cx: -pwHalf, cy: -phHalf, cursor: 'nwse-resize' },
                              { key: 'ne', cx: pwHalf, cy: -phHalf, cursor: 'nesw-resize' },
                              { key: 'sw', cx: -pwHalf, cy: phHalf, cursor: 'nesw-resize' },
                              { key: 'se', cx: pwHalf, cy: phHalf, cursor: 'nwse-resize' },
                            ];
                            return (
                              <g transform={`rotate(${prop.rotationDeg || 0})`}>
                                {corners.map((c) => (
                                  <rect
                                    key={c.key}
                                    x={c.cx - 4.5}
                                    y={c.cy - 4.5}
                                    width={9}
                                    height={9}
                                    rx="2"
                                    fill="#FFFFFF"
                                    stroke="#0284C7"
                                    strokeWidth="1.8"
                                    style={{ cursor: c.cursor }}
                                    onPointerDown={(e) => {
                                      e.stopPropagation();
                                      beginDragSnapshot();
                                      resizePropRef.current = { id: prop.id, corner: c.key, orig: prop };
                                      (e.target as Element).closest('svg')?.setPointerCapture?.(e.pointerId);
                                    }}
                                  />
                                ))}
                              </g>
                            );
                          })() : null}
                        </g>
                      );
                    })}
                  </g>
                ) : null}

                {/* Automatic Architectural Room Dimensions */}
                {fp.layers.walls && showDims ? (
                  <RoomDimensionsSvg walls={fp.walls} mPerPx={mPerPx} wallThicknessPx={wallThick} />
                ) : null}

                {/* Draft wall/room preview with live meter dimensions */}
                {draftStart && cursorPt && (tool === 'wall' || tool === 'room') ? (
                  tool === 'wall' ? (
                    <g pointerEvents="none">
                      <line
                        x1={draftStart.x}
                        y1={draftStart.y}
                        x2={cursorPt.x}
                        y2={cursorPt.y}
                        stroke="#0284C7"
                        strokeWidth="3"
                        strokeDasharray="6 4"
                      />
                      <g transform={`translate(${(draftStart.x + cursorPt.x) / 2}, ${(draftStart.y + cursorPt.y) / 2 - 12})`}>
                        <rect x="-28" y="-9" width="56" height="14" rx="3" fill="#0284C7" />
                        <text y="1" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">
                          {formatNumberBR(Math.hypot(cursorPt.x - draftStart.x, cursorPt.y - draftStart.y) * mPerPx, 2)} m
                        </text>
                      </g>
                    </g>
                  ) : (
                    <g pointerEvents="none">
                      <rect
                        x={Math.min(draftStart.x, cursorPt.x)}
                        y={Math.min(draftStart.y, cursorPt.y)}
                        width={Math.abs(cursorPt.x - draftStart.x)}
                        height={Math.abs(cursorPt.y - draftStart.y)}
                        fill="rgba(2,132,199,0.12)"
                        stroke="#0284C7"
                        strokeWidth="2.2"
                        strokeDasharray="6 4"
                      />
                      <g
                        transform={`translate(${(draftStart.x + cursorPt.x) / 2}, ${(draftStart.y + cursorPt.y) / 2})`}
                      >
                        <rect x="-46" y="-9" width="92" height="15" rx="3" fill="#0284C7" />
                        <text y="1.5" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">
                          {formatNumberBR(Math.abs(cursorPt.x - draftStart.x) * mPerPx, 1)} × {formatNumberBR(Math.abs(cursorPt.y - draftStart.y) * mPerPx, 1)} m
                        </text>
                      </g>
                    </g>
                  )
                ) : null}

                {/* FOV Cones Layer (soft opacity, thin 1px border, clipped strictly inside floor plan) */}
                {fp.layers.fov && fp.layers.cameras && (fp.fovMode ?? 'selected') !== 'hidden' ? (
                  <g clipPath="url(#sp-plan-clip)">
                    {camNodes.map((n) => {
                      const isSel = selectedNodeId === n.id;
                      const fovMode: FloorFovMode = fp.fovMode ?? 'selected';
                      if (fovMode === 'selected' && !isSel) return null;
                      const { path, handleX, handleY } = buildFovPath(n, fp.scaleMetersPerPx, wallSegs);
                      return (
                        <g key={`fov-${n.id}`}>
                          <path
                            d={path}
                            fill={isSel ? 'rgba(2,132,199,0.14)' : 'rgba(14,165,233,0.10)'}
                            stroke={isSel ? 'rgba(2,132,199,0.65)' : 'rgba(2,132,199,0.38)'}
                            strokeWidth={1}
                            pointerEvents="none"
                          />
                          {isSel ? (
                            <circle
                              cx={Math.max(8, Math.min(fp.width - 8, handleX))}
                              cy={Math.max(8, Math.min(fp.height - 8, handleY))}
                              r="6"
                              fill="#0284C7"
                              stroke="#FFFFFF"
                              strokeWidth="1.8"
                              className="cursor-grab"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                beginDragSnapshot();
                                rotateNodeRef.current = { id: n.id };
                              }}
                            />
                          ) : null}
                        </g>
                      );
                    })}
                  </g>
                ) : null}

                {/* Auto-estimated orthogonal route preview when a camera is selected without a drawn cable */}
                {fp.layers.cables && selectedCameraSummary && selectedCameraSummary.source === 'estimated' ? (
                  <g pointerEvents="none">
                    <path
                      d={selectedCameraSummary.routePts
                        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                        .join(' ')}
                      fill="none"
                      stroke={selectedCameraSummary.crit100 ? '#DC2626' : selectedCameraSummary.warn90 ? '#D97706' : '#0284C7'}
                      strokeWidth="2"
                      strokeDasharray="6 5"
                      opacity="0.85"
                    />
                    {selectedCameraSummary.routePts[1] ? (
                      <g
                        transform={`translate(${selectedCameraSummary.routePts[1].x}, ${selectedCameraSummary.routePts[1].y - 12})`}
                      >
                        <rect
                          x="-44"
                          y="-9"
                          width="88"
                          height="14"
                          rx="3"
                          fill={selectedCameraSummary.crit100 ? '#FEF2F2' : selectedCameraSummary.warn90 ? '#FFFBEB' : '#EFF6FF'}
                          stroke={selectedCameraSummary.crit100 ? '#DC2626' : selectedCameraSummary.warn90 ? '#D97706' : '#0284C7'}
                          strokeWidth="0.9"
                        />
                        <text
                          y="1"
                          textAnchor="middle"
                          fontSize="7.8"
                          fontWeight="700"
                          fill={selectedCameraSummary.crit100 ? '#DC2626' : selectedCameraSummary.warn90 ? '#92400E' : '#0369A1'}
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          Est. {formatNumberBR(selectedCameraSummary.withSlackM, 1)} m
                        </text>
                      </g>
                    ) : null}
                  </g>
                ) : null}

                {/* Cables Layer */}
                {fp.layers.cables
                  ? fp.cables.map((c) => {
                      const isSel = selectedCableId === c.id || allSelected;
                      const isEraseHover = tool === 'eraser' && hoveredEraseKey === `cable:${c.id}`;
                      const d = c.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                      const mid = c.points[Math.floor(c.points.length / 2)] || c.points[0];
                      const withSlack = c.category === 'Fibra Óptica' ? c.estimatedLengthM : applySlack(c.estimatedLengthM, slackPercent);
                      const warn = c.category !== 'Fibra Óptica' && withSlack > CABLE_PERMANENT_LIMIT_M;
                      const crit = c.category !== 'Fibra Óptica' && withSlack > CABLE_CHANNEL_LIMIT_M;
                      const stroke = isEraseHover ? '#DC2626' : isSel ? '#0B1B34' : crit ? '#DC2626' : c.color;
                      return (
                        <g
                          key={c.id}
                          onPointerEnter={() => {
                            if (tool === 'eraser') {
                              if (eraserStrokeActiveRef.current) eraseElement('cable', c.id);
                              else setHoveredEraseKey(`cable:${c.id}`);
                            }
                          }}
                          onPointerLeave={() => {
                            if (hoveredEraseKey === `cable:${c.id}`) setHoveredEraseKey(null);
                          }}
                          onPointerDown={(e) => {
                            if (tool === 'eraser') {
                              e.stopPropagation();
                              eraserStrokeActiveRef.current = true;
                              eraseElement('cable', c.id);
                              return;
                            }
                            if (tool === 'select') {
                              e.stopPropagation();
                              setSelectedCableId(c.id);
                              setSelectedNodeId(null);
                              setSelectedWallId(null);
                              setSelectedTextId(null);
                              setSelectedPropId(null);
                              setAllSelected(false);
                            }
                          }}
                          className={tool === 'eraser' ? 'cursor-crosshair' : 'cursor-pointer'}
                        >
                          <path d={d} fill="none" stroke="transparent" strokeWidth="10" />
                          <path
                            d={d}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isEraseHover || isSel ? 3.8 : c.category === 'Fibra Óptica' ? 3 : 2.3}
                            strokeDasharray={c.category === 'Fibra Óptica' ? '8 4' : undefined}
                          />
                          {fp.layers.labels && mid ? (
                            <g transform={`translate(${mid.x}, ${mid.y - 8})`}>
                              <rect
                                x="-36"
                                y="-10"
                                width="72"
                                height="15"
                                rx="3"
                                fill={isEraseHover || crit ? '#FEF2F2' : warn ? '#FFFBEB' : '#FFFFFF'}
                                stroke={isEraseHover || crit ? '#DC2626' : warn ? '#D97706' : stroke}
                                strokeWidth="0.9"
                              />
                              <text
                                x="0"
                                y="1"
                                textAnchor="middle"
                                fontSize="8"
                                fontWeight="600"
                                fill={isEraseHover || crit ? '#DC2626' : warn ? '#92400E' : '#0B1B34'}
                                fontFamily="IBM Plex Mono, monospace"
                              >
                                {c.code} · {formatNumberBR(withSlack, 1)} m
                              </text>
                            </g>
                          ) : null}
                        </g>
                      );
                    })
                  : null}

                {/* Draft cable preview */}
                {tool === 'cable' && draftCablePts.length > 0 && cursorPt ? (
                  <path
                    d={[...draftCablePts, cursorPt].map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
                    fill="none"
                    stroke={cableColor}
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    pointerEvents="none"
                  />
                ) : null}

                {/* Nodes Layer: Differentiated crisp vector icons & custom photo markers */}
                {fp.nodes.map((n) => {
                  const isCam = n.type === 'camera';
                  if (isCam && !fp.layers.cameras) return null;
                  if (!isCam && !fp.layers.infra) return null;
                  const isSel = selectedNodeId === n.id || allSelected;
                  const isEraseHover = tool === 'eraser' && hoveredEraseKey === `node:${n.id}`;

                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x}, ${n.y})`}
                      onPointerEnter={() => {
                        if (tool === 'eraser') {
                          if (eraserStrokeActiveRef.current) eraseElement('node', n.id);
                          else setHoveredEraseKey(`node:${n.id}`);
                        }
                      }}
                      onPointerLeave={() => {
                        if (hoveredEraseKey === `node:${n.id}`) setHoveredEraseKey(null);
                      }}
                      onPointerDown={(e) => handleNodePointerDown(e, n)}
                      className={tool === 'eraser' ? 'cursor-crosshair' : 'cursor-pointer'}
                    >
                      {isEraseHover ? (
                        <circle
                          r={Math.max(18, 26 * (fp.iconScale ?? DEFAULT_ICON_SCALE))}
                          fill="rgba(220,38,38,0.2)"
                          stroke="#DC2626"
                          strokeWidth="2"
                          pointerEvents="none"
                        />
                      ) : null}
                      <FloorPlanMarkerSvg
                        node={n}
                        scale={fp.iconScale ?? DEFAULT_ICON_SCALE}
                        selected={isSel}
                        showLabel={fp.layers.labels}
                        labelText={n.code}
                        clipPrefix="sp-m"
                      />
                    </g>
                  );
                })}

                {/* Elevated Room Labels Layer (centered uppercase frosted labels in humanized mode) */}
                {fp.layers.walls && fp.layers.labels
                  ? fp.walls
                      .filter((w) => w.kind === 'room' && w.label)
                      .map((w) => {
                        const x = Math.min(w.x1, w.x2);
                        const y = Math.min(w.y1, w.y2);
                        const rw = Math.abs(w.x2 - w.x1);
                        const rh = Math.abs(w.y2 - w.y1);
                        const rawLabel = w.label || '';
                        const labelText = isHumanized ? rawLabel.toUpperCase() : rawLabel;

                        if (isHumanized) {
                          const fontSize = rw < 90 ? 8.2 : rw < 140 ? 9.5 : 10.5;
                          const charW = fontSize * 0.62;
                          const pillW = Math.min(Math.max(54, labelText.length * charW + 16), Math.max(48, rw - 12));
                          let cx = x + rw / 2;
                          let cy = y + rh / 2;
                          const blocking = fp.nodes.find(
                            (n) => Math.abs(n.x - cx) < pillW / 2 + 18 && Math.abs(n.y - cy) < 22
                          );
                          if (blocking) {
                            if (y + rh - (blocking.y + 30) > 20) cy = Math.min(y + rh - 18, blocking.y + 30);
                            else if (blocking.y - 30 - y > 18) cy = Math.max(y + 18, blocking.y - 30);
                          }
                          return (
                            <g key={`room-lbl-${w.id}`} pointerEvents="none">
                              <rect
                                x={cx - pillW / 2}
                                y={cy - 9.5}
                                width={pillW}
                                height={18}
                                rx="3.5"
                                fill="rgba(255,255,255,0.88)"
                                stroke="rgba(30,41,59,0.22)"
                                strokeWidth="0.7"
                              />
                              <text
                                x={cx}
                                y={cy + 2.5}
                                textAnchor="middle"
                                fontSize={fontSize}
                                fontWeight="700"
                                letterSpacing="0.04em"
                                fill="#0F172A"
                                fontFamily="Public Sans, sans-serif"
                              >
                                {labelText}
                              </text>
                            </g>
                          );
                        }

                        const approxW = Math.min(Math.max(96, labelText.length * 6.9 + 18), Math.max(96, rw - 24));
                        let lx = x + 16;
                        let ly = y + 24;
                        const blocking = fp.nodes.find(
                          (n) =>
                            n.x >= x - 16 &&
                            n.x <= lx + Math.min(approxW, 180) &&
                            n.y >= y - 16 &&
                            n.y <= ly + 26
                        );
                        if (blocking) {
                          if (blocking.x + 58 + approxW < x + rw) {
                            lx = blocking.x + 58;
                            ly = Math.max(y + 24, blocking.y + 4);
                          } else {
                            ly = blocking.y + 52;
                          }
                        }
                        lx = Math.max(14, lx);
                        ly = Math.max(22, ly);
                        return (
                          <g key={`room-lbl-${w.id}`} pointerEvents="none">
                            <rect
                              x={lx - 6}
                              y={ly - 13}
                              width={approxW}
                              height={20}
                              rx="4"
                              fill="rgba(255,255,255,0.92)"
                              stroke="#CBD5E1"
                              strokeWidth="0.8"
                            />
                            <text
                              x={lx + 2}
                              y={ly + 1}
                              fontSize="11.5"
                              fontWeight="600"
                              fill="#334155"
                              fontFamily="Public Sans, sans-serif"
                            >
                              {labelText}
                            </text>
                          </g>
                        );
                      })
                  : null}

                {/* Free Text Notes (selectable, draggable, editable, rotatable, erasable) */}
                {fp.layers.labels
                  ? fp.texts.map((t) => {
                      const isSel = selectedTextId === t.id || allSelected;
                      const isEraseHover = tool === 'eraser' && hoveredEraseKey === `text:${t.id}`;
                      const fs = t.fontSize || 12;
                      const rot = t.rotationDeg || 0;
                      const estW = Math.max(36, t.text.length * fs * 0.58 + 10);
                      return (
                        <g
                          key={t.id}
                          transform={`translate(${t.x}, ${t.y}) rotate(${rot})`}
                          className={
                            tool === 'eraser'
                              ? 'cursor-crosshair'
                              : tool === 'select'
                              ? 'cursor-move'
                              : undefined
                          }
                          onPointerEnter={() => {
                            if (tool === 'eraser') {
                              if (eraserStrokeActiveRef.current) eraseElement('text', t.id);
                              else setHoveredEraseKey(`text:${t.id}`);
                            }
                          }}
                          onPointerLeave={() => {
                            if (hoveredEraseKey === `text:${t.id}`) setHoveredEraseKey(null);
                          }}
                          onPointerDown={(e) => handleTextPointerDown(e, t)}
                        >
                          {isSel || isEraseHover ? (
                            <rect
                              x={-5}
                              y={-fs}
                              width={estW}
                              height={fs + 7}
                              rx="2"
                              fill={isEraseHover ? 'rgba(220,38,38,0.16)' : 'rgba(2,132,199,0.08)'}
                              stroke={isEraseHover ? '#DC2626' : '#0284C7'}
                              strokeWidth="1.2"
                              strokeDasharray="4 2"
                            />
                          ) : null}
                          <text
                            x="0"
                            y="0"
                            fontSize={fs}
                            fontWeight="600"
                            fill={isEraseHover ? '#DC2626' : t.color || '#334155'}
                            fontFamily="Public Sans, sans-serif"
                          >
                            {t.text}
                          </text>
                        </g>
                      );
                    })
                  : null}

                {/* Scale Calibration Line */}
                {scalePoints.length > 0 ? (
                  <g pointerEvents="none">
                    {scalePoints.map((p, i) => (
                      <circle key={i} cx={p.x} cy={p.y} r="6" fill="#D97706" stroke="#FFFFFF" strokeWidth="2" />
                    ))}
                    {scalePoints.length === 2 ? (
                      <line x1={scalePoints[0].x} y1={scalePoints[0].y} x2={scalePoints[1].x} y2={scalePoints[1].y} stroke="#D97706" strokeWidth="2.5" strokeDasharray="5 3" />
                    ) : null}
                  </g>
                ) : null}

                {/* Measure Line */}
                {measurePts.length > 0 ? (
                  <g pointerEvents="none">
                    {measurePts.map((p, i) => (
                      <circle key={i} cx={p.x} cy={p.y} r="5" fill="#059669" stroke="#FFFFFF" strokeWidth="1.5" />
                    ))}
                    {measurePts.length === 2 ? (
                      <>
                        <line x1={measurePts[0].x} y1={measurePts[0].y} x2={measurePts[1].x} y2={measurePts[1].y} stroke="#059669" strokeWidth="2" strokeDasharray="5 3" />
                        <text
                          x={(measurePts[0].x + measurePts[1].x) / 2}
                          y={(measurePts[0].y + measurePts[1].y) / 2 - 8}
                          textAnchor="middle"
                          fontSize="12"
                          fontWeight="700"
                          fill="#059669"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {measureDistM !== null ? formatNumberBR(measureDistM, 2) : ''} m
                        </text>
                      </>
                    ) : null}
                  </g>
                ) : null}

                {/* Automatic Technical Legend placed cleanly in reserved margin outside the floor plan */}
                {legendVisible ? (() => {
                  const legW = Math.min(fp.width, 356);
                  const legH = 82;
                  const lx =
                    legendPos === 'bottom-right' || legendPos === 'top-right'
                      ? Math.max(0, fp.width - legW)
                      : 0;
                  const ly =
                    legendPos === 'bottom-left' || legendPos === 'bottom-right'
                      ? fp.height + 14
                      : -legH - 12;
                  const bulletC = camNodes.filter((n) => !n.cameraType || n.cameraType === 'Bullet' || n.cameraType === 'LPR' || n.cameraType === 'Turret' || n.cameraType === 'Panorâmica').length;
                  const domeC = camNodes.filter((n) => n.cameraType === 'Dome').length;
                  const ptzC = camNodes.filter((n) => n.cameraType === 'PTZ').length;
                  const netC = fp.nodes.filter((n) => n.type === 'point').length;
                  const elecC = fp.nodes.filter((n) => n.type === 'electrical').length;
                  const rackC = fp.nodes.filter((n) => n.type === 'rack').length;
                  const nvrC = fp.nodes.filter((n) => n.type === 'nvr').length;
                  return (
                    <g transform={`translate(${lx}, ${ly})`} pointerEvents="none">
                      <rect width={legW} height={legH} rx="5" fill="rgba(255,255,255,0.94)" stroke="#CBD5E1" strokeWidth="1" />
                      <text x="10" y="14" fontSize="8.5" fontWeight="700" fill="#0B1B34" fontFamily="Manrope, sans-serif">
                        LEGENDA TÉCNICA AUTOMÁTICA
                      </text>

                      {/* Row 1: Cameras */}
                      <g transform="translate(18, 29)">
                        <LegendMiniIcon kind="bullet" sizeScale={0.5} />
                        <text x="11" y="3" fontSize="7.8" fill="#334155">Bullet ({formatIntBR(bulletC)})</text>
                      </g>
                      <g transform="translate(94, 29)">
                        <LegendMiniIcon kind="dome" sizeScale={0.5} />
                        <text x="11" y="3" fontSize="7.8" fill="#334155">Dome ({formatIntBR(domeC)})</text>
                      </g>
                      <g transform="translate(172, 29)">
                        <LegendMiniIcon kind="ptz" sizeScale={0.5} />
                        <text x="12" y="3" fontSize="7.8" fill="#334155">PTZ ({formatIntBR(ptzC)})</text>
                      </g>
                      <g transform="translate(244, 29)">
                        <LegendMiniIcon kind="switch" sizeScale={0.48} />
                        <text x="12" y="3" fontSize="7.8" fill="#334155">Switch ({formatIntBR(swNodes.length)})</text>
                      </g>

                      {/* Row 2: Points & Infra */}
                      <g transform="translate(18, 49)">
                        <LegendMiniIcon kind="point" sizeScale={0.5} />
                        <text x="11" y="3" fontSize="7.8" fill="#334155">Rede ({formatIntBR(netC)})</text>
                      </g>
                      <g transform="translate(94, 49)">
                        <LegendMiniIcon kind="electrical" sizeScale={0.5} />
                        <text x="11" y="3" fontSize="7.8" fill="#334155">Elétrico ({formatIntBR(elecC)})</text>
                      </g>
                      <g transform="translate(172, 49)">
                        <LegendMiniIcon kind="rack" sizeScale={0.48} />
                        <text x="12" y="3" fontSize="7.8" fill="#334155">Rack ({formatIntBR(rackC)})</text>
                      </g>
                      <g transform="translate(244, 49)">
                        <LegendMiniIcon kind="nvr" sizeScale={0.48} />
                        <text x="12" y="3" fontSize="7.8" fill="#334155">NVR ({formatIntBR(nvrC)})</text>
                      </g>

                      <text x="10" y="71" fontSize="7.2" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
                        Escala: {fp.scaleMetersPerPx ? `${formatNumberBR(1 / fp.scaleMetersPerPx, 1)} px = 1 m` : 'Padrão'} · {formatNumberBR(planWidthM, 1)} × {formatNumberBR(planHeightM, 1)} m · Cabos: {formatNumberBR(totalPlanCablesM, 1)} m
                      </text>
                    </g>
                  );
                })() : null}
              </svg>
            </div>
          </div>
        </div>

        {/* Right contextual inspector panel */}
        <div className={`bg-white border border-slate-200 rounded-lg p-4 space-y-5 overflow-y-auto ${isFullscreen ? 'min-h-0 h-full' : 'max-h-[720px]'}`}>
          {selectedProp ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <div className="font-mono text-xs font-bold text-[#0284C7]">OBJETO 2D</div>
                  <h3 className="font-display text-sm font-bold text-[#0B1B34]">
                    {getSymbolCatalogItem(selectedProp.kind).label}
                  </h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleDuplicateSelected}
                    className="text-slate-600 hover:text-[#0B1B34] p-1 cursor-pointer"
                    title="Duplicar (Ctrl+D)"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                    title="Excluir (Del)"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 py-3">
                <SymbolPreviewSvg kind={selectedProp.kind} />
              </div>

              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Identificação (opcional)</span>
                <input
                  className={`${inputCls} mt-1`}
                  value={selectedProp.label || ''}
                  onChange={(e) => updateSelectedProp({ label: e.target.value })}
                  placeholder={getSymbolCatalogItem(selectedProp.kind).label}
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs">
                  <span className="text-slate-600 font-medium">Largura (m)</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.25}
                    max={15}
                    className={`${inputCls} font-mono mt-1`}
                    value={Number(selectedProp.widthM.toFixed(2))}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 0.25 && v <= 15) updateSelectedProp({ widthM: v });
                    }}
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-600 font-medium">Profund. (m)</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.15}
                    max={15}
                    className={`${inputCls} font-mono mt-1`}
                    value={Number(selectedProp.heightM.toFixed(2))}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 0.15 && v <= 15) updateSelectedProp({ heightM: v });
                    }}
                  />
                </label>
              </div>

              <div className="space-y-1.5 text-xs">
                <span className="flex items-center justify-between text-slate-600 font-medium">
                  <span>Rotação</span>
                  <span className="font-mono">{selectedProp.rotationDeg || 0}°</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={359}
                  step={5}
                  value={selectedProp.rotationDeg || 0}
                  onChange={(e) => updateSelectedProp({ rotationDeg: Number(e.target.value) })}
                  className="w-full"
                />
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => updateSelectedProp({ rotationDeg: ((selectedProp.rotationDeg || 0) + 90) % 360 })}
                    className={`${btnSecondaryCls} justify-center py-1.5 text-[11px]`}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Girar +90°
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelectedProp({ flipX: !selectedProp.flipX })}
                    className={`inline-flex items-center justify-center gap-1 rounded-md border py-1.5 text-[11px] font-semibold cursor-pointer ${
                      selectedProp.flipX
                        ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    Espelhar
                  </button>
                </div>
              </div>

              <button className={`${btnSecondaryCls} w-full`} onClick={() => setSelectedPropId(null)}>
                Voltar à Biblioteca / Planta
              </button>
            </div>
          ) : selectedNode ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <div className="font-mono text-xs font-bold text-[#0284C7]">{selectedNode.code}</div>
                  <h3 className="font-display text-sm font-bold text-[#0B1B34]">Propriedades do Equipamento</h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleDuplicateSelected}
                    className="text-slate-600 hover:text-[#0B1B34] p-1 cursor-pointer"
                    title="Duplicar item (Ctrl+D)"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                    title="Excluir item (Del)"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Identificação / Nome</span>
                <input
                  className={`${inputCls} mt-1`}
                  value={selectedNode.label}
                  onChange={(e) => updateSelectedNode({ label: e.target.value })}
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Código Único</span>
                <input
                  className={`${inputCls} font-mono mt-1`}
                  value={selectedNode.code}
                  onChange={(e) => updateSelectedNode({ code: e.target.value })}
                />
              </label>
              <label className="block text-xs">
                <span className="flex justify-between text-slate-600 font-medium">
                  <span>Rotação</span>
                  <span className="font-mono">{selectedNode.rotationDeg || 0}°</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={selectedNode.rotationDeg || 0}
                  onChange={(e) => updateSelectedNode({ rotationDeg: Number(e.target.value) })}
                  className="w-full mt-1"
                />
              </label>
              <div className="space-y-1 text-xs">
                <span className="flex items-center gap-1 text-slate-600 font-medium">
                  <FlipHorizontal2 className="w-3.5 h-3.5 text-[#0284C7]" />
                  Espelhar (↔)
                </span>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => updateSelectedNode({ flipX: true })}
                    className={`py-1.5 px-2 rounded border font-semibold cursor-pointer ${
                      selectedNode.flipX
                        ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    ← Virado p/ Esquerda
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelectedNode({ flipX: false })}
                    className={`py-1.5 px-2 rounded border font-semibold cursor-pointer ${
                      !selectedNode.flipX
                        ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Virado p/ Direita →
                  </button>
                </div>
              </div>
              {selectedNode.type === 'camera' ? (
                <>
                  <label className="block text-xs">
                    <span className="text-slate-600 font-medium">Tipo de Câmera (Ícone)</span>
                    <div className="grid grid-cols-4 gap-1 mt-1">
                      {(['Bullet', 'Dome', 'PTZ', 'LPR'] as CameraType[]).map((ct) => (
                        <button
                          key={ct}
                          type="button"
                          onClick={() => updateSelectedNode({ cameraType: ct })}
                          className={`py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                            (selectedNode.cameraType || 'Bullet') === ct
                              ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {ct}
                        </button>
                      ))}
                    </div>
                  </label>
                  <label className="block text-xs">
                    <span className="text-slate-600 font-medium">Grupo do Projeto</span>
                    <select
                      className={`${inputCls} mt-1`}
                      value={selectedNode.cameraGroupId || ''}
                      onChange={(e) => {
                        const grp = project.cameraGroups.find((g) => g.id === e.target.value);
                        updateSelectedNode({
                          cameraGroupId: e.target.value,
                          powerWatts: grp?.powerWatts,
                          bitrateMbps: grp?.bitrateMbps,
                          cameraType: grp?.cameraType,
                        });
                      }}
                    >
                      {project.cameraGroups.map((g) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="text-slate-600 font-medium">Switch de Destino</span>
                    <select
                      className={`${inputCls} mt-1`}
                      value={selectedNode.switchId || ''}
                      onChange={(e) => updateSelectedNode({ switchId: e.target.value })}
                    >
                      <option value="">Sem vínculo</option>
                      {project.switches.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.totalPorts}P)</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="flex justify-between text-slate-600 font-medium">
                      <span>Abertura FOV</span>
                      <span className="font-mono">{selectedNode.fovAngleDeg}°</span>
                    </span>
                    <input
                      type="range"
                      min={20}
                      max={360}
                      value={selectedNode.fovAngleDeg}
                      onChange={(e) => updateSelectedNode({ fovAngleDeg: Number(e.target.value) })}
                      className="w-full mt-1"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="flex justify-between text-slate-600 font-medium">
                      <span>Alcance Visual</span>
                      <span className="font-mono">{formatNumberBR(selectedNode.fovRangeM, 0)} m</span>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={40}
                      value={selectedNode.fovRangeM}
                      onChange={(e) => updateSelectedNode({ fovRangeM: Number(e.target.value) })}
                      className="w-full mt-1"
                    />
                  </label>
                </>
              ) : null}

              {/* Estilo do Marcador: Desenho Técnico ou Foto Real */}
              <div className="border-t border-slate-100 pt-3 space-y-2.5">
                <span className="block text-xs font-semibold text-[#0B1B34]">Estilo do Marcador</span>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {(
                    [
                      ['icon', 'Desenho técnico'],
                      ['photo', 'Foto personalizada'],
                    ] as [FloorMarkerStyle, string][]
                  ).map(([val, lbl]) => {
                    const active = (selectedNode.markerStyle || 'icon') === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => updateSelectedNode({ markerStyle: val })}
                        className={`px-2 py-1.5 rounded border font-semibold cursor-pointer ${
                          active
                            ? 'bg-[#0284C7] text-white border-[#0284C7]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>

                {selectedNode.markerStyle === 'photo' ? (
                  <div className="space-y-2 rounded-md bg-slate-50 border border-slate-200 p-2.5">
                    <div className="flex items-center gap-2">
                      {selectedNode.photoUrl ? (
                        <img
                          src={selectedNode.photoUrl}
                          alt={selectedNode.label}
                          className={`w-10 h-10 object-cover border border-slate-300 bg-white shrink-0 ${
                            (selectedNode.photoShape || 'circle') === 'circle' ? 'rounded-full' : 'rounded-md'
                          }`}
                        />
                      ) : null}
                      <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#0284C7]" />
                        Carregar Foto
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const url = await compressImageFileToDataUrl(file, { maxDim: 180, quality: 0.82 });
                              updateSelectedNode({ markerStyle: 'photo', photoUrl: url });
                              showToast('Foto aplicada ao marcador.');
                            } catch {
                              showToast('Não foi possível carregar a foto.');
                            }
                          }}
                        />
                      </label>
                      {selectedNode.photoUrl ? (
                        <button
                          type="button"
                          onClick={() => updateSelectedNode({ photoUrl: undefined })}
                          className="p-1.5 rounded border border-slate-200 bg-white text-slate-500 hover:text-red-600 cursor-pointer"
                          title="Remover foto"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <input
                      type="url"
                      placeholder="Ou cole a URL da imagem..."
                      className={`${inputCls} text-[11px] bg-white`}
                      value={selectedNode.photoUrl && !selectedNode.photoUrl.startsWith('data:') ? selectedNode.photoUrl : ''}
                      onChange={(e) => updateSelectedNode({ photoUrl: e.target.value.trim() || undefined, markerStyle: 'photo' })}
                    />
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600 font-medium">Formato da foto</span>
                      <div className="inline-flex rounded border border-slate-200 bg-white overflow-hidden">
                        {(
                          [
                            ['circle', 'Círculo'],
                            ['square', 'Quadrado'],
                          ] as [FloorPhotoShape, string][]
                        ).map(([sh, lbl]) => (
                          <button
                            key={sh}
                            type="button"
                            onClick={() => updateSelectedNode({ photoShape: sh })}
                            className={`px-2 py-0.5 font-medium cursor-pointer ${
                              (selectedNode.photoShape || 'circle') === sh
                                ? 'bg-[#0B1B34] text-white'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Color swatches */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span className="font-medium">Cor do ícone / borda</span>
                    {selectedNode.iconColor ? (
                      <button
                        type="button"
                        onClick={() => updateSelectedNode({ iconColor: undefined })}
                        className="text-[#0284C7] hover:underline cursor-pointer"
                      >
                        Padrão
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {MARKER_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.value}
                        type="button"
                        title={sw.label}
                        onClick={() => updateSelectedNode({ iconColor: sw.value })}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                          selectedNode.iconColor === sw.value ? 'border-[#0B1B34] scale-110' : 'border-white shadow-xs'
                        }`}
                        style={{ backgroundColor: sw.value }}
                      />
                    ))}
                  </div>
                </div>

                {selectedNode.type === 'camera' && selectedNode.cameraGroupId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const gid = selectedNode.cameraGroupId;
                      commitFloorPlan({
                        ...fp,
                        nodes: fp.nodes.map((n) =>
                          n.type === 'camera' && n.cameraGroupId === gid
                            ? {
                                ...n,
                                cameraType: selectedNode.cameraType,
                                markerStyle: selectedNode.markerStyle,
                                photoUrl: selectedNode.photoUrl,
                                photoShape: selectedNode.photoShape,
                                iconColor: selectedNode.iconColor,
                                flipX: selectedNode.flipX,
                              }
                            : n
                        ),
                      });
                      showToast('Estilo aplicado a todas as câmeras deste grupo.');
                    }}
                    className={`${btnSecondaryCls} w-full justify-center text-[11px] py-1.5`}
                  >
                    Aplicar estilo ao grupo de câmeras
                  </button>
                ) : null}
              </div>

              {selectedCameraSummary && selectedCameraSummary.source !== 'none' ? (
                <div
                  className={`rounded-md border p-2.5 text-xs space-y-1 ${
                    selectedCameraSummary.crit100
                      ? 'bg-red-50 border-red-300 text-red-900'
                      : selectedCameraSummary.warn90
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-sky-50 border-sky-200 text-[#0B1B34]'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>{selectedCameraSummary.source === 'drawn' ? 'Cabo Traçado' : 'Distância Estimada'}</span>
                    <span className="font-mono">{formatNumberBR(selectedCameraSummary.withSlackM, 1)} m</span>
                  </div>
                  <div className="text-[11px] opacity-85">
                    Destino: <strong>{selectedCameraSummary.targetNode?.code || 'Switch'}</strong> · Base {formatNumberBR(selectedCameraSummary.baseM, 1)} m + folga {formatNumberBR(slackPercent, 0)}%
                  </div>
                  {selectedCameraSummary.crit100 ? (
                    <div className="text-[11px] font-semibold">ALERTA: excede limite de canal de 100 m!</div>
                  ) : selectedCameraSummary.warn90 ? (
                    <div className="text-[11px] font-semibold">Atenção: excede enlace permanente de 90 m.</div>
                  ) : null}
                </div>
              ) : null}

              <button className={`${btnSecondaryCls} w-full`} onClick={() => setSelectedNodeId(null)}>
                Voltar às Camadas e Planta
              </button>
            </div>
          ) : selectedWall ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <div className="font-mono text-xs font-bold text-[#0284C7]">
                    {selectedWall.kind === 'room' ? 'AMBIENTE' : 'PAREDE'}
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#0B1B34]">
                    {selectedWall.kind === 'room' ? 'Editar Ambiente / Cômodo' : 'Editar Parede'}
                  </h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleDuplicateSelected}
                    className="text-slate-600 hover:text-[#0B1B34] p-1 cursor-pointer"
                    title="Duplicar (Ctrl+D)"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                    title="Excluir (Del)"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {selectedWall.kind === 'room' ? (
                <>
                  <label className="block text-xs">
                    <span className="text-slate-600 font-medium">Nome do Ambiente</span>
                    <input
                      className={`${inputCls} mt-1`}
                      value={selectedWall.label || ''}
                      onChange={(e) => updateSelectedWall({ label: e.target.value })}
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="text-slate-600 font-medium">Tipo de Ambiente</span>
                    <select
                      className={`${inputCls} mt-1`}
                      value={selectedWall.roomType || 'comum'}
                      onChange={(e) => {
                        const rt = e.target.value as FloorRoomType;
                        const preset = getRoomPreset(rt);
                        updateSelectedWall({
                          roomType: rt,
                          color: preset.color,
                          floorTexture: inferFloorTexture(rt),
                        });
                      }}
                    >
                      {ROOM_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="text-slate-600 font-medium">Textura do Piso (Humanizado)</span>
                    <select
                      className={`${inputCls} mt-1`}
                      value={selectedWall.floorTexture || inferFloorTexture(selectedWall.roomType)}
                      onChange={(e) =>
                        updateSelectedWall({ floorTexture: e.target.value as FloorTextureType })
                      }
                    >
                      {FLOOR_TEXTURES.map((t) => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </label>
                  <div>
                    <span className="block text-xs text-slate-600 font-medium mb-1.5">Cor do Piso (Técnico)</span>
                    <div className="flex flex-wrap gap-1.5">
                      {ROOM_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          title={p.label}
                          onClick={() => updateSelectedWall({ color: p.color })}
                          className={`w-6 h-6 rounded border-2 cursor-pointer ${
                            (selectedWall.color || getRoomPreset(selectedWall.roomType).color) === p.color
                              ? 'border-[#0B1B34] scale-110'
                              : 'border-slate-300'
                          }`}
                          style={{ backgroundColor: p.color }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-xs">
                      <span className="text-slate-600 font-medium">Largura (m)</span>
                      <input
                        type="number"
                        step={0.5}
                        min={0.5}
                        className={`${inputCls} font-mono mt-1`}
                        value={Number((Math.abs(selectedWall.x2 - selectedWall.x1) * mPerPx).toFixed(2))}
                        onChange={(e) => {
                          const wM = Number(e.target.value);
                          if (!Number.isFinite(wM) || wM < 0.5) return;
                          const minX = Math.min(selectedWall.x1, selectedWall.x2);
                          updateSelectedWall({ x1: minX, x2: minX + wM * pxPerM });
                        }}
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="text-slate-600 font-medium">Comprimento (m)</span>
                      <input
                        type="number"
                        step={0.5}
                        min={0.5}
                        className={`${inputCls} font-mono mt-1`}
                        value={Number((Math.abs(selectedWall.y2 - selectedWall.y1) * mPerPx).toFixed(2))}
                        onChange={(e) => {
                          const hM = Number(e.target.value);
                          if (!Number.isFinite(hM) || hM < 0.5) return;
                          const minY = Math.min(selectedWall.y1, selectedWall.y2);
                          updateSelectedWall({ y1: minY, y2: minY + hM * pxPerM });
                        }}
                      />
                    </label>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Área: {formatNumberBR((Math.abs(selectedWall.x2 - selectedWall.x1) * Math.abs(selectedWall.y2 - selectedWall.y1)) * mPerPx * mPerPx, 1)} m²
                  </div>
                </>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="font-mono text-lg font-bold text-[#0B1B34]">
                    {formatNumberBR(selectedWallLengthM, 2)} m
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Arraste as alças azuis nas extremidades para ajustar o comprimento/ângulo, ou arraste a parede para mover.
                  </p>
                </div>
              )}

              <button className={`${btnSecondaryCls} w-full`} onClick={() => setSelectedWallId(null)}>
                Concluir Edição
              </button>
            </div>
          ) : selectedText ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <div className="font-mono text-xs font-bold text-[#0284C7]">TEXTO</div>
                  <h3 className="font-display text-sm font-bold text-[#0B1B34]">Editar Anotação</h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleDuplicateSelected}
                    className="text-slate-600 hover:text-[#0B1B34] p-1 cursor-pointer"
                    title="Duplicar (Ctrl+D)"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                    title="Excluir (Del)"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Conteúdo</span>
                <input
                  className={`${inputCls} mt-1`}
                  value={selectedText.text}
                  onChange={(e) => updateSelectedText({ text: e.target.value })}
                />
              </label>
              <label className="block text-xs">
                <span className="flex justify-between text-slate-600 font-medium">
                  <span>Tamanho da fonte</span>
                  <span className="font-mono">{selectedText.fontSize || 12} px</span>
                </span>
                <input
                  type="range"
                  min={8}
                  max={28}
                  value={selectedText.fontSize || 12}
                  onChange={(e) => updateSelectedText({ fontSize: Number(e.target.value) })}
                  className="w-full mt-1"
                />
              </label>
              <label className="block text-xs">
                <span className="flex justify-between text-slate-600 font-medium">
                  <span>Rotação</span>
                  <span className="font-mono">{selectedText.rotationDeg || 0}°</span>
                </span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={selectedText.rotationDeg || 0}
                  onChange={(e) => updateSelectedText({ rotationDeg: Number(e.target.value) })}
                  className="w-full mt-1"
                />
              </label>
              <div>
                <span className="block text-xs text-slate-600 font-medium mb-1.5">Cor</span>
                <div className="flex flex-wrap gap-1.5">
                  {['#0B1B34', '#334155', '#0284C7', '#DC2626', '#059669', '#D97706'].map((col) => (
                    <button
                      key={col}
                      onClick={() => updateSelectedText({ color: col })}
                      className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                        (selectedText.color || '#334155') === col ? 'border-[#0B1B34] scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>
              <button className={`${btnSecondaryCls} w-full`} onClick={() => setSelectedTextId(null)}>
                Concluir Edição
              </button>
            </div>
          ) : selectedCable ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <div className="font-mono text-xs font-bold text-[#0284C7]">{selectedCable.code}</div>
                  <h3 className="font-display text-sm font-bold text-[#0B1B34]">Trecho de Cabeamento</h3>
                </div>
                <button
                  onClick={handleDeleteSelected}
                  className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                  title="Excluir cabo (Del)"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="font-mono text-lg font-bold text-[#0B1B34]">
                {formatNumberBR(
                  selectedCable.category === 'Fibra Óptica'
                    ? selectedCable.estimatedLengthM
                    : applySlack(selectedCable.estimatedLengthM, slackPercent),
                  1
                )}{' '}
                m
              </div>
              <p className="text-[11px] text-slate-500">
                Base: {formatNumberBR(selectedCable.estimatedLengthM, 1)} m (inclui subida/descida {formatNumberBR(project.cabling.verticalDropM, 1)} m × 2 e terminações {formatNumberBR(project.cabling.terminationAllowanceM, 1)} m × 2)
                {selectedCable.category !== 'Fibra Óptica' ? ` + folga ${formatNumberBR(slackPercent, 0)}%.` : '.'}
              </p>
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Tipo</span>
                <select
                  className={`${inputCls} mt-1`}
                  value={selectedCable.category}
                  onChange={(e) => updateSelectedCable({ category: e.target.value as CableCategory | 'Fibra Óptica' })}
                >
                  <option value="Cat5e">Cat5e</option>
                  <option value="Cat6">Cat6</option>
                  <option value="Cat6A">Cat6A</option>
                  <option value="Fibra Óptica">Fibra Óptica</option>
                </select>
              </label>
              <div>
                <span className="block text-xs text-slate-600 font-medium mb-1.5">Cor de Identificação</span>
                <div className="flex flex-wrap gap-1.5">
                  {CABLE_COLORS.map((col) => (
                    <button
                      key={col.value}
                      title={col.label}
                      onClick={() => updateSelectedCable({ color: col.value })}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        selectedCable.color === col.value ? 'border-[#0B1B34] scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: col.value }}
                    />
                  ))}
                </div>
              </div>
              <button className={`${btnSecondaryCls} w-full`} onClick={() => setSelectedCableId(null)}>
                Concluir Edição
              </button>
            </div>
          ) : (
            <>
              {/* Clean 2-tab switcher: Planta | Portas & Móveis */}
              <div className="grid grid-cols-2 rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setRightPanelTab('plan')}
                  className={`py-1.5 rounded font-semibold cursor-pointer transition-colors ${
                    rightPanelTab === 'plan'
                      ? 'bg-[#0B1B34] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1B34]'
                  }`}
                >
                  Planta
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('library')}
                  className={`py-1.5 rounded font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    rightPanelTab === 'library'
                      ? 'bg-[#0B1B34] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1B34]'
                  }`}
                >
                  <Armchair className="w-3.5 h-3.5" />
                  Portas & Móveis
                </button>
              </div>

              {rightPanelTab === 'library' ? (
                <div className="space-y-4">
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Clique em qualquer item para inserir na planta atual. Depois arraste, gire ou espelhe livremente.
                  </p>

                  {/* Portas & Janelas */}
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#0B1B34]">
                      Portas & Janelas
                    </h4>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SYMBOL_CATALOG.filter((s) => s.category === 'arquitetura').map((item) => (
                        <button
                          key={item.kind}
                          type="button"
                          onClick={() => handleAddProp(item.kind)}
                          className="flex flex-col items-center justify-center rounded-md border border-slate-200 bg-slate-50/70 hover:bg-sky-50 hover:border-[#0284C7] p-2 text-center transition-colors cursor-pointer"
                        >
                          <SymbolPreviewSvg kind={item.kind} />
                          <span className="text-[10.5px] font-semibold text-slate-700 mt-1 leading-tight">
                            {item.label}
                          </span>
                          <span className="text-[9.5px] font-mono text-slate-400">
                            {formatNumberBR(item.defaultWidthM, 1)} m
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Móveis & Objetos 2D */}
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#0B1B34]">
                      Móveis & Objetos 2D
                    </h4>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SYMBOL_CATALOG.filter((s) => s.category === 'moveis').map((item) => (
                        <button
                          key={item.kind}
                          type="button"
                          onClick={() => handleAddProp(item.kind)}
                          className="flex flex-col items-center justify-center rounded-md border border-slate-200 bg-slate-50/70 hover:bg-sky-50 hover:border-[#0284C7] p-2 text-center transition-colors cursor-pointer"
                        >
                          <SymbolPreviewSvg kind={item.kind} />
                          <span className="text-[10.5px] font-semibold text-slate-700 mt-1 leading-tight">
                            {item.label}
                          </span>
                          <span className="text-[9.5px] font-mono text-slate-400">
                            {formatNumberBR(item.defaultWidthM, 1)} × {formatNumberBR(item.defaultHeightM, 1)} m
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setWizardOpen(true)}
                      className={`${btnSecondaryCls} w-full justify-center text-xs`}
                    >
                      <Building2 className="w-3.5 h-3.5 text-[#0284C7]" />
                      Assistente por Medidas
                    </button>
                  </div>
                </div>
              ) : (
                <>
              {/* Floor Plan Dimensions Control */}
              <div className="space-y-2">
                <h3 className="font-display text-sm font-bold text-[#0B1B34]">Dimensões da Planta (m)</h3>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-[11px]">
                    <span className="text-slate-500 font-medium">Largura (m)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className={`${inputCls} font-mono mt-1`}
                      value={planWidthInput}
                      onChange={(e) => setPlanWidthInput(e.target.value)}
                    />
                  </label>
                  <label className="block text-[11px]">
                    <span className="text-slate-500 font-medium">Comprimento (m)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className={`${inputCls} font-mono mt-1`}
                      value={planHeightInput}
                      onChange={(e) => setPlanHeightInput(e.target.value)}
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded border border-slate-200 overflow-hidden text-[11px]">
                    <button
                      onClick={() => applyGridSizeM(0.5)}
                      className={`px-2 py-1 cursor-pointer ${
                        Math.abs(fp.gridSizePx * mPerPx - 0.5) < 0.15
                          ? 'bg-[#0B1B34] text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Grade 0,5 m
                    </button>
                    <button
                      onClick={() => applyGridSizeM(1)}
                      className={`px-2 py-1 border-l border-slate-200 cursor-pointer ${
                        Math.abs(fp.gridSizePx * mPerPx - 1) < 0.25
                          ? 'bg-[#0B1B34] text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      1,0 m
                    </button>
                  </div>
                  <button
                    className={`${btnSecondaryCls} px-2.5 py-1 text-xs`}
                    onClick={handleApplyPlanDimensions}
                  >
                    Aplicar
                  </button>
                </div>
              </div>

              {/* Camera Tray */}
              <div className="border-t border-slate-100 pt-4">
                <h3 className="font-display text-sm font-bold text-[#0B1B34] mb-1">Câmeras Não Posicionadas</h3>
                <p className="text-[11px] text-slate-500 mb-2">
                  Clique em um grupo e depois clique na planta para posicionar rapidamente.
                </p>
                {unpositionedGroups.length === 0 ? (
                  <p className="text-xs text-emerald-700 font-medium">Todas as câmeras do projeto estão na planta.</p>
                ) : (
                  <div className="space-y-1.5">
                    {unpositionedGroups.map(({ group, remaining }) => (
                      <button
                        key={group.id}
                        onClick={() => {
                          setPendingTrayGroupId(group.id);
                          setTool('camera');
                        }}
                        className={`w-full text-left rounded-md border px-2.5 py-2 text-xs transition-colors cursor-pointer ${
                          pendingTrayGroupId === group.id
                            ? 'border-[#0284C7] bg-sky-50 text-[#0B1B34]'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="font-semibold truncate">{group.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {remaining} restante(s) · {group.cameraType}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Cable Distances Summary (Real vs Estimated Orthogonal) */}
              <div className="border-t border-slate-100 pt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#0B1B34]">Distâncias até Switch/Rack</h3>
                  {over90Count > 0 ? (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                      {over90Count} &gt; 90 m
                    </span>
                  ) : null}
                </div>
                {onChangeSlackPercent ? (
                  <label className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>Folga / sobra de cabo (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      step={1}
                      className="w-16 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-xs text-right bg-white"
                      value={slackPercent}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(40, Number(e.target.value) || 0));
                        onChangeSlackPercent(v);
                      }}
                    />
                  </label>
                ) : null}
                {cameraLinkSummaries.length === 0 ? (
                  <p className="text-[11px] text-slate-500">Posicione câmeras na planta para calcular distâncias.</p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                    {cameraLinkSummaries.map((s) => (
                      <button
                        key={s.cam.id}
                        onClick={() => {
                          setSelectedNodeId(s.cam.id);
                          setSelectedCableId(null);
                          setSelectedWallId(null);
                          setSelectedTextId(null);
                        }}
                        className={`w-full flex items-center justify-between text-[11px] px-2 py-1 rounded border cursor-pointer ${
                          s.crit100
                            ? 'bg-red-50 border-red-200 text-red-800'
                            : s.warn90
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="font-mono font-semibold truncate">
                          {s.cam.code} → {s.targetNode ? s.targetNode.code : '—'}
                        </span>
                        <span className="font-mono shrink-0 ml-2">
                          {s.source === 'none'
                            ? 'sem SW'
                            : `${formatNumberBR(s.withSlackM, 1)} m${s.source === 'estimated' ? ' (est.)' : ''}`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Cable draw preset */}
              <div className="border-t border-slate-100 pt-4">
                <h3 className="font-display text-sm font-bold text-[#0B1B34] mb-2">Padrão ao Traçar Cabo</h3>
                <select
                  className={`${inputCls} mb-2`}
                  value={cableCategory}
                  onChange={(e) => setCableCategory(e.target.value as CableCategory | 'Fibra Óptica')}
                >
                  <option value="Cat5e">Cat5e</option>
                  <option value="Cat6">Cat6</option>
                  <option value="Cat6A">Cat6A</option>
                  <option value="Fibra Óptica">Fibra Óptica</option>
                </select>
                <div className="flex flex-wrap gap-1.5">
                  {CABLE_COLORS.map((col) => (
                    <button
                      key={col.value}
                      title={col.label}
                      onClick={() => setCableColor(col.value)}
                      className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                        cableColor === col.value ? 'border-[#0B1B34] scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: col.value }}
                    />
                  ))}
                </div>
              </div>

              {/* Appearance: Icon size, FOV mode, Legend controls */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#0B1B34]">Aparência dos Marcadores</h3>

                {/* Icon Scale */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">Tamanho dos ícones</span>
                    <span className="font-mono font-semibold text-[#0B1B34]">
                      {Math.round((fp.iconScale ?? DEFAULT_ICON_SCALE) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    step={5}
                    value={Math.round((fp.iconScale ?? DEFAULT_ICON_SCALE) * 100)}
                    onChange={(e) => emitFloorPlan({ ...fp, iconScale: Number(e.target.value) / 100 })}
                    className="w-full"
                  />
                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    {(
                      [
                        ['P (60%)', 0.6],
                        ['M (100%)', 1.0],
                        ['G (135%)', 1.35],
                      ] as [string, number][]
                    ).map(([lbl, val]) => {
                      const active = Math.abs((fp.iconScale ?? DEFAULT_ICON_SCALE) - val) < 0.06;
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => emitFloorPlan({ ...fp, iconScale: val })}
                          className={`py-1 rounded border font-semibold cursor-pointer ${
                            active
                              ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* FOV Mode 3-way */}
                <div className="space-y-1.5">
                  <span className="block text-xs text-slate-600 font-medium">Cones de Visão</span>
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    {(
                      [
                        ['hidden', 'Oculto'],
                        ['selected', 'Só selecionada'],
                        ['all', 'Todas'],
                      ] as [FloorFovMode, string][]
                    ).map(([mode, lbl]) => {
                      const active = (fp.fovMode ?? 'selected') === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() =>
                            emitFloorPlan({
                              ...fp,
                              fovMode: mode,
                              layers: { ...fp.layers, fov: mode !== 'hidden' },
                            })
                          }
                          className={`py-1.5 px-1 rounded border font-semibold cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#0284C7] text-white border-[#0284C7]'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Legend Visibility & Corner */}
                <div className="space-y-1.5">
                  <label className="flex items-center justify-between text-xs text-slate-600 cursor-pointer">
                    <span className="font-medium">Legenda na planta</span>
                    <input
                      type="checkbox"
                      checked={fp.legendVisible ?? true}
                      onChange={(e) => emitFloorPlan({ ...fp, legendVisible: e.target.checked })}
                      className="rounded border-slate-300 text-[#0284C7]"
                    />
                  </label>
                  {(fp.legendVisible ?? true) ? (
                    <div className="grid grid-cols-2 gap-1 text-[10px]">
                      {(
                        [
                          ['bottom-left', 'Inf. Esquerda'],
                          ['bottom-right', 'Inf. Direita'],
                          ['top-left', 'Sup. Esquerda'],
                          ['top-right', 'Sup. Direita'],
                        ] as [FloorLegendPosition, string][]
                      ).map(([pos, lbl]) => {
                        const active = (fp.legendPosition ?? 'bottom-left') === pos;
                        return (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => emitFloorPlan({ ...fp, legendPosition: pos })}
                            className={`py-1 rounded border font-medium cursor-pointer ${
                              active
                                ? 'bg-slate-800 text-white border-slate-800'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Layers */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#0B1B34] flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#0284C7]" />
                  Camadas Independentes
                </h3>

                {isHumanized ? (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">Espessura da parede</span>
                    <div className="inline-flex rounded border border-slate-200 overflow-hidden text-[10.5px]">
                      {(
                        [
                          ['Fina', 4],
                          ['Média', 6],
                          ['Grossa', 9],
                        ] as [string, number][]
                      ).map(([lbl, px]) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => emitFloorPlan({ ...fp, wallThicknessPx: px })}
                          className={`px-2 py-1 font-semibold border-l first:border-l-0 border-slate-200 cursor-pointer ${
                            wallThick === px ? 'bg-[#0B1B34] text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {(
                    [
                      ['background', 'Planta Fundo'],
                      ['walls', 'Paredes'],
                      ['props', 'Portas & Móveis'],
                      ['dimensions', 'Cotas (m)'],
                      ['cameras', 'Câmeras'],
                      ['cables', 'Cabeamento'],
                      ['infra', 'Infra / Pontos'],
                      ['grid', bgDataUrl ? 'Grade (suave)' : 'Grade'],
                      ['labels', 'Rótulos'],
                    ] as [keyof FloorPlanLayers, string][]
                  ).map(([k, label]) => (
                    <label key={k} className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={k === 'props' || k === 'dimensions' ? (fp.layers[k] ?? true) : fp.layers[k]}
                        onChange={() => toggleLayer(k)}
                        className="rounded border-slate-300 text-[#0284C7]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
                {bgDataUrl ? (
                  <button
                    onClick={handleRemoveBg}
                    className="mt-3 text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Remover imagem de fundo ({fp.backgroundFileName || 'planta'})
                  </button>
                ) : null}
              </div>

              {/* Summary metrics */}
              <div className="border-t border-slate-100 pt-4 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Câmeras na planta</span>
                  <span className="font-mono font-semibold text-[#0B1B34]">{formatIntBR(camNodes.length)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Switches / Racks / NVRs</span>
                  <span className="font-mono font-semibold text-[#0B1B34]">
                    {formatIntBR(infraTargets.length)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cabos traçados</span>
                  <span className="font-mono font-semibold text-[#0B1B34]">
                    {formatIntBR(fp.cables.length)} ({formatNumberBR(totalPlanCablesM, 1)} m)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Escala</span>
                  <span className="font-mono font-semibold text-[#0B1B34]">
                    {fp.scaleMetersPerPx ? `${formatNumberBR(1 / fp.scaleMetersPerPx, 1)} px/m` : 'Padrão'}
                  </span>
                </div>
              </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* In-app modal: Nova Planta em Branco */}
      {blankModalOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B1B34]">Nova Planta em Branco</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Defina as dimensões reais em metros para desenhar do zero sem imagem de fundo.
                </p>
              </div>
              <button
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                onClick={() => setBlankModalOpen(false)}
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {hasExistingContent ? (
              <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                <span>
                  A planta atual deste projeto já possui elementos desenhados ou imagem de fundo. Ao continuar, ela será substituída por uma nova grade em branco apenas neste projeto.
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Largura (metros)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className={`${inputCls} font-mono mt-1`}
                  value={blankWidthM}
                  onChange={(e) => setBlankWidthM(e.target.value)}
                  placeholder="20"
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Comprimento (metros)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className={`${inputCls} font-mono mt-1`}
                  value={blankHeightM}
                  onChange={(e) => setBlankHeightM(e.target.value)}
                  placeholder="12"
                />
              </label>
            </div>

            <div className="text-xs">
              <span className="block text-slate-600 font-medium mb-1.5">Grade de precisão</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setBlankGridM('0.5')}
                  className={`rounded-md border px-3 py-2 text-xs font-medium cursor-pointer ${
                    blankGridM === '0.5'
                      ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  0,5 m (detalhado)
                </button>
                <button
                  onClick={() => setBlankGridM('1')}
                  className={`rounded-md border px-3 py-2 text-xs font-medium cursor-pointer ${
                    blankGridM === '1'
                      ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  1,0 m (padrão)
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button className={btnSecondaryCls} onClick={() => setBlankModalOpen(false)}>
                Cancelar
              </button>
              <button className={btnPrimaryCls} onClick={handleCreateBlankPlan}>
                {hasExistingContent ? 'Substituir e Criar' : 'Criar Planta'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* In-app modal: Limpar Planta Atual */}
      {clearModalOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B1B34]">
                  Limpar Planta “{activeSheet.name}”
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Escolha o que deseja remover nesta aba. As demais plantas do projeto não serão afetadas.
                </p>
              </div>
              <button
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                onClick={() => setClearModalOpen(false)}
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleClearCurrentPlan(false)}
                className={`${btnSecondaryCls} w-full justify-between py-2.5 px-3 text-xs`}
              >
                <span className="font-semibold text-[#0B1B34]">Limpar desenhos (manter fundo)</span>
                <span className="text-slate-500">Ctrl+Z desfaz</span>
              </button>
              <button
                type="button"
                onClick={() => void handleClearCurrentPlan(true)}
                className="w-full inline-flex items-center justify-between rounded-md border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 px-3 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <span>Limpar tudo (desenhos + fundo)</span>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex justify-end pt-1">
              <button className={btnSecondaryCls} onClick={() => setClearModalOpen(false)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* In-app modal: Confirmar Exclusão de Aba de Planta */}
      {deleteSheetConfirmId ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B1B34]">Excluir Planta?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  A aba <strong>“{sheets.find((s) => s.id === deleteSheetConfirmId)?.name || 'Planta'}”</strong> e sua imagem de fundo serão removidas deste projeto.
                </p>
              </div>
              <button
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                onClick={() => setDeleteSheetConfirmId(null)}
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button className={btnSecondaryCls} onClick={() => setDeleteSheetConfirmId(null)}>
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteSheet()}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir Planta
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* In-app modal: Gerador de Planta Humanizada por Medidas */}
      <FloorPlanWizardModal
        open={wizardOpen}
        activeSheetName={activeSheet.name}
        hasExistingContent={hasExistingContent}
        onClose={() => setWizardOpen(false)}
        onGenerate={(result) => void handleGenerateWizardPlan(result)}
      />
    </div>
  );
}
