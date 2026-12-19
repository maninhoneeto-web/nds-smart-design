import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cable,
  Camera,
  FileDown,
  Grid,
  Hand,
  Layers,
  Minus,
  MousePointer2,
  Network,
  Plus,
  RefreshCw,
  Ruler,
  Server,
  Square,
  Trash2,
  Type,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CABLE_COLORS, makeId } from '../../engine/defaults';
import {
  CABLE_CHANNEL_LIMIT_M,
  CABLE_PERMANENT_LIMIT_M,
} from '../../engine/calculations';
import {
  deleteFloorPlanBackground,
  loadFloorPlanBackground,
  saveFloorPlanBackground,
} from '../../lib/floorPlanBgStore';
import { formatIntBR, formatNumberBR } from '../../lib/formatters';
import { exportFloorPlanPdf } from '../../lib/pdfExport';
import type {
  CableCategory,
  FloorCable,
  FloorNode,
  FloorPlanLayers,
  FloorPlanState,
  FloorWall,
  ProjectRecord,
} from '../../types/project';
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
  | 'cable'
  | 'measure'
  | 'text';

interface Pt {
  x: number;
  y: number;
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
  const radiusPx = Math.max(30, Math.min(480, (node.fovRangeM || 14) * pxPerM));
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

export function SmartPlanModule({
  project,
  onChangeFloorPlan,
  onSyncProjectFromPlan,
}: {
  project: ProjectRecord;
  onChangeFloorPlan: (next: FloorPlanState) => void;
  onSyncProjectFromPlan: () => void;
}) {
  const fp = project.floorPlan;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tool, setTool] = useState<ToolId>('select');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedCableId, setSelectedCableId] = useState<string | null>(null);
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pt>({ x: 0, y: 0 });
  const [bgDataUrl, setBgDataUrl] = useState<string | null>(null);
  const [importingBg, setImportingBg] = useState(false);

  const [cableColor, setCableColor] = useState(CABLE_COLORS[0].value);
  const [cableCategory, setCableCategory] = useState<CableCategory | 'Fibra Óptica'>(project.cabling.category);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Interactive draft states
  const [draftStart, setDraftStart] = useState<Pt | null>(null);
  const [cursorPt, setCursorPt] = useState<Pt | null>(null);
  const [draftCablePts, setDraftCablePts] = useState<Pt[]>([]);
  const [draftCableFromId, setDraftCableFromId] = useState<string | null>(null);
  const [scalePoints, setScalePoints] = useState<Pt[]>([]);
  const [scaleMetersInput, setScaleMetersInput] = useState('5');
  const [measurePts, setMeasurePts] = useState<Pt[]>([]);
  const [roomLabelInput, setRoomLabelInput] = useState('Sala');
  const [textDraft, setTextDraft] = useState('');

  // Dragging refs
  const dragNodeRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const rotateNodeRef = useRef<{ id: string } | null>(null);
  const panStartRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  // Pending camera from tray to place on click
  const [pendingTrayGroupId, setPendingTrayGroupId] = useState<string | null>(null);

  // Load persisted background image for current project from IndexedDB
  useEffect(() => {
    let active = true;
    loadFloorPlanBackground(project.id).then((url) => {
      if (active) setBgDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [project.id]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Escape') {
        setTool('select');
        setDraftStart(null);
        setDraftCablePts([]);
        setDraftCableFromId(null);
        setScalePoints([]);
        setMeasurePts([]);
        setPendingTrayGroupId(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeId) {
          onChangeFloorPlan({
            ...fp,
            nodes: fp.nodes.filter((n) => n.id !== selectedNodeId),
            cables: fp.cables.filter((c) => c.fromNodeId !== selectedNodeId && c.toNodeId !== selectedNodeId),
          });
          setSelectedNodeId(null);
        } else if (selectedCableId) {
          onChangeFloorPlan({ ...fp, cables: fp.cables.filter((c) => c.id !== selectedCableId) });
          setSelectedCableId(null);
        } else if (selectedWallId) {
          onChangeFloorPlan({ ...fp, walls: fp.walls.filter((w) => w.id !== selectedWallId) });
          setSelectedWallId(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fp, onChangeFloorPlan, selectedCableId, selectedNodeId, selectedWallId]);

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((prev) => (prev === msg ? null : prev)), 3500);
  };

  const wallSegs = useMemo(() => getWallSegments(fp.walls), [fp.walls]);

  const snap = (pt: Pt): Pt => {
    if (!fp.snapToGrid) return { x: Math.round(pt.x), y: Math.round(pt.y) };
    const g = fp.gridSizePx || 25;
    return { x: Math.round(pt.x / g) * g, y: Math.round(pt.y / g) * g };
  };

  const clientToSvg = (clientX: number, clientY: number): Pt => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = fp.width / rect.width;
    const scaleY = fp.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  // Unpositioned camera tray calculation
  const placedCamCountByGroup = useMemo(() => {
    const map: Record<string, number> = {};
    fp.nodes
      .filter((n) => n.type === 'camera' && n.cameraGroupId)
      .forEach((n) => {
        const gid = n.cameraGroupId!;
        map[gid] = (map[gid] || 0) + 1;
      });
    return map;
  }, [fp.nodes]);

  const unpositionedGroups = project.cameraGroups
    .map((g) => ({
      group: g,
      remaining: Math.max(0, g.quantity - (placedCamCountByGroup[g.id] || 0)),
    }))
    .filter((x) => x.remaining > 0);

  const selectedNode = fp.nodes.find((n) => n.id === selectedNodeId) || null;
  const selectedCable = fp.cables.find((c) => c.id === selectedCableId) || null;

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
      await saveFloorPlanBackground(project.id, dataUrl);
      setBgDataUrl(dataUrl);
      onChangeFloorPlan({ ...fp, backgroundFileName: file.name, layers: { ...fp.layers, background: true } });
      showToast(`Planta "${file.name}" importada. Agora calibre a escala em 2 cliques.`);
      setTool('scale');
      setScalePoints([]);
    } catch (err) {
      showToast(`Erro ao importar arquivo: ${err instanceof Error ? err.message : 'formato inválido'}`);
    } finally {
      setImportingBg(false);
    }
  };

  const handleRemoveBg = async () => {
    await deleteFloorPlanBackground(project.id);
    setBgDataUrl(null);
    onChangeFloorPlan({ ...fp, backgroundFileName: undefined });
  };

  const applyScaleCalibration = () => {
    if (scalePoints.length !== 2) return;
    const distPx = Math.hypot(scalePoints[1].x - scalePoints[0].x, scalePoints[1].y - scalePoints[0].y);
    const meters = Number(scaleMetersInput.replace(',', '.'));
    if (distPx < 5 || Number.isNaN(meters) || meters <= 0) {
      showToast('Informe uma distância real válida em metros.');
      return;
    }
    const newScale = meters / distPx;
    // Recalculate all existing cable lengths using the new calibrated scale
    const updatedCables = fp.cables.map((c) => ({
      ...c,
      estimatedLengthM: calcCableMeters(
        c.lengthPx,
        newScale,
        project.cabling.verticalDropM,
        project.cabling.terminationAllowanceM
      ),
    }));
    onChangeFloorPlan({ ...fp, scaleMetersPerPx: newScale, cables: updatedCables });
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
      type === 'camera' ? 'CAM' : type === 'switch' ? 'SW' : type === 'rack' ? 'RACK' : type === 'nvr' ? 'NVR' : 'PT';
    const code = nextCode(fp.nodes, prefix);
    const defaultSw = project.switches[0];
    const node: FloorNode = {
      id: makeId('node'),
      code,
      type,
      x: pt.x,
      y: pt.y,
      rotationDeg: 45,
      fovAngleDeg: grp?.fovAngleDeg || 85,
      fovRangeM: grp?.fovRangeM || 14,
      cameraGroupId: grp?.id,
      cameraType: grp?.cameraType || 'Bullet',
      switchId: type === 'camera' ? defaultSw?.id : undefined,
      powerWatts: type === 'camera' ? grp?.powerWatts || 12 : undefined,
      bitrateMbps: type === 'camera' ? grp?.bitrateMbps || 4 : undefined,
      label:
        type === 'camera'
          ? grp?.name || code
          : type === 'switch'
          ? `Switch ${code}`
          : type === 'rack'
          ? `Rack ${code}`
          : type === 'nvr'
          ? `NVR ${code}`
          : `Ponto ${code}`,
    };
    onChangeFloorPlan({ ...fp, nodes: [...fp.nodes, node] });
    setSelectedNodeId(node.id);
    setSelectedCableId(null);
    setSelectedWallId(null);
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
        ? Number((lenPx * (fp.scaleMetersPerPx || 0.04) + project.cabling.verticalDropM).toFixed(1))
        : calcCableMeters(lenPx, fp.scaleMetersPerPx, project.cabling.verticalDropM, project.cabling.terminationAllowanceM);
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
    onChangeFloorPlan({ ...fp, cables: [...fp.cables, cable] });
    setDraftCablePts([]);
    setDraftCableFromId(null);
    setSelectedCableId(cable.id);
    setSelectedNodeId(null);
    if (cableCategory !== 'Fibra Óptica' && estM > CABLE_CHANNEL_LIMIT_M) {
      showToast(`${cable.code} criado (${estM} m) — ALERTA: excede 100 m!`);
    } else if (cableCategory !== 'Fibra Óptica' && estM > CABLE_PERMANENT_LIMIT_M) {
      showToast(`${cable.code} criado (${estM} m) — Atenção: excede enlace permanente de 90 m.`);
    } else {
      showToast(`${cable.code} criado (${estM} m).`);
    }
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || tool === 'pan') {
      panStartRef.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
      return;
    }
    const raw = clientToSvg(e.clientX, e.clientY);
    const pt = snap(raw);

    if (tool === 'select') {
      setSelectedNodeId(null);
      setSelectedCableId(null);
      setSelectedWallId(null);
      return;
    }
    if (tool === 'scale') {
      if (scalePoints.length >= 2) {
        setScalePoints([raw]);
      } else {
        setScalePoints([...scalePoints, raw]);
      }
      return;
    }
    if (tool === 'measure') {
      if (measurePts.length >= 2) setMeasurePts([raw]);
      else setMeasurePts([...measurePts, raw]);
      return;
    }
    if (tool === 'wall' || tool === 'room') {
      if (!draftStart) {
        setDraftStart(pt);
      } else {
        const wall: FloorWall = {
          id: makeId('w'),
          x1: draftStart.x,
          y1: draftStart.y,
          x2: pt.x,
          y2: pt.y,
          kind: tool,
          label: tool === 'room' ? roomLabelInput || 'Ambiente' : undefined,
        };
        onChangeFloorPlan({ ...fp, walls: [...fp.walls, wall] });
        setDraftStart(null);
      }
      return;
    }
    if (tool === 'camera' || tool === 'switch' || tool === 'rack' || tool === 'nvr' || tool === 'point') {
      placeNodeAt(tool, raw, pendingTrayGroupId || undefined);
      return;
    }
    if (tool === 'cable' && draftCableFromId) {
      setDraftCablePts([...draftCablePts, pt]);
      return;
    }
    if (tool === 'text') {
      const txt = textDraft.trim() || 'Nota Técnica';
      onChangeFloorPlan({
        ...fp,
        texts: [...fp.texts, { id: makeId('txt'), x: pt.x, y: pt.y, text: txt }],
      });
      setTextDraft('');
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
    const pt = snap(raw);
    setCursorPt(pt);

    if (dragNodeRef.current) {
      const { id, offsetX, offsetY } = dragNodeRef.current;
      const target = snap({ x: raw.x - offsetX, y: raw.y - offsetY });
      const updatedNodes = fp.nodes.map((n) => (n.id === id ? { ...n, x: target.x, y: target.y } : n));
      // Keep connected cable endpoints synced smoothly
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
              ? Number((lenPx * (fp.scaleMetersPerPx || 0.04) + project.cabling.verticalDropM).toFixed(1))
              : calcCableMeters(lenPx, fp.scaleMetersPerPx, project.cabling.verticalDropM, project.cabling.terminationAllowanceM),
        };
      });
      onChangeFloorPlan({ ...fp, nodes: updatedNodes, cables: updatedCables });
    } else if (rotateNodeRef.current) {
      const { id } = rotateNodeRef.current;
      const node = fp.nodes.find((n) => n.id === id);
      if (node) {
        const deg = Math.round(((Math.atan2(raw.y - node.y, raw.x - node.x) * 180) / Math.PI + 360) % 360);
        onChangeFloorPlan({
          ...fp,
          nodes: fp.nodes.map((n) => (n.id === id ? { ...n, rotationDeg: deg } : n)),
        });
      }
    }
  };

  const handleSvgPointerUp = () => {
    dragNodeRef.current = null;
    rotateNodeRef.current = null;
    panStartRef.current = null;
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: FloorNode) => {
    e.stopPropagation();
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
      setSelectedNodeId(node.id);
      setSelectedCableId(null);
      setSelectedWallId(null);
      const raw = clientToSvg(e.clientX, e.clientY);
      dragNodeRef.current = { id: node.id, offsetX: raw.x - node.x, offsetY: raw.y - node.y };
    }
  };

  const updateSelectedNode = (patch: Partial<FloorNode>) => {
    if (!selectedNodeId) return;
    onChangeFloorPlan({
      ...fp,
      nodes: fp.nodes.map((n) => (n.id === selectedNodeId ? { ...n, ...patch } : n)),
    });
  };

  const updateSelectedCable = (patch: Partial<FloorCable>) => {
    if (!selectedCableId) return;
    onChangeFloorPlan({
      ...fp,
      cables: fp.cables.map((c) => (c.id === selectedCableId ? { ...c, ...patch } : c)),
    });
  };

  const toggleLayer = (key: keyof FloorPlanLayers) => {
    onChangeFloorPlan({ ...fp, layers: { ...fp.layers, [key]: !fp.layers[key] } });
  };

  const totalPlanCablesM = fp.cables.reduce((acc, c) => acc + c.estimatedLengthM, 0);
  const camNodes = fp.nodes.filter((n) => n.type === 'camera');
  const swNodes = fp.nodes.filter((n) => n.type === 'switch');

  const measureDistM =
    measurePts.length === 2
      ? Math.hypot(measurePts[1].x - measurePts[0].x, measurePts[1].y - measurePts[0].y) * (fp.scaleMetersPerPx || 0.04)
      : null;

  const tools: { id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'select', label: 'Selecionar / Mover', icon: MousePointer2 },
    { id: 'pan', label: 'Mover Tela', icon: Hand },
    { id: 'scale', label: 'Calibrar Escala', icon: Ruler },
    { id: 'wall', label: 'Parede', icon: Minus },
    { id: 'room', label: 'Ambiente', icon: Square },
    { id: 'camera', label: 'Câmera IP', icon: Camera },
    { id: 'switch', label: 'Switch PoE', icon: Network },
    { id: 'rack', label: 'Rack', icon: Server },
    { id: 'nvr', label: 'NVR', icon: Server },
    { id: 'point', label: 'Ponto Rede', icon: Plus },
    { id: 'cable', label: 'Traçar Cabo', icon: Cable },
    { id: 'measure', label: 'Medir Dist.', icon: Ruler },
    { id: 'text', label: 'Texto', icon: Type },
  ];

  const handleExport = async (format: 'a4' | 'a3') => {
    const ok = await exportFloorPlanPdf(svgRef.current, project, format);
    if (ok) showToast(`Planta exportada em PDF ${format.toUpperCase()}.`);
    else showToast('Não foi possível gerar o PDF da planta.');
  };

  return (
    <div className="space-y-4">
      {/* Top 4-step workflow bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
          <span className="font-display text-sm font-bold text-[#0B1B34]">NDS Smart Plan</span>
          <span className="text-slate-300 hidden sm:inline">|</span>
          <span className="text-slate-600 whitespace-nowrap"><strong className="text-[#0284C7]">1.</strong> Escala</span>
          <span className="text-slate-300">→</span>
          <span className="text-slate-600 whitespace-nowrap"><strong className="text-[#0284C7]">2.</strong> Posicionar</span>
          <span className="text-slate-300">→</span>
          <span className="text-slate-600 whitespace-nowrap"><strong className="text-[#0284C7]">3.</strong> Cabear</span>
          <span className="text-slate-300">→</span>
          <span className="text-slate-600 whitespace-nowrap"><strong className="text-[#0284C7]">4.</strong> PDF A4/A3</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
            {importingBg ? 'Importando…' : 'Importar Planta'}
          </button>
          <button
            className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`}
            onClick={() => { onSyncProjectFromPlan(); showToast('Cálculos do projeto atualizados com os dados da planta!'); }}
            title="Sincronizar câmeras, switches e distâncias com os cálculos do projeto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sincronizar
          </button>
          <button className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`} onClick={() => handleExport('a4')}>
            <FileDown className="w-3.5 h-3.5" />
            PDF A4
          </button>
          <button className={`${btnPrimaryCls} px-2.5 py-1.5 text-xs`} onClick={() => handleExport('a3')}>
            <FileDown className="w-3.5 h-3.5" />
            PDF A3
          </button>
        </div>
      </div>

      {statusNotice ? (
        <div className="bg-[#0B1B34] text-white text-xs px-4 py-2 rounded-md flex items-center justify-between">
          <span>{statusNotice}</span>
          <button className="text-sky-300 hover:text-white cursor-pointer" onClick={() => setStatusNotice(null)}>Fechar</button>
        </div>
      ) : null}

      {/* Main 3-column interactive workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-[72px_1fr_300px] gap-4 items-stretch">
        {/* Left compact toolbar */}
        <div className="bg-white border border-slate-200 rounded-lg p-1.5 flex xl:flex-col gap-1 overflow-x-auto">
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
        <div className="bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden min-h-[540px]">
          {/* Sub-bar with active tool contextual prompt + zoom controls */}
          <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-slate-600 flex items-center gap-2 min-w-0">
              {tool === 'scale' && (
                <span>
                  Clique em <strong>2 pontos</strong> com distância conhecida na planta ({scalePoints.length}/2).
                  {scalePoints.length === 2 ? (
                    <span className="inline-flex items-center gap-1.5 ml-2">
                      <input
                        type="number"
                        step={0.1}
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
                <span className="flex items-center gap-2">
                  Clique nos 2 cantos opostos do ambiente. Nome:
                  <input
                    className="w-28 rounded border border-slate-300 px-2 py-0.5 text-xs bg-white"
                    value={roomLabelInput}
                    onChange={(e) => setRoomLabelInput(e.target.value)}
                  />
                </span>
              )}
              {tool === 'wall' && <span>Clique no início e no fim da parede (paredes bloqueiam o cone de visão).</span>}
              {tool === 'cable' && (
                <span>
                  {!draftCableFromId
                    ? 'Clique no equipamento de origem (ex.: câmera) para iniciar o cabo.'
                    : 'Clique no trajeto pela planta e clique no equipamento de destino (ex.: switch) para finalizar.'}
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
                  e clique na planta.
                </span>
              )}
              {tool === 'select' && (
                <span>Arraste equipamentos para mover · Puxe o ponto azul do cone para girar a câmera · Delete apaga o selecionado.</span>
              )}
              {(tool === 'camera' || tool === 'switch' || tool === 'rack' || tool === 'nvr' || tool === 'point') && (
                <span>
                  Clique na planta para inserir <strong>{tool.toUpperCase()}</strong>
                  {pendingTrayGroupId ? ' (vinculado ao grupo pendente).' : '.'}
                </span>
              )}
              {tool === 'pan' && <span>Arraste para navegar pela planta.</span>}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => onChangeFloorPlan({ ...fp, snapToGrid: !fp.snapToGrid })}
                className={`px-2 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                  fp.snapToGrid ? 'bg-[#0B1B34] text-white border-[#0B1B34]' : 'bg-white text-slate-600 border-slate-300'
                }`}
                title="Alinhar à grade"
              >
                <Grid className="w-3 h-3" />
                Snap
              </button>
              <button
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                title="Diminuir zoom"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums text-[11px] w-11 text-center">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                title="Aumentar zoom"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>

          {/* SVG Viewport */}
          <div
            className="flex-1 overflow-hidden bg-slate-100 relative"
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                setZoom((z) => Math.min(2.5, Math.max(0.5, Number((z + (e.deltaY < 0 ? 0.1 : -0.1)).toFixed(2)))));
              }
            }}
          >
            <div
              className="w-full h-full flex items-center justify-center p-2"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 ${fp.width} ${fp.height}`}
                className={`w-full h-auto bg-white shadow-sm border border-slate-300 select-none ${
                  tool === 'pan' ? 'cursor-grab' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
                }`}
                onPointerDown={handleSvgPointerDown}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                onPointerLeave={handleSvgPointerUp}
              >
                <defs>
                  <pattern id="sp-grid" width={fp.gridSizePx} height={fp.gridSizePx} patternUnits="userSpaceOnUse">
                    <path d={`M ${fp.gridSizePx} 0 L 0 0 0 ${fp.gridSizePx}`} fill="none" stroke="#E2E8F0" strokeWidth="0.8" />
                  </pattern>
                </defs>

                {/* Background Layer */}
                {fp.layers.background && bgDataUrl ? (
                  <image href={bgDataUrl} x="0" y="0" width={fp.width} height={fp.height} preserveAspectRatio="xMidYMid meet" opacity="0.88" />
                ) : null}

                {/* Grid Layer */}
                {fp.layers.grid ? <rect x="0" y="0" width={fp.width} height={fp.height} fill="url(#sp-grid)" /> : null}

                {/* Walls & Rooms Layer */}
                {fp.layers.walls
                  ? fp.walls.map((w) => {
                      const isSel = selectedWallId === w.id;
                      if (w.kind === 'room') {
                        const x = Math.min(w.x1, w.x2);
                        const y = Math.min(w.y1, w.y2);
                        const rw = Math.abs(w.x2 - w.x1);
                        const rh = Math.abs(w.y2 - w.y1);
                        return (
                          <g
                            key={w.id}
                            onPointerDown={(e) => {
                              if (tool === 'select') {
                                e.stopPropagation();
                                setSelectedWallId(w.id);
                                setSelectedNodeId(null);
                                setSelectedCableId(null);
                              }
                            }}
                          >
                            <rect
                              x={x}
                              y={y}
                              width={rw}
                              height={rh}
                              fill={bgDataUrl ? 'rgba(241,245,249,0.18)' : '#F8FAFC'}
                              stroke={isSel ? '#0284C7' : '#334155'}
                              strokeWidth={isSel ? 4 : 3}
                            />
                          </g>
                        );
                      }
                      return (
                        <line
                          key={w.id}
                          x1={w.x1}
                          y1={w.y1}
                          x2={w.x2}
                          y2={w.y2}
                          stroke={isSel ? '#0284C7' : '#1E293B'}
                          strokeWidth={isSel ? 6 : 4.5}
                          strokeLinecap="round"
                          onPointerDown={(e) => {
                            if (tool === 'select') {
                              e.stopPropagation();
                              setSelectedWallId(w.id);
                              setSelectedNodeId(null);
                              setSelectedCableId(null);
                            }
                          }}
                        />
                      );
                    })
                  : null}

                {/* Draft wall/room preview */}
                {draftStart && cursorPt && (tool === 'wall' || tool === 'room') ? (
                  tool === 'wall' ? (
                    <line
                      x1={draftStart.x}
                      y1={draftStart.y}
                      x2={cursorPt.x}
                      y2={cursorPt.y}
                      stroke="#0284C7"
                      strokeWidth="3"
                      strokeDasharray="6 4"
                    />
                  ) : (
                    <rect
                      x={Math.min(draftStart.x, cursorPt.x)}
                      y={Math.min(draftStart.y, cursorPt.y)}
                      width={Math.abs(cursorPt.x - draftStart.x)}
                      height={Math.abs(cursorPt.y - draftStart.y)}
                      fill="rgba(2,132,199,0.08)"
                      stroke="#0284C7"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                    />
                  )
                ) : null}

                {/* FOV Cones Layer (raycast against drawn vector walls!) */}
                {fp.layers.fov && fp.layers.cameras
                  ? fp.nodes
                      .filter((n) => n.type === 'camera')
                      .map((n) => {
                        const { path, handleX, handleY } = buildFovPath(n, fp.scaleMetersPerPx, wallSegs);
                        const isSel = selectedNodeId === n.id;
                        return (
                          <g key={`fov-${n.id}`}>
                            <path
                              d={path}
                              fill={isSel ? 'rgba(2,132,199,0.28)' : 'rgba(14,165,233,0.16)'}
                              stroke={isSel ? '#0284C7' : 'rgba(2,132,199,0.45)'}
                              strokeWidth={isSel ? 1.6 : 1}
                              pointerEvents="none"
                            />
                            {isSel ? (
                              <circle
                                cx={handleX}
                                cy={handleY}
                                r="7"
                                fill="#0284C7"
                                stroke="#FFFFFF"
                                strokeWidth="2"
                                className="cursor-grab"
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  rotateNodeRef.current = { id: n.id };
                                }}
                              />
                            ) : null}
                          </g>
                        );
                      })
                  : null}

                {/* Cables Layer */}
                {fp.layers.cables
                  ? fp.cables.map((c) => {
                      const isSel = selectedCableId === c.id;
                      const d = c.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                      const mid = c.points[Math.floor(c.points.length / 2)] || c.points[0];
                      const warn = c.category !== 'Fibra Óptica' && c.estimatedLengthM > CABLE_PERMANENT_LIMIT_M;
                      const crit = c.category !== 'Fibra Óptica' && c.estimatedLengthM > CABLE_CHANNEL_LIMIT_M;
                      const stroke = isSel ? '#0B1B34' : crit ? '#DC2626' : c.color;
                      return (
                        <g
                          key={c.id}
                          onPointerDown={(e) => {
                            if (tool === 'select') {
                              e.stopPropagation();
                              setSelectedCableId(c.id);
                              setSelectedNodeId(null);
                              setSelectedWallId(null);
                            }
                          }}
                          className="cursor-pointer"
                        >
                          <path d={d} fill="none" stroke="transparent" strokeWidth="10" />
                          <path
                            d={d}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isSel ? 3.8 : c.category === 'Fibra Óptica' ? 3 : 2.3}
                            strokeDasharray={c.category === 'Fibra Óptica' ? '8 4' : undefined}
                          />
                          {fp.layers.labels && mid ? (
                            <g transform={`translate(${mid.x}, ${mid.y - 8})`}>
                              <rect
                                x="-34"
                                y="-10"
                                width="68"
                                height="15"
                                rx="3"
                                fill={crit ? '#FEF2F2' : warn ? '#FFFBEB' : '#FFFFFF'}
                                stroke={crit ? '#DC2626' : warn ? '#D97706' : stroke}
                                strokeWidth="0.9"
                              />
                              <text
                                x="0"
                                y="1"
                                textAnchor="middle"
                                fontSize="8"
                                fontWeight="600"
                                fill={crit ? '#DC2626' : warn ? '#92400E' : '#0B1B34'}
                                fontFamily="IBM Plex Mono, monospace"
                              >
                                {c.code} · {formatNumberBR(c.estimatedLengthM, 1)} m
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

                {/* Nodes Layer: Infrastructure & Cameras */}
                {fp.nodes.map((n) => {
                  const isCam = n.type === 'camera';
                  if (isCam && !fp.layers.cameras) return null;
                  if (!isCam && !fp.layers.infra) return null;
                  const isSel = selectedNodeId === n.id;

                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x}, ${n.y})`}
                      onPointerDown={(e) => handleNodePointerDown(e, n)}
                      className="cursor-pointer"
                    >
                      {isCam ? (
                        <g>
                          <circle
                            r="12"
                            fill={isSel ? '#0284C7' : '#0B1B34'}
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                          <g transform={`rotate(${n.rotationDeg})`}>
                            <polygon points="10,-5 19,0 10,5" fill={isSel ? '#0284C7' : '#0B1B34'} />
                          </g>
                          <circle r="3.2" fill="#38BDF8" />
                        </g>
                      ) : n.type === 'switch' ? (
                        <g>
                          <rect x="-15" y="-11" width="30" height="22" rx="4" fill={isSel ? '#0284C7' : '#13294B'} stroke="#FFFFFF" strokeWidth="2" />
                          <text y="3.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">SW</text>
                        </g>
                      ) : n.type === 'rack' ? (
                        <g>
                          <rect x="-13" y="-16" width="26" height="32" rx="3" fill={isSel ? '#0284C7' : '#0B1B34'} stroke="#FFFFFF" strokeWidth="2" />
                          <line x1="-8" y1="-8" x2="8" y2="-8" stroke="#38BDF8" strokeWidth="1.5" />
                          <line x1="-8" y1="0" x2="8" y2="0" stroke="#38BDF8" strokeWidth="1.5" />
                          <line x1="-8" y1="8" x2="8" y2="8" stroke="#38BDF8" strokeWidth="1.5" />
                        </g>
                      ) : n.type === 'nvr' ? (
                        <g>
                          <rect x="-17" y="-10" width="34" height="20" rx="3" fill={isSel ? '#0284C7' : '#059669'} stroke="#FFFFFF" strokeWidth="2" />
                          <text y="3" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">NVR</text>
                        </g>
                      ) : (
                        <g>
                          <circle r="8" fill={isSel ? '#0284C7' : '#64748B'} stroke="#FFFFFF" strokeWidth="2" />
                          <text y="3" textAnchor="middle" fontSize="7" fontWeight="700" fill="#FFFFFF">P</text>
                        </g>
                      )}

                      {fp.layers.labels ? (
                        <g transform="translate(0, 22)">
                          <rect x="-26" y="-8" width="52" height="13" rx="2" fill="rgba(255,255,255,0.92)" stroke="#CBD5E1" strokeWidth="0.6" />
                          <text y="1" textAnchor="middle" fontSize="8" fontWeight="700" fill="#0B1B34" fontFamily="IBM Plex Mono, monospace">
                            {n.code}
                          </text>
                        </g>
                      ) : null}
                    </g>
                  );
                })}

                {/* Elevated Room Labels Layer (always above walls/icons and offset clear of cameras like CAM-01) */}
                {fp.layers.walls && fp.layers.labels
                  ? fp.walls
                      .filter((w) => w.kind === 'room' && w.label)
                      .map((w) => {
                        const x = Math.min(w.x1, w.x2);
                        const y = Math.min(w.y1, w.y2);
                        const rw = Math.abs(w.x2 - w.x1);
                        const labelText = w.label || '';
                        const approxW = Math.min(Math.max(96, labelText.length * 6.9 + 18), Math.max(96, rw - 24));
                        let lx = x + 16;
                        let ly = y + 24;
                        // Avoid overlapping any equipment icon/label near the top-left corner of the room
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

                {/* Free Text Notes */}
                {fp.layers.labels
                  ? fp.texts.map((t) => (
                      <text key={t.id} x={t.x} y={t.y} fontSize="11.5" fontWeight="600" fill="#334155" fontFamily="Public Sans, sans-serif">
                        {t.text}
                      </text>
                    ))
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

                {/* Automatic Technical Legend inside the drawing (also appears in PDF A4/A3) */}
                <g transform={`translate(16, ${fp.height - 86})`}>
                  <rect width="275" height="72" rx="4" fill="rgba(255,255,255,0.95)" stroke="#CBD5E1" strokeWidth="1" />
                  <text x="10" y="16" fontSize="9.5" fontWeight="700" fill="#0B1B34" fontFamily="Manrope, sans-serif">
                    LEGENDA TÉCNICA AUTOMÁTICA
                  </text>
                  <circle cx="16" cy="30" r="5" fill="#0B1B34" />
                  <text x="26" y="33" fontSize="8.5" fill="#334155">Câmera IP ({formatIntBR(camNodes.length)})</text>
                  <rect x="115" y="25" width="12" height="9" rx="2" fill="#13294B" />
                  <text x="132" y="33" fontSize="8.5" fill="#334155">Switch PoE ({formatIntBR(swNodes.length)})</text>
                  <rect x="11" y="43" width="10" height="10" rx="1" fill="#059669" />
                  <text x="26" y="51" fontSize="8.5" fill="#334155">NVR / Rack</text>
                  <line x1="115" y1="48" x2="132" y2="48" stroke="#0284C7" strokeWidth="2.2" />
                  <text x="137" y="51" fontSize="8.5" fill="#334155">Cabos ({formatIntBR(fp.cables.length)} · {formatNumberBR(totalPlanCablesM, 1)} m)</text>
                  <text x="10" y="65" fontSize="7.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
                    Escala: {fp.scaleMetersPerPx ? `${formatNumberBR(1 / fp.scaleMetersPerPx, 1)} px = 1 m` : 'Não calibrada'} · NDS SMART PLAN
                  </text>
                </g>
              </svg>
            </div>
          </div>
        </div>

        {/* Right contextual inspector panel */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-5 overflow-y-auto max-h-[720px]">
          {selectedNode ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <div className="font-mono text-xs font-bold text-[#0284C7]">{selectedNode.code}</div>
                  <h3 className="font-display text-sm font-bold text-[#0B1B34]">Propriedades do Equipamento</h3>
                </div>
                <button
                  onClick={() => {
                    onChangeFloorPlan({
                      ...fp,
                      nodes: fp.nodes.filter((n) => n.id !== selectedNode.id),
                      cables: fp.cables.filter((c) => c.fromNodeId !== selectedNode.id && c.toNodeId !== selectedNode.id),
                    });
                    setSelectedNodeId(null);
                  }}
                  className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                  title="Excluir item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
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
              {selectedNode.type === 'camera' ? (
                <>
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
                      <span>Rotação</span>
                      <span className="font-mono">{selectedNode.rotationDeg}°</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={359}
                      value={selectedNode.rotationDeg}
                      onChange={(e) => updateSelectedNode({ rotationDeg: Number(e.target.value) })}
                      className="w-full mt-1"
                    />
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
                      <span className="font-mono">{selectedNode.fovRangeM} m</span>
                    </span>
                    <input
                      type="range"
                      min={3}
                      max={50}
                      value={selectedNode.fovRangeM}
                      onChange={(e) => updateSelectedNode({ fovRangeM: Number(e.target.value) })}
                      className="w-full mt-1"
                    />
                  </label>
                </>
              ) : null}
              <button className={`${btnSecondaryCls} w-full`} onClick={() => setSelectedNodeId(null)}>
                Voltar às Camadas e Bandeja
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
                  onClick={() => {
                    onChangeFloorPlan({ ...fp, cables: fp.cables.filter((c) => c.id !== selectedCable.id) });
                    setSelectedCableId(null);
                  }}
                  className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="font-mono text-lg font-bold text-[#0B1B34]">
                {formatNumberBR(selectedCable.estimatedLengthM, 1)} m
              </div>
              <p className="text-[11px] text-slate-500">
                Inclui subida/descida ({formatNumberBR(project.cabling.verticalDropM, 1)} m × 2) e terminações ({formatNumberBR(project.cabling.terminationAllowanceM, 1)} m × 2).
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
              {/* Camera Tray */}
              <div>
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

              {/* Layers */}
              <div className="border-t border-slate-100 pt-4">
                <h3 className="font-display text-sm font-bold text-[#0B1B34] mb-2 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#0284C7]" />
                  Camadas Independentes
                </h3>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {(
                    [
                      ['background', 'Planta Fundo'],
                      ['walls', 'Paredes'],
                      ['cameras', 'Câmeras'],
                      ['fov', 'Cones FOV'],
                      ['cables', 'Cabeamento'],
                      ['infra', 'Infraestrutura'],
                      ['grid', 'Grade'],
                      ['labels', 'Rótulos'],
                    ] as [keyof FloorPlanLayers, string][]
                  ).map(([k, label]) => (
                    <label key={k} className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fp.layers[k]}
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
                  <span className="font-mono font-semibold text-[#0B1B34]">{camNodes.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Switches / Racks / NVRs</span>
                  <span className="font-mono font-semibold text-[#0B1B34]">
                    {fp.nodes.filter((n) => n.type !== 'camera').length}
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
        </div>
      </div>
    </div>
  );
}
