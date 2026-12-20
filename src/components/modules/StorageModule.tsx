import { AlertTriangle } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ProjectCalculations } from '../../engine/calculations';
import {
  formatDiskAllocation,
  formatIntBR,
  formatNumberBR,
} from '../../lib/formatters';
import type {
  EquipmentCatalogItem,
  RaidLevel,
  RecordingMode,
  StorageConfig,
} from '../../types/project';
import { Field, inputCls, KpiCard, SectionHeader, StatusIndicator } from '../shared/UiPrimitives';

const RAID_LEVELS: RaidLevel[] = ['Sem RAID', 'RAID 0', 'RAID 1', 'RAID 5', 'RAID 6', 'RAID 10'];
const MANUAL_DISK_CAPACITIES = [1, 2, 4, 6, 8, 10, 12];
const AUTO_DISK_CAPACITIES = [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
const RETENTION_SHORTCUTS = [7, 15, 30];

export function StorageModule({
  storage,
  calc,
  catalogNvrs,
  onChange,
}: {
  storage: StorageConfig;
  calc: ProjectCalculations;
  catalogNvrs: EquipmentCatalogItem[];
  onChange: (patch: Partial<StorageConfig>) => void;
}) {
  const isManual = storage.storageMode === 'manual';
  const nvrCount = Math.max(1, Math.round(storage.nvrCount || 1));

  const totalDays = Math.max(1, Math.round(storage.retentionDays || 1));
  const rawDays = Array.from({ length: 7 }, (_, i) =>
    i === 0 ? 1 : i === 6 ? totalDays : Math.max(1, Math.round(1 + (i / 6) * (totalDays - 1)))
  );
  const uniqueDays = Array.from(new Set(rawDays)).sort((a, b) => a - b);
  const daysSeries = uniqueDays.map((day) => ({
    dia: `D${day}`,
    tb: Number((calc.storage.dailyStorageTB * day * (1 + storage.storageMarginPercent / 100)).toFixed(2)),
  }));

  const applyCatalogNvr = (id: string) => {
    const found = catalogNvrs.find((n) => n.id === id);
    if (!found) return;
    onChange({
      nvrChannels: Number(found.specs.nvrChannels) || storage.nvrChannels,
      nvrBays: Number(found.specs.nvrBays) || storage.nvrBays,
      nvrIncomingMbps: Number(found.specs.nvrIncomingMbps) || storage.nvrIncomingMbps,
    });
  };

  return (
    <div>
      <SectionHeader
        index="05"
        title="Armazenamento & NVR"
        subtitle="Escolha manualmente a quantidade exata de HDs ou use o cálculo automático limitado às baias disponíveis dos NVRs."
        action={
          catalogNvrs.length > 0 ? (
            <select
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
              defaultValue=""
              onChange={(e) => {
                applyCatalogNvr(e.target.value);
                e.target.value = '';
              }}
            >
              <option value="">Aplicar NVR do catálogo…</option>
              {catalogNvrs.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.brand} — {n.model}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard
          label="Consumo Diário"
          value={`${formatNumberBR(calc.storage.dailyStorageTB, 3)} TB`}
          sublabel={`${formatNumberBR(calc.storage.dailyStorageGB, 1)} GB/dia · ${formatNumberBR(calc.storage.monthlyStorageTB, 2)} TB/mês`}
        />
        <KpiCard
          label="Necessário p/ Retenção"
          value={`${formatNumberBR(calc.storage.requiredNetStorageTB, 2)} TB`}
          sublabel={`${formatIntBR(storage.retentionDays)} dias · ${storage.recordingMode}`}
          tone="tech"
        />
        <KpiCard
          label={isManual ? 'HDs Definidos (Manual)' : `HDs no Orçamento (${storage.raidLevel})`}
          value={formatDiskAllocation(calc.storage.recommendedDiskCount, storage.diskCapacityTB, nvrCount)}
          sublabel={`Útil: ${formatNumberBR(calc.storage.usableCapacityTB, 2)} TB (~${formatNumberBR(calc.storage.retentionEstimateWithRecommendedDisksDays, 0)} dias)`}
          tone={calc.storage.nvrBaysOk ? 'ok' : 'warning'}
        />
        <KpiCard
          label="Throughput NVR"
          value={`${formatNumberBR(calc.storage.nvrBandwidthUtilizationPct, 0)}%`}
          sublabel={`${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)} (c/ margem) / ${formatIntBR(calc.storage.nvrTotalIncomingMbps)} Mbps`}
          tone={calc.storage.nvrBandwidthOk && calc.storage.nvrChannelsOk ? 'ok' : 'critical'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="font-display text-base font-bold text-[#0B1B34]">
              HDs, Gravação e Redundância
            </h3>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onChange({ storageMode: 'auto' })}
                className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                  !isManual ? 'bg-[#0B1B34] text-white shadow-xs' : 'text-slate-600 hover:text-[#0B1B34]'
                }`}
              >
                Automático
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    storageMode: 'manual',
                    manualDiskCount: storage.manualDiskCount ?? Math.max(1, calc.storage.recommendedDiskCount),
                    diskCapacityTB: MANUAL_DISK_CAPACITIES.includes(storage.diskCapacityTB)
                      ? storage.diskCapacityTB
                      : 4,
                  })
                }
                className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                  isManual ? 'bg-[#EA580C] text-white shadow-xs' : 'text-slate-600 hover:text-[#0B1B34]'
                }`}
              >
                Manual
              </button>
            </div>
          </div>

          {/* Dedicated Manual HD Block */}
          {isManual ? (
            <div className="rounded-lg bg-orange-50/70 border border-orange-200 p-4 space-y-3">
              <div className="text-xs font-semibold text-orange-950">
                Modo Manual ativo — exatamente esta quantidade de HDs vai para a Lista de Materiais, Comercial NDS e PDFs.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Quantidade de HDs">
                  <input
                    type="number"
                    min={0}
                    max={64}
                    className={`${inputCls} font-mono tabular-nums bg-white`}
                    value={storage.manualDiskCount ?? calc.storage.recommendedDiskCount}
                    onChange={(e) =>
                      onChange({
                        storageMode: 'manual',
                        manualDiskCount: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      })
                    }
                  />
                </Field>
                <Field label="Capacidade por HD">
                  <select
                    className={`${inputCls} font-mono tabular-nums bg-white`}
                    value={storage.diskCapacityTB}
                    onChange={(e) => onChange({ diskCapacityTB: Number(e.target.value) || 4 })}
                  >
                    {MANUAL_DISK_CAPACITIES.map((tb) => (
                      <option key={tb} value={tb}>
                        {tb} TB
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 4, 6, 8].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => onChange({ storageMode: 'manual', manualDiskCount: qty })}
                    className={`px-2.5 py-1 rounded border text-[11px] font-mono font-medium cursor-pointer ${
                      (storage.manualDiskCount ?? calc.storage.recommendedDiskCount) === qty
                        ? 'border-[#EA580C] bg-[#EA580C] text-white'
                        : 'border-orange-200 bg-white text-orange-900 hover:bg-orange-100'
                    }`}
                  >
                    {qty}× HD
                  </button>
                ))}
              </div>
            </div>
          ) : calc.storage.diskCountCappedToBays ? (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Para <strong>{formatIntBR(storage.retentionDays)} dias</strong> ({storage.raidLevel}), o cálculo técnico sugere{' '}
                <strong>{formatIntBR(calc.storage.autoRecommendedDiskCount)}× {storage.diskCapacityTB} TB</strong>, mas o(s) NVR(s) têm{' '}
                <strong>{formatIntBR(calc.storage.installedDiskBays)} baia(s)</strong>. A Lista de Materiais foi limitada a{' '}
                <strong>{formatIntBR(calc.storage.recommendedDiskCount)}× {storage.diskCapacityTB} TB</strong> para não inflar a proposta.
                Ajuste para o modo <strong>Manual</strong>, aumente a capacidade dos discos ou adicione outro NVR se precisar de mais dias.
              </span>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3.5">
            <Field label="Dias de Retenção">
              <div className="space-y-1.5">
                <input
                  type="number"
                  min={1}
                  max={365}
                  className={`${inputCls} font-mono tabular-nums`}
                  value={storage.retentionDays}
                  onChange={(e) => onChange({ retentionDays: Math.max(1, Number(e.target.value) || 1) })}
                />
                <div className="flex gap-1.5">
                  {RETENTION_SHORTCUTS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChange({ retentionDays: d })}
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono cursor-pointer ${
                        storage.retentionDays === d
                          ? 'border-[#0284C7] bg-sky-50 text-[#0369A1] font-semibold'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
            </Field>
            <Field label="Modo de Gravação">
              <select
                className={inputCls}
                value={storage.recordingMode}
                onChange={(e) => onChange({ recordingMode: e.target.value as RecordingMode })}
              >
                <option value="Contínua">Contínua (24h)</option>
                <option value="Movimento">Por Movimento</option>
              </select>
            </Field>
            {storage.recordingMode === 'Movimento' ? (
              <Field label="Atividade Estimada (%)" hint="Ex.: 40% = 9,6h/dia de gravação">
                <input
                  type="number"
                  min={5}
                  max={100}
                  className={`${inputCls} font-mono tabular-nums`}
                  value={storage.motionDutyCyclePercent}
                  onChange={(e) =>
                    onChange({ motionDutyCyclePercent: Math.min(100, Math.max(5, Number(e.target.value) || 40)) })
                  }
                />
              </Field>
            ) : (
              <Field label="Margem Extra (%)" hint="Opcional (padrão 5%)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  className={`${inputCls} font-mono tabular-nums`}
                  value={storage.storageMarginPercent}
                  onChange={(e) => onChange({ storageMarginPercent: Math.max(0, Number(e.target.value) || 0) })}
                />
              </Field>
            )}
            <Field label="Overhead Filesystem (%)">
              <input
                type="number"
                min={0}
                max={25}
                className={`${inputCls} font-mono tabular-nums`}
                value={storage.filesystemOverheadPercent}
                onChange={(e) => onChange({ filesystemOverheadPercent: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
            <Field label="Configuração RAID">
              <select
                className={inputCls}
                value={storage.raidLevel}
                onChange={(e) => onChange({ raidLevel: e.target.value as RaidLevel })}
              >
                {RAID_LEVELS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
            {!isManual ? (
              <Field label="Capacidade por Disco (TB)">
                <select
                  className={`${inputCls} font-mono tabular-nums`}
                  value={storage.diskCapacityTB}
                  onChange={(e) => onChange({ diskCapacityTB: Number(e.target.value) || 8 })}
                >
                  {AUTO_DISK_CAPACITIES.map((tb) => (
                    <option key={tb} value={tb}>
                      {tb} TB
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
          </div>

          <h4 className="font-display text-sm font-bold text-[#0B1B34] border-t border-slate-100 pt-4">
            Especificação do(s) NVR(s)
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Qtd NVRs">
              <input
                type="number"
                min={1}
                className={`${inputCls} font-mono tabular-nums`}
                value={storage.nvrCount}
                onChange={(e) => onChange({ nvrCount: Math.max(1, Number(e.target.value) || 1) })}
              />
            </Field>
            <Field label="Canais / NVR">
              <input
                type="number"
                min={4}
                className={`${inputCls} font-mono tabular-nums`}
                value={storage.nvrChannels}
                onChange={(e) => onChange({ nvrChannels: Math.max(1, Number(e.target.value) || 16) })}
              />
            </Field>
            <Field label="Baias / NVR">
              <input
                type="number"
                min={1}
                className={`${inputCls} font-mono tabular-nums`}
                value={storage.nvrBays}
                onChange={(e) => onChange({ nvrBays: Math.max(1, Number(e.target.value) || 1) })}
              />
            </Field>
            <Field label="Entrada (Mbps)">
              <input
                type="number"
                min={20}
                className={`${inputCls} font-mono tabular-nums`}
                value={storage.nvrIncomingMbps}
                onChange={(e) => onChange({ nvrIncomingMbps: Math.max(10, Number(e.target.value) || 160) })}
              />
            </Field>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col">
          <h3 className="font-display text-base font-bold text-[#0B1B34] mb-1">
            Curva de Crescimento de Gravação (TB)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Acumulado estimado ao longo de {storage.retentionDays} dias com margem de {storage.storageMarginPercent}%.
          </p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={daysSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(value) => [`${formatNumberBR(Number(value), 2)} TB`, 'Acumulado']} />
                <Area type="monotone" dataKey="tb" stroke="#0284C7" fill="#0284C7" fillOpacity={0.14} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">Compatibilidade de canais</span>
              <StatusIndicator
                severity={calc.storage.nvrChannelsOk ? 'ok' : 'critical'}
                label={`${formatIntBR(calc.cameras.totalCameras)}/${formatIntBR(calc.storage.nvrTotalChannels)} ch`}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">Banda de recebimento do NVR</span>
              <StatusIndicator
                severity={calc.storage.nvrBandwidthOk ? 'ok' : 'critical'}
                label={`${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)}/${formatIntBR(calc.storage.nvrTotalIncomingMbps)} Mbps`}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">
                Baias disponíveis vs. HDs{nvrCount > 1 ? ' (total)' : ''}
              </span>
              <StatusIndicator
                severity={
                  calc.storage.recommendedDiskCount <= calc.storage.installedDiskBays
                    ? calc.storage.diskCountCappedToBays
                      ? 'warning'
                      : 'ok'
                    : 'critical'
                }
                label={`${formatIntBR(calc.storage.recommendedDiskCount)}/${formatIntBR(calc.storage.installedDiskBays)} baias`}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
