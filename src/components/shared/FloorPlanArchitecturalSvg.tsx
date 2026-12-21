import { formatNumberBR } from '../../lib/formatters';
import type {
  FloorProp,
  FloorRoomType,
  FloorSymbolKind,
  FloorTextureType,
  FloorWall,
} from '../../types/project';

export interface FloorTextureMeta {
  id: FloorTextureType;
  label: string;
  shortLabel: string;
  swatchColor: string;
  suggestedRoomType: FloorRoomType;
}

export const FLOOR_TEXTURES: FloorTextureMeta[] = [
  { id: 'madeira', label: 'Madeira clara', shortLabel: 'Madeira', swatchColor: '#E5CFA8', suggestedRoomType: 'escritorio' },
  { id: 'porcelanato', label: 'Porcelanato / Azulejo', shortLabel: 'Porcelanato', swatchColor: '#ECEFF3', suggestedRoomType: 'comum' },
  { id: 'carpete', label: 'Carpete cinza', shortLabel: 'Carpete', swatchColor: '#CFD6DF', suggestedRoomType: 'escritorio' },
  { id: 'concreto', label: 'Concreto / Galpão', shortLabel: 'Concreto', swatchColor: '#D6D8DC', suggestedRoomType: 'deposito' },
  { id: 'asfalto', label: 'Asfalto / Vagas', shortLabel: 'Asfalto', swatchColor: '#525864', suggestedRoomType: 'estacionamento' },
  { id: 'grama', label: 'Grama / Área externa', shortLabel: 'Grama', swatchColor: '#9DC88D', suggestedRoomType: 'externa' },
];

export function inferFloorTexture(roomType?: FloorRoomType): FloorTextureType {
  switch (roomType) {
    case 'escritorio':
      return 'carpete';
    case 'tecnica':
    case 'comum':
    case 'circulacao':
      return 'porcelanato';
    case 'deposito':
      return 'concreto';
    case 'estacionamento':
      return 'asfalto';
    case 'externa':
      return 'grama';
    default:
      return 'porcelanato';
  }
}

export function getFloorTextureLabel(tex: FloorTextureType): string {
  return FLOOR_TEXTURES.find((t) => t.id === tex)?.label || tex;
}

export function getFloorTexturePatternId(prefix: string, tex: FloorTextureType): string {
  return `${prefix}-tex-${tex}`;
}

export interface FloorSymbolCatalogItem {
  kind: FloorSymbolKind;
  category: 'arquitetura' | 'moveis';
  label: string;
  defaultWidthM: number;
  defaultHeightM: number;
}

export const SYMBOL_CATALOG: FloorSymbolCatalogItem[] = [
  // Arquitetura
  { kind: 'door', category: 'arquitetura', label: 'Porta (90°)', defaultWidthM: 0.9, defaultHeightM: 0.9 },
  { kind: 'door_double', category: 'arquitetura', label: 'Porta Dupla', defaultWidthM: 1.6, defaultHeightM: 0.85 },
  { kind: 'window', category: 'arquitetura', label: 'Janela', defaultWidthM: 1.5, defaultHeightM: 0.25 },
  { kind: 'gate', category: 'arquitetura', label: 'Portão', defaultWidthM: 3.2, defaultHeightM: 0.35 },
  { kind: 'stairs', category: 'arquitetura', label: 'Escada', defaultWidthM: 1.2, defaultHeightM: 2.8 },
  // Móveis & Objetos 2D
  { kind: 'desk_chair', category: 'moveis', label: 'Mesa + Cadeira', defaultWidthM: 1.4, defaultHeightM: 1.1 },
  { kind: 'meeting_table', category: 'moveis', label: 'Mesa de Reunião', defaultWidthM: 2.6, defaultHeightM: 1.5 },
  { kind: 'sofa', category: 'moveis', label: 'Sofá Recepção', defaultWidthM: 2.1, defaultHeightM: 0.85 },
  { kind: 'counter', category: 'moveis', label: 'Balcão', defaultWidthM: 2.2, defaultHeightM: 0.7 },
  { kind: 'toilet', category: 'moveis', label: 'Vaso Sanitário', defaultWidthM: 0.45, defaultHeightM: 0.68 },
  { kind: 'sink', category: 'moveis', label: 'Pia / Bancada', defaultWidthM: 0.8, defaultHeightM: 0.5 },
  { kind: 'car', category: 'moveis', label: 'Carro', defaultWidthM: 4.3, defaultHeightM: 1.85 },
  { kind: 'shelf', category: 'moveis', label: 'Prateleira / Gôndola', defaultWidthM: 2.4, defaultHeightM: 0.7 },
  { kind: 'tree', category: 'moveis', label: 'Árvore / Vegetação', defaultWidthM: 1.8, defaultHeightM: 1.8 },
  { kind: 'rack_2d', category: 'moveis', label: 'Rack / Servidor', defaultWidthM: 0.8, defaultHeightM: 0.8 },
];

export function getSymbolCatalogItem(kind: FloorSymbolKind): FloorSymbolCatalogItem {
  return SYMBOL_CATALOG.find((s) => s.kind === kind) || SYMBOL_CATALOG[0];
}

/**
 * Lightweight, print-crisp SVG <pattern> floor textures.
 * Scoped by `prefix` so multiple offscreen PDF export SVGs never collide in the DOM.
 */
export function FloorTextureDefs({ prefix }: { prefix: string }) {
  return (
    <>
      {/* Madeira clara: planks with staggered joints and soft warm grain */}
      <pattern id={getFloorTexturePatternId(prefix, 'madeira')} width="64" height="32" patternUnits="userSpaceOnUse">
        <rect width="64" height="32" fill="#E8D4B0" />
        <rect x="0" y="0" width="64" height="10.6" fill="#E4CEAA" />
        <rect x="0" y="10.6" width="64" height="10.6" fill="#ECD9B9" />
        <rect x="0" y="21.2" width="64" height="10.8" fill="#E2CAA2" />
        <path d="M0 10.6H64 M0 21.2H64 M0 31.8H64" stroke="#C7AB80" strokeWidth="0.7" strokeOpacity="0.85" />
        <path d="M22 0V10.6 M48 10.6V21.2 M12 21.2V32" stroke="#C7AB80" strokeWidth="0.7" strokeOpacity="0.8" />
        <path d="M4 5H18 M30 4H56 M8 16H40 M22 26H58" stroke="#D1B78E" strokeWidth="0.5" strokeOpacity="0.5" />
      </pattern>

      {/* Porcelanato / Azulejo claro: crisp clean ceramic tiles */}
      <pattern id={getFloorTexturePatternId(prefix, 'porcelanato')} width="28" height="28" patternUnits="userSpaceOnUse">
        <rect width="28" height="28" fill="#F2F4F7" />
        <rect x="0.5" y="0.5" width="27" height="27" fill="#F6F8FA" stroke="#D1D8E2" strokeWidth="0.8" />
        <path d="M3 3L9 9" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.6" />
      </pattern>

      {/* Carpete cinza: subtle corporate woven textile */}
      <pattern id={getFloorTexturePatternId(prefix, 'carpete')} width="16" height="16" patternUnits="userSpaceOnUse">
        <rect width="16" height="16" fill="#D4DBE4" />
        <path d="M0 4H16 M0 12H16 M4 0V16 M12 0V16" stroke="#C2CBD7" strokeWidth="0.5" strokeOpacity="0.6" />
        <circle cx="2" cy="2" r="0.6" fill="#B6C1CF" />
        <circle cx="10" cy="6" r="0.6" fill="#B6C1CF" />
        <circle cx="6" cy="14" r="0.6" fill="#B6C1CF" />
        <circle cx="14" cy="10" r="0.6" fill="#B6C1CF" />
      </pattern>

      {/* Concreto / Galpão: industrial slab with joints */}
      <pattern id={getFloorTexturePatternId(prefix, 'concreto')} width="48" height="48" patternUnits="userSpaceOnUse">
        <rect width="48" height="48" fill="#DBDEE3" />
        <path d="M0 48H48 M48 0V48" stroke="#BCC2CC" strokeWidth="0.9" strokeOpacity="0.8" />
        <circle cx="9" cy="12" r="0.7" fill="#AEBAC9" fillOpacity="0.45" />
        <circle cx="31" cy="8" r="0.6" fill="#94A3B8" fillOpacity="0.35" />
        <circle cx="18" cy="34" r="0.8" fill="#94A3B8" fillOpacity="0.35" />
        <circle cx="39" cy="29" r="0.6" fill="#94A3B8" fillOpacity="0.4" />
        <path d="M4 22L10 20 M28 40L36 39" stroke="#C4CAD3" strokeWidth="0.6" strokeOpacity="0.6" />
      </pattern>

      {/* Asfalto / Vagas: matte dark slate with subtle aggregate */}
      <pattern id={getFloorTexturePatternId(prefix, 'asfalto')} width="32" height="32" patternUnits="userSpaceOnUse">
        <rect width="32" height="32" fill="#4E5663" />
        <circle cx="5" cy="7" r="0.8" fill="#647082" fillOpacity="0.55" />
        <circle cx="19" cy="5" r="0.7" fill="#3B424D" fillOpacity="0.7" />
        <circle cx="27" cy="16" r="0.8" fill="#647082" fillOpacity="0.45" />
        <circle cx="11" cy="23" r="0.7" fill="#3B424D" fillOpacity="0.65" />
        <circle cx="23" cy="28" r="0.6" fill="#647082" fillOpacity="0.5" />
        <circle cx="3" cy="29" r="0.6" fill="#3B424D" fillOpacity="0.5" />
      </pattern>

      {/* Grama / Área externa: fresh soft lawn green */}
      <pattern id={getFloorTexturePatternId(prefix, 'grama')} width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="24" height="24" fill="#A9D196" />
        <path d="M4 7L5.5 4 M12 13L13.5 10 M20 6L18.5 3 M8 20L9.5 17 M18 21L19.5 18" stroke="#7DAE69" strokeWidth="0.8" strokeLinecap="round" strokeOpacity="0.75" />
        <circle cx="14" cy="5" r="0.8" fill="#BCE0AA" fillOpacity="0.7" />
        <circle cx="5" cy="14" r="0.8" fill="#BCE0AA" fillOpacity="0.65" />
      </pattern>
    </>
  );
}

/**
 * Crisp top-down 2D architectural & furniture vector artwork rendered inside a normalized
 * local box [-w/2, -h/2, w, h] centered at (0, 0).
 */
export function FloorPropArtwork({
  kind,
  w,
  h,
  strokeColor = '#334155',
}: {
  kind: FloorSymbolKind;
  w: number;
  h: number;
  strokeColor?: string;
}) {
  const hw = w / 2;
  const hh = h / 2;

  switch (kind) {
    case 'door': {
      // Hinge at (-hw, hh), wall opening along bottom edge, leaf swings up 90° to (-hw, -hh)
      const r = Math.min(w, h);
      return (
        <g>
          {/* Wall cutout bar */}
          <rect x={-hw} y={hh - Math.max(3.5, h * 0.1)} width={w} height={Math.max(4, h * 0.14)} fill="#FFFFFF" stroke="none" />
          {/* Door jambs */}
          <rect x={-hw} y={hh - Math.max(4, h * 0.12)} width={3} height={Math.max(5, h * 0.16)} fill="#1E293B" />
          <rect x={hw - 3} y={hh - Math.max(4, h * 0.12)} width={3} height={Math.max(5, h * 0.16)} fill="#1E293B" />
          {/* 90° swing arc */}
          <path
            d={`M ${-hw + r} ${hh} A ${r} ${r} 0 0 0 ${-hw} ${hh - r}`}
            fill="rgba(255,255,255,0.22)"
            stroke="#475569"
            strokeWidth="1"
            strokeDasharray="3 2"
          />
          {/* Door leaf */}
          <line x1={-hw} y1={hh} x2={-hw} y2={hh - r} stroke="#78350F" strokeWidth="3.2" strokeLinecap="butt" />
          <line x1={-hw} y1={hh} x2={-hw} y2={hh - r} stroke="#B45309" strokeWidth="1.2" />
        </g>
      );
    }

    case 'door_double': {
      const leafR = Math.min(w / 2, h);
      return (
        <g>
          <rect x={-hw} y={hh - Math.max(3.5, h * 0.12)} width={w} height={Math.max(4.5, h * 0.16)} fill="#FFFFFF" />
          <rect x={-hw} y={hh - Math.max(4, h * 0.14)} width={3} height={Math.max(5, h * 0.18)} fill="#1E293B" />
          <rect x={hw - 3} y={hh - Math.max(4, h * 0.14)} width={3} height={Math.max(5, h * 0.18)} fill="#1E293B" />
          {/* Left arc + leaf */}
          <path
            d={`M ${-hw + leafR} ${hh} A ${leafR} ${leafR} 0 0 0 ${-hw} ${hh - leafR}`}
            fill="rgba(255,255,255,0.18)"
            stroke="#475569"
            strokeWidth="0.95"
            strokeDasharray="3 2"
          />
          <line x1={-hw} y1={hh} x2={-hw} y2={hh - leafR} stroke="#78350F" strokeWidth="2.8" />
          {/* Right arc + leaf */}
          <path
            d={`M ${hw - leafR} ${hh} A ${leafR} ${leafR} 0 0 1 ${hw} ${hh - leafR}`}
            fill="rgba(255,255,255,0.18)"
            stroke="#475569"
            strokeWidth="0.95"
            strokeDasharray="3 2"
          />
          <line x1={hw} y1={hh} x2={hw} y2={hh - leafR} stroke="#78350F" strokeWidth="2.8" />
        </g>
      );
    }

    case 'window': {
      return (
        <g>
          <rect x={-hw} y={-hh} width={w} height={h} fill="#E0F2FE" stroke="#1E293B" strokeWidth="1.2" />
          <line x1={-hw} y1={-h * 0.14} x2={hw} y2={-h * 0.14} stroke="#0369A1" strokeWidth="1.1" />
          <line x1={-hw} y1={h * 0.14} x2={hw} y2={h * 0.14} stroke="#0369A1" strokeWidth="1.1" />
          <rect x={-hw} y={-hh} width={3.2} height={h} fill="#1E293B" />
          <rect x={hw - 3.2} y={-hh} width={3.2} height={h} fill="#1E293B" />
        </g>
      );
    }

    case 'gate': {
      // Sliding driveway gate with tracks & direction arrow
      const slats = Math.max(4, Math.round(w / 10));
      return (
        <g>
          <rect x={-hw} y={-hh} width={w} height={h} fill="#FFFFFF" stroke="none" />
          <line x1={-hw} y1={-h * 0.28} x2={hw} y2={-h * 0.28} stroke="#64748B" strokeWidth="0.9" strokeDasharray="3 2" />
          <line x1={-hw} y1={h * 0.28} x2={hw} y2={h * 0.28} stroke="#64748B" strokeWidth="0.9" strokeDasharray="3 2" />
          <rect x={-hw + 2} y={-h * 0.22} width={w - 4} height={h * 0.44} fill="#94A3B8" stroke="#1E293B" strokeWidth="1.1" />
          {Array.from({ length: slats }, (_, i) => {
            const x = -hw + 2 + ((i + 1) * (w - 4)) / (slats + 1);
            return <line key={i} x1={x} y1={-h * 0.22} x2={x} y2={h * 0.22} stroke="#334155" strokeWidth="0.7" />;
          })}
          {/* End pillars */}
          <rect x={-hw} y={-hh} width={4.5} height={h} fill="#0F172A" />
          <rect x={hw - 4.5} y={-hh} width={4.5} height={h} fill="#0F172A" />
        </g>
      );
    }

    case 'stairs': {
      const steps = Math.max(6, Math.round(h / Math.max(7, w * 0.24)));
      const stepH = h / steps;
      return (
        <g>
          <rect x={-hw} y={-hh} width={w} height={h} fill="#F8FAFC" stroke="#1E293B" strokeWidth="1.3" />
          {Array.from({ length: steps - 1 }, (_, i) => {
            const y = -hh + (i + 1) * stepH;
            return <line key={i} x1={-hw} y1={y} x2={hw} y2={y} stroke="#475569" strokeWidth="0.95" />;
          })}
          {/* Center direction arrow (bottom -> top) */}
          <line x1="0" y1={hh - stepH * 0.7} x2="0" y2={-hh + stepH * 0.7} stroke="#0284C7" strokeWidth="1.4" />
          <path d={`M ${-Math.min(6, w * 0.14)} ${-hh + stepH * 1.4} L 0 ${-hh + stepH * 0.55} L ${Math.min(6, w * 0.14)} ${-hh + stepH * 1.4}`} fill="none" stroke="#0284C7" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="0" cy={hh - stepH * 0.65} r={Math.max(1.8, Math.min(3, w * 0.06))} fill="#0284C7" />
        </g>
      );
    }

    case 'desk_chair': {
      const deskH = h * 0.56;
      const chairR = Math.min(w * 0.22, h * 0.22);
      const chairY = hh - chairR - h * 0.04;
      return (
        <g>
          {/* Office chair behind desk */}
          <circle cx="0" cy={chairY} r={chairR} fill="#475569" stroke="#1E293B" strokeWidth="1" />
          <path
            d={`M ${-chairR * 0.9} ${chairY + chairR * 0.35} Q 0 ${chairY + chairR * 1.1} ${chairR * 0.9} ${chairY + chairR * 0.35}`}
            fill="none"
            stroke="#1E293B"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Desk surface */}
          <rect x={-hw} y={-hh} width={w} height={deskH} rx="2.5" fill="#F8FAFC" stroke={strokeColor} strokeWidth="1.2" />
          <rect x={-hw + 2} y={-hh + 2} width={w - 4} height={deskH - 4} rx="1.5" fill="#E8D8BE" fillOpacity="0.6" />
          {/* Monitor */}
          <rect x={-w * 0.18} y={-hh + deskH * 0.16} width={w * 0.36} height={Math.max(3, deskH * 0.14)} rx="1" fill="#1E293B" />
          {/* Keyboard */}
          <rect x={-w * 0.16} y={-hh + deskH * 0.44} width={w * 0.32} height={Math.max(3, deskH * 0.2)} rx="1" fill="#FFFFFF" stroke="#64748B" strokeWidth="0.7" />
        </g>
      );
    }

    case 'meeting_table': {
      const tw = w * 0.72;
      const th = h * 0.56;
      const cr = Math.min(w, h) * 0.095;
      const topChairs = Math.max(2, Math.round(tw / (cr * 3.1)));
      const cxList = Array.from({ length: topChairs }, (_, i) => -tw / 2 + ((i + 0.5) * tw) / topChairs);
      return (
        <g>
          {/* Side head chairs */}
          <circle cx={-tw / 2 - cr * 1.05} cy="0" r={cr} fill="#475569" stroke="#1E293B" strokeWidth="0.9" />
          <circle cx={tw / 2 + cr * 1.05} cy="0" r={cr} fill="#475569" stroke="#1E293B" strokeWidth="0.9" />
          {/* Top & bottom chairs */}
          {cxList.map((cx, i) => (
            <g key={i}>
              <circle cx={cx} cy={-th / 2 - cr * 0.95} r={cr} fill="#475569" stroke="#1E293B" strokeWidth="0.9" />
              <circle cx={cx} cy={th / 2 + cr * 0.95} r={cr} fill="#475569" stroke="#1E293B" strokeWidth="0.9" />
            </g>
          ))}
          {/* Table top */}
          <rect
            x={-tw / 2}
            y={-th / 2}
            width={tw}
            height={th}
            rx={Math.min(tw, th) * 0.22}
            fill="#F1E5CE"
            stroke="#5B4631"
            strokeWidth="1.4"
          />
          <rect
            x={-tw * 0.16}
            y={-th * 0.1}
            width={tw * 0.32}
            height={th * 0.2}
            rx="1.5"
            fill="#CBD5E1"
            fillOpacity="0.8"
          />
        </g>
      );
    }

    case 'sofa': {
      const armW = Math.max(4, w * 0.1);
      const backH = Math.max(5, h * 0.26);
      const seatW = (w - armW * 2) / 3;
      return (
        <g>
          <rect x={-hw} y={-hh} width={w} height={h} rx="4" fill="#94A3B8" stroke="#334155" strokeWidth="1.2" />
          {/* Backrest */}
          <rect x={-hw} y={-hh} width={w} height={backH} rx="3" fill="#64748B" stroke="#334155" strokeWidth="1" />
          {/* Armrests */}
          <rect x={-hw} y={-hh} width={armW} height={h} rx="3" fill="#64748B" stroke="#334155" strokeWidth="1" />
          <rect x={hw - armW} y={-hh} width={armW} height={h} rx="3" fill="#64748B" stroke="#334155" strokeWidth="1" />
          {/* 3 Seat cushions */}
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x={-hw + armW + i * seatW + 1}
              y={-hh + backH + 1}
              width={seatW - 2}
              height={h - backH - 3}
              rx="2"
              fill="#CBD5E1"
              stroke="#475569"
              strokeWidth="0.7"
            />
          ))}
        </g>
      );
    }

    case 'counter': {
      return (
        <g>
          <rect x={-hw} y={-hh} width={w} height={h} rx="2" fill="#F8FAFC" stroke={strokeColor} strokeWidth="1.3" />
          <rect x={-hw} y={-hh} width={w} height={h * 0.42} rx="1.5" fill="#CBD5E1" stroke={strokeColor} strokeWidth="0.9" />
          <line x1={-hw + 4} y1={hh - h * 0.28} x2={hw - 4} y2={hh - h * 0.28} stroke="#94A3B8" strokeWidth="0.8" strokeDasharray="3 2" />
        </g>
      );
    }

    case 'toilet': {
      const tankH = h * 0.3;
      return (
        <g>
          <rect x={-hw * 0.88} y={-hh} width={w * 0.88} height={tankH} rx="2" fill="#FFFFFF" stroke="#334155" strokeWidth="1.1" />
          <ellipse cx="0" cy={hh * 0.22} rx={hw * 0.78} ry={h * 0.34} fill="#FFFFFF" stroke="#334155" strokeWidth="1.1" />
          <ellipse cx="0" cy={hh * 0.26} rx={hw * 0.48} ry={h * 0.21} fill="#F1F5F9" stroke="#94A3B8" strokeWidth="0.8" />
        </g>
      );
    }

    case 'sink': {
      return (
        <g>
          <rect x={-hw} y={-hh} width={w} height={h} rx="2" fill="#F8FAFC" stroke="#334155" strokeWidth="1.1" />
          <ellipse cx="0" cy={h * 0.06} rx={w * 0.33} ry={h * 0.3} fill="#FFFFFF" stroke="#64748B" strokeWidth="0.9" />
          <circle cx="0" cy={-hh + h * 0.18} r={Math.max(1.5, Math.min(w, h) * 0.08)} fill="#475569" />
          <circle cx="0" cy={h * 0.06} r={Math.max(1.2, Math.min(w, h) * 0.06)} fill="#94A3B8" />
        </g>
      );
    }

    case 'car': {
      // Top-down modern sedan pointing RIGHT (+X)
      const rx = h * 0.22;
      return (
        <g>
          {/* Soft drop shadow */}
          <rect x={-hw + 2} y={-hh + 3} width={w} height={h} rx={rx} fill="rgba(15,23,42,0.22)" />
          {/* Side mirrors */}
          <rect x={w * 0.06} y={-hh - h * 0.06} width={w * 0.06} height={h * 0.08} rx="1.5" fill="#475569" />
          <rect x={w * 0.06} y={hh - h * 0.02} width={w * 0.06} height={h * 0.08} rx="1.5" fill="#475569" />
          {/* Body */}
          <rect x={-hw} y={-hh} width={w} height={h} rx={rx} fill="#E2E8F0" stroke="#1E293B" strokeWidth="1.35" />
          {/* Cabin glass outline */}
          <rect x={-w * 0.34} y={-h * 0.38} width={w * 0.56} height={h * 0.76} rx={h * 0.14} fill="#1E293B" fillOpacity="0.72" />
          {/* Roof panel */}
          <rect x={-w * 0.22} y={-h * 0.33} width={w * 0.34} height={h * 0.66} rx={h * 0.1} fill="#F1F5F9" stroke="#334155" strokeWidth="0.8" />
          {/* Windshield sheen */}
          <path d={`M ${w * 0.13} ${-h * 0.3} L ${w * 0.19} ${-h * 0.28} L ${w * 0.19} ${h * 0.28} L ${w * 0.13} ${h * 0.3} Z`} fill="#7DD3FC" fillOpacity="0.35" />
          {/* Hood creases */}
          <path d={`M ${w * 0.22} ${-h * 0.25} L ${w * 0.45} ${-h * 0.2} M ${w * 0.22} ${h * 0.25} L ${w * 0.45} ${h * 0.2}`} stroke="#94A3B8" strokeWidth="0.8" />
          {/* Headlights */}
          <rect x={hw - 3.5} y={-h * 0.34} width={3} height={h * 0.18} rx="1" fill="#FEF08A" />
          <rect x={hw - 3.5} y={h * 0.16} width={3} height={h * 0.18} rx="1" fill="#FEF08A" />
          {/* Taillights */}
          <rect x={-hw + 0.5} y={-h * 0.34} width={2.8} height={h * 0.18} rx="1" fill="#DC2626" />
          <rect x={-hw + 0.5} y={h * 0.16} width={2.8} height={h * 0.18} rx="1" fill="#DC2626" />
        </g>
      );
    }

    case 'shelf': {
      const bays = Math.max(2, Math.round(w / Math.max(14, h * 1.15)));
      const bayW = w / bays;
      return (
        <g>
          <rect x={-hw} y={-hh} width={w} height={h} fill="#F1F5F9" stroke="#334155" strokeWidth="1.2" />
          {Array.from({ length: bays }, (_, i) => {
            const x = -hw + i * bayW;
            return (
              <g key={i}>
                <line x1={x} y1={-hh} x2={x} y2={hh} stroke="#64748B" strokeWidth="0.9" />
                <line x1={x} y1={-hh} x2={x + bayW} y2={hh} stroke="#CBD5E1" strokeWidth="0.7" />
                <line x1={x + bayW} y1={-hh} x2={x} y2={hh} stroke="#CBD5E1" strokeWidth="0.7" />
              </g>
            );
          })}
          {/* Orange upright accents */}
          <rect x={-hw} y={-hh} width={2.5} height={h} fill="#D97706" />
          <rect x={hw - 2.5} y={-hh} width={2.5} height={h} fill="#D97706" />
        </g>
      );
    }

    case 'tree': {
      const r = Math.min(w, h) * 0.46;
      return (
        <g>
          <circle cx={r * 0.1} cy={r * 0.14} r={r} fill="rgba(15,23,42,0.16)" />
          <circle cx="0" cy="0" r={r} fill="#4D9A55" stroke="#2D6A35" strokeWidth="1.1" />
          <circle cx={-r * 0.25} cy={-r * 0.2} r={r * 0.56} fill="#6BB66B" fillOpacity="0.85" />
          <circle cx={r * 0.22} cy={-r * 0.22} r={r * 0.48} fill="#7EC87A" fillOpacity="0.8" />
          <circle cx={r * 0.1} cy={r * 0.24} r={r * 0.5} fill="#5AA85F" fillOpacity="0.75" />
          <circle cx="0" cy="0" r={Math.max(2, r * 0.16)} fill="#78350F" fillOpacity="0.75" />
        </g>
      );
    }

    case 'rack_2d': {
      return (
        <g>
          <rect x={-hw} y={-hh} width={w} height={h} rx="2" fill="#0F172A" stroke="#0284C7" strokeWidth="1.4" />
          <rect x={-hw + 2.5} y={-hh + 2.5} width={w - 5} height={h - 5} rx="1" fill="#1E293B" stroke="#334155" strokeWidth="0.8" />
          {/* Rack front ventilation bars + LED */}
          <line x1={-hw + 5} y1={-h * 0.18} x2={hw - 5} y2={-h * 0.18} stroke="#64748B" strokeWidth="1.1" />
          <line x1={-hw + 5} y1={0} x2={hw - 5} y2={0} stroke="#64748B" strokeWidth="1.1" />
          <line x1={-hw + 5} y1={h * 0.18} x2={hw - 5} y2={h * 0.18} stroke="#64748B" strokeWidth="1.1" />
          <circle cx={hw - 6} cy={hh - 5.5} r="1.6" fill="#22C55E" />
          <circle cx={hw - 10.5} cy={hh - 5.5} r="1.6" fill="#38BDF8" />
        </g>
      );
    }
  }
}

/**
 * Automatically snaps doors, double doors, windows, and gates onto the nearest room edge
 * or single wall segment, aligning their rotation angle cleanly to the wall.
 */
export function snapOpeningToNearestWall(
  x: number,
  y: number,
  kind: FloorSymbolKind,
  currentRotationDeg: number,
  walls: FloorWall[],
  maxDistPx = 22
): { x: number; y: number; rotationDeg: number; snapped: boolean } {
  const isOpening = kind === 'door' || kind === 'door_double' || kind === 'window' || kind === 'gate';
  if (!isOpening || walls.length === 0) {
    return { x, y, rotationDeg: currentRotationDeg, snapped: false };
  }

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

  let bestDist = maxDistPx;
  let best: { x: number; y: number; rotationDeg: number } | null = null;

  segs.forEach((s) => {
    const vx = s.x2 - s.x1;
    const vy = s.y2 - s.y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq < 1) return;
    const t = Math.max(0, Math.min(1, ((x - s.x1) * vx + (y - s.y1) * vy) / lenSq));
    const px = s.x1 + t * vx;
    const py = s.y1 + t * vy;
    const d = Math.hypot(x - px, y - py);
    if (d < bestDist) {
      bestDist = d;
      const deg = Math.round((((Math.atan2(vy, vx) * 180) / Math.PI) % 360 + 360) % 360);
      best = { x: px, y: py, rotationDeg: deg };
    }
  });

  if (!best) return { x, y, rotationDeg: currentRotationDeg, snapped: false };
  return { ...(best as { x: number; y: number; rotationDeg: number }), snapped: true };
}

export function FloorPropSvg({
  prop,
  pxPerM,
  selected,
  eraseHover,
}: {
  prop: FloorProp;
  pxPerM: number;
  selected?: boolean;
  eraseHover?: boolean;
}) {
  const w = Math.max(12, prop.widthM * pxPerM);
  const h = Math.max(6, prop.heightM * pxPerM);
  return (
    <g transform={`rotate(${prop.rotationDeg || 0})`}>
      <g transform={prop.flipX ? 'scale(-1, 1)' : undefined}>
        <FloorPropArtwork kind={prop.kind} w={w} h={h} strokeColor={eraseHover ? '#DC2626' : '#334155'} />
      </g>
      {selected || eraseHover ? (
        <rect
          x={-w / 2 - 4}
          y={-h / 2 - 4}
          width={w + 8}
          height={h + 8}
          rx="3"
          fill={eraseHover ? 'rgba(220,38,38,0.16)' : 'rgba(2,132,199,0.06)'}
          stroke={eraseHover ? '#DC2626' : '#0284C7'}
          strokeWidth={eraseHover ? 2 : 1.5}
          strokeDasharray={eraseHover ? undefined : '4 2.5'}
          pointerEvents="none"
        />
      ) : null}
    </g>
  );
}

/** Small crisp icon preview for the Furniture & Doors library cards */
export function SymbolPreviewSvg({ kind }: { kind: FloorSymbolKind }) {
  const item = getSymbolCatalogItem(kind);
  const maxDim = Math.max(item.defaultWidthM, item.defaultHeightM);
  const scale = 34 / Math.max(0.5, maxDim);
  const w = Math.max(16, item.defaultWidthM * scale);
  const h = Math.max(8, item.defaultHeightM * scale);
  return (
    <svg width="48" height="36" viewBox="-26 -20 52 40" className="shrink-0">
      <FloorPropArtwork kind={kind} w={Math.min(44, w)} h={Math.min(32, h)} />
    </svg>
  );
}

/**
 * Clean architectural dimension lines (Brazilian decimal comma: 4,00 m) placed along
 * each room's top and right edges. Zero overlap with equipment markers.
 */
export function RoomDimensionsSvg({
  walls,
  mPerPx,
  wallThicknessPx = 6,
}: {
  walls: FloorWall[];
  mPerPx: number;
  wallThicknessPx?: number;
}) {
  const rooms = walls.filter((w) => w.kind === 'room');
  if (rooms.length === 0) return null;
  const off = Math.max(15, wallThicknessPx + 10);
  const innerOff = Math.max(12, wallThicknessPx / 2 + 10);

  return (
    <g pointerEvents="none">
      {rooms.map((r) => {
        const x = Math.min(r.x1, r.x2);
        const y = Math.min(r.y1, r.y2);
        const rw = Math.abs(r.x2 - r.x1);
        const rh = Math.abs(r.y2 - r.y1);
        if (rw < 30 || rh < 30) return null;
        const wText = `${formatNumberBR(rw * mPerPx, 2)}`;
        const hText = `${formatNumberBR(rh * mPerPx, 2)}`;
        const dimColor = '#334155';

        // Check whether another room sits close to this room's right or top edge
        const hasRightNeighbor = rooms.some((o) => {
          if (o.id === r.id) return false;
          const ox1 = Math.min(o.x1, o.x2);
          const oy1 = Math.min(o.y1, o.y2);
          const oy2 = Math.max(o.y1, o.y2);
          const verticalOverlap = Math.min(y + rh, oy2) - Math.max(y, oy1) > 10;
          return verticalOverlap && ox1 >= x + rw - 8 && ox1 <= x + rw + off + 14;
        });
        const hasTopNeighbor = rooms.some((o) => {
          if (o.id === r.id) return false;
          const ox1 = Math.min(o.x1, o.x2);
          const ox2 = Math.max(o.x1, o.x2);
          const oy2 = Math.max(o.y1, o.y2);
          const horizontalOverlap = Math.min(x + rw, ox2) - Math.max(x, ox1) > 10;
          return horizontalOverlap && oy2 <= y + 8 && oy2 >= y - off - 14;
        });

        const topY = hasTopNeighbor ? y + innerOff : y - off;
        const rightX = hasRightNeighbor ? x + rw - innerOff : x + rw + off;

        return (
          <g key={`dim-${r.id}`}>
            {/* Top width dimension */}
            <line x1={x + 4} y1={topY} x2={x + rw - 4} y2={topY} stroke={dimColor} strokeWidth="0.65" strokeOpacity="0.8" />
            <line x1={x + 4} y1={topY - 2.8} x2={x + 4} y2={topY + 2.8} stroke={dimColor} strokeWidth="0.8" />
            <line x1={x + rw - 4} y1={topY - 2.8} x2={x + rw - 4} y2={topY + 2.8} stroke={dimColor} strokeWidth="0.8" />
            <rect
              x={x + rw / 2 - 15}
              y={topY - 5.5}
              width="30"
              height="10.5"
              rx="2"
              fill="rgba(255,255,255,0.96)"
              stroke="#E2E8F0"
              strokeWidth="0.6"
            />
            <text
              x={x + rw / 2}
              y={topY + 2.1}
              textAnchor="middle"
              fontSize="6.9"
              fontWeight="700"
              fill="#0F172A"
              fontFamily="IBM Plex Mono, monospace"
            >
              {wText}
            </text>

            {/* Right height dimension (shifted cleanly away from adjacent walls/door arcs) */}
            <line x1={rightX} y1={y + 4} x2={rightX} y2={y + rh - 4} stroke={dimColor} strokeWidth="0.65" strokeOpacity="0.8" />
            <line x1={rightX - 2.8} y1={y + 4} x2={rightX + 2.8} y2={y + 4} stroke={dimColor} strokeWidth="0.8" />
            <line x1={rightX - 2.8} y1={y + rh - 4} x2={rightX + 2.8} y2={y + rh - 4} stroke={dimColor} strokeWidth="0.8" />
            <g transform={`translate(${rightX}, ${y + rh / 2}) rotate(90)`}>
              <rect
                x="-15"
                y="-5.5"
                width="30"
                height="10.5"
                rx="2"
                fill="rgba(255,255,255,0.96)"
                stroke="#E2E8F0"
                strokeWidth="0.6"
              />
              <text
                y="2.1"
                textAnchor="middle"
                fontSize="6.9"
                fontWeight="700"
                fill="#0F172A"
                fontFamily="IBM Plex Mono, monospace"
              >
                {hText}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}
