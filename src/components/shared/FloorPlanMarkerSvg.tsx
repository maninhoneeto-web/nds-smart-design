import type { CameraType, FloorNode, FloorNodeType } from '../../types/project';

export const DEFAULT_ICON_SCALE = 0.62;

export const MARKER_COLOR_SWATCHES = [
  { label: 'Azul Marinho', value: '#0B1B34' },
  { label: 'Azul CFTV', value: '#0284C7' },
  { label: 'Ciano Rede', value: '#0891B2' },
  { label: 'Verde NVR', value: '#059669' },
  { label: 'Âmbar Energia', value: '#D97706' },
  { label: 'Laranja', value: '#EA580C' },
  { label: 'Vermelho', value: '#DC2626' },
  { label: 'Roxo', value: '#7C3AED' },
  { label: 'Grafite', value: '#475569' },
];

export function getDefaultNodeColor(type: FloorNodeType): string {
  switch (type) {
    case 'camera':
      return '#0B1B34';
    case 'switch':
      return '#13294B';
    case 'rack':
      return '#0B1B34';
    case 'nvr':
      return '#059669';
    case 'electrical':
      return '#D97706';
    case 'point':
    default:
      return '#0284C7';
  }
}

function renderCameraVector(cameraType: CameraType | undefined, fill: string, stroke: string) {
  const t = cameraType || 'Bullet';
  if (t === 'Dome') {
    // Compact ceiling/wall dome camera with directional lens indicator
    return (
      <g>
        <circle r="11" fill={fill} stroke={stroke} strokeWidth="2" />
        <circle r="6.8" fill="#1E293B" stroke="#94A3B8" strokeWidth="1" opacity="0.9" />
        <circle cx="3.2" cy="0" r="2.6" fill="#38BDF8" />
        <circle cx="4" cy="-0.8" r="0.9" fill="#E0F2FE" />
      </g>
    );
  }
  if (t === 'PTZ') {
    // Speed Dome / PTZ camera with gimbal ring & curved support arm
    return (
      <g>
        {/* Support bracket behind */}
        <path d="M -13,-4 L -7,-4 L -7,4 L -13,4 Z" fill="#475569" stroke={stroke} strokeWidth="1.2" />
        {/* Outer gimbal ring */}
        <circle r="11.5" fill={fill} stroke={stroke} strokeWidth="2" />
        <circle r="8.2" fill="none" stroke="#38BDF8" strokeWidth="1" strokeDasharray="3 2" opacity="0.85" />
        {/* Inner optical head */}
        <circle cx="2" cy="0" r="4.6" fill="#0F172A" stroke="#CBD5E1" strokeWidth="1" />
        <circle cx="3.6" cy="0" r="2.1" fill="#38BDF8" />
        {/* Tiny directional chevron */}
        <polygon points="10,-3.5 16,0 10,3.5" fill="#0284C7" stroke={stroke} strokeWidth="0.7" />
      </g>
    );
  }
  // Bullet / LPR / Turret / Panoramic — elongated directional body with lens hood
  return (
    <g>
      {/* Mount base */}
      <rect x="-13" y="-4" width="3.5" height="8" rx="1" fill="#475569" stroke={stroke} strokeWidth="1" />
      {/* Bracket neck */}
      <rect x="-10" y="-2" width="4" height="4" fill="#64748B" />
      {/* Main elongated barrel */}
      <rect x="-7" y="-6.2" width="16.5" height="12.4" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.8" />
      {/* Hood / Sunshield tip */}
      <polygon points="7.5,-7 13.5,-5 13.5,5 7.5,7" fill={t === 'LPR' ? '#EA580C' : '#0284C7'} stroke={stroke} strokeWidth="1.1" />
      {/* Lens reflection */}
      <rect x="9.5" y="-3" width="2.2" height="6" rx="0.8" fill="#E0F2FE" opacity="0.9" />
      {t === 'LPR' ? (
        <rect x="-4.5" y="-2.5" width="9" height="5" rx="0.8" fill="#FFFFFF" opacity="0.9" />
      ) : (
        <line x1="-3.5" y1="-2.2" x2="4.5" y2="-2.2" stroke="#38BDF8" strokeWidth="1.3" strokeLinecap="round" opacity="0.75" />
      )}
    </g>
  );
}

/**
 * Shared print- and canvas-ready SVG marker for all Smart Plan nodes.
 * Renders crisp vector equipment icons or clipped custom photos with clean code captions.
 */
export function FloorPlanMarkerSvg({
  node,
  scale = DEFAULT_ICON_SCALE,
  selected = false,
  showLabel = true,
  labelText,
  clipPrefix = 'fp-m',
}: {
  node: FloorNode;
  scale?: number;
  selected?: boolean;
  showLabel?: boolean;
  labelText?: string;
  clipPrefix?: string;
}) {
  const safeScale = Math.min(1.6, Math.max(0.4, scale || DEFAULT_ICON_SCALE));
  const fill = selected ? '#0284C7' : node.iconColor || getDefaultNodeColor(node.type);
  const stroke = selected ? '#0B1B34' : '#FFFFFF';
  const caption = labelText ?? node.code;
  const isCam = node.type === 'camera';
  const isPhoto = node.markerStyle === 'photo' && Boolean(node.photoUrl);
  const photoShape = node.photoShape || 'circle';
  const flipTransform = node.flipX ? 'scale(-1, 1)' : undefined;
  const clipId = `${clipPrefix}-clip-${node.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const captionWidth = Math.max(36, caption.length * 5.6 + 10);

  return (
    <g>
      <g transform={`scale(${safeScale})`}>
        {selected ? (
          <circle
            r={isPhoto ? 18.5 : 17.5}
            fill="rgba(2,132,199,0.14)"
            stroke="#0284C7"
            strokeWidth="1.4"
            strokeDasharray="3 2"
          />
        ) : null}

        {isPhoto ? (
          <g>
            <defs>
              <clipPath id={clipId}>
                {photoShape === 'square' ? (
                  <rect x="-13.5" y="-13.5" width="27" height="27" rx="4" />
                ) : (
                  <circle r="13.5" />
                )}
              </clipPath>
            </defs>
            {isCam ? (
              <g transform={`rotate(${node.rotationDeg || 0})`}>
                <polygon points="11,-5 19.5,0 11,5" fill={selected ? '#0284C7' : fill} stroke="#FFFFFF" strokeWidth="1" />
              </g>
            ) : null}
            <g transform={flipTransform}>
              {photoShape === 'square' ? (
                <rect x="-14.5" y="-14.5" width="29" height="29" rx="4.5" fill="#FFFFFF" stroke={selected ? '#0284C7' : fill} strokeWidth="2.2" />
              ) : (
                <circle r="14.5" fill="#FFFFFF" stroke={selected ? '#0284C7' : fill} strokeWidth="2.2" />
              )}
              <image
                href={node.photoUrl}
                x="-13.5"
                y="-13.5"
                width="27"
                height="27"
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#${clipId})`}
              />
            </g>
          </g>
        ) : (
          <g transform={`rotate(${node.rotationDeg || 0})`}>
            <g transform={flipTransform}>
              {isCam ? (
                renderCameraVector(node.cameraType, fill, stroke)
              ) : node.type === 'switch' ? (
                /* Compact PoE Switch */
                <g>
                  <rect x="-15" y="-9.5" width="30" height="19" rx="3" fill={fill} stroke={stroke} strokeWidth="2" />
                  <rect x="-11" y="-3.5" width="3.5" height="6" rx="0.6" fill="#38BDF8" />
                  <rect x="-6.2" y="-3.5" width="3.5" height="6" rx="0.6" fill="#38BDF8" />
                  <rect x="-1.4" y="-3.5" width="3.5" height="6" rx="0.6" fill="#38BDF8" />
                  <rect x="3.4" y="-3.5" width="3.5" height="6" rx="0.6" fill="#38BDF8" />
                  <rect x="8.2" y="-3.5" width="3.5" height="6" rx="0.6" fill="#34D399" />
                  <circle cx="-9.2" cy="-6" r="1" fill="#34D399" />
                  <circle cx="9.9" cy="-6" r="1" fill="#FBBF24" />
                </g>
              ) : node.type === 'rack' ? (
                /* Compact Server Rack */
                <g>
                  <rect x="-11.5" y="-14.5" width="23" height="29" rx="2.5" fill={fill} stroke={stroke} strokeWidth="2" />
                  <rect x="-8" y="-10.5" width="16" height="5" rx="0.8" fill="#1E293B" stroke="#38BDF8" strokeWidth="0.9" />
                  <rect x="-8" y="-2.5" width="16" height="5" rx="0.8" fill="#1E293B" stroke="#38BDF8" strokeWidth="0.9" />
                  <rect x="-8" y="5.5" width="16" height="5" rx="0.8" fill="#1E293B" stroke="#38BDF8" strokeWidth="0.9" />
                  <circle cx="5.5" cy="-8" r="1.1" fill="#34D399" />
                  <circle cx="5.5" cy="0" r="1.1" fill="#38BDF8" />
                  <circle cx="5.5" cy="8" r="1.1" fill="#FBBF24" />
                </g>
              ) : node.type === 'nvr' ? (
                /* Compact NVR Recorder */
                <g>
                  <rect x="-15.5" y="-9.5" width="31" height="19" rx="2.8" fill={fill} stroke={stroke} strokeWidth="2" />
                  <line x1="-11" y1="-3" x2="3" y2="-3" stroke="#ECFDF5" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                  <line x1="-11" y1="2.5" x2="3" y2="2.5" stroke="#ECFDF5" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
                  <circle cx="9" cy="-1.5" r="2.2" fill="#FFFFFF" opacity="0.95" />
                  <circle cx="9" cy="4.2" r="1.2" fill="#A7F3D0" />
                </g>
              ) : node.type === 'electrical' ? (
                /* Electrical Outlet / Power Point (Amber Lightning Bolt) */
                <g>
                  <circle r="10.5" fill={selected ? '#B45309' : fill} stroke={stroke} strokeWidth="2" />
                  <polygon
                    points="1.5,-6.8 -4.2,0.8 -0.4,0.8 -1.8,6.8 4.4,-1 0.5,-1"
                    fill="#FEF3C7"
                    stroke="#92400E"
                    strokeWidth="0.6"
                    strokeLinejoin="round"
                  />
                </g>
              ) : (
                /* Network Point (RJ45 Jack) */
                <g>
                  <rect x="-10" y="-10" width="20" height="20" rx="4" fill={fill} stroke={stroke} strokeWidth="2" />
                  {/* RJ45 socket shape */}
                  <path
                    d="M -5.5,-3 L -3,-3 L -3,-5.5 L 3,-5.5 L 3,-3 L 5.5,-3 L 5.5,5 L -5.5,5 Z"
                    fill="#E0F2FE"
                  />
                  <line x1="-3" y1="1.8" x2="-3" y2="4.2" stroke={fill} strokeWidth="1.1" />
                  <line x1="0" y1="1.8" x2="0" y2="4.2" stroke={fill} strokeWidth="1.1" />
                  <line x1="3" y1="1.8" x2="3" y2="4.2" stroke={fill} strokeWidth="1.1" />
                </g>
              )}
            </g>
          </g>
        )}
      </g>

      {showLabel ? (
        <g transform={`translate(0, ${Math.round(18 * safeScale + 6.5)})`}>
          <rect
            x={-captionWidth / 2}
            y="-6.5"
            width={captionWidth}
            height="11.5"
            rx="2.2"
            fill="rgba(255,255,255,0.93)"
            stroke={selected ? '#0284C7' : '#CBD5E1'}
            strokeWidth="0.65"
          />
          <text
            y="1.8"
            textAnchor="middle"
            fontSize="7"
            fontWeight="700"
            fill="#0B1B34"
            fontFamily="IBM Plex Mono, monospace"
          >
            {caption}
          </text>
        </g>
      ) : null}
    </g>
  );
}

/**
 * Miniature SVG icon used in both the in-canvas and PDF Automatic Technical Legend
 * so every legend entry matches the exact artwork placed on the floor plan.
 */
export function LegendMiniIcon({
  kind,
  sizeScale = 0.56,
}: {
  kind: 'bullet' | 'dome' | 'ptz' | 'point' | 'electrical' | 'switch' | 'rack' | 'nvr';
  sizeScale?: number;
}) {
  return (
    <g transform={`scale(${sizeScale})`}>
      {kind === 'bullet' ? (
        renderCameraVector('Bullet', '#0B1B34', '#FFFFFF')
      ) : kind === 'dome' ? (
        renderCameraVector('Dome', '#0B1B34', '#FFFFFF')
      ) : kind === 'ptz' ? (
        renderCameraVector('PTZ', '#0B1B34', '#FFFFFF')
      ) : kind === 'switch' ? (
        <g>
          <rect x="-14" y="-9" width="28" height="18" rx="3" fill="#13294B" stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x="-10" y="-3" width="3.5" height="5.5" rx="0.6" fill="#38BDF8" />
          <rect x="-5" y="-3" width="3.5" height="5.5" rx="0.6" fill="#38BDF8" />
          <rect x="0" y="-3" width="3.5" height="5.5" rx="0.6" fill="#38BDF8" />
          <rect x="5" y="-3" width="3.5" height="5.5" rx="0.6" fill="#34D399" />
        </g>
      ) : kind === 'rack' ? (
        <g>
          <rect x="-10.5" y="-13" width="21" height="26" rx="2" fill="#0B1B34" stroke="#FFFFFF" strokeWidth="1.2" />
          <line x1="-6.5" y1="-6" x2="6.5" y2="-6" stroke="#38BDF8" strokeWidth="2.2" />
          <line x1="-6.5" y1="0" x2="6.5" y2="0" stroke="#38BDF8" strokeWidth="2.2" />
          <line x1="-6.5" y1="6" x2="6.5" y2="6" stroke="#38BDF8" strokeWidth="2.2" />
        </g>
      ) : kind === 'nvr' ? (
        <g>
          <rect x="-14" y="-9" width="28" height="18" rx="2.5" fill="#059669" stroke="#FFFFFF" strokeWidth="1.2" />
          <line x1="-9" y1="-2.5" x2="3" y2="-2.5" stroke="#ECFDF5" strokeWidth="2" />
          <circle cx="8" cy="0" r="2.2" fill="#FFFFFF" />
        </g>
      ) : kind === 'electrical' ? (
        <g>
          <circle r="11" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.2" />
          <polygon
            points="1.5,-7 -4.5,0.8 -0.4,0.8 -1.8,7 4.5,-1 0.5,-1"
            fill="#FEF3C7"
            stroke="#92400E"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        </g>
      ) : (
        <g>
          <rect x="-10.5" y="-10.5" width="21" height="21" rx="4" fill="#0284C7" stroke="#FFFFFF" strokeWidth="1.2" />
          <path d="M -5.5,-3 L -3,-3 L -3,-5.5 L 3,-5.5 L 3,-3 L 5.5,-3 L 5.5,5 L -5.5,5 Z" fill="#E0F2FE" />
        </g>
      )}
    </g>
  );
}
