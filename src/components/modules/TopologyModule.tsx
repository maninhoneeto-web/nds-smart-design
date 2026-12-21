import { FileDown } from 'lucide-react';
import { sanitizeBitrateMbps, type ProjectCalculations } from '../../engine/calculations';
import {
  formatDateBR,
  formatDiskAllocation,
  formatIntBR,
  formatNumberBR,
} from '../../lib/formatters';
import type { ProjectRecord } from '../../types/project';
import { btnPrimaryCls, SectionHeader } from '../shared/UiPrimitives';

export function TopologySvgCanvas({
  project,
  calc,
  svgRef,
}: {
  project: ProjectRecord;
  calc: ProjectCalculations;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}) {
  const groups = project.cameraGroups.slice(0, 8);
  const switches = project.switches;
  const maxRows = Math.max(groups.length, switches.length, 1);
  const width = 1120;
  const height = Math.max(520, 120 + maxRows * 74);

  const camY = (i: number, total: number) =>
    total <= 1 ? height / 2 - 14 : 78 + (i / (total - 1)) * (height - 176);
  const swY = (i: number, total: number) =>
    total <= 1 ? height / 2 - 14 : 108 + (i / (total - 1)) * (height - 236);

  const fiber = calc.network.fiberBackboneRecommended;
  const uplinkColor = fiber ? '#DC2626' : '#0284C7';
  const uplinkBadge = fiber ? 'FIBRA SFP+' : `CAT6 ${formatNumberBR(project.network.uplinkSpeedMbps / 1000, project.network.uplinkSpeedMbps % 1000 === 0 ? 0 : 1)}G`;
  const nvrCount = Math.max(1, Math.round(project.storage.nvrCount || 1));
  const diskAllocLabel = formatDiskAllocation(calc.storage.recommendedDiskCount, project.storage.diskCapacityTB, nvrCount);
  const estDays = formatNumberBR(calc.storage.retentionEstimateWithRecommendedDisksDays, 0);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto bg-white rounded-md"
      role="img"
      aria-label="Diagrama de topologia de rede CFTV IP"
    >
      {/* Background grid */}
      <defs>
        <pattern id="topo-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#F1F5F9" strokeWidth="1" />
        </pattern>
      </defs>
      <rect x="0" y="0" width={width} height={height} fill="url(#topo-grid)" />

      {/* Rack zones */}
      <rect x="260" y="34" width="215" height={height - 68} rx="8" fill="#F8FAFC" stroke="#CBD5E1" strokeDasharray="6 4" />
      <text x="367" y="54" textAnchor="middle" fontSize="11" fontWeight="700" fill="#475569" fontFamily="Public Sans, sans-serif">
        {project.cabling.racksCount > 1 ? `RACKS DE BORDA (${project.cabling.racksCount})` : 'RACK DE ACESSO / POE'}
      </text>

      <rect x="550" y="34" width="540" height={height - 68} rx="8" fill="#F8FAFC" stroke="#CBD5E1" strokeDasharray="6 4" />
      <text x="820" y="54" textAnchor="middle" fontSize="11" fontWeight="700" fill="#475569" fontFamily="Public Sans, sans-serif">
        {project.network.vlanSegmented ? 'NÚCLEO · VLAN CFTV SEGMENTADA' : 'NÚCLEO DA REDE'}
      </text>

      {/* Links: Cameras -> Switches */}
      {groups.map((g, gi) => {
        const y1 = camY(gi, groups.length);
        const swIdx = switches.length > 0 ? gi % switches.length : 0;
        const y2 = switches.length > 0 ? swY(swIdx, switches.length) : height / 2 - 14;
        const midY = (y1 + y2) / 2;
        const label = g.powerMethod === 'PoE+' ? 'PoE+' : g.powerMethod === 'PoE' ? 'PoE' : 'Fonte';
        return (
          <g key={`link-cam-${g.id}`}>
            <path
              d={`M 210 ${y1} C 236 ${y1}, 252 ${y2}, 280 ${y2}`}
              fill="none"
              stroke="#0284C7"
              strokeWidth="2"
            />
            <rect
              x="221"
              y={midY - 21}
              width="36"
              height="13"
              rx="3"
              fill="#FFFFFF"
              stroke="#BAE6FD"
              strokeWidth="0.7"
            />
            <text
              x="239"
              y={midY - 12}
              fontSize="7.5"
              fontWeight="600"
              fill="#0369A1"
              fontFamily="IBM Plex Mono, monospace"
              textAnchor="middle"
            >
              {label}
            </text>
          </g>
        );
      })}

      {/* Links: Switches -> Core Switch */}
      {switches.map((s, si) => {
        const y1 = swY(si, switches.length);
        const coreMidY = height / 2 - 14;
        return (
          <g key={`link-sw-${s.id}`}>
            <line
              x1="455"
              y1={y1}
              x2="585"
              y2={coreMidY}
              stroke={uplinkColor}
              strokeWidth={fiber ? 3 : 2.2}
              strokeDasharray={fiber ? undefined : '6 4'}
            />
            <rect x="479" y={(y1 + coreMidY) / 2 - 10} width="84" height="17" rx="3" fill="#FFFFFF" stroke={uplinkColor} strokeWidth="0.9" />
            <text x="521" y={(y1 + coreMidY) / 2 + 1.5} fontSize="8" fill={uplinkColor} fontWeight="600" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              {uplinkBadge}
            </text>
          </g>
        );
      })}

      {/* Core -> Firewall -> NVR / Stations */}
      <line x1="745" y1={height / 2 - 14} x2="800" y2={height / 2 - 14} stroke="#0B1B34" strokeWidth="2.2" />
      <line x1="745" y1={height / 2 - 14} x2="800" y2={155} stroke="#0284C7" strokeWidth="2" />
      <line x1="745" y1={height / 2 - 14} x2="800" y2={height - 145} stroke="#059669" strokeWidth="2" />

      {/* Camera group nodes */}
      {groups.map((g, gi) => {
        const y = camY(gi, groups.length) - 24;
        return (
          <g key={g.id} transform={`translate(24, ${y})`}>
            <rect width="186" height="48" rx="6" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.4" />
            <text x="12" y="19" fontSize="10.5" fontWeight="700" fill="#0B1B34" fontFamily="Manrope, sans-serif">
              {g.quantity}× {g.cameraType} ({g.resolution === 'Personalizada' ? 'Pers.' : g.resolution})
            </text>
            <text x="12" y="34" fontSize="9" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
              {formatNumberBR(g.quantity * sanitizeBitrateMbps(g.bitrateMbps), 1)} Mbps · {formatNumberBR(g.quantity * g.powerWatts, 0)} W · {g.codec}
            </text>
          </g>
        );
      })}

      {/* Switch nodes */}
      {switches.length > 0 ? (
        switches.map((s, si) => {
          const ev = calc.switches.evaluations.find((e) => e.sw.id === s.id);
          const bad = ev && (!ev.portsOk || !ev.poeBudgetOk || !ev.portPowerOk);
          const stroke = bad ? '#DC2626' : '#0B1B34';
          const y = swY(si, switches.length) - 28;
          const qty = ev?.unitCount ?? Math.max(1, Math.round(s.quantity || 1));
          const totPorts = ev?.totalPortsForLine ?? s.totalPorts * qty;
          const totPoe = ev?.totalPoEBudgetForLine ?? s.poeBudgetW * qty;
          return (
            <g key={s.id} transform={`translate(280, ${y})`}>
              <rect width="175" height="56" rx="6" fill="#0B1B34" stroke={stroke} strokeWidth={bad ? 2.2 : 1.2} />
              <text x="12" y="20" fontSize="11" fontWeight="700" fill="#FFFFFF" fontFamily="Manrope, sans-serif">
                {qty > 1 ? `${qty}× ${s.name}` : s.name}
              </text>
              <text x="12" y="34" fontSize="9" fill="#BAE6FD" fontFamily="IBM Plex Mono, monospace">
                {s.assignedCameraCount}/{totPorts}P · {totPoe}W PoE
              </text>
              <text x="12" y="47" fontSize="8.5" fill="#94A3B8" fontFamily="Public Sans, sans-serif">
                {s.managed ? 'Gerenciável' : 'Não ger.'} {s.vlanSupport ? '· VLAN' : ''} {s.qosSupport ? '· QoS' : ''}
              </text>
            </g>
          );
        })
      ) : (
        <g transform={`translate(280, ${height / 2 - 26})`}>
          <rect width="175" height="52" rx="6" fill="#FEF2F2" stroke="#DC2626" strokeWidth="1.5" />
          <text x="87" y="23" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#DC2626">
            Sem switch cadastrado
          </text>
          <text x="87" y="38" textAnchor="middle" fontSize="8.5" fill="#7F1D1D">
            Adicione no módulo Switches
          </text>
        </g>
      )}

      {/* Core Switch */}
      <g transform={`translate(585, ${height / 2 - 56})`}>
        <rect width="160" height="84" rx="7" fill="#13294B" stroke="#0284C7" strokeWidth="2" />
        <text x="80" y="24" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#FFFFFF" fontFamily="Manrope, sans-serif">
          SWITCH CENTRAL
        </text>
        <text x="80" y="41" textAnchor="middle" fontSize="9" fill="#38BDF8" fontFamily="IBM Plex Mono, monospace">
          {formatNumberBR(calc.network.totalAggregatedMbps, 0)} Mbps Agreg.
        </text>
        <text x="80" y="56" textAnchor="middle" fontSize="8.5" fill="#CBD5E1" fontFamily="Public Sans, sans-serif">
          {project.network.vlanSegmented ? 'VLAN CFTV + QoS' : 'Rede Flat (Revisar)'}
        </text>
        <text x="80" y="70" textAnchor="middle" fontSize="8.5" fill="#94A3B8" fontFamily="IBM Plex Mono, monospace">
          Backbone {formatNumberBR(project.network.uplinkSpeedMbps / 1000, project.network.uplinkSpeedMbps % 1000 === 0 ? 0 : 1)} Gbps · {formatIntBR(calc.switches.totalSwitchUnits)} sw
        </text>
      </g>

      {/* Firewall / Gateway */}
      <g transform="translate(800, 118)">
        <rect width="265" height="72" rx="6" fill="#FFFFFF" stroke={project.network.firewallPresent ? '#0284C7' : '#CBD5E1'} strokeWidth="1.5" />
        <text x="16" y="25" fontSize="11" fontWeight="700" fill="#0B1B34" fontFamily="Manrope, sans-serif">
          {project.network.firewallPresent ? 'Firewall / Roteador de Borda' : 'Sem Firewall Dedicado'}
        </text>
        <text x="16" y="42" fontSize="9" fill="#475569" fontFamily="Public Sans, sans-serif">
          Acesso remoto seguro (VPN) e isolamento de tráfego
        </text>
        <text x="16" y="57" fontSize="8.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
          {project.network.vlanSegmented ? 'VLANs isoladas da rede corporativa' : 'Recomenda-se criar VLAN CFTV'}
        </text>
      </g>

      {/* NVR / Storage */}
      <g transform={`translate(800, ${height / 2 - 56})`}>
        <rect width="275" height="88" rx="6" fill="#0B1B34" stroke={calc.storage.nvrChannelsOk && calc.storage.nvrBandwidthOk && calc.storage.nvrBaysOk ? '#16A34A' : '#DC2626'} strokeWidth="2" />
        <text x="14" y="23" fontSize="11.5" fontWeight="700" fill="#FFFFFF" fontFamily="Manrope, sans-serif">
          {formatIntBR(nvrCount)}× NVR ({formatIntBR(calc.storage.nvrTotalChannels)} Canais)
        </text>
        <text x="14" y="41" fontSize="8.8" fill="#38BDF8" fontFamily="IBM Plex Mono, monospace">
          {diskAllocLabel} · {project.storage.raidLevel}
        </text>
        <text x="14" y="56" fontSize="8.8" fill="#CBD5E1" fontFamily="Public Sans, sans-serif">
          Útil: {formatNumberBR(calc.storage.usableCapacityTB, 1)} TB · Alvo: {formatIntBR(project.storage.retentionDays)}d (est. ~{estDays}d)
        </text>
        <text x="14" y="72" fontSize="8.5" fill="#94A3B8" fontFamily="IBM Plex Mono, monospace">
          Banda: {formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)}/{formatIntBR(calc.storage.nvrTotalIncomingMbps)} Mbps · {project.storage.recordingMode}
        </text>
      </g>

      {/* Monitoring stations */}
      <g transform={`translate(800, ${height - 181})`}>
        <rect width="265" height="72" rx="6" fill="#FFFFFF" stroke="#059669" strokeWidth="1.5" />
        <text x="16" y="25" fontSize="11" fontWeight="700" fill="#0B1B34" fontFamily="Manrope, sans-serif">
          Estações de Monitoramento ({formatIntBR(project.network.monitoringStations)})
        </text>
        <text x="16" y="42" fontSize="9" fill="#475569" fontFamily="Public Sans, sans-serif">
          {formatIntBR(project.network.streamsPerStation)} stream(s) simultâneos por estação
        </text>
        <text x="16" y="57" fontSize="8.5" fill="#059669" fontFamily="IBM Plex Mono, monospace">
          Consumo estimado: {formatNumberBR(calc.network.monitoringTrafficMbps, 1)} Mbps
        </text>
      </g>

      {/* Legend bar */}
      <g transform={`translate(24, ${height - 26})`}>
        <line x1="0" y1="6" x2="24" y2="6" stroke="#0284C7" strokeWidth="2.2" />
        <text x="30" y="10" fontSize="9.5" fill="#475569">Cobre PoE ({project.cabling.category})</text>

        <line x1="168" y1="6" x2="192" y2="6" stroke="#DC2626" strokeWidth="3" />
        <text x="198" y="10" fontSize="9.5" fill={fiber ? '#0B1B34' : '#64748B'} fontWeight={fiber ? '700' : '400'}>
          Fibra Óptica (Backbone)
        </text>

        <line x1="342" y1="6" x2="366" y2="6" stroke="#0284C7" strokeWidth="2.2" strokeDasharray="6 4" />
        <text x="372" y="10" fontSize="9.5" fill={!fiber ? '#0B1B34' : '#64748B'} fontWeight={!fiber ? '700' : '400'}>
          Uplink Cobre {project.cabling.category}
        </text>

        <line x1="504" y1="6" x2="528" y2="6" stroke="#059669" strokeWidth="2" />
        <text x="534" y="10" fontSize="9.5" fill="#475569">Fluxo de Monitoramento</text>

        <text x={width - 48} y="10" textAnchor="end" fontSize="9.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
          NDS SMART DESIGN · {formatDateBR(project.projectDate)}
        </text>
      </g>
    </svg>
  );
}

export function TopologyModule({
  project,
  calc,
  svgRef,
  onExportPdf,
}: {
  project: ProjectRecord;
  calc: ProjectCalculations;
  svgRef: React.RefObject<SVGSVGElement | null>;
  onExportPdf: () => void;
}) {
  return (
    <div>
      <SectionHeader
        index="06"
        title="Arquitetura e Topologia da Rede"
        subtitle="Diagrama vetorial automático gerado a partir dos grupos de câmeras, switches PoE, backbone, VLAN, NVR e estações de monitoramento."
        action={
          <button className={btnPrimaryCls} onClick={onExportPdf}>
            <FileDown className="w-4 h-4" />
            Exportar no Relatório PDF
          </button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-lg p-4 overflow-x-auto">
        <div className="min-w-[820px]">
          <TopologySvgCanvas project={project} calc={calc} svgRef={svgRef} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Segmentação Lógica</div>
          <div className="font-display text-sm font-bold text-[#0B1B34] mt-1">
            {project.network.vlanSegmented ? 'VLAN CFTV Exclusiva' : 'Sem VLAN configurada'}
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Isole câmeras e NVRs em VLAN dedicada com QoS e acesso via VPN/firewall.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Backbone Recomendado</div>
          <div className="font-display text-sm font-bold text-[#0B1B34] mt-1">
            {calc.network.fiberBackboneRecommended ? 'Enlace em Fibra Óptica (SFP+)' : `Cobre ${project.cabling.category}`}
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Baseado em tráfego agregado ({formatNumberBR(calc.network.totalAggregatedMbps, 0)} Mbps), racks ({formatIntBR(project.cabling.racksCount)}) e distâncias máximas ({formatNumberBR(calc.cabling.maxDistanceM, 0)} m).
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Observação Técnica</div>
          <div className="font-display text-sm font-bold text-[#0B1B34] mt-1">
            Diagrama Vetorial SVG
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Exportado com máxima nitidez diretamente para o relatório técnico em PDF da NDS CFTV Digital.
          </p>
        </div>
      </div>
    </div>
  );
}
