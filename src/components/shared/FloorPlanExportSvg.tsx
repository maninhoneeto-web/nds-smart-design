import type { RefObject } from 'react';
import { CABLE_CHANNEL_LIMIT_M, CABLE_PERMANENT_LIMIT_M } from '../../engine/calculations';
import {
  buildFovPath,
  formatCameraShortCode,
  getRoomPreset,
  getWallSegments,
} from '../../lib/floorPlanUtils';
import { formatNumberBR } from '../../lib/formatters';
import type { FloorPlanSheet, ProjectRecord } from '../../types/project';
import {
  DEFAULT_ICON_SCALE,
  FloorPlanMarkerSvg,
  LegendMiniIcon,
} from './FloorPlanMarkerSvg';
import {
  FloorPropSvg,
  FloorTextureDefs,
  RoomDimensionsSvg,
  getFloorTexturePatternId,
  inferFloorTexture,
} from './FloorPlanArchitecturalSvg';

/**
 * Clean, print-grade SVG renderer for the floor plan used offscreen by the PDF Export Center.
 * Uses the exact same crisp SVG vector markers (Bullet, Dome, PTZ, RJ45, Electrical, Switch,
 * Rack, NVR) and humanized 2D textures/furniture as the interactive Smart Plan canvas.
 */
export function FloorPlanExportSvg({
  project,
  sheet,
  bgDataUrl,
  svgRef,
}: {
  project: ProjectRecord;
  sheet?: FloorPlanSheet;
  bgDataUrl?: string | null;
  svgRef: ((el: SVGSVGElement | null) => void) | RefObject<SVGSVGElement | null>;
}) {
  const fp = sheet || project.floorPlan;
  const uid = (sheet?.id || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
  const gridPatternId = `exp-fp-grid-${uid}`;
  const clipPlanId = `exp-plan-clip-${uid}`;
  const texPrefix = `exp-${uid}`;
  const mPerPx = fp.scaleMetersPerPx && fp.scaleMetersPerPx > 0 ? fp.scaleMetersPerPx : 0.04;
  const pxPerM = 1 / mPerPx;
  const slackPercent = Math.max(0, project.cabling.slackPercent || 0);
  const slackFactor = 1 + slackPercent / 100;
  const iconScale = fp.iconScale ?? DEFAULT_ICON_SCALE;
  const fovMode = fp.fovMode ?? 'selected';
  const showAllFovInPrint = fp.layers.fov && fp.layers.cameras && fovMode === 'all';
  const isHumanized = fp.renderStyle === 'humanized';
  const wallThick = fp.wallThicknessPx ?? (isHumanized ? 6 : 4);
  const showProps = (fp.layers.props ?? true) && isHumanized;
  const showDims = Boolean(fp.showDimensions) && (fp.layers.dimensions ?? true);
  const propsList = fp.props || [];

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

  const legendH = 64;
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
          id={gridPatternId}
          width={fp.gridSizePx || 20}
          height={fp.gridSizePx || 20}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${fp.gridSizePx || 20} 0 L 0 0 0 ${fp.gridSizePx || 20}`}
            fill="none"
            stroke="#CBD5E1"
            strokeOpacity={bgDataUrl ? 0.28 : isHumanized ? 0.28 : 0.7}
            strokeWidth="0.7"
          />
        </pattern>
        <clipPath id={clipPlanId}>
          <rect x="0" y="0" width={fp.width} height={fp.height} />
        </clipPath>
        <FloorTextureDefs prefix={texPrefix} />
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
        <rect x="0" y="0" width={fp.width} height={fp.height} fill={`url(#${gridPatternId})`} />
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
          const tex = w.floorTexture || inferFloorTexture(w.roomType);
          const fill = bgDataUrl
            ? 'rgba(241,245,249,0.18)'
            : isHumanized
            ? `url(#${getFloorTexturePatternId(texPrefix, tex)})`
            : w.color || preset.color;
          const roomStroke = isHumanized ? '#1E293B' : preset.stroke;
          return (
            <g key={w.id}>
              <rect
                x={x}
                y={y}
                width={rw}
                height={rh}
                fill={fill}
                stroke={roomStroke}
                strokeWidth={isHumanized ? wallThick : 2.2}
                strokeLinejoin="miter"
              />
              {!showDims && rw >= 65 && rh >= 40 ? (
                <text
                  x={x + rw / 2}
                  y={y + rh - 9}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill={isHumanized && tex === 'asfalto' ? '#F8FAFC' : '#475569'}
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
              stroke={isHumanized ? '#1E293B' : '#0F172A'}
              strokeWidth={wallThick}
              strokeLinecap={isHumanized ? 'square' : 'round'}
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

      {/* 2D Architecture & Furniture Props Layer (above floors/walls, below cables & cameras) */}
      {showProps && propsList.length > 0 ? (
        <g>
          {propsList.map((prop) => (
            <g key={prop.id} transform={`translate(${prop.x}, ${prop.y})`}>
              <FloorPropSvg prop={prop} pxPerM={pxPerM} />
            </g>
          ))}
        </g>
      ) : null}

      {/* Automatic Architectural Room Dimensions */}
      {showDims ? (
        <RoomDimensionsSvg walls={fp.walls} mPerPx={mPerPx} wallThicknessPx={wallThick} />
      ) : null}

      {/* Camera FOV Cones (subtle, clipped strictly inside plan bounds, shown when mode is 'all') */}
      {showAllFovInPrint ? (
        <g clipPath={`url(#${clipPlanId})`}>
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
              clipPrefix={`exp-m-${uid}`}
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
          const rh = Math.abs(w.y2 - w.y1);
          const rawLabel = w.label || '';
          const labelText = isHumanized ? rawLabel.toUpperCase() : rawLabel;

          if (isHumanized) {
            const fontSize = rw < 90 ? 8 : rw < 140 ? 9.5 : 10.5;
            const charW = fontSize * 0.62;
            const pillW = Math.min(Math.max(52, labelText.length * charW + 14), Math.max(46, rw - 12));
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
              <g key={`exp-lbl-${w.id}`}>
                <rect
                  x={cx - pillW / 2}
                  y={cy - 9}
                  width={pillW}
                  height={17}
                  rx="3"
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
                  fontFamily="Public Sans, Helvetica, sans-serif"
                >
                  {labelText}
                </text>
              </g>
            );
          }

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

      {/* Clean 2-row Print Legend Strip at bottom: row 1 = icons only, row 2 = cables + project + scale/dimensions */}
      <g transform={`translate(0, ${fp.height})`}>
        <rect x="0" y="0" width={fp.width} height={legendH} fill="#F8FAFC" />
        <line x1="0" y1="0" x2={fp.width} y2="0" stroke="#CBD5E1" strokeWidth="1.4" />

        {/* Row 1: LEGENDA + 8 mini equipment icons spread evenly across full width */}
        <text x="16" y="20" fontSize="8.5" fontWeight="700" fill="#475569" fontFamily="Public Sans, Helvetica, sans-serif">
          LEGENDA:
        </text>
        {(() => {
          const items: { kind: 'bullet' | 'dome' | 'ptz' | 'point' | 'electrical' | 'switch' | 'rack' | 'nvr'; label: string }[] = [
            { kind: 'bullet', label: `Bullet (${bulletCount})` },
            { kind: 'dome', label: `Dome (${domeCount})` },
            { kind: 'ptz', label: `PTZ (${ptzCount})` },
            { kind: 'point', label: `RJ45 (${netPointCount})` },
            { kind: 'electrical', label: `Elétrico (${elecPointCount})` },
            { kind: 'switch', label: `Switch (${swCount})` },
            { kind: 'rack', label: `Rack (${rackCount})` },
            { kind: 'nvr', label: `NVR (${nvrCount})` },
          ];
          const startX = 74;
          const availW = Math.max(320, fp.width - startX - 18);
          const stepX = Math.min(126, availW / items.length);
          const fontSize = stepX < 84 ? 7.6 : stepX < 96 ? 8.2 : 8.9;
          return items.map((it, idx) => (
            <g key={it.kind} transform={`translate(${startX + idx * stepX}, 17)`}>
              <LegendMiniIcon kind={it.kind} sizeScale={stepX < 84 ? 0.5 : 0.56} />
              <text x="11.5" y="3.2" fontSize={fontSize} fontWeight="600" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
                {it.label}
              </text>
            </g>
          ));
        })()}

        <line x1="16" y1="32" x2={fp.width - 16} y2="32" stroke="#E2E8F0" strokeWidth="0.9" />

        {/* Row 2: Cables + Project/Client (left) and Dimensions/Scale (right) — never overlaps */}
        <g transform="translate(16, 49)">
          <line x1="0" y1="-3" x2="16" y2="-3" stroke="#0284C7" strokeWidth="2.2" />
          <text x="20" y="0" fontSize="8.2" fill="#475569" fontFamily="Public Sans, Helvetica, sans-serif">
            UTP
          </text>
          <line x1="44" y1="-3" x2="60" y2="-3" stroke="#7C3AED" strokeWidth="2.2" strokeDasharray="5 3" />
          <text x="64" y="0" fontSize="8.2" fill="#475569" fontFamily="Public Sans, Helvetica, sans-serif">
            Fibra
          </text>
          <text x="95" y="0" fontSize="8.1" fill="#64748B" fontFamily="Public Sans, Helvetica, sans-serif">
            {(() => {
              const info = `· ${sheet?.name ? `Planta: ${sheet.name} · ` : ''}Projeto: ${project.projectTitle || '—'} · Cliente: ${project.companyName || project.clientName || '—'}`;
              const maxChars = Math.max(24, Math.floor((fp.width - 310) / 4.3));
              return info.length > maxChars ? `${info.slice(0, maxChars - 1)}…` : info;
            })()}
          </text>
        </g>

        <text
          x={fp.width - 16}
          y="49"
          textAnchor="end"
          fontSize="8.5"
          fontWeight="600"
          fill="#334155"
          fontFamily="IBM Plex Mono, monospace"
        >
          {formatNumberBR(fp.width * mPerPx, 1)} × {formatNumberBR(fp.height * mPerPx, 1)} m · Folga {formatNumberBR(slackPercent, 0)}%
        </text>
      </g>
    </svg>
  );
}
