import type { RefObject } from 'react';
import { CABLE_CHANNEL_LIMIT_M, CABLE_PERMANENT_LIMIT_M } from '../../engine/calculations';
import {
  buildFovPath,
  formatCameraShortCode,
  getRoomPreset,
  getWallSegments,
} from '../../lib/floorPlanUtils';
import { formatNumberBR } from '../../lib/formatters';
import type { ProjectRecord } from '../../types/project';
import { DEFAULT_ICON_SCALE, FloorPlanMarkerSvg, LegendMiniIcon } from './FloorPlanMarkerSvg';

/**
 * Clean, print-grade SVG renderer for the floor plan used offscreen by the PDF Export Center.
 * Uses the exact same crisp SVG vector markers (Bullet, Dome, PTZ, RJ45, Electrical, Switch,
 * Rack, NVR) and optional photo markers as the interactive Smart Plan canvas.
 */
export function FloorPlanExportSvg({
  project,
  bgDataUrl,
  svgRef,
}: {
  project: ProjectRecord;
  bgDataUrl?: string | null;
  svgRef: RefObject<SVGSVGElement | null>;
}) {
  const fp = project.floorPlan;
  const mPerPx = fp.scaleMetersPerPx && fp.scaleMetersPerPx > 0 ? fp.scaleMetersPerPx : 0.04;
  const slackPercent = Math.max(0, project.cabling.slackPercent || 0);
  const slackFactor = 1 + slackPercent / 100;
  const iconScale = fp.iconScale ?? DEFAULT_ICON_SCALE;
  const fovMode = fp.fovMode ?? 'selected';
  const showAllFovInPrint = fp.layers.fov && fp.layers.cameras && fovMode === 'all';

  const wallSegs = getWallSegments(fp.walls);
  const camNodes = fp.nodes.filter((n) => n.type === 'camera');
  const camShortMap = new Map<string, string>();
  camNodes.forEach((n, idx) => camShortMap.set(n.id, formatCameraShortCode(n, idx)));

  const bulletCount = camNodes.filter((n) => !n.cameraType || n.cameraType === 'Bullet' || n.cameraType === 'LPR' || n.cameraType === 'Turret' || n.cameraType === 'Panorâmica').length;
  const domeCount = camNodes.filter((n) => n.cameraType === 'Dome').length;
  const ptzCount = camNodes.filter((n) => n.cameraType === 'PTZ').length;
  const netPointCount = fp.nodes.filter((n) => n.type === 'point').length;
  const elecPointCount = fp.nodes.filter((n) => n.type === 'electrical').length;
  const swCount = fp.nodes.filter((n) => n.type === 'switch').length;
  const rackCount = fp.nodes.filter((n) => n.type === 'rack').length;
  const nvrCount = fp.nodes.filter((n) => n.type === 'nvr').length;

  const legendH = 60;
  const totalH = fp.height + legendH;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${fp.width} ${totalH}`}
      width={fp.width}
      height={totalH}
      xmlns="http://www.w3.org/2000/svg"
      style={{ background: '#FFFFFF' }}
    >
      <defs>
        <pattern
          id="exp-fp-grid"
          width={fp.gridSizePx || 20}
          height={fp.gridSizePx || 20}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${fp.gridSizePx || 20} 0 L 0 0 0 ${fp.gridSizePx || 20}`}
            fill="none"
            stroke="#CBD5E1"
            strokeOpacity={bgDataUrl ? 0.35 : 0.7}
            strokeWidth="0.7"
          />
        </pattern>
        <clipPath id="exp-plan-clip">
          <rect x="0" y="0" width={fp.width} height={fp.height} />
        </clipPath>
      </defs>

      <rect x="0" y="0" width={fp.width} height={totalH} fill="#FFFFFF" />

      {/* Background Image */}
      {bgDataUrl ? (
        <image
          href={bgDataUrl}
          x="0"
          y="0"
          width={fp.width}
          height={fp.height}
          preserveAspectRatio="xMidYMid meet"
          opacity="0.92"
        />
      ) : null}

      {/* Soft Grid */}
      {fp.layers.grid ? (
        <rect x="0" y="0" width={fp.width} height={fp.height} fill="url(#exp-fp-grid)" />
      ) : null}

      {/* Outer plan border */}
      <rect x="1" y="1" width={fp.width - 2} height={fp.height - 2} fill="none" stroke="#CBD5E1" strokeWidth="1.8" />

      {/* Rooms & Walls */}
      {fp.walls.map((w) => {
        if (w.kind === 'room') {
          const x = Math.min(w.x1, w.x2);
          const y = Math.min(w.y1, w.y2);
          const rw = Math.abs(w.x2 - w.x1);
          const rh = Math.abs(w.y2 - w.y1);
          const preset = getRoomPreset(w.roomType);
          const fill = bgDataUrl ? 'rgba(241,245,249,0.18)' : w.color || preset.color;
          return (
            <g key={w.id}>
              <rect
                x={x}
                y={y}
                width={rw}
                height={rh}
                fill={fill}
                stroke={preset.stroke}
                strokeWidth="2.2"
              />
              {rw >= 65 && rh >= 40 ? (
                <text
                  x={x + rw / 2}
                  y={y + rh - 9}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill="#475569"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {formatNumberBR(rw * mPerPx, 1)} × {formatNumberBR(rh * mPerPx, 1)} m
                </text>
              ) : null}
            </g>
          );
        }

        const segLenM = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * mPerPx;
        const mx = (w.x1 + w.x2) / 2;
        const my = (w.y1 + w.y2) / 2;
        return (
          <g key={w.id}>
            <line
              x1={w.x1}
              y1={w.y1}
              x2={w.x2}
              y2={w.y2}
              stroke="#0F172A"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {segLenM >= 1.5 ? (
              <g transform={`translate(${mx}, ${my - 8})`}>
                <rect x="-21" y="-6.5" width="42" height="11" rx="2" fill="rgba(255,255,255,0.9)" stroke="#CBD5E1" strokeWidth="0.6" />
                <text
                  y="1.6"
                  textAnchor="middle"
                  fontSize="7.2"
                  fontWeight="600"
                  fill="#334155"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {formatNumberBR(segLenM, 1)} m
                </text>
              </g>
            ) : null}
          </g>
        );
      })}

      {/* Camera FOV Cones (subtle, clipped strictly inside plan bounds, shown when mode is 'all') */}
      {showAllFovInPrint ? (
        <g clipPath="url(#exp-plan-clip)">
          {camNodes.map((n) => {
            const { path } = buildFovPath(n, fp.scaleMetersPerPx, wallSegs);
            return (
              <path
                key={`exp-fov-${n.id}`}
                d={path}
                fill="rgba(14,165,233,0.12)"
                stroke="rgba(2,132,199,0.45)"
                strokeWidth="1"
              />
            );
          })}
        </g>
      ) : null}

      {/* Cables */}
      {fp.cables.map((c) => {
        const d = c.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
        const mid = c.points[Math.floor(c.points.length / 2)] || c.points[0];
        const withSlack =
          c.category === 'Fibra Óptica' ? c.estimatedLengthM : Number((c.estimatedLengthM * slackFactor).toFixed(1));
        const crit = c.category !== 'Fibra Óptica' && withSlack > CABLE_CHANNEL_LIMIT_M;
        const warn = c.category !== 'Fibra Óptica' && withSlack > CABLE_PERMANENT_LIMIT_M;
        const stroke = crit ? '#DC2626' : c.color || '#0284C7';
        return (
          <g key={c.id}>
            <path
              d={d}
              fill="none"
              stroke={stroke}
              strokeWidth={c.category === 'Fibra Óptica' ? 2.6 : 1.9}
              strokeDasharray={c.category === 'Fibra Óptica' ? '7 4' : undefined}
            />
            {mid ? (
              <g transform={`translate(${mid.x}, ${mid.y - 7})`}>
                <rect
                  x="-28"
                  y="-7"
                  width="56"
                  height="11.5"
                  rx="2.2"
                  fill={crit ? '#FEF2F2' : warn ? '#FFFBEB' : '#FFFFFF'}
                  stroke={crit ? '#DC2626' : warn ? '#D97706' : stroke}
                  strokeWidth="0.7"
                />
                <text
                  y="1.5"
                  textAnchor="middle"
                  fontSize="7"
                  fontWeight="600"
                  fill={crit ? '#DC2626' : warn ? '#92400E' : '#0B1B34'}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {formatNumberBR(withSlack, 1)} m
                </text>
              </g>
            ) : null}
          </g>
        );
      })}

      {/* Nodes: crisp vector icons or custom photos */}
      {fp.nodes.map((n) => {
        const isCam = n.type === 'camera';
        if (isCam && !fp.layers.cameras) return null;
        if (!isCam && !fp.layers.infra) return null;
        const badgeLabel = isCam ? camShortMap.get(n.id) || n.code : n.code;
        return (
          <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
            <FloorPlanMarkerSvg
              node={n}
              scale={iconScale}
              showLabel={fp.layers.labels}
              labelText={badgeLabel}
              clipPrefix="exp-m"
            />
          </g>
        );
      })}

      {/* Room labels positioned clearly away from equipment icons */}
      {fp.walls
        .filter((w) => w.kind === 'room' && w.label)
        .map((w) => {
          const x = Math.min(w.x1, w.x2);
          const y = Math.min(w.y1, w.y2);
          const rw = Math.abs(w.x2 - w.x1);
          const labelText = w.label || '';
          const approxW = Math.min(Math.max(88, labelText.length * 6.5 + 16), Math.max(88, rw - 20));
          let lx = x + 14;
          let ly = y + 22;
          const blocking = fp.nodes.find(
            (n) =>
              n.x >= x - 12 &&
              n.x <= lx + Math.min(approxW, 170) &&
              n.y >= y - 12 &&
              n.y <= ly + 22
          );
          if (blocking) {
            if (blocking.x + 36 + approxW < x + rw) {
              lx = blocking.x + 36;
              ly = Math.max(y + 22, blocking.y + 4);
            } else {
              ly = blocking.y + 34;
            }
          }
          lx = Math.max(12, lx);
          ly = Math.max(20, ly);
          return (
            <g key={`exp-lbl-${w.id}`}>
              <rect
                x={lx - 5}
                y={ly - 12}
                width={approxW}
                height={18}
                rx="3.5"
                fill="rgba(255,255,255,0.94)"
                stroke="#CBD5E1"
                strokeWidth="0.8"
              />
              <text
                x={lx + 2}
                y={ly + 0.5}
                fontSize="10.5"
                fontWeight="700"
                fill="#1E293B"
                fontFamily="Public Sans, Helvetica, sans-serif"
              >
                {labelText}
              </text>
            </g>
          );
        })}

      {/* Free Text Notes */}
      {fp.texts.map((t) => (
        <text
          key={t.id}
          transform={`translate(${t.x}, ${t.y}) rotate(${t.rotationDeg || 0})`}
          fontSize={t.fontSize || 12}
          fontWeight="600"
          fill={t.color || '#334155'}
          fontFamily="Public Sans, Helvetica, sans-serif"
        >
          {t.text}
        </text>
      ))}

      {/* Clean Print Legend Strip at bottom matching exact canvas icons */}
      <g transform={`translate(0, ${fp.height})`}>
        <rect x="0" y="0" width={fp.width} height={legendH} fill="#F8FAFC" />
        <line x1="0" y1="0" x2={fp.width} y2="0" stroke="#CBD5E1" strokeWidth="1.4" />
        <text x="16" y="21" fontSize="9" fontWeight="700" fill="#475569" fontFamily="Public Sans, Helvetica, sans-serif">
          LEGENDA:
        </text>

        {(() => {
          const items: { kind: 'bullet' | 'dome' | 'ptz' | 'point' | 'electrical' | 'switch' | 'rack' | 'nvr'; label: string }[] = [
            { kind: 'bullet', label: `Bullet (${bulletCount})` },
            { kind: 'dome', label: `Dome (${domeCount})` },
            { kind: 'ptz', label: `PTZ (${ptzCount})` },
            { kind: 'point', label: `Rede RJ45 (${netPointCount})` },
            { kind: 'electrical', label: `Elétrico (${elecPointCount})` },
            { kind: 'switch', label: `Switch (${swCount})` },
            { kind: 'rack', label: `Rack (${rackCount})` },
            { kind: 'nvr', label: `NVR (${nvrCount})` },
          ];
          const startX = 82;
          const stepX = Math.min(118, Math.max(88, (fp.width - 260) / items.length));
          return items.map((it, idx) => (
            <g key={it.kind} transform={`translate(${startX + idx * stepX}, 17)`}>
              <LegendMiniIcon kind={it.kind} sizeScale={0.58} />
              <text x="13" y="3.5" fontSize="9.2" fontWeight="600" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
                {it.label}
              </text>
            </g>
          ));
        })()}

        {/* Right summary */}
        <text
          x={fp.width - 16}
          y="21"
          textAnchor="end"
          fontSize="9"
          fontWeight="600"
          fill="#334155"
          fontFamily="IBM Plex Mono, monospace"
        >
          {formatNumberBR(fp.width * mPerPx, 1)} × {formatNumberBR(fp.height * mPerPx, 1)} m · Folga {formatNumberBR(slackPercent, 0)}%
        </text>

        {/* Second subtle line: Cables + Project info */}
        <g transform="translate(16, 44)">
          <line x1="0" y1="-3" x2="18" y2="-3" stroke="#0284C7" strokeWidth="2.2" />
          <text x="23" y="0" fontSize="8.5" fill="#475569" fontFamily="Public Sans, Helvetica, sans-serif">
            UTP
          </text>
          <line x1="50" y1="-3" x2="68" y2="-3" stroke="#7C3AED" strokeWidth="2.2" strokeDasharray="5 3" />
          <text x="73" y="0" fontSize="8.5" fill="#475569" fontFamily="Public Sans, Helvetica, sans-serif">
            Fibra
          </text>
          <text x="108" y="0" fontSize="8.5" fill="#64748B" fontFamily="Public Sans, Helvetica, sans-serif">
            · Projeto: {project.projectTitle || '—'} · Cliente: {project.companyName || project.clientName || '—'} · Locação ilustrativa sujeita a conferência em campo.
          </text>
        </g>
      </g>
    </svg>
  );
}
