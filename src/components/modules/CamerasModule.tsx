import { Plus, Trash2 } from 'lucide-react';
import type { ProjectCalculations } from '../../engine/calculations';
import { makeId } from '../../engine/defaults';
import type {
  CameraGroup,
  CameraResolution,
  CameraType,
  EquipmentCatalogItem,
  PowerMethod,
  VideoCodec,
} from '../../types/project';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  Field,
  inputCls,
  KpiCard,
  SectionHeader,
} from '../shared/UiPrimitives';

const RESOLUTIONS: CameraResolution[] = ['2 MP', '4 MP', '5 MP', '8 MP', 'Personalizada'];
const CODECS: VideoCodec[] = ['H.264', 'H.265', 'H.265+', 'Outro'];
const CAMERA_TYPES: CameraType[] = ['Bullet', 'Dome', 'Turret', 'PTZ', 'Panorâmica'];
const POWER_METHODS: PowerMethod[] = ['PoE', 'PoE+', 'Fonte Individual'];

export function CamerasModule({
  groups,
  calc,
  catalogCameras,
  onChange,
}: {
  groups: CameraGroup[];
  calc: ProjectCalculations;
  catalogCameras: EquipmentCatalogItem[];
  onChange: (next: CameraGroup[]) => void;
}) {
  const addGroup = (template?: EquipmentCatalogItem) => {
    const specs = template?.specs || {};
    const newGroup: CameraGroup = {
      id: makeId('grp'),
      name: template ? template.model : `Grupo ${groups.length + 1}`,
      quantity: 4,
      brand: template?.brand || '',
      model: template?.model || '',
      resolution: (specs.resolution as CameraResolution) || '4 MP',
      fps: Number(specs.fps) || 20,
      codec: (specs.codec as VideoCodec) || 'H.265',
      bitrateMbps: Number(specs.bitrateMbps) || 4,
      powerWatts: Number(specs.powerWatts) || 12,
      cameraType: (specs.cameraType as CameraType) || 'Bullet',
      powerMethod: (specs.powerMethod as PowerMethod) || 'PoE',
      fovAngleDeg: specs.cameraType === 'Dome' ? 95 : specs.cameraType === 'PTZ' ? 65 : 85,
      fovRangeM: specs.cameraType === 'Dome' ? 12 : specs.cameraType === 'PTZ' ? 25 : 18,
    };
    onChange([...groups, newGroup]);
  };

  const updateGroup = (id: string, patch: Partial<CameraGroup>) => {
    onChange(groups.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  };

  const removeGroup = (id: string) => {
    onChange(groups.filter((g) => g.id !== id));
  };

  return (
    <div>
      <SectionHeader
        index="02"
        title="Dimensionamento das Câmeras IP"
        subtitle="Cadastre grupos com diferentes resoluções, taxas de quadros, codecs, bitrates e consumos elétricos."
        action={
          <>
            {catalogCameras.length > 0 ? (
              <select
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                defaultValue=""
                onChange={(e) => {
                  const found = catalogCameras.find((c) => c.id === e.target.value);
                  if (found) addGroup(found);
                  e.target.value = '';
                }}
              >
                <option value="">Adicionar do catálogo…</option>
                {catalogCameras.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.brand} — {c.model}
                  </option>
                ))}
              </select>
            ) : null}
            <button className={btnPrimaryCls} onClick={() => addGroup()}>
              <Plus className="w-4 h-4" />
              Novo Grupo
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Total de Câmeras" value={String(calc.cameras.totalCameras)} sublabel={`${groups.length} grupo(s)`} />
        <KpiCard label="Câmeras PoE / PoE+" value={String(calc.cameras.poeCameras)} sublabel={`${calc.cameras.individualPowerCameras} fonte individual`} tone="tech" />
        <KpiCard label="Tráfego Vídeo Bruto" value={`${calc.network.rawVideoTrafficMbps.toFixed(1)} Mbps`} sublabel="Antes de margens/overhead" />
        <KpiCard
          label="Maior Padrão PoE"
          value={calc.cameras.highestSingleCameraPdW > 0 ? `${calc.cameras.highestSingleCameraPdW.toFixed(1)} W` : '0 W'}
          sublabel={calc.cameras.highestPoEStandard}
          tone="ok"
        />
      </div>

      {groups.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-sm text-slate-600">Nenhum grupo de câmeras cadastrado neste projeto.</p>
          <button className={`${btnPrimaryCls} mt-4`} onClick={() => addGroup()}>
            <Plus className="w-4 h-4" />
            Cadastrar primeiro grupo
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g, idx) => {
            const m = calc.cameras.groupMetrics.find((x) => x.group.id === g.id);
            return (
              <div key={g.id} className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 mb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#0284C7]">G{String(idx + 1).padStart(2, '0')}</span>
                    <input
                      type="text"
                      value={g.name}
                      onChange={(e) => updateGroup(g.id, { name: e.target.value })}
                      className="font-display text-base font-bold text-[#0B1B34] bg-transparent border-b border-transparent focus:border-[#0284C7] focus:outline-none min-w-0"
                    />
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-500 font-mono tabular-nums shrink-0">
                    <span>{m ? `${m.trafficMbps.toFixed(1)} Mbps` : '0 Mbps'}</span>
                    <span>·</span>
                    <span>{m && m.isPoE ? `${m.pdTotalW.toFixed(1)} W PD (${m.requiredStandard})` : 'Fonte Ind.'}</span>
                    <button
                      onClick={() => removeGroup(g.id)}
                      className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                      title="Remover grupo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                  <Field label="Quantidade">
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={g.quantity}
                      onChange={(e) => updateGroup(g.id, { quantity: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </Field>
                  <Field label="Tipo">
                    <select
                      className={inputCls}
                      value={g.cameraType}
                      onChange={(e) => updateGroup(g.id, { cameraType: e.target.value as CameraType })}
                    >
                      {CAMERA_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Resolução">
                    <select
                      className={inputCls}
                      value={g.resolution}
                      onChange={(e) => updateGroup(g.id, { resolution: e.target.value as CameraResolution })}
                    >
                      {RESOLUTIONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </Field>
                  {g.resolution === 'Personalizada' ? (
                    <Field label="Res. Customizada">
                      <input
                        type="text"
                        className={inputCls}
                        value={g.customResolution || ''}
                        onChange={(e) => updateGroup(g.id, { customResolution: e.target.value })}
                        placeholder="Ex.: 12 MP"
                      />
                    </Field>
                  ) : (
                    <Field label="FPS">
                      <input
                        type="number"
                        min={1}
                        max={60}
                        className={`${inputCls} font-mono tabular-nums`}
                        value={g.fps}
                        onChange={(e) => updateGroup(g.id, { fps: Math.max(1, Number(e.target.value) || 1) })}
                      />
                    </Field>
                  )}
                  <Field label="Codec">
                    <select
                      className={inputCls}
                      value={g.codec}
                      onChange={(e) => updateGroup(g.id, { codec: e.target.value as VideoCodec })}
                    >
                      {CODECS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Bitrate (Mbps)">
                    <input
                      type="number"
                      min={0.1}
                      step={0.1}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={g.bitrateMbps}
                      onChange={(e) => updateGroup(g.id, { bitrateMbps: Math.max(0.1, Number(e.target.value) || 0.1) })}
                    />
                  </Field>

                  <Field label="Consumo (W)">
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={g.powerWatts}
                      onChange={(e) => updateGroup(g.id, { powerWatts: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </Field>
                  <Field label="Alimentação">
                    <select
                      className={inputCls}
                      value={g.powerMethod}
                      onChange={(e) => updateGroup(g.id, { powerMethod: e.target.value as PowerMethod })}
                    >
                      {POWER_METHODS.map((pm) => (
                        <option key={pm} value={pm}>{pm}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Fabricante (opc.)">
                    <input
                      type="text"
                      className={inputCls}
                      value={g.brand}
                      onChange={(e) => updateGroup(g.id, { brand: e.target.value })}
                      placeholder="Ex.: Intelbras / Hikvision"
                    />
                  </Field>
                  <Field label="Modelo (opc.)">
                    <input
                      type="text"
                      className={inputCls}
                      value={g.model}
                      onChange={(e) => updateGroup(g.id, { model: e.target.value })}
                      placeholder="Ex.: VIP 3230 B"
                    />
                  </Field>
                  <Field label="Ângulo FOV (°)">
                    <input
                      type="number"
                      min={15}
                      max={360}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={g.fovAngleDeg}
                      onChange={(e) => updateGroup(g.id, { fovAngleDeg: Math.min(360, Math.max(15, Number(e.target.value) || 85)) })}
                    />
                  </Field>
                  <Field label="Alcance FOV (m)">
                    <input
                      type="number"
                      min={2}
                      max={100}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={g.fovRangeM}
                      onChange={(e) => updateGroup(g.id, { fovRangeM: Math.max(2, Number(e.target.value) || 15) })}
                    />
                  </Field>
                </div>
              </div>
            );
          })}
          <button className={btnSecondaryCls} onClick={() => addGroup()}>
            <Plus className="w-4 h-4" />
            Adicionar outro grupo de câmeras
          </button>
        </div>
      )}
    </div>
  );
}
