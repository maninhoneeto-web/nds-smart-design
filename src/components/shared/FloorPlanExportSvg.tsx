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

/**
 * Clean, print-grade SVG renderer for the floor plan used offscreen by the PDF Export Center.
 * Renders environments, dimensions, raycast FOV cones, cables, numbered cameras (C01, C02...),
 * infrastructure icons, and a clean legend strip without selection handles or editor chrome.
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

  const wallSegs = getWallSegments(fp.walls);
  const camNodes = fp.nodes.filter((n) => n.type === 'camera');
  const camShortMap = new Map<string, string>();
  camNodes.forEach((n, idx) => camShortMap.set(n.id, formatCameraShortCode(n, idx)));

  const legendH = 54;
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
            stroke="#E2E8F0"
            strokeWidth="0.8"
          />
        </pattern>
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

      {/* Grid */}
      {fp.layers.grid && !bgDataUrl ? (
        <rect x="0" y="0" width={fp.width} height={fp.height} fill="url(#exp-fp-grid)" />
      ) : null}

      {/* Outer plan border */}
      <rect x="1" y="1" width={fp.width - 2} height={fp.height - 2} fill="none" stroke="#CBD5E1" strokeWidth="2" />

      {/* Rooms & Walls */}
      {fp.walls.map((w) => {
        if (w.kind === 'room') {
          const x = Math.min(w.x1, w.x2);
          const y = Math.min(w.y1, w.y2);
          const rw = Math.abs(w.x2 - w.x1);
          const rh = Math.abs(w.y2 - w.y1);
          const preset = getRoomPreset(w.roomType);
          const fill = bgDataUrl ? 'rgba(241,245,249,0.22)' : w.color || preset.color;
          return (
            <g key={w.id}>
              <rect
                x={x}
                y={y}
                width={rw}
                height={rh}
                fill={fill}
                stroke={preset.stroke}
                strokeWidth="2.5"
              />
              {rw >= 65 && rh >= 40 ? (
                <text
                  x={x + rw / 2}
                  y={y + rh - 10}
                  textAnchor="middle"
                  fontSize="10"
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
              strokeWidth="4.4"
              strokeLinecap="round"
            />
            {segLenM >= 1.5 ? (
              <g transform={`translate(${mx}, ${my - 9})`}>
                <rect x="-23" y="-7.5" width="46" height="12" rx="2.5" fill="rgba(255,255,255,0.9)" stroke="#CBD5E1" strokeWidth="0.6" />
                <text
                  y="1.5"
                  textAnchor="middle"
                  fontSize="7.8"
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

      {/* Camera FOV Cones */}
      {camNodes.map((n) => {
        const { path } = buildFovPath(n, fp.scaleMetersPerPx, wallSegs);
        return (
          <path
            key={`exp-fov-${n.id}`}
            d={path}
            fill="rgba(14,165,233,0.18)"
            stroke="rgba(2,132,199,0.55)"
            strokeWidth="1.2"
          />
        );
      })}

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
              strokeWidth={c.category === 'Fibra Óptica' ? 3 : 2.2}
              strokeDasharray={c.category === 'Fibra Óptica' ? '8 4' : undefined}
            />
            {mid ? (
              <g transform={`translate(${mid.x}, ${mid.y - 8})`}>
                <rect
                  x="-34"
                  y="-8.5"
                  width="68"
                  height="13.5"
                  rx="2.5"
                  fill={crit ? '#FEF2F2' : warn ? '#FFFBEB' : '#FFFFFF'}
                  stroke={crit ? '#DC2626' : warn ? '#D97706' : stroke}
                  strokeWidth="0.8"
                />
                <text
                  y="1"
                  textAnchor="middle"
                  fontSize="7.6"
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

      {/* Nodes: Cameras (C01, C02...), Switches, Rack, NVR, Points */}
      {fp.nodes.map((n) => {
        const isCam = n.type === 'camera';
        const badgeLabel = isCam ? camShortMap.get(n.id) || n.code : n.code;
        return (
          <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
            {isCam ? (
              <g>
                <circle r="13" fill="#0B1B34" stroke="#FFFFFF" strokeWidth="2.2" />
                <g transform={`rotate(${n.rotationDeg})`}>
                  <polygon points="10,-5.5 21,0 10,5.5" fill="#0284C7" />
                </g>
                <text
                  y="3.5"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  fill="#FFFFFF"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {badgeLabel}
                </text>
              </g>
            ) : n.type === 'switch' ? (
              <g>
                <rect x="-16" y="-12" width="32" height="24" rx="4" fill="#13294B" stroke="#FFFFFF" strokeWidth="2" />
                <text y="3.5" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">
                  SW
                </text>
              </g>
            ) : n.type === 'rack' ? (
              <g>
                <rect x="-14" y="-17" width="28" height="34" rx="3" fill="#0B1B34" stroke="#FFFFFF" strokeWidth="2" />
                <line x1="-8" y1="-8" x2="8" y2="-8" stroke="#38BDF8" strokeWidth="1.6" />
                <line x1="-8" y1="0" x2="8" y2="0" stroke="#38BDF8" strokeWidth="1.6" />
                <line x1="-8" y1="8" x2="8" y2="8" stroke="#38BDF8" strokeWidth="1.6" />
              </g>
            ) : n.type === 'nvr' ? (
              <g>
                <rect x="-18" y="-11" width="36" height="22" rx="3" fill="#059669" stroke="#FFFFFF" strokeWidth="2" />
                <text y="3.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">
                  NVR
                </text>
              </g>
            ) : (
              <g>
                <circle r="9" fill="#64748B" stroke="#FFFFFF" strokeWidth="2" />
                <text y="3.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF">
                  P
                </text>
              </g>
            )}

            {/* Clean label below node for infra / compact camera caption */}
            {!isCam ? (
              <g transform="translate(0, 23)">
                <rect x="-26" y="-8" width="52" height="13" rx="2" fill="rgba(255,255,255,0.95)" stroke="#CBD5E1" strokeWidth="0.7" />
                <text y="1" textAnchor="middle" fontSize="7.8" fontWeight="700" fill="#0B1B34" fontFamily="IBM Plex Mono, monospace">
                  {badgeLabel}
                </text>
              </g>
            ) : null}
          </g>
        );
      })}

      {/* Room labels positioned clearly away from camera icons */}
      {fp.walls
        .filter((w) => w.kind === 'room' && w.label)
        .map((w) => {
          const x = Math.min(w.x1, w.x2);
          const y = Math.min(w.y1, w.y2);
          const rw = Math.abs(w.x2 - w.x1);
          const labelText = w.label || '';
          const approxW = Math.min(Math.max(96, labelText.length * 7 + 18), Math.max(96, rw - 24));
          let lx = x + 16;
          let ly = y + 26;
          const blocking = fp.nodes.find(
            (n) =>
              n.x >= x - 16 &&
              n.x <= lx + Math.min(approxW, 180) &&
              n.y >= y - 16 &&
              n.y <= ly + 26
          );
          if (blocking) {
            if (blocking.x + 56 + approxW < x + rw) {
              lx = blocking.x + 56;
              ly = Math.max(y + 26, blocking.y + 4);
            } else {
              ly = blocking.y + 46;
            }
          }
          lx = Math.max(14, lx);
          ly = Math.max(22, ly);
          return (
            <g key={`exp-lbl-${w.id}`}>
              <rect
                x={lx - 6}
                y={ly - 13}
                width={approxW}
                height={20}
                rx="4"
                fill="rgba(255,255,255,0.95)"
                stroke="#CBD5E1"
                strokeWidth="0.9"
              />
              <text
                x={lx + 2}
                y={ly + 1}
                fontSize="11.5"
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

      {/* Clean Legend Strip at bottom */}
      <g transform={`translate(0, ${fp.height})`}>
        <rect x="0" y="0" width={fp.width} height={legendH} fill="#F8FAFC" />
        <line x1="0" y1="0" x2={fp.width} y2="0" stroke="#CBD5E1" strokeWidth="1.5" />
        <text x="18" y="21" fontSize="9.5" fontWeight="700" fill="#64748B" fontFamily="Public Sans, Helvetica, sans-serif">
          LEGENDA:
        </text>

        {/* Camera */}
        <g transform="translate(88, 17)">
          <circle r="9" fill="#0B1B34" />
          <polygon points="7,-4 15,0 7,4" fill="#0284C7" />
          <text y="3" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">
            C01
          </text>
          <text x="22" y="3.5" fontSize="10.5" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
            Câmera IP ({camNodes.length})
          </text>
        </g>

        {/* FOV Cone */}
        <g transform="translate(240, 17)">
          <path d="M 0,0 L 18,-9 L 18,9 Z" fill="rgba(14,165,233,0.25)" stroke="#0284C7" strokeWidth="1" />
          <text x="25" y="3.5" fontSize="10.5" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
            Cone de Visão (FOV)
          </text>
        </g>

        {/* Switch */}
        <g transform="translate(390, 17)">
          <rect x="0" y="-8" width="22" height="16" rx="3" fill="#13294B" />
          <text x="11" y="3" textAnchor="middle" fontSize="7" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">
            SW
          </text>
          <text x="29" y="3.5" fontSize="10.5" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
            Switch PoE
          </text>
        </g>

        {/* Rack */}
        <g transform="translate(505, 17)">
          <rect x="0" y="-10" width="16" height="20" rx="2" fill="#0B1B34" />
          <line x1="3" y1="-5" x2="13" y2="-5" stroke="#38BDF8" strokeWidth="1.2" />
          <line x1="3" y1="0" x2="13" y2="0" stroke="#38BDF8" strokeWidth="1.2" />
          <line x1="3" y1="5" x2="13" y2="5" stroke="#38BDF8" strokeWidth="1.2" />
          <text x="23" y="3.5" fontSize="10.5" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
            Rack Central
          </text>
        </g>

        {/* NVR */}
        <g transform="translate(625, 17)">
          <rect x="0" y="-8" width="26" height="16" rx="2.5" fill="#059669" />
          <text x="13" y="3" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#FFFFFF" fontFamily="IBM Plex Mono, monospace">
            NVR
          </text>
          <text x="33" y="3.5" fontSize="10.5" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
            Gravador NVR
          </text>
        </g>

        {/* Cable */}
        <g transform="translate(760, 17)">
          <line x1="0" y1="0" x2="22" y2="0" stroke="#0284C7" strokeWidth="2.5" />
          <text x="29" y="3.5" fontSize="10.5" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
            Cabo UTP
          </text>
        </g>

        {/* Fiber */}
        <g transform="translate(865, 17)">
          <line x1="0" y1="0" x2="22" y2="0" stroke="#7C3AED" strokeWidth="2.5" strokeDasharray="6 3" />
          <text x="29" y="3.5" fontSize="10.5" fill="#1E293B" fontFamily="Public Sans, Helvetica, sans-serif">
            Fibra Óptica
          </text>
        </g>

        {/* Right dimensions summary */}
        <text
          x={fp.width - 18}
          y="21"
          textAnchor="end"
          fontSize="9.5"
          fontWeight="600"
          fill="#334155"
          fontFamily="IBM Plex Mono, monospace"
        >
          Área: {formatNumberBR(fp.width * mPerPx, 1)} × {formatNumberBR(fp.height * mPerPx, 1)} m · Folga: {formatNumberBR(slackPercent, 0)}%
        </text>
        <text
          x="18"
          y="42"
          fontSize="8.5"
          fill="#64748B"
          fontFamily="Public Sans, Helvetica, sans-serif"
        >
          Projeto: {project.projectTitle || '—'} · Cliente: {project.companyName || project.clientName || '—'} · Locação ilustrativa sujeita a conferência em campo.
        </text>
      </g>
    </svg>
  );
}
