import { useRef, useState } from 'react';
import { Copy, Download, FolderOpen, ImagePlus, Plus, Trash2, Upload, X } from 'lucide-react';
import { makeId } from '../../engine/defaults';
import { formatBRL, formatDateBR } from '../../lib/formatters';
import { compressImageFileToDataUrl } from '../../lib/imageUtils';
import type {
  ClientRecord,
  CommercialLineItem,
  EquipmentCatalogItem,
  PriceCatalogItem,
  ProjectRecord,
  ProposalRecord,
} from '../../types/project';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  Field,
  inputCls,
  SectionHeader,
} from '../shared/UiPrimitives';

type DbTab = 'projects' | 'clients' | 'catalog' | 'prices' | 'proposals';

export function DatabaseModule({
  projects,
  activeProjectId,
  clients,
  catalog,
  priceCatalog,
  proposals,
  isCloud,
  onSelectProject,
  onNewProject,
  onDuplicateProject,
  onDeleteProject,
  onExportBackup,
  onImportBackup,
  onSaveClient,
  onDeleteClient,
  onSaveEquipment,
  onDeleteEquipment,
  onSavePriceItem,
  onDeletePriceItem,
}: {
  projects: ProjectRecord[];
  activeProjectId: string;
  clients: ClientRecord[];
  catalog: EquipmentCatalogItem[];
  priceCatalog: PriceCatalogItem[];
  proposals: ProposalRecord[];
  isCloud: boolean;
  onSelectProject: (p: ProjectRecord) => void;
  onNewProject: () => void;
  onDuplicateProject: (p: ProjectRecord) => void;
  onDeleteProject: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onSaveClient: (c: ClientRecord) => void;
  onDeleteClient: (id: string) => void;
  onSaveEquipment: (item: EquipmentCatalogItem) => void;
  onDeleteEquipment: (id: string) => void;
  onSavePriceItem: (item: PriceCatalogItem) => void;
  onDeletePriceItem: (id: string) => void;
}) {
  const [tab, setTab] = useState<DbTab>('projects');
  const [search, setSearch] = useState('');
  const importRef = useRef<HTMLInputElement | null>(null);
  const pricePhotoRef = useRef<HTMLInputElement | null>(null);

  // Client form state
  const [clientDraft, setClientDraft] = useState({ name: '', company: '', email: '', phone: '', address: '', notes: '' });

  // Base price catalog form state
  const [priceDraft, setPriceDraft] = useState<{
    id?: string;
    category: CommercialLineItem['category'];
    description: string;
    unit: string;
    unitCost: number;
    photoUrl: string;
  }>({
    category: 'Equipamento',
    description: '',
    unit: 'un',
    unitCost: 0,
    photoUrl: '',
  });

  // Equipment form state
  const [eqDraft, setEqDraft] = useState({
    category: 'camera' as 'camera' | 'switch' | 'nvr',
    brand: '',
    model: '',
    description: '',
    bitrateMbps: 4,
    powerWatts: 12,
    totalPorts: 24,
    poeBudgetW: 370,
    maxWattsPerPort: 30,
    nvrChannels: 32,
    nvrBays: 4,
    nvrIncomingMbps: 320,
  });

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientDraft.name.trim()) return;
    const now = new Date().toISOString();
    onSaveClient({
      id: makeId('cli'),
      ownerId: 'local',
      ...clientDraft,
      createdAtIso: now,
      updatedAtIso: now,
    });
    setClientDraft({ name: '', company: '', email: '', phone: '', address: '', notes: '' });
  };

  const handleAddEq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eqDraft.model.trim()) return;
    const now = new Date().toISOString();
    const specs: Record<string, string | number | boolean> =
      eqDraft.category === 'camera'
        ? { resolution: '4 MP', bitrateMbps: eqDraft.bitrateMbps, powerWatts: eqDraft.powerWatts, cameraType: 'Bullet', powerMethod: 'PoE', codec: 'H.265', fps: 20 }
        : eqDraft.category === 'switch'
        ? { totalPorts: eqDraft.totalPorts, gigabitPorts: eqDraft.totalPorts, ports2_5G: 0, sfpPorts: 2, sfpPlusPorts: 2, switchingCapacityGbps: eqDraft.totalPorts * 4, poeBudgetW: eqDraft.poeBudgetW, maxWattsPerPort: eqDraft.maxWattsPerPort, managed: true, vlanSupport: true, qosSupport: true }
        : { nvrChannels: eqDraft.nvrChannels, nvrBays: eqDraft.nvrBays, nvrIncomingMbps: eqDraft.nvrIncomingMbps };

    onSaveEquipment({
      id: makeId('eq'),
      ownerId: 'local',
      category: eqDraft.category,
      brand: eqDraft.brand.trim() || 'Não informado',
      model: eqDraft.model.trim(),
      description: eqDraft.description.trim(),
      isReference: false,
      specs,
      createdAtIso: now,
      updatedAtIso: now,
    });
    setEqDraft({ ...eqDraft, brand: '', model: '', description: '' });
  };

  const q = search.trim().toLowerCase();

  return (
    <div>
      <SectionHeader
        index="09"
        title="Banco de Dados & Histórico"
        subtitle={
          isCloud
            ? 'Dados sincronizados na nuvem com Firebase Firestore.'
            : 'Dados salvos localmente no navegador. Faça login com Google para sincronizar na nuvem.'
        }
        action={
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {(
              [
                ['projects', `Projetos (${projects.length})`],
                ['clients', `Clientes (${clients.length})`],
                ['catalog', `Catálogo (${catalog.length})`],
                ['prices', `Preços Base (${priceCatalog.length})`],
                ['proposals', `Propostas (${proposals.length})`],
              ] as [DbTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === id ? 'bg-white text-[#0B1B34] shadow-xs' : 'text-slate-600 hover:text-[#0B1B34]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <input
          type="search"
          className={`${inputCls} max-w-sm`}
          placeholder="Buscar por nome, empresa, modelo…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {tab === 'projects' ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importRef}
              type="file"
              accept=".json,.nds.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackup(f);
                e.target.value = '';
              }}
            />
            <button className={btnSecondaryCls} onClick={() => importRef.current?.click()}>
              <Upload className="w-4 h-4" />
              Importar Backup
            </button>
            <button className={btnSecondaryCls} onClick={onExportBackup}>
              <Download className="w-4 h-4" />
              Exportar Projeto Ativo
            </button>
            <button className={btnPrimaryCls} onClick={onNewProject}>
              <Plus className="w-4 h-4" />
              Novo Projeto
            </button>
          </div>
        ) : null}
      </div>

      {tab === 'projects' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <th className="py-2.5 px-4 font-semibold">Projeto</th>
                <th className="py-2.5 px-4 font-semibold">Cliente / Empresa</th>
                <th className="py-2.5 px-4 font-semibold">Tipo</th>
                <th className="py-2.5 px-4 font-semibold">Câmeras</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {projects
                .filter((p) => !q || `${p.projectTitle} ${p.clientName} ${p.companyName}`.toLowerCase().includes(q))
                .map((p) => {
                  const cams = p.cameraGroups.reduce((a, g) => a + g.quantity, 0);
                  const isActive = p.id === activeProjectId;
                  return (
                    <tr key={p.id} className={isActive ? 'bg-sky-50/50' : 'hover:bg-slate-50'}>
                      <td className="py-3 px-4 font-semibold text-[#0B1B34]">
                        {p.projectTitle}
                        {isActive ? <span className="ml-2 text-[10px] font-medium text-[#0284C7]">Ativo</span> : null}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{p.clientName || '—'} · {p.companyName || '—'}</td>
                      <td className="py-3 px-4 text-slate-600">{p.installationType}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{cams}</td>
                      <td className="py-3 px-4 text-slate-700">{p.status}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                        <button className={`${btnSecondaryCls} py-1 px-2.5 text-xs`} onClick={() => onSelectProject(p)}>
                          <FolderOpen className="w-3.5 h-3.5" />
                          Abrir
                        </button>
                        <button
                          className="p-1.5 text-slate-600 hover:text-[#0B1B34] cursor-pointer"
                          title="Duplicar"
                          onClick={() => onDuplicateProject(p)}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {projects.length > 1 ? (
                          <button
                            className="p-1.5 text-red-600 hover:text-red-800 cursor-pointer"
                            title="Excluir"
                            onClick={() => onDeleteProject(p.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === 'clients' ? (
        <div className="space-y-6">
          <form onSubmit={handleAddClient} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#0B1B34]">Cadastrar Novo Cliente</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Field label="Nome *">
                <input required className={inputCls} value={clientDraft.name} onChange={(e) => setClientDraft({ ...clientDraft, name: e.target.value })} />
              </Field>
              <Field label="Empresa">
                <input className={inputCls} value={clientDraft.company} onChange={(e) => setClientDraft({ ...clientDraft, company: e.target.value })} />
              </Field>
              <Field label="Telefone">
                <input className={inputCls} value={clientDraft.phone} onChange={(e) => setClientDraft({ ...clientDraft, phone: e.target.value })} />
              </Field>
              <Field label="E-mail">
                <input type="email" className={inputCls} value={clientDraft.email} onChange={(e) => setClientDraft({ ...clientDraft, email: e.target.value })} />
              </Field>
              <div className="md:col-span-2">
                <Field label="Endereço">
                  <input className={inputCls} value={clientDraft.address} onChange={(e) => setClientDraft({ ...clientDraft, address: e.target.value })} />
                </Field>
              </div>
            </div>
            <button type="submit" className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Salvar Cliente
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {clients.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">Nenhum cliente cadastrado ainda.</div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-4 font-semibold">Nome</th>
                    <th className="py-2.5 px-4 font-semibold">Empresa</th>
                    <th className="py-2.5 px-4 font-semibold">Contato</th>
                    <th className="py-2.5 px-4 font-semibold">Endereço</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clients
                    .filter((c) => !q || `${c.name} ${c.company} ${c.email}`.toLowerCase().includes(q))
                    .map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 px-4 font-semibold text-[#0B1B34]">{c.name}</td>
                        <td className="py-3 px-4 text-slate-600">{c.company || '—'}</td>
                        <td className="py-3 px-4 text-slate-600">{c.phone || '—'} · {c.email || '—'}</td>
                        <td className="py-3 px-4 text-slate-600">{c.address || '—'}</td>
                        <td className="py-3 px-4 text-right">
                          <button className="text-red-600 hover:text-red-800 p-1 cursor-pointer" onClick={() => onDeleteClient(c.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'catalog' ? (
        <div className="space-y-6">
          <form onSubmit={handleAddEq} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#0B1B34]">Adicionar Equipamento ao Catálogo</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <Field label="Categoria">
                <select className={inputCls} value={eqDraft.category} onChange={(e) => setEqDraft({ ...eqDraft, category: e.target.value as 'camera' | 'switch' | 'nvr' })}>
                  <option value="camera">Câmera IP</option>
                  <option value="switch">Switch PoE</option>
                  <option value="nvr">NVR / Gravador</option>
                </select>
              </Field>
              <Field label="Fabricante">
                <input className={inputCls} value={eqDraft.brand} onChange={(e) => setEqDraft({ ...eqDraft, brand: e.target.value })} />
              </Field>
              <Field label="Modelo *">
                <input required className={inputCls} value={eqDraft.model} onChange={(e) => setEqDraft({ ...eqDraft, model: e.target.value })} />
              </Field>
              <Field label="Descrição / Notas">
                <input className={inputCls} value={eqDraft.description} onChange={(e) => setEqDraft({ ...eqDraft, description: e.target.value })} />
              </Field>
              {eqDraft.category === 'camera' ? (
                <>
                  <Field label="Bitrate (Mbps)">
                    <input type="number" step={0.1} className={`${inputCls} font-mono`} value={eqDraft.bitrateMbps} onChange={(e) => setEqDraft({ ...eqDraft, bitrateMbps: Number(e.target.value) })} />
                  </Field>
                  <Field label="Consumo (W)">
                    <input type="number" step={0.5} className={`${inputCls} font-mono`} value={eqDraft.powerWatts} onChange={(e) => setEqDraft({ ...eqDraft, powerWatts: Number(e.target.value) })} />
                  </Field>
                </>
              ) : eqDraft.category === 'switch' ? (
                <>
                  <Field label="Total Portas">
                    <input type="number" className={`${inputCls} font-mono`} value={eqDraft.totalPorts} onChange={(e) => setEqDraft({ ...eqDraft, totalPorts: Number(e.target.value) })} />
                  </Field>
                  <Field label="Orçamento PoE (W)">
                    <input type="number" className={`${inputCls} font-mono`} value={eqDraft.poeBudgetW} onChange={(e) => setEqDraft({ ...eqDraft, poeBudgetW: Number(e.target.value) })} />
                  </Field>
                  <Field label="Máx. por Porta (W)">
                    <input type="number" className={`${inputCls} font-mono`} value={eqDraft.maxWattsPerPort} onChange={(e) => setEqDraft({ ...eqDraft, maxWattsPerPort: Number(e.target.value) })} />
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Canais">
                    <input type="number" className={`${inputCls} font-mono`} value={eqDraft.nvrChannels} onChange={(e) => setEqDraft({ ...eqDraft, nvrChannels: Number(e.target.value) })} />
                  </Field>
                  <Field label="Baias HD">
                    <input type="number" className={`${inputCls} font-mono`} value={eqDraft.nvrBays} onChange={(e) => setEqDraft({ ...eqDraft, nvrBays: Number(e.target.value) })} />
                  </Field>
                  <Field label="Throughput (Mbps)">
                    <input type="number" className={`${inputCls} font-mono`} value={eqDraft.nvrIncomingMbps} onChange={(e) => setEqDraft({ ...eqDraft, nvrIncomingMbps: Number(e.target.value) })} />
                  </Field>
                </>
              )}
            </div>
            <button type="submit" className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Salvar no Catálogo
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-4 font-semibold">Tipo</th>
                  <th className="py-2.5 px-4 font-semibold">Fabricante / Modelo</th>
                  <th className="py-2.5 px-4 font-semibold">Especificação</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {catalog
                  .filter((e) => !q || `${e.brand} ${e.model} ${e.description}`.toLowerCase().includes(q))
                  .map((e) => (
                    <tr key={e.id}>
                      <td className="py-3 px-4 uppercase font-mono text-[11px] text-[#0284C7]">{e.category}</td>
                      <td className="py-3 px-4 font-semibold text-[#0B1B34]">
                        {e.brand} — {e.model}
                        {e.isReference ? <span className="ml-2 text-[10px] font-normal text-slate-500">(Referência)</span> : null}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{e.description || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        {!e.isReference ? (
                          <button className="text-red-600 hover:text-red-800 p-1 cursor-pointer" onClick={() => onDeleteEquipment(e.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Padrão</span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'prices' ? (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!priceDraft.description.trim()) return;
              const now = new Date().toISOString();
              onSavePriceItem({
                id: priceDraft.id || makeId('prc'),
                ownerId: 'local',
                category: priceDraft.category,
                description: priceDraft.description.trim(),
                unit: priceDraft.unit.trim() || 'un',
                unitCost: Math.max(0, Number(priceDraft.unitCost) || 0),
                photoUrl: priceDraft.photoUrl.trim() || undefined,
                createdAtIso: now,
                updatedAtIso: now,
              });
              setPriceDraft({ category: 'Equipamento', description: '', unit: 'un', unitCost: 0, photoUrl: '' });
            }}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1B34]">
                {priceDraft.id ? 'Editar Item de Preço Base' : 'Cadastrar Custo e Foto Padrão'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Esses valores são preenchidos automaticamente quando você clica em <strong>Importar do Projeto</strong> no módulo Comercial NDS.
              </p>
            </div>
            <div className="flex flex-col md:flex-row gap-4 items-start">
              <div className="w-24 shrink-0 space-y-1.5">
                <div className="relative w-20 h-20 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                  {priceDraft.photoUrl ? (
                    <>
                      <img src={priceDraft.photoUrl} alt="" className="w-full h-full object-contain p-0.5 bg-white" />
                      <button
                        type="button"
                        onClick={() => setPriceDraft({ ...priceDraft, photoUrl: '' })}
                        className="absolute top-0.5 right-0.5 bg-black/65 text-white rounded-full p-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <ImagePlus className="w-5 h-5 text-slate-300" />
                  )}
                </div>
                <input
                  ref={pricePhotoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const dataUrl = await compressImageFileToDataUrl(f, { maxDim: 280, quality: 0.8 });
                      setPriceDraft((prev) => ({ ...prev, photoUrl: dataUrl }));
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => pricePhotoRef.current?.click()}
                  className="w-20 text-[10px] font-medium text-[#0284C7] border border-sky-200 bg-sky-50/60 rounded py-1 cursor-pointer"
                >
                  Carregar Foto
                </button>
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-3 w-full">
                <div className="md:col-span-2">
                  <Field label="Descrição exata do item *">
                    <input
                      required
                      className={inputCls}
                      placeholder="Ex.: Câmera IP Bullet Externa 4 MP — Referência"
                      value={priceDraft.description}
                      onChange={(e) => setPriceDraft({ ...priceDraft, description: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Categoria">
                  <select
                    className={inputCls}
                    value={priceDraft.category}
                    onChange={(e) =>
                      setPriceDraft({ ...priceDraft, category: e.target.value as CommercialLineItem['category'] })
                    }
                  >
                    <option value="Equipamento">Equipamento</option>
                    <option value="Cabeamento">Cabeamento</option>
                    <option value="Infraestrutura">Infraestrutura</option>
                    <option value="Instalação">Instalação</option>
                    <option value="Mão de Obra">Mão de Obra</option>
                  </select>
                </Field>
                <Field label="Unidade">
                  <input
                    className={inputCls}
                    value={priceDraft.unit}
                    onChange={(e) => setPriceDraft({ ...priceDraft, unit: e.target.value })}
                  />
                </Field>
                <Field label="Custo Unitário (R$)">
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    className={`${inputCls} font-mono`}
                    value={priceDraft.unitCost}
                    onChange={(e) =>
                      setPriceDraft({ ...priceDraft, unitCost: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </Field>
                <div className="md:col-span-3">
                  <Field label="Ou URL da Foto (opcional)">
                    <input
                      type="url"
                      className={inputCls}
                      placeholder="https://..."
                      value={priceDraft.photoUrl.startsWith('data:') ? '' : priceDraft.photoUrl}
                      onChange={(e) => setPriceDraft({ ...priceDraft, photoUrl: e.target.value })}
                    />
                  </Field>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="submit" className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                {priceDraft.id ? 'Atualizar Preço' : 'Salvar Preço Base'}
              </button>
              {priceDraft.id ? (
                <button
                  type="button"
                  className={btnSecondaryCls}
                  onClick={() =>
                    setPriceDraft({ category: 'Equipamento', description: '', unit: 'un', unitCost: 0, photoUrl: '' })
                  }
                >
                  Cancelar Edição
                </button>
              ) : null}
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {priceCatalog.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                Nenhum preço base cadastrado ainda. Você também pode salvar diretamente pelo botão de marcador em cada item do Comercial NDS.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-3 font-semibold w-14">Foto</th>
                    <th className="py-2.5 px-4 font-semibold">Descrição</th>
                    <th className="py-2.5 px-4 font-semibold">Categoria</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Custo Unit.</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {priceCatalog
                    .filter((p) => !q || `${p.description} ${p.category}`.toLowerCase().includes(q))
                    .map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3">
                          <div className="w-9 h-9 rounded border border-slate-200 bg-white flex items-center justify-center overflow-hidden">
                            {p.photoUrl ? (
                              <img src={p.photoUrl} alt="" className="w-full h-full object-contain" />
                            ) : (
                              <span className="text-[9px] text-slate-300">—</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-medium text-[#0B1B34]">{p.description}</td>
                        <td className="py-3 px-4 text-slate-600">{p.category} · {p.unit}</td>
                        <td className="py-3 px-4 font-mono font-semibold text-right text-[#0B1B34] whitespace-nowrap">
                          {formatBRL(p.unitCost)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            className="text-xs text-[#0284C7] hover:underline cursor-pointer"
                            onClick={() =>
                              setPriceDraft({
                                id: p.id,
                                category: p.category,
                                description: p.description,
                                unit: p.unit,
                                unitCost: p.unitCost,
                                photoUrl: p.photoUrl || '',
                              })
                            }
                          >
                            Editar
                          </button>
                          <button
                            className="text-red-600 hover:text-red-800 p-1 cursor-pointer align-middle"
                            onClick={() => onDeletePriceItem(p.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'proposals' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {proposals.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              Nenhuma proposta registrada no histórico ainda. Gere e salve uma no Módulo Comercial.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-4 font-semibold">Data</th>
                  <th className="py-2.5 px-4 font-semibold">Projeto</th>
                  <th className="py-2.5 px-4 font-semibold">Cliente</th>
                  <th className="py-2.5 px-4 font-semibold">Plano</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Valor Final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {proposals
                  .filter((pr) => !q || `${pr.projectTitle} ${pr.clientName}`.toLowerCase().includes(q))
                  .map((pr) => (
                    <tr key={pr.id}>
                      <td className="py-3 px-4 font-mono text-slate-500">{formatDateBR(pr.createdAtIso.slice(0, 10))}</td>
                      <td className="py-3 px-4 font-semibold text-[#0B1B34]">{pr.projectTitle}</td>
                      <td className="py-3 px-4 text-slate-600">{pr.clientName || '—'}</td>
                      <td className="py-3 px-4 text-slate-600 capitalize">{pr.planTier}</td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-right text-emerald-700">
                        {formatBRL(pr.finalPrice)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
    </div>
  );
}
