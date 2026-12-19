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
import type {
  EquipmentCatalogItem,
  RaidLevel,
  RecordingMode,
  StorageConfig,
} from '../../types/project';
import { Field, inputCls, KpiCard, SectionHeader, StatusIndicator } from '../shared/UiPrimitives';

const RAID_LEVELS: RaidLevel[] = ['Sem RAID', 'RAID 0', 'RAID 1', 'RAID 5', 'RAID 6', 'RAID 10'];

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
  const daysSeries = Array.from({ length: 7 }, (_, i) => {
    const day = Math.round(((i + 1) / 7) * storage.retentionDays);
    return {
      dia: `D${day}`,
      tb: Number((calc.storage.dailyStorageTB * day * (1 + storage.storageMarginPercent / 100)).toFixed(2)),
    };
  });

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
        subtitle="Cálculo de retenção diária, mensal e líquida em TB (base SI decimal) com overhead de sistema de arquivos e redundância RAID."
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
          value={`${calc.storage.dailyStorageTB.toFixed(3)} TB`}
          sublabel={`${calc.storage.dailyStorageGB.toFixed(1)} GB/dia · ${calc.storage.monthlyStorageTB.toFixed(2)} TB/mês`}
        />
        <KpiCard
          label="Necessário p/ Retenção"
          value={`${calc.storage.requiredNetStorageTB.toFixed(2)} TB`}
          sublabel={`${storage.retentionDays} dias · ${storage.recordingMode}`}
          tone="tech"
        />
        <KpiCard
          label={`Discos Recomendados (${storage.raidLevel})`}
          value={`${calc.storage.recommendedDiskCount}× ${storage.diskCapacityTB} TB`}
          sublabel={`Útil: ${calc.storage.usableCapacityTB.toFixed(2)} TB (~${calc.storage.retentionEstimateWithRecommendedDisksDays.toFixed(0)} dias)`}
          tone={calc.storage.nvrBaysOk ? 'ok' : 'critical'}
        />
        <KpiCard
          label="Throughput NVR"
          value={`${calc.storage.nvrBandwidthUtilizationPct.toFixed(0)}%`}
          sublabel={`${calc.network.totalEstimatedTrafficMbps.toFixed(0)} / ${calc.storage.nvrTotalIncomingMbps} Mbps`}
          tone={calc.storage.nvrBandwidthOk && calc.storage.nvrChannelsOk ? 'ok' : 'critical'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#0B1B34] border-b border-slate-100 pb-3">
            Parâmetros de Gravação e Redundância
          </h3>
          <div className="grid grid-cols-2 gap-3.5">
            <Field label="Dias de Retenção">
              <input
                type="number"
                min={1}
                max={365}
                className={`${inputCls} font-mono tabular-nums`}
                value={storage.retentionDays}
                onChange={(e) => onChange({ retentionDays: Math.max(1, Number(e.target.value) || 1) })}
              />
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
                  onChange={(e) => onChange({ motionDutyCyclePercent: Math.min(100, Math.max(5, Number(e.target.value) || 40)) })}
                />
              </Field>
            ) : (
              <Field label="Margem Extra (%)" hint="Segurança p/ picos de movimento">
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
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="Capacidade por Disco (TB)">
              <select
                className={`${inputCls} font-mono tabular-nums`}
                value={storage.diskCapacityTB}
                onChange={(e) => onChange({ diskCapacityTB: Number(e.target.value) || 8 })}
              >
                {[1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20].map((tb) => (
                  <option key={tb} value={tb}>{tb} TB</option>
                ))}
              </select>
            </Field>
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
                <Tooltip formatter={(value) => [`${value} TB`, 'Acumulado']} />
                <Area type="monotone" dataKey="tb" stroke="#0284C7" fill="#0284C7" fillOpacity={0.14} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">Compatibilidade de canais</span>
              <StatusIndicator
                severity={calc.storage.nvrChannelsOk ? 'ok' : 'critical'}
                label={`${calc.cameras.totalCameras}/${calc.storage.nvrTotalChannels} ch`}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">Banda de recebimento do NVR</span>
              <StatusIndicator
                severity={calc.storage.nvrBandwidthOk ? 'ok' : 'critical'}
                label={`${calc.network.totalEstimatedTrafficMbps.toFixed(0)}/${calc.storage.nvrTotalIncomingMbps} Mbps`}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">Baias disponíveis vs. discos necessários</span>
              <StatusIndicator
                severity={calc.storage.nvrBaysOk ? 'ok' : 'critical'}
                label={`${calc.storage.recommendedDiskCount}/${calc.storage.installedDiskBays} baias`}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
