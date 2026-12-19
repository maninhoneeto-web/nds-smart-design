import { useRef, useState } from 'react';
import { Copy, Download, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import { makeId } from '../../engine/defaults';
import { formatBRL } from '../../lib/pdfExport';
import type {
  ClientRecord,
  EquipmentCatalogItem,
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

type DbTab = 'projects' | 'clients' | 'catalog' | 'proposals';

export function DatabaseModule({
  projects,
  activeProjectId,
  clients,
  catalog,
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
}: {
  projects: ProjectRecord[];
  activeProjectId: string;
  clients: ClientRecord[];
  catalog: EquipmentCatalogItem[];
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
}) {
  const [tab, setTab] = useState<DbTab>('projects');
  const [search, setSearch] = useState('');
  const importRef = useRef<HTMLInputElement | null>(null);

  // Client form state
  const [clientDraft, setClientDraft] = useState({ name: '', company: '', email: '', phone: '', address: '', notes: '' });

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
                      <td className="py-3 px-4 font-mono text-slate-500">{pr.createdAtIso.slice(0, 10)}</td>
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
