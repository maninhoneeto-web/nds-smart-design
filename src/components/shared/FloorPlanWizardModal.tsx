import { useState } from 'react';
import { Building2, LayoutGrid, Plus, Trash2, X } from 'lucide-react';
import { makeId } from '../../engine/defaults';
import { formatNumberBR } from '../../lib/formatters';
import type {
  FloorPlanState,
  FloorProp,
  FloorRoomType,
  FloorTextureType,
  FloorWall,
} from '../../types/project';
import { FLOOR_TEXTURES } from './FloorPlanArchitecturalSvg';
import { btnPrimaryCls, btnSecondaryCls, inputCls } from './UiPrimitives';

export interface WizardRoomInput {
  id: string;
  name: string;
  widthM: string;
  heightM: string;
  texture: FloorTextureType;
}

interface WizardPreset {
  id: string;
  label: string;
  sheetName: string;
  rooms: Omit<WizardRoomInput, 'id'>[];
}

const WIZARD_PRESETS: WizardPreset[] = [
  {
    id: 'escritorio',
    label: 'Escritório Comercial',
    sheetName: 'Escritório',
    rooms: [
      { name: 'Recepção', widthM: '4,0', heightM: '3,5', texture: 'porcelanato' },
      { name: 'Diretoria', widthM: '3,0', heightM: '3,0', texture: 'madeira' },
      { name: 'Reunião', widthM: '4,5', heightM: '3,0', texture: 'madeira' },
      { name: 'Open Office', widthM: '8,5', heightM: '6,0', texture: 'carpete' },
      { name: 'Estacionamento', widthM: '12,0', heightM: '6,0', texture: 'asfalto' },
      { name: 'Banheiro', widthM: '1,5', heightM: '1,1', texture: 'porcelanato' },
    ],
  },
  {
    id: 'loja',
    label: 'Loja / Comércio',
    sheetName: 'Loja',
    rooms: [
      { name: 'Salão de Vendas', widthM: '8,0', heightM: '6,0', texture: 'porcelanato' },
      { name: 'Caixa / Atendimento', widthM: '3,5', heightM: '2,5', texture: 'madeira' },
      { name: 'Estoque', widthM: '5,0', heightM: '3,5', texture: 'concreto' },
      { name: 'Banheiro', widthM: '1,6', heightM: '1,4', texture: 'porcelanato' },
    ],
  },
  {
    id: 'galpao',
    label: 'Galpão + Pátio',
    sheetName: 'Galpão',
    rooms: [
      { name: 'Galpão Principal', widthM: '14,0', heightM: '9,0', texture: 'concreto' },
      { name: 'Escritório', widthM: '4,0', heightM: '3,5', texture: 'carpete' },
      { name: 'Estacionamento', widthM: '12,0', heightM: '6,0', texture: 'asfalto' },
      { name: 'Área Externa', widthM: '6,0', heightM: '3,5', texture: 'grama' },
    ],
  },
  {
    id: 'residencia',
    label: 'Residência / Casa',
    sheetName: 'Residência',
    rooms: [
      { name: 'Sala / Estar', widthM: '5,0', heightM: '4,0', texture: 'madeira' },
      { name: 'Cozinha', widthM: '3,5', heightM: '3,0', texture: 'porcelanato' },
      { name: 'Garagem', widthM: '6,0', heightM: '5,0', texture: 'concreto' },
      { name: 'Jardim / Perímetro', widthM: '8,0', heightM: '4,0', texture: 'grama' },
    ],
  },
];

function parsePositive(raw: string): number {
  const n = Number(String(raw).replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? Math.min(100, Math.max(0.8, n)) : 3;
}

function textureToRoomType(tex: FloorTextureType): FloorRoomType {
  switch (tex) {
    case 'madeira':
    case 'carpete':
      return 'escritorio';
    case 'concreto':
      return 'deposito';
    case 'asfalto':
      return 'estacionamento';
    case 'grama':
      return 'externa';
    default:
      return 'comum';
  }
}

function textureToFlatColor(tex: FloorTextureType): string {
  return FLOOR_TEXTURES.find((t) => t.id === tex)?.swatchColor || '#F1F5F9';
}

export interface GeneratedHumanizedPlan {
  sheetName: string;
  target: 'replace' | 'new_sheet';
  plan: Omit<FloorPlanState, 'sheets' | 'activeSheetId'>;
}

/**
 * Pure layout builder (unit-testable!) that arranges arbitrary rooms cleanly edge-to-edge
 * with shared perimeter walls, exact metric scale, and optional starter furniture/doors.
 */
export function buildHumanizedPlanFromRooms(options: {
  rooms: WizardRoomInput[];
  layoutMode: 'rows' | 'grid';
  wallThicknessPx: number;
  showDimensions: boolean;
  includeStarterProps: boolean;
}): Omit<FloorPlanState, 'sheets' | 'activeSheetId'> {
  const parsed = options.rooms
    .filter((r) => r.name.trim().length > 0)
    .map((r) => ({
      name: r.name.trim(),
      wM: parsePositive(r.widthM),
      hM: parsePositive(r.heightM),
      texture: r.texture,
    }));

  const safeRooms =
    parsed.length > 0
      ? parsed
      : [{ name: 'Ambiente Principal', wM: 8, hM: 6, texture: 'porcelanato' as FloorTextureType }];

  const totalArea = safeRooms.reduce((acc, r) => acc + r.wM * r.hM, 0);
  const maxRoomW = Math.max(...safeRooms.map((r) => r.wM));
  const rowWrapW =
    options.layoutMode === 'grid'
      ? Math.max(maxRoomW, Math.sqrt(totalArea) * 1.35)
      : Math.max(maxRoomW, Math.sqrt(totalArea) * 1.65);

  // Place rooms in tight architectural rows (snapped flush against neighbor edges)
  const placed: { name: string; xM: number; yM: number; wM: number; hM: number; texture: FloorTextureType }[] = [];
  let cursorX = 0;
  let cursorY = 0;
  let rowMaxH = 0;

  safeRooms.forEach((r) => {
    if (cursorX > 0 && cursorX + r.wM > rowWrapW + 0.01) {
      cursorX = 0;
      cursorY += rowMaxH;
      rowMaxH = 0;
    }
    placed.push({ ...r, xM: cursorX, yM: cursorY });
    cursorX += r.wM;
    rowMaxH = Math.max(rowMaxH, r.hM);
  });

  const contentW = Math.max(...placed.map((p) => p.xM + p.wM));
  const contentH = Math.max(...placed.map((p) => p.yM + p.hM));
  const marginM = Math.max(1.5, Math.min(3.5, Math.max(contentW, contentH) * 0.1));

  // Auto-pick crisp px/m so resulting SVG stays around 960–1400 px wide (optimal for canvas + PDF)
  const rawTotalW = contentW + marginM * 2;
  const rawTotalH = contentH + marginM * 2;
  const pxPerM = Math.max(24, Math.min(52, Math.round(1120 / rawTotalW)));
  const widthPx = Math.round(rawTotalW * pxPerM);
  const heightPx = Math.round(rawTotalH * pxPerM);
  const gridSizePx = Math.max(16, Math.round(pxPerM * 0.5)); // 0.5 m snap grid

  const walls: FloorWall[] = [];
  const props: FloorProp[] = [];

  placed.forEach((p) => {
    const x1 = Math.round((marginM + p.xM) * pxPerM);
    const y1 = Math.round((marginM + p.yM) * pxPerM);
    const x2 = Math.round((marginM + p.xM + p.wM) * pxPerM);
    const y2 = Math.round((marginM + p.yM + p.hM) * pxPerM);
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;

    walls.push({
      id: makeId('rm'),
      x1,
      y1,
      x2,
      y2,
      kind: 'room',
      label: p.name.toUpperCase(),
      roomType: textureToRoomType(p.texture),
      floorTexture: p.texture,
      color: textureToFlatColor(p.texture),
    });

    if (options.includeStarterProps) {
      const lower = p.name.toLowerCase();
      // Place a sensible entry door on bottom edge of each enclosed room (skip open grass/parking)
      if (p.texture !== 'grama' && p.texture !== 'asfalto' && p.wM >= 1.2) {
        props.push({
          id: makeId('prop'),
          kind: p.wM >= 7.5 ? 'door_double' : 'door',
          x: x1 + Math.min(p.wM * 0.35, 1.35) * pxPerM,
          y: y2 - 0.45 * pxPerM,
          widthM: p.wM >= 7.5 ? 1.6 : 0.9,
          heightM: 0.85,
          rotationDeg: 0,
        });
      }

      if (lower.includes('recep')) {
        if (p.wM >= 3 && p.hM >= 2.2) {
          props.push({
            id: makeId('prop'),
            kind: 'counter',
            x: cx,
            y: y1 + 0.75 * pxPerM,
            widthM: Math.min(2.2, p.wM * 0.55),
            heightM: 0.65,
            rotationDeg: 0,
          });
          props.push({
            id: makeId('prop'),
            kind: 'sofa',
            x: cx,
            y: y2 - 1.15 * pxPerM,
            widthM: Math.min(2.0, p.wM * 0.52),
            heightM: 0.8,
            rotationDeg: 180,
          });
        }
      } else if (lower.includes('reuni')) {
        props.push({
          id: makeId('prop'),
          kind: 'meeting_table',
          x: cx,
          y: cy,
          widthM: Math.min(2.8, p.wM * 0.62),
          heightM: Math.min(1.6, p.hM * 0.56),
          rotationDeg: 0,
        });
      } else if (lower.includes('diret') || lower.includes('sala')) {
        props.push({
          id: makeId('prop'),
          kind: 'desk_chair',
          x: cx,
          y: y1 + Math.min(1.15, p.hM * 0.42) * pxPerM,
          widthM: Math.min(1.5, p.wM * 0.52),
          heightM: 1.1,
          rotationDeg: 0,
        });
      } else if (lower.includes('open') || lower.includes('escrit')) {
        const cols = Math.max(1, Math.min(3, Math.floor((p.wM - 1.2) / 2.2)));
        const rows = Math.max(1, Math.min(2, Math.floor((p.hM - 1.2) / 2.2)));
        for (let rr = 0; rr < rows; rr++) {
          for (let cc = 0; cc < cols; cc++) {
            props.push({
              id: makeId('prop'),
              kind: 'desk_chair',
              x: x1 + ((cc + 0.5) * (p.wM * pxPerM)) / cols,
              y: y1 + ((rr + 0.5) * (p.hM * pxPerM)) / rows,
              widthM: 1.4,
              heightM: 1.05,
              rotationDeg: 0,
            });
          }
        }
      } else if (lower.includes('banh') || lower.includes('wc')) {
        props.push({
          id: makeId('prop'),
          kind: 'toilet',
          x: x1 + Math.min(0.45, p.wM * 0.3) * pxPerM,
          y: y1 + Math.min(0.45, p.hM * 0.4) * pxPerM,
          widthM: 0.42,
          heightM: 0.62,
          rotationDeg: 0,
        });
        if (p.wM >= 1.2) {
          props.push({
            id: makeId('prop'),
            kind: 'sink',
            x: x2 - 0.4 * pxPerM,
            y: y1 + 0.32 * pxPerM,
            widthM: 0.55,
            heightM: 0.4,
            rotationDeg: 0,
          });
        }
      } else if (p.texture === 'asfalto' || lower.includes('estac') || lower.includes('garag')) {
        const carCols = Math.max(1, Math.min(3, Math.floor((p.wM - 0.8) / 4.8)));
        const carRows = Math.max(1, Math.min(2, Math.floor((p.hM - 0.8) / 2.6)));
        for (let rr = 0; rr < carRows; rr++) {
          for (let cc = 0; cc < carCols; cc++) {
            props.push({
              id: makeId('prop'),
              kind: 'car',
              x: x1 + ((cc + 0.5) * (p.wM * pxPerM)) / carCols,
              y: y1 + ((rr + 0.5) * (p.hM * pxPerM)) / carRows,
              widthM: Math.min(4.2, p.wM * 0.72 / carCols),
              heightM: 1.8,
              rotationDeg: 0,
            });
          }
        }
      } else if (lower.includes('estoq') || lower.includes('loja') || lower.includes('galp')) {
        props.push({
          id: makeId('prop'),
          kind: 'shelf',
          x: x1 + p.wM * 0.32 * pxPerM,
          y: y1 + 0.85 * pxPerM,
          widthM: Math.min(2.6, p.wM * 0.45),
          heightM: 0.65,
          rotationDeg: 0,
        });
      }
    }
  });

  return {
    width: widthPx,
    height: heightPx,
    scaleMetersPerPx: 1 / pxPerM,
    gridSizePx,
    snapToGrid: true,
    orthoLock: true,
    iconScale: 0.62,
    fovMode: 'selected',
    legendVisible: true,
    legendPosition: 'bottom-left',
    renderStyle: 'humanized',
    wallThicknessPx: options.wallThicknessPx,
    showDimensions: options.showDimensions,
    backgroundFileName: undefined,
    walls,
    nodes: [],
    cables: [],
    texts: [],
    props,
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
      dimensions: options.showDimensions,
    },
  };
}

export function FloorPlanWizardModal({
  open,
  activeSheetName,
  hasExistingContent,
  onClose,
  onGenerate,
}: {
  open: boolean;
  activeSheetName: string;
  hasExistingContent: boolean;
  onClose: () => void;
  onGenerate: (result: GeneratedHumanizedPlan) => void;
}) {
  const [rooms, setRooms] = useState<WizardRoomInput[]>(() =>
    WIZARD_PRESETS[0].rooms.map((r) => ({ ...r, id: makeId('wiz') }))
  );
  const [layoutMode, setLayoutMode] = useState<'rows' | 'grid'>('rows');
  const [wallThicknessPx, setWallThicknessPx] = useState(6);
  const [showDimensions, setShowDimensions] = useState(true);
  const [includeStarterProps, setIncludeStarterProps] = useState(true);
  const [target, setTarget] = useState<'replace' | 'new_sheet'>(hasExistingContent ? 'new_sheet' : 'replace');
  const [newSheetName, setNewSheetName] = useState('Planta Humanizada');

  if (!open) return null;

  const totalAreaM2 = rooms.reduce((acc, r) => acc + parsePositive(r.widthM) * parsePositive(r.heightM), 0);

  const applyPreset = (preset: WizardPreset) => {
    setRooms(preset.rooms.map((r) => ({ ...r, id: makeId('wiz') })));
    setNewSheetName(preset.sheetName);
  };

  const handleSubmit = () => {
    const plan = buildHumanizedPlanFromRooms({
      rooms,
      layoutMode,
      wallThicknessPx,
      showDimensions,
      includeStarterProps,
    });
    onGenerate({
      sheetName: newSheetName.trim() || 'Planta Humanizada',
      target,
      plan,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#0B1B34] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Building2 className="w-5 h-5 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold leading-tight">
                Criar Planta Humanizada por Medidas
              </h3>
              <p className="text-xs text-sky-200/90 mt-0.5 truncate">
                Paredes grossas, pisos texturizados, cotas em metros e móveis 2D — depois você ajusta livremente na planta.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 rounded cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Quick starter templates */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Modelos prontos (opcional)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WIZARD_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Room rows */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0B1B34]">
                Ambientes ({rooms.length}) · Área total aprox.{' '}
                <span className="font-mono text-[#0284C7]">{formatNumberBR(totalAreaM2, 1)} m²</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  setRooms((prev) => [
                    ...prev,
                    { id: makeId('wiz'), name: `Sala ${prev.length + 1}`, widthM: '4,0', heightM: '3,0', texture: 'porcelanato' },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#0284C7] text-[#0284C7] hover:bg-sky-50 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar ambiente
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="hidden sm:grid grid-cols-[1fr_92px_92px_165px_36px] gap-2 bg-slate-50 border-b border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-500">
                <span>Nome do Ambiente</span>
                <span>Largura (m)</span>
                <span>Compr. (m)</span>
                <span>Tipo de Piso</span>
                <span />
              </div>
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {rooms.map((room) => (
                  <div
                    key={room.id}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_92px_92px_165px_36px] gap-2 px-3 py-2 items-center"
                  >
                    <input
                      className={`${inputCls} text-xs py-1.5`}
                      value={room.name}
                      onChange={(e) =>
                        setRooms((prev) => prev.map((r) => (r.id === room.id ? { ...r, name: e.target.value } : r)))
                      }
                      placeholder="Ex.: Recepção"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      className={`${inputCls} font-mono text-xs py-1.5`}
                      value={room.widthM}
                      onChange={(e) =>
                        setRooms((prev) => prev.map((r) => (r.id === room.id ? { ...r, widthM: e.target.value } : r)))
                      }
                      placeholder="4,0"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      className={`${inputCls} font-mono text-xs py-1.5`}
                      value={room.heightM}
                      onChange={(e) =>
                        setRooms((prev) => prev.map((r) => (r.id === room.id ? { ...r, heightM: e.target.value } : r)))
                      }
                      placeholder="3,5"
                    />
                    <select
                      className={`${inputCls} text-xs py-1.5`}
                      value={room.texture}
                      onChange={(e) =>
                        setRooms((prev) =>
                          prev.map((r) => (r.id === room.id ? { ...r, texture: e.target.value as FloorTextureType } : r))
                        )
                      }
                    >
                      {FLOOR_TEXTURES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={rooms.length <= 1}
                      onClick={() => setRooms((prev) => prev.filter((r) => r.id !== room.id))}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer justify-self-center"
                      title="Remover ambiente"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Options row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg border border-slate-200 p-3 space-y-2.5 bg-slate-50/50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                  <LayoutGrid className="w-3.5 h-3.5 text-[#0284C7]" />
                  Organização inicial
                </span>
                <div className="inline-flex rounded border border-slate-200 bg-white overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => setLayoutMode('rows')}
                    className={`px-2 py-1 font-semibold cursor-pointer ${
                      layoutMode === 'rows' ? 'bg-[#0B1B34] text-white' : 'text-slate-600'
                    }`}
                  >
                    Lado a lado
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode('grid')}
                    className={`px-2 py-1 font-semibold border-l border-slate-200 cursor-pointer ${
                      layoutMode === 'grid' ? 'bg-[#0B1B34] text-white' : 'text-slate-600'
                    }`}
                  >
                    Grade
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Espessura da parede</span>
                <div className="inline-flex rounded border border-slate-200 bg-white overflow-hidden text-[11px]">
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
                      onClick={() => setWallThicknessPx(px)}
                      className={`px-2 py-1 font-semibold cursor-pointer border-l first:border-l-0 border-slate-200 ${
                        wallThicknessPx === px ? 'bg-[#0B1B34] text-white' : 'text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                <span className="font-medium">Exibir cotas automáticas em metros</span>
                <input
                  type="checkbox"
                  checked={showDimensions}
                  onChange={(e) => setShowDimensions(e.target.checked)}
                  className="rounded border-slate-300 text-[#0284C7]"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                <span className="font-medium">Sugerir portas e móveis 2D básicos</span>
                <input
                  type="checkbox"
                  checked={includeStarterProps}
                  onChange={(e) => setIncludeStarterProps(e.target.checked)}
                  className="rounded border-slate-300 text-[#0284C7]"
                />
              </label>
            </div>

            {/* Destination */}
            <div className="rounded-lg border border-slate-200 p-3 space-y-2.5 bg-slate-50/50">
              <span className="block text-xs font-semibold text-slate-700">Onde gerar a planta</span>
              <div className="space-y-1.5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    checked={target === 'new_sheet'}
                    onChange={() => setTarget('new_sheet')}
                  />
                  <span>Criar em <strong>nova aba</strong> (preserva a planta atual)</span>
                </label>
                {target === 'new_sheet' ? (
                  <input
                    className={`${inputCls} text-xs py-1 bg-white`}
                    value={newSheetName}
                    onChange={(e) => setNewSheetName(e.target.value)}
                    placeholder="Nome da nova aba"
                  />
                ) : null}
                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="radio"
                    checked={target === 'replace'}
                    onChange={() => setTarget('replace')}
                  />
                  <span>
                    Substituir aba atual (<strong>{activeSheetName}</strong>)
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 flex items-center justify-end gap-2 shrink-0">
          <button type="button" className={btnSecondaryCls} onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className={btnPrimaryCls} onClick={handleSubmit}>
            <Building2 className="w-4 h-4" />
            Gerar Planta Humanizada
          </button>
        </div>
      </div>
    </div>
  );
}
