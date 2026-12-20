import { Plus, Trash2 } from 'lucide-react';
import type { ProjectCalculations } from '../../engine/calculations';
import { makeId } from '../../engine/defaults';
import { formatIntBR, formatNumberBR } from '../../lib/formatters';
import type {
  EquipmentCatalogItem,
  NetworkConfig,
  SwitchSpec,
} from '../../types/project';
import {
  btnPrimaryCls,
  Field,
  inputCls,
  KpiCard,
  SectionHeader,
  StatusIndicator,
} from '../shared/UiPrimitives';

export function SwitchesNetworkModule({
  switches,
  network,
  calc,
  catalogSwitches,
  defaultRackLocation,
  onChangeSwitches,
  onChangeNetwork,
}: {
  switches: SwitchSpec[];
  network: NetworkConfig;
  calc: ProjectCalculations;
  catalogSwitches: EquipmentCatalogItem[];
  defaultRackLocation?: string;
  onChangeSwitches: (next: SwitchSpec[]) => void;
  onChangeNetwork: (patch: Partial<NetworkConfig>) => void;
}) {
  const addSwitch = (template?: EquipmentCatalogItem) => {
    const s = template?.specs || {};
    const sw: SwitchSpec = {
      id: makeId('sw'),
      name: `SW-POE-${String(switches.length + 1).padStart(2, '0')}`,
      brand: template?.brand || 'Referência Genérica',
      model: template?.model || '24P Gigabit PoE+ 370W',
      location: defaultRackLocation?.trim() || 'Rack Principal — Sala Técnica',
      quantity: 1,
      totalPorts: Number(s.totalPorts) || 24,
      gigabitPorts: Number(s.gigabitPorts) || 24,
      ports2_5G: Number(s.ports2_5G) || 0,
      sfpPorts: Number(s.sfpPorts) || 2,
      sfpPlusPorts: Number(s.sfpPlusPorts) || 2,
      switchingCapacityGbps: Number(s.switchingCapacityGbps) || 88,
      poeBudgetW: Number(s.poeBudgetW) || 370,
      maxWattsPerPort: Number(s.maxWattsPerPort) || 30,
      managed: s.managed !== undefined ? Boolean(s.managed) : true,
      vlanSupport: s.vlanSupport !== undefined ? Boolean(s.vlanSupport) : true,
      qosSupport: s.qosSupport !== undefined ? Boolean(s.qosSupport) : true,
      assignedCameraCount: Math.max(0, calc.switches.unassignedCameras),
    };
    onChangeSwitches([...switches, sw]);
  };

  const updateSwitch = (id: string, patch: Partial<SwitchSpec>) => {
    onChangeSwitches(switches.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSwitch = (id: string) => {
    onChangeSwitches(switches.filter((s) => s.id !== id));
  };

  return (
    <div>
      <SectionHeader
        index="04"
        title="Switches & Dimensionamento de Rede"
        subtitle="Validação real de portas, orçamento PoE, potência por porta, capacidade de comutação, uplinks e tráfego agregado."
        action={
          <>
            {catalogSwitches.length > 0 ? (
              <select
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                defaultValue=""
                onChange={(e) => {
                  const found = catalogSwitches.find((c) => c.id === e.target.value);
                  if (found) addSwitch(found);
                  e.target.value = '';
                }}
              >
                <option value="">Adicionar do catálogo…</option>
                {catalogSwitches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.brand} — {c.model}
                  </option>
                ))}
              </select>
            ) : null}
            <button className={btnPrimaryCls} onClick={() => addSwitch()}>
              <Plus className="w-4 h-4" />
              Adicionar Switch
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard
          label="Câmeras Alocadas"
          value={`${formatIntBR(calc.switches.totalAssignedCameras)} / ${formatIntBR(calc.cameras.totalCameras)}`}
          sublabel={
            calc.switches.unassignedCameras > 0
              ? `${formatIntBR(calc.switches.unassignedCameras)} pendente(s)`
              : `Distribuição completa · ${formatIntBR(calc.switches.totalSwitchUnits)} sw`
          }
          tone={calc.switches.unassignedCameras > 0 ? 'warning' : 'ok'}
        />
        <KpiCard
          label="Orçamento PoE Instalado"
          value={`${formatIntBR(calc.switches.totalInstalledPoEBudgetW)} W`}
          sublabel={`Requerido: ${formatNumberBR(calc.poe.requiredBudgetWithMarginsW, 0)} W (${formatNumberBR(calc.poe.poeUtilizationPct, 0)}% c/ margens)`}
          tone={calc.poe.poeBalanceW < 0 ? 'critical' : calc.poe.poeUtilizationPct > 85 ? 'warning' : 'ok'}
        />
        <KpiCard
          label="Tráfego Agregado Total"
          value={`${formatNumberBR(calc.network.totalAggregatedMbps, 0)} Mbps`}
          sublabel={`Vídeo (c/ margem): ${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)} + Est.: ${formatNumberBR(calc.network.monitoringTrafficMbps, 0)} Mbps`}
          tone="tech"
        />
        <KpiCard
          label="Uso do Uplink Principal"
          value={`${formatNumberBR(calc.network.uplinkUtilizationPct, 0)}%`}
          sublabel={`${formatNumberBR(calc.network.totalAggregatedMbps, 0)} / ${formatIntBR(calc.network.uplinkCapacityMbps)} Mbps`}
          tone={
            calc.network.uplinkUtilizationPct > 90
              ? 'critical'
              : calc.network.uplinkUtilizationPct > 70
              ? 'warning'
              : 'ok'
          }
        />
      </div>

      {/* Network Global Parameters */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 mb-6">
        <h3 className="font-display text-sm font-bold text-[#0B1B34] mb-4">Parâmetros Globais de Tráfego e Backbone</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-2">
            <Field label="Overhead Rede (%)">
              <input
                type="number"
                min={0}
                max={60}
                className={`${inputCls} font-mono tabular-nums`}
                value={network.trafficOverheadPercent}
                onChange={(e) => onChangeNetwork({ trafficOverheadPercent: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2 lg:col-span-4 min-w-[210px]">
            <Field label="Velocidade Uplink">
              <select
                className={`${inputCls} font-mono tabular-nums min-w-[200px]`}
                value={network.uplinkSpeedMbps}
                onChange={(e) => onChangeNetwork({ uplinkSpeedMbps: Number(e.target.value) || 1000 })}
              >
                <option value={1000}>1 Gbps (Gigabit / SFP)</option>
                <option value={2500}>2,5 Gbps</option>
                <option value={10000}>10 Gbps (SFP+ Fibra)</option>
              </select>
            </Field>
          </div>
          <div className="lg:col-span-2">
            <Field label="Estações Monit.">
              <input
                type="number"
                min={0}
                className={`${inputCls} font-mono tabular-nums`}
                value={network.monitoringStations}
                onChange={(e) => onChangeNetwork({ monitoringStations: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
          </div>
          <div className="lg:col-span-2">
            <Field label="Streams / Estação">
              <input
                type="number"
                min={0}
                className={`${inputCls} font-mono tabular-nums`}
                value={network.streamsPerStation}
                onChange={(e) => onChangeNetwork({ streamsPerStation: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2 lg:col-span-2 flex flex-wrap lg:flex-col items-start gap-2 lg:gap-1.5 pb-1 whitespace-nowrap">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={network.vlanSegmented}
                onChange={(e) => onChangeNetwork({ vlanSegmented: e.target.checked })}
                className="rounded border-slate-300 text-[#0284C7]"
              />
              VLAN CFTV
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={network.firewallPresent}
                onChange={(e) => onChangeNetwork({ firewallPresent: e.target.checked })}
                className="rounded border-slate-300 text-[#0284C7]"
              />
              Firewall
            </label>
          </div>
        </div>
      </div>

      {/* Switch cards */}
      <div className="space-y-4">
        {switches.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
            <p className="text-sm text-slate-600">Nenhum switch configurado.</p>
            <button className={`${btnPrimaryCls} mt-4`} onClick={() => addSwitch()}>
              <Plus className="w-4 h-4" />
              Adicionar primeiro switch
            </button>
          </div>
        ) : (
          calc.switches.evaluations.map((ev) => {
            const s = ev.sw;
            const overall =
              !ev.portsOk || !ev.poeBudgetOk || !ev.portPowerOk || ev.uplinkUtilizationPct > 100
                ? 'critical'
                : ev.poeUtilizationPct > 85 || ev.uplinkUtilizationPct > 80
                ? 'warning'
                : 'ok';

            return (
              <div key={s.id} className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 mb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      value={s.name}
                      onChange={(e) => updateSwitch(s.id, { name: e.target.value })}
                      className="font-display text-base font-bold text-[#0B1B34] bg-transparent border-b border-transparent focus:border-[#0284C7] focus:outline-none w-36"
                    />
                    <StatusIndicator
                      severity={overall}
                      label={overall === 'critical' ? 'Subdimensionado' : overall === 'warning' ? 'Atenção' : 'Adequado'}
                    />
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600 flex-wrap">
                    <span>{ev.unitCount} un</span>
                    <span>·</span>
                    <span>Portas: {ev.assignedCameras}/{ev.totalPortsForLine}</span>
                    <span>·</span>
                    <span>
                      PoE: {formatNumberBR(ev.estimatedPoELoadW, 0)}/{formatIntBR(ev.totalPoEBudgetForLine)} W ({formatNumberBR(ev.poeUtilizationPct, 0)}%)
                    </span>
                    <span>·</span>
                    <span>
                      Uplink: {formatNumberBR(ev.uplinkUtilizationPct, 0)}% ({formatNumberBR(ev.trafficMbps, 0)}/{formatIntBR(ev.uplinkCapacityMbps)} Mbps)
                    </span>
                    {ev.physicalPortSpeedMbps !== ev.uplinkCapacityMbps ? (
                      <span className="text-[11px] text-slate-400">
                        (porta {formatNumberBR(ev.physicalPortSpeedMbps / 1000, ev.physicalPortSpeedMbps % 1000 === 0 ? 0 : 1)}G)
                      </span>
                    ) : null}
                    <button
                      onClick={() => removeSwitch(s.id)}
                      className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                      title="Remover switch"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Row 1: Identification with comfortable widths */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 mb-3">
                  <div className="lg:col-span-2">
                    <Field label="Quantidade">
                      <input
                        type="number"
                        min={1}
                        className={`${inputCls} font-mono tabular-nums`}
                        value={s.quantity ?? 1}
                        onChange={(e) => updateSwitch(s.id, { quantity: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                      />
                    </Field>
                  </div>
                  <div className="lg:col-span-3">
                    <Field label="Fabricante">
                      <input className={inputCls} value={s.brand} onChange={(e) => updateSwitch(s.id, { brand: e.target.value })} />
                    </Field>
                  </div>
                  <div className="lg:col-span-4">
                    <Field label="Modelo">
                      <input className={inputCls} value={s.model} onChange={(e) => updateSwitch(s.id, { model: e.target.value })} />
                    </Field>
                  </div>
                  <div className="lg:col-span-3">
                    <Field label="Local / Rack">
                      <input
                        className={inputCls}
                        value={s.location}
                        placeholder="Rack Principal — Sala Técnica"
                        onChange={(e) => updateSwitch(s.id, { location: e.target.value })}
                      />
                    </Field>
                  </div>
                </div>

                {/* Row 2: Technical specs */}
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 mb-3">
                  <Field label="Câmeras Alocadas">
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={s.assignedCameraCount}
                      onChange={(e) => updateSwitch(s.id, { assignedCameraCount: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </Field>
                  <Field label="Orç. PoE / un (W)">
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={s.poeBudgetW}
                      onChange={(e) => updateSwitch(s.id, { poeBudgetW: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </Field>
                  <Field label="Máx. por Porta (W)">
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={s.maxWattsPerPort}
                      onChange={(e) => updateSwitch(s.id, { maxWattsPerPort: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </Field>

                  <Field label="Portas / un">
                    <input
                      type="number"
                      min={1}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={s.totalPorts}
                      onChange={(e) => updateSwitch(s.id, { totalPorts: Math.max(1, Number(e.target.value) || 1) })}
                    />
                  </Field>
                  <Field label="Portas Gigabit">
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={s.gigabitPorts}
                      onChange={(e) => updateSwitch(s.id, { gigabitPorts: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </Field>
                  <Field label="Portas 2.5G">
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={s.ports2_5G}
                      onChange={(e) => updateSwitch(s.id, { ports2_5G: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </Field>
                  <Field label="Portas SFP / SFP+">
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        title="SFP"
                        className={`${inputCls} font-mono tabular-nums px-2`}
                        value={s.sfpPorts}
                        onChange={(e) => updateSwitch(s.id, { sfpPorts: Math.max(0, Number(e.target.value) || 0) })}
                      />
                      <input
                        type="number"
                        min={0}
                        title="SFP+"
                        className={`${inputCls} font-mono tabular-nums px-2`}
                        value={s.sfpPlusPorts}
                        onChange={(e) => updateSwitch(s.id, { sfpPlusPorts: Math.max(0, Number(e.target.value) || 0) })}
                      />
                    </div>
                  </Field>
                  <Field label="Comutação (Gbps)">
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={s.switchingCapacityGbps}
                      onChange={(e) => updateSwitch(s.id, { switchingCapacityGbps: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </Field>
                </div>

                {/* Row 3: Feature flags aligned on a single horizontal line */}
                <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-slate-100 text-xs font-medium text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                    <input type="checkbox" className="rounded border-slate-300 text-[#0284C7]" checked={s.managed} onChange={(e) => updateSwitch(s.id, { managed: e.target.checked })} />
                    Gerenciável
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                    <input type="checkbox" className="rounded border-slate-300 text-[#0284C7]" checked={s.vlanSupport} onChange={(e) => updateSwitch(s.id, { vlanSupport: e.target.checked })} />
                    VLAN
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                    <input type="checkbox" className="rounded border-slate-300 text-[#0284C7]" checked={s.qosSupport} onChange={(e) => updateSwitch(s.id, { qosSupport: e.target.checked })} />
                    QoS
                  </label>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
