import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, FileDown, Map } from 'lucide-react';
import type { ProjectCalculations } from '../../engine/calculations';
import {
  formatDateBR,
  formatDiskAllocation,
  formatIntBR,
  formatNumberBR,
} from '../../lib/formatters';
import type { ProjectRecord } from '../../types/project';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  KpiCard,
  SectionHeader,
  StatusIndicator,
} from '../shared/UiPrimitives';

export function OverviewModule({
  project,
  calc,
  onNavigate,
  onExportPdf,
}: {
  project: ProjectRecord;
  calc: ProjectCalculations;
  onNavigate: (tab: string) => void;
  onExportPdf: () => void;
}) {
  const criticalCount = calc.diagnostics.filter((d) => d.severity === 'critical').length;
  const warningCount = calc.diagnostics.filter((d) => d.severity === 'warning').length;

  const poeChartData = [
    { name: 'PD Nominal', watts: Number(calc.poe.totalPdNominalW.toFixed(1)), fill: '#0284C7' },
    { name: 'PSE c/ Perdas', watts: Number(calc.poe.totalPseBeforeMarginW.toFixed(1)), fill: '#1D3A66' },
    { name: 'Orç. c/ Margens', watts: Number(calc.poe.requiredBudgetWithMarginsW.toFixed(1)), fill: '#D97706' },
    {
      name: 'Instalado',
      watts: Number(calc.poe.installedPoEBudgetW.toFixed(1)),
      fill: calc.poe.poeBalanceW >= 0 ? '#16A34A' : '#DC2626',
    },
  ];

  const storageChartData = [
    { name: 'Bruto', tb: Number(calc.storage.rawRetentionTB.toFixed(2)), fill: '#64748B' },
    { name: 'Líquido c/ Margem', tb: Number(calc.storage.requiredNetStorageTB.toFixed(2)), fill: '#0284C7' },
    {
      name: `Útil (${project.storage.raidLevel})`,
      tb: Number(calc.storage.usableCapacityTB.toFixed(2)),
      fill: calc.storage.nvrBaysOk ? '#16A34A' : '#DC2626',
    },
  ];

  const planNodes = project.floorPlan.nodes.filter((n) => n.type === 'camera').length;

  return (
    <div>
      <SectionHeader
        title={project.projectTitle || 'Projeto CFTV IP'}
        subtitle={`${project.clientName || 'Cliente não definido'} · ${project.companyName || 'Empresa não informada'} · ${project.installationType} · ${formatDateBR(project.projectDate)}`}
        action={
          <>
            <button className={btnSecondaryCls} onClick={() => onNavigate('smartplan')}>
              <Map className="w-4 h-4" />
              Abrir Smart Plan
            </button>
            <button className={btnPrimaryCls} onClick={onExportPdf}>
              <FileDown className="w-4 h-4" />
              Exportar PDF
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard
          label="Total de Câmeras IP"
          value={formatIntBR(calc.cameras.totalCameras)}
          sublabel={`${formatIntBR(calc.cameras.poeCameras)} PoE · ${formatIntBR(calc.cameras.individualPowerCameras)} fonte ind. · ${formatIntBR(planNodes)} na planta`}
          tone="neutral"
        />
        <KpiCard
          label="Orçamento PoE Requerido"
          value={`${formatNumberBR(calc.poe.requiredBudgetWithMarginsW, 0)} W`}
          sublabel={`Instalado: ${formatIntBR(calc.poe.installedPoEBudgetW)} W (${formatNumberBR(calc.poe.poeUtilizationPct, 0)}% c/ margens)`}
          tone={calc.poe.poeBalanceW < 0 ? 'critical' : calc.poe.poeUtilizationPct > 85 ? 'warning' : 'ok'}
        />
        <KpiCard
          label="Tráfego de Vídeo (c/ margem)"
          value={`${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)} Mbps`}
          sublabel={`Uplink ${formatIntBR(calc.network.uplinkCapacityMbps)} Mbps (${formatNumberBR(calc.network.uplinkUtilizationPct, 0)}%)`}
          tone={calc.network.uplinkUtilizationPct > 90 ? 'critical' : calc.network.uplinkUtilizationPct > 70 ? 'warning' : 'tech'}
        />
        <KpiCard
          label="Retenção Líquida (NVR)"
          value={`${formatNumberBR(calc.storage.requiredNetStorageTB, 1)} TB`}
          sublabel={`${formatDiskAllocation(calc.storage.recommendedDiskCount, project.storage.diskCapacityTB, Math.max(1, Math.round(project.storage.nvrCount || 1)))} · ${project.storage.raidLevel}`}
          tone={!calc.storage.nvrBaysOk || !calc.storage.nvrChannelsOk || !calc.storage.nvrBandwidthOk ? 'critical' : 'ok'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1B34]">Balanço de Potência PoE (Watts)</h3>
              <p className="text-xs text-slate-500">Carga nominal, perdas no cabo ({project.network.cableLossPercent}%), margens e capacidade instalada</p>
            </div>
            <button
              onClick={() => onNavigate('cabling')}
              className="text-xs font-medium text-[#0284C7] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ajustar PoE
            </button>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={poeChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(value) => [`${formatNumberBR(Number(value), 1)} W`, 'Potência']} />
                <Bar dataKey="watts" radius={[4, 4, 0, 0]}>
                  {poeChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1B34]">Capacidade de Armazenamento (TB)</h3>
              <p className="text-xs text-slate-500">
                {formatIntBR(project.storage.retentionDays)} dias · {project.storage.recordingMode} · {formatNumberBR(calc.storage.dailyStorageTB, 3)} TB/dia
              </p>
            </div>
            <button
              onClick={() => onNavigate('storage')}
              className="text-xs font-medium text-[#0284C7] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ajustar NVR
            </button>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={storageChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(value) => [`${formatNumberBR(Number(value), 2)} TB`, 'Capacidade']} />
                <Bar dataKey="tb" name="Capacidade (TB)" radius={[4, 4, 0, 0]}>
                  {storageChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] text-slate-600">
            {storageChartData.map((entry) => (
              <span key={entry.name} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: entry.fill }} />
                <span>{entry.name}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1B34]">Diagnóstico Técnico Automático</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {criticalCount} crítico(s) · {warningCount} atenção · {calc.diagnostics.length} verificação(ões)
              </p>
            </div>
            <button
              onClick={() => onNavigate('diagnostics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0284C7] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ver todos
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {calc.diagnostics.slice(0, 5).map((d) => (
              <div key={d.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <StatusIndicator severity={d.severity} />
                    <span className="text-xs text-slate-400">{d.category}</span>
                    {d.metric ? <span className="font-mono text-xs text-slate-600 tabular-nums">{d.metric}</span> : null}
                  </div>
                  <div className="text-sm font-medium text-slate-900 mt-1">{d.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{d.fixSuggestion}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="font-display text-sm font-bold text-[#0B1B34] border-b border-slate-100 pb-3 mb-3">
            Resumo de Infraestrutura
          </h3>
          <dl className="space-y-2.5 text-sm">
            {[
              ['Cabeamento', `${project.cabling.category} · ${project.cabling.shielding}`],
              ['Metragem c/ sobras', `${formatIntBR(calc.cabling.totalWithSlackRoundedM)} m (${formatIntBR(calc.cabling.boxes305m)} cx)`],
              ['Distância máxima', `${formatNumberBR(calc.cabling.maxDistanceM, 1)} m`],
              ['Patch Panels / Cords', `${formatIntBR(calc.cabling.patchPanels24p)} / ${formatIntBR(calc.cabling.patchCords)}`],
              ['Padrão PoE exigido', calc.cameras.highestPoEStandard],
              ['Switches instalados', `${formatIntBR(calc.switches.totalSwitchUnits)} un (${formatIntBR(calc.switches.totalInstalledPorts)} portas)`],
              ['NVR / Canais', `${formatIntBR(project.storage.nvrCount)}× ${formatIntBR(project.storage.nvrChannels)}ch (${formatIntBR(calc.storage.nvrTotalChannels)} ch)`],
              ['Segmentação VLAN', project.network.vlanSegmented ? 'Habilitada' : 'Não configurada'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <dt className="text-xs text-slate-500">{k}</dt>
                <dd className="font-mono text-xs font-medium text-[#0B1B34] tabular-nums text-right">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col gap-2">
            <button onClick={() => onNavigate('topology')} className={`${btnSecondaryCls} w-full`}>
              Ver Topologia da Rede
            </button>
            <button onClick={() => onNavigate('commercial')} className={`${btnSecondaryCls} w-full`}>
              Montar Proposta Comercial
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
