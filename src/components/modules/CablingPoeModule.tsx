import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import {
  CABLE_CHANNEL_LIMIT_M,
  CABLE_PERMANENT_LIMIT_M,
  POE_STANDARDS,
  type ProjectCalculations,
} from '../../engine/calculations';
import { formatIntBR, formatNumberBR } from '../../lib/formatters';
import type {
  CableCategory,
  CableEnvironment,
  CableShielding,
  CablingConfig,
  NetworkConfig,
} from '../../types/project';
import { Field, inputCls, KpiCard, SectionHeader } from '../shared/UiPrimitives';

export function CablingPoeModule({
  cabling,
  network,
  calc,
  onChangeCabling,
  onChangeNetwork,
}: {
  cabling: CablingConfig;
  network: NetworkConfig;
  calc: ProjectCalculations;
  onChangeCabling: (patch: Partial<CablingConfig>) => void;
  onChangeNetwork: (patch: Partial<NetworkConfig>) => void;
}) {
  const customDistText = cabling.customDistancesM.join(', ');

  const handleCustomDistances = (raw: string) => {
    const parsed = raw
      .split(/[,;\s]+/)
      .map((s) => Number(s.trim().replace(',', '.')))
      .filter((n) => !Number.isNaN(n) && n > 0);
    onChangeCabling({ customDistancesM: parsed });
  };

  return (
    <div>
      <SectionHeader
        index="03"
        title="Cabeamento Estruturado & PoE"
        subtitle="Referência normativa de 90 m para enlace permanente e 100 m para canal Ethernet completo (TIA-568 / NBR 14565)."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard
          label="Total de Pontos"
          value={formatIntBR(calc.cabling.totalPoints)}
          sublabel={`${formatIntBR(calc.cameras.totalCameras)} câmeras + ${formatIntBR(cabling.extraNetworkPoints)} extras`}
        />
        <KpiCard
          label="Metragem Total c/ Sobras"
          value={`${formatIntBR(calc.cabling.totalWithSlackRoundedM)} m`}
          sublabel={`${formatIntBR(calc.cabling.boxes305m)} caixa(s) de 305 m`}
          tone="tech"
        />
        <KpiCard
          label="Pontos > 90 m / > 100 m"
          value={`${formatIntBR(calc.cabling.exceededPermanentCount)} / ${formatIntBR(calc.cabling.exceededChannelCount)}`}
          sublabel={`Máx: ${formatNumberBR(calc.cabling.maxDistanceM, 1)} m`}
          tone={
            calc.cabling.exceededChannelCount > 0
              ? 'critical'
              : calc.cabling.exceededPermanentCount > 0
              ? 'warning'
              : 'ok'
          }
        />
        <KpiCard
          label="Orçamento PoE Requerido"
          value={`${formatNumberBR(calc.poe.requiredBudgetWithMarginsW, 1)} W`}
          sublabel={`Instalado: ${formatIntBR(calc.poe.installedPoEBudgetW)} W (${formatNumberBR(calc.poe.poeUtilizationPct, 0)}%)`}
          tone={calc.poe.poeBalanceW < 0 ? 'critical' : calc.poe.poeUtilizationPct > 85 ? 'warning' : 'ok'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Cabling Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-display text-base font-bold text-[#0B1B34]">Parâmetros de Cabeamento</h3>
            <span className="text-xs text-slate-500">
              Fonte:{' '}
              {calc.cabling.distanceSource === 'smart_plan'
                ? 'Planta Smart Plan'
                : calc.cabling.distanceSource === 'custom'
                ? 'Distâncias individuais'
                : 'Distância média'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <Field label="Categoria do Cabo">
              <select
                className={inputCls}
                value={cabling.category}
                onChange={(e) => onChangeCabling({ category: e.target.value as CableCategory })}
              >
                <option value="Cat5e">Cat5e</option>
                <option value="Cat6">Cat6</option>
                <option value="Cat6A">Cat6A</option>
              </select>
            </Field>
            <Field label="Tipo de Instalação">
              <select
                className={inputCls}
                value={cabling.environment}
                onChange={(e) => onChangeCabling({ environment: e.target.value as CableEnvironment })}
              >
                <option value="Interna">Interna</option>
                <option value="Externa">Externa (UV/Umidade)</option>
              </select>
            </Field>
            <Field label="Blindagem">
              <select
                className={inputCls}
                value={cabling.shielding}
                onChange={(e) => onChangeCabling({ shielding: e.target.value as CableShielding })}
              >
                <option value="UTP">UTP</option>
                <option value="Blindado (FTP/STP)">Blindado (FTP/STP)</option>
              </select>
            </Field>
            <Field label="Pontos Extras de Rede">
              <input
                type="number"
                min={0}
                className={`${inputCls} font-mono tabular-nums`}
                value={cabling.extraNetworkPoints}
                onChange={(e) => onChangeCabling({ extraNetworkPoints: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
            <Field label="Distância Média (m)">
              <input
                type="number"
                min={1}
                className={`${inputCls} font-mono tabular-nums`}
                value={cabling.averageDistanceM}
                onChange={(e) => onChangeCabling({ averageDistanceM: Math.max(1, Number(e.target.value) || 1) })}
              />
            </Field>
            <Field label="Quantidade de Racks">
              <input
                type="number"
                min={1}
                className={`${inputCls} font-mono tabular-nums`}
                value={cabling.racksCount}
                onChange={(e) => onChangeCabling({ racksCount: Math.max(1, Number(e.target.value) || 1) })}
              />
            </Field>
            <Field label="Margem de Sobras (%)" hint="Curvas, reservas e folgas técnicas">
              <input
                type="number"
                min={0}
                max={60}
                className={`${inputCls} font-mono tabular-nums`}
                value={cabling.slackPercent}
                onChange={(e) => onChangeCabling({ slackPercent: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
            <Field label="Terminação / Ponta (m)" hint="Aplicado nas duas extremidades">
              <input
                type="number"
                min={0}
                max={10}
                step={0.5}
                className={`${inputCls} font-mono tabular-nums`}
                value={cabling.terminationAllowanceM}
                onChange={(e) => onChangeCabling({ terminationAllowanceM: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
            <Field label="Subida/Descida Vertical (m)" hint="Usado no Smart Plan">
              <input
                type="number"
                min={0}
                max={20}
                step={0.5}
                className={`${inputCls} font-mono tabular-nums`}
                value={cabling.verticalDropM}
                onChange={(e) => onChangeCabling({ verticalDropM: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
            <div className="col-span-2">
              <Field label="Localização dos Switches">
                <input
                  type="text"
                  className={inputCls}
                  value={cabling.switchLocations}
                  onChange={(e) => onChangeCabling({ switchLocations: e.target.value })}
                  placeholder="Ex.: Rack Térreo / Sala TI / Galpão"
                />
              </Field>
            </div>
          </div>

          <Field
            label="Distâncias Individuais (m, separadas por vírgula — opcional)"
            hint="Exemplo: 28, 45, 72, 95, 110. Se vazio, usa o Smart Plan (se ativo) ou a distância média."
          >
            <input
              type="text"
              className={`${inputCls} font-mono`}
              defaultValue={customDistText}
              onBlur={(e) => handleCustomDistances(e.target.value)}
              placeholder="Opcional: 35, 50, 92, 108"
            />
          </Field>

          <div className="flex flex-wrap gap-5 pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={cabling.fiberBackboneNeeded}
                onChange={(e) => onChangeCabling({ fiberBackboneNeeded: e.target.checked })}
                className="rounded border-slate-300 text-[#0284C7]"
              />
              Prever backbone em fibra óptica
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={cabling.useSmartPlanDistances}
                onChange={(e) => onChangeCabling({ useSmartPlanDistances: e.target.checked })}
                className="rounded border-slate-300 text-[#0284C7]"
              />
              Usar distâncias do NDS Smart Plan
            </label>
          </div>

          {calc.cabling.exceededPermanentCount > 0 ? (
            <div className="rounded-md bg-amber-50 border border-amber-200 p-3 flex gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <div>
                <strong>Alerta de distância normativa:</strong> {calc.cabling.exceededPermanentCount} ponto(s) excedem{' '}
                {CABLE_PERMANENT_LIMIT_M} m (enlace permanente) e {calc.cabling.exceededChannelCount} excedem{' '}
                {CABLE_CHANNEL_LIMIT_M} m (canal completo). Sugestão: {calc.cabling.intermediateSwitchesSuggested}{' '}
                switch(es) intermediário(s) ou backbone em fibra.
              </div>
            </div>
          ) : (
            <div className="rounded-md bg-emerald-50 border border-emerald-200 p-3 flex gap-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>Todos os trechos avaliados respeitam o limite permanente de {CABLE_PERMANENT_LIMIT_M} m.</span>
            </div>
          )}
        </div>

        {/* PoE Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-display text-base font-bold text-[#0B1B34]">Dimensionamento PoE (IEEE 802.3)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Considera consumo PD, perda elétrica no cabeamento, margem de projeto e crescimento futuro.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Perda no Cabo (%)">
              <input
                type="number"
                min={0}
                max={35}
                className={`${inputCls} font-mono tabular-nums`}
                value={network.cableLossPercent}
                onChange={(e) => onChangeNetwork({ cableLossPercent: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
            <Field label="Margem PoE (%)">
              <input
                type="number"
                min={0}
                max={100}
                className={`${inputCls} font-mono tabular-nums`}
                value={network.poeMarginPercent}
                onChange={(e) => onChangeNetwork({ poeMarginPercent: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
            <Field label="Expansão (%)">
              <input
                type="number"
                min={0}
                max={100}
                className={`${inputCls} font-mono tabular-nums`}
                value={network.growthMarginPercent}
                onChange={(e) => onChangeNetwork({ growthMarginPercent: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
          </div>

          <dl className="divide-y divide-slate-100 text-sm">
            {[
              ['Potência Nominal PD (câmeras)', `${formatNumberBR(calc.poe.totalPdNominalW, 1)} W`],
              ['Perda estimada no cabeamento', `+ ${formatNumberBR(calc.poe.totalCableLossW, 1)} W`],
              ['Potência exigida na porta (PSE)', `${formatNumberBR(calc.poe.totalPseBeforeMarginW, 1)} W`],
              ['Orçamento PoE total c/ margens', `${formatNumberBR(calc.poe.requiredBudgetWithMarginsW, 1)} W`],
              ['Orçamento PoE instalado (switches)', `${formatNumberBR(calc.poe.installedPoEBudgetW, 1)} W`],
              [
                'Saldo de potência',
                `${calc.poe.poeBalanceW >= 0 ? '+' : ''}${formatNumberBR(calc.poe.poeBalanceW, 1)} W`,
              ],
              ['Switches 24P / 370W (por portas)', `${formatIntBR(calc.poe.recommendedMinSwitchesByPorts24)} un`],
              ['Switches 24P / 370W (por PoE)', `${formatIntBR(calc.poe.recommendedMinSwitchesByPoE370W)} un`],
            ].map(([k, v]) => (
              <div key={k} className="py-2 flex items-center justify-between gap-2">
                <dt className="text-slate-600 text-xs">{k}</dt>
                <dd className="font-mono tabular-nums text-xs font-semibold text-[#0B1B34]">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="rounded-md bg-slate-50 border border-slate-200 p-3 flex gap-2 text-xs text-slate-600">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0284C7]" />
            <span>
              Recomendação de switches nunca é baseada apenas no número de portas: validamos simultaneamente potência máxima por porta, orçamento PoE total e capacidade de uplink.
            </span>
          </div>
        </div>
      </div>

      {/* IEEE 802.3 full-width responsive reference */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 mb-6">
        <h4 className="font-display text-sm font-bold text-[#0B1B34] mb-3">
          Referência IEEE 802.3 (PSE vs. PD entregue)
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {Object.values(POE_STANDARDS).map((st) => (
            <div
              key={st.label}
              className="min-w-0 border border-slate-200 bg-slate-50/50 rounded-md px-3 py-2.5 flex flex-col gap-1"
            >
              <span className="text-slate-800 font-semibold break-words leading-snug">{st.label}</span>
              <span className="font-mono tabular-nums text-[11px] text-[#0369A1] font-medium break-words">
                {formatNumberBR(st.pseW, 1)} W → {formatNumberBR(st.pdW, 2)} W
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Derived cabling materials */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="font-display text-sm font-bold text-[#0B1B34] mb-3">Quantitativo Automático de Cabeamento</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-sm">
          {[
            ['Enlace Permanente', `${formatNumberBR(calc.cabling.totalPermanentCableM, 1)} m`],
            ['Total c/ Sobras', `${formatIntBR(calc.cabling.totalWithSlackRoundedM)} m`],
            ['Caixas 305 m', `${formatIntBR(calc.cabling.boxes305m)} un`],
            ['Conectores RJ45 (+5%)', `${formatIntBR(calc.cabling.rj45Connectors)} un`],
            ['Patch Panels 24P', `${formatIntBR(calc.cabling.patchPanels24p)} un`],
            ['Patch Cords (2/pt)', `${formatIntBR(calc.cabling.patchCords)} un`],
          ].map(([k, v]) => (
            <div key={k} className="border-t border-slate-100 pt-2">
              <div className="text-[11px] text-slate-500">{k}</div>
              <div className="font-mono tabular-nums text-base font-semibold text-[#0B1B34] mt-0.5">{v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
