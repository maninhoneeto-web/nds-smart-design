import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Building2,
  Calendar,
  Columns2,
  Eye,
  FileDown,
  ImagePlus,
  PenLine,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  computeSaleUnitPrice,
  getEffectiveMaterialMarginPercent,
  type ProjectCalculations,
} from '../../engine/calculations';
import { makeId } from '../../engine/defaults';
import { formatBRL, formatDateBR, formatNumberBR } from '../../lib/formatters';
import { compressImageFileToDataUrl } from '../../lib/imageUtils';
import type {
  CommercialConfig,
  CommercialLineItem,
  CompanyProfile,
  PlanTier,
  PriceCatalogItem,
  ProjectRecord,
} from '../../types/project';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  Field,
  inputCls,
  KpiCard,
  SectionHeader,
} from '../shared/UiPrimitives';

const PLANS: { id: PlanTier; title: string; subtitle: string; deliverables: string }[] = [
  {
    id: 'diagnostico',
    title: 'Plano 1 — Diagnóstico Técnico',
    subtitle: 'Levantamento e avaliação da infraestrutura existente',
    deliverables: 'Vistoria técnica, identificação de gargalos PoE/rede, parecer e recomendações.',
  },
  {
    id: 'executivo',
    title: 'Plano 2 — Projeto Executivo',
    subtitle: 'Documentação completa de engenharia',
    deliverables: 'Dimensionamento completo, topologia, planta NDS Smart Plan, lista de materiais e relatório PDF.',
  },
  {
    id: 'implantacao',
    title: 'Plano 3 — Projeto e Implantação',
    subtitle: 'Entrega chave na mão (turnkey)',
    deliverables: 'Projeto executivo, fornecimento, instalação, configuração (VLAN/QoS/NVR) e testes finais.',
  },
];

const PAYMENT_CHIPS = [
  'PIX',
  'Transferência bancária',
  'Cartão de crédito',
  '50% aprovação / 50% entrega',
  'Boleto faturado',
];

function normDesc(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function generateProposalRef(): string {
  const num = Math.floor(100 + Math.random() * 899);
  return `#NDS-${String(num).padStart(4, '0')}`;
}

function isoToBrMask(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return formatDateBR(new Date().toISOString().slice(0, 10));
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function parseBrToIso(br: string): string | null {
  const m = br.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m;
  const dn = Number(d);
  const mn = Number(mo);
  const yn = Number(y);
  if (dn < 1 || dn > 31 || mn < 1 || mn > 12 || yn < 2000 || yn > 2100) return null;
  return `${y}-${mo}-${d}`;
}

export function CommercialModule({
  project,
  calc,
  companyProfile,
  priceCatalog,
  onChangeCompanyProfile,
  onSaveToPriceCatalog,
  onChangeCommercial,
  onSaveProposalHistory,
  onExportProposalPdf,
}: {
  project: ProjectRecord;
  calc: ProjectCalculations;
  companyProfile: CompanyProfile;
  priceCatalog: PriceCatalogItem[];
  onChangeCompanyProfile: (next: CompanyProfile) => void;
  onSaveToPriceCatalog: (item: {
    category: CommercialLineItem['category'];
    description: string;
    unit: string;
    unitCost: number;
    photoUrl?: string;
  }) => void;
  onChangeCommercial: (next: CommercialConfig) => void;
  onSaveProposalHistory: () => void;
  onExportProposalPdf: () => void;
}) {
  const comm = project.commercial;
  const [viewMode, setViewMode] = useState<'split' | 'editor' | 'preview'>('split');
  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const [dateInput, setDateInput] = useState(() => isoToBrMask(comm.issueDate || project.projectDate));
  const [uploadError, setUploadError] = useState<string | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDateInput(isoToBrMask(comm.issueDate || project.projectDate));
  }, [project.id, comm.issueDate, project.projectDate]);

  const effectiveMarginPct = getEffectiveMaterialMarginPercent(comm);
  const applyMargin = comm.applyMaterialMargin !== false;
  const pendingCount = comm.items.filter((it) => (Number(it.unitPrice) || 0) <= 0).length;

  const issueDateIso = comm.issueDate || project.projectDate || new Date().toISOString().slice(0, 10);
  const issueDateDisplay = formatDateBR(issueDateIso);
  const validityLabel = comm.validityText?.trim() || `${comm.validityDays || 7} dias corridos`;
  const proposalRef = comm.proposalRef || '#NDS-0100';
  const laborTotal = Math.max(0, comm.laborCost || 0) + Math.max(0, comm.installationCost || 0);
  const selectedPlan = PLANS.find((p) => p.id === comm.selectedPlan) || PLANS[1];

  const importFromBom = () => {
    const existingMap = new Map<string, CommercialLineItem>();
    comm.items.forEach((it) => existingMap.set(normDesc(it.description), it));

    const catalogMap = new Map<string, PriceCatalogItem>();
    priceCatalog.forEach((c) => catalogMap.set(normDesc(c.description), c));

    const imported: CommercialLineItem[] = calc.materials.map((m) => {
      const key = normDesc(m.description);
      const prev = existingMap.get(key);
      const cat = catalogMap.get(key);
      // Never invent prices: preserve user edits first, then user's base price catalog, otherwise 0 (pending)
      const resolvedCost = prev && prev.unitPrice > 0 ? prev.unitPrice : cat ? cat.unitCost : 0;
      const resolvedPhoto = prev?.photoUrl || cat?.photoUrl || undefined;
      return {
        id: makeId('cli'),
        category: m.category,
        description: m.description,
        unit: m.unit,
        quantity: m.quantity,
        unitPrice: resolvedCost,
        photoUrl: resolvedPhoto,
      };
    });
    onChangeCommercial({ ...comm, items: imported });
  };

  const addEmptyItem = () => {
    onChangeCommercial({
      ...comm,
      items: [
        ...comm.items,
        {
          id: makeId('cli'),
          category: 'Equipamento',
          description: '',
          unit: 'un',
          quantity: 1,
          unitPrice: 0,
        },
      ],
    });
  };

  const updateItem = (id: string, patch: Partial<CommercialLineItem>) => {
    onChangeCommercial({
      ...comm,
      items: comm.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    });
  };

  const removeItem = (id: string) => {
    onChangeCommercial({ ...comm, items: comm.items.filter((it) => it.id !== id) });
  };

  const handleUploadItemPhoto = async (itemId: string, file: File) => {
    setUploadError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, { maxDim: 280, quality: 0.8 });
      updateItem(itemId, { photoUrl: dataUrl });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Falha ao carregar foto.');
    }
  };

  const handleUploadLogo = async (file: File) => {
    setUploadError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxDim: 320,
        quality: 0.88,
        preserveTransparency: true,
      });
      onChangeCompanyProfile({ ...companyProfile, logoUrl: dataUrl });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Falha ao carregar logo.');
    }
  };

  const handleDateMaskChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    else if (digits.length > 2) formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    setDateInput(formatted);
    const iso = parseBrToIso(formatted);
    if (iso) {
      onChangeCommercial({ ...comm, issueDate: iso });
    }
  };

  const handleUseToday = () => {
    const iso = new Date().toISOString().slice(0, 10);
    setDateInput(isoToBrMask(iso));
    onChangeCommercial({ ...comm, issueDate: iso });
  };

  const handleTogglePaymentChip = (chip: string) => {
    const cur = comm.paymentTerms || '';
    if (cur.toLowerCase().includes(chip.toLowerCase())) {
      const cleaned = cur
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && s.toLowerCase() !== chip.toLowerCase())
        .join(', ');
      onChangeCommercial({ ...comm, paymentTerms: cleaned });
    } else {
      onChangeCommercial({ ...comm, paymentTerms: cur.trim() ? `${cur.trim()}, ${chip}` : chip });
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        index="08"
        title="Módulo Comercial NDS"
        subtitle="Monte propostas comerciais profissionais com fotos, margem opcional sobre materiais, mão de obra dedicada e prévia em tempo real. Nenhum preço é inventado."
        action={
          <>
            <div className="inline-flex rounded-md border border-slate-200 bg-white overflow-hidden text-xs">
              <button
                onClick={() => setViewMode('split')}
                className={`px-2.5 py-1.5 inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === 'split' ? 'bg-[#0B1B34] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
                title="Formulário e prévia lado a lado"
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Lado a Lado</span>
              </button>
              <button
                onClick={() => setViewMode('editor')}
                className={`px-2.5 py-1.5 inline-flex items-center gap-1 border-l border-slate-200 cursor-pointer ${
                  viewMode === 'editor' ? 'bg-[#0B1B34] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <PenLine className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Editor</span>
              </button>
              <button
                onClick={() => setViewMode('preview')}
                className={`px-2.5 py-1.5 inline-flex items-center gap-1 border-l border-slate-200 cursor-pointer ${
                  viewMode === 'preview' ? 'bg-[#0B1B34] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Prévia</span>
              </button>
            </div>
            <button className={btnSecondaryCls} onClick={onSaveProposalHistory}>
              <Save className="w-4 h-4" />
              Salvar Histórico
            </button>
            <button className={btnPrimaryCls} onClick={onExportProposalPdf}>
              <FileDown className="w-4 h-4" />
              Gerar Proposta PDF
            </button>
          </>
        }
      />

      {uploadError ? (
        <div className="rounded-md bg-red-50 border border-red-200 text-red-800 px-3.5 py-2 text-xs flex items-center justify-between">
          <span>{uploadError}</span>
          <button className="cursor-pointer text-red-600" onClick={() => setUploadError(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}

      {/* Compact KPI summary (internal view) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Custo Materiais (Interno)"
          value={formatBRL(calc.commercial.materialsCostSubtotal)}
          sublabel={pendingCount > 0 ? `${pendingCount} item(ns) pendente(s) (R$ 0,00)` : 'Todos os custos preenchidos'}
          tone={pendingCount > 0 ? 'warning' : 'neutral'}
        />
        <KpiCard
          label="Venda Materiais"
          value={formatBRL(calc.commercial.equipmentSubtotal)}
          sublabel={applyMargin && effectiveMarginPct > 0 ? `Margem aplicada: ${formatNumberBR(effectiveMarginPct, 1)}%` : 'Sem acréscimo de margem'}
        />
        <KpiCard
          label="Mão de Obra & Instalação"
          value={formatBRL(calc.commercial.servicesSubtotal)}
          sublabel={comm.laborDuration ? `Duração est.: ${comm.laborDuration}` : 'Valor direto (sem margem de materiais)'}
        />
        <KpiCard
          label="Valor Total ao Cliente"
          value={formatBRL(calc.commercial.finalPrice)}
          tone="ok"
          sublabel={comm.discountPercent > 0 ? `Desconto aplicado: ${formatNumberBR(comm.discountPercent, 1)}%` : 'Exibido na prévia e no PDF'}
        />
      </div>

      {/* Main Split Workspace */}
      <div
        className={
          viewMode === 'split'
            ? 'grid grid-cols-1 xl:grid-cols-[1.08fr_0.92fr] gap-5 items-start'
            : 'grid grid-cols-1 gap-5'
        }
      >
        {/* LEFT COLUMN: EDITOR */}
        {viewMode !== 'preview' ? (
          <div className="space-y-4 min-w-0">
            {/* Plans */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {PLANS.map((p) => {
                const active = comm.selectedPlan === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => onChangeCommercial({ ...comm, selectedPlan: p.id })}
                    className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0284C7] bg-sky-50/60 ring-1 ring-[#0284C7]'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-display text-xs font-bold text-[#0B1B34]">{p.title}</div>
                    <div className="text-[11px] font-medium text-[#0284C7] mt-0.5">{p.subtitle}</div>
                  </button>
                );
              })}
            </div>

            {/* Metadata & Margin Control */}
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <h3 className="font-display text-sm font-bold text-[#0B1B34]">Identificação, Data e Margem</h3>
                <span className="text-[11px] text-slate-500">Margem e custo ficam ocultos para o cliente</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="REF da Proposta">
                  <div className="flex gap-1.5">
                    <input
                      className={`${inputCls} font-mono text-xs`}
                      value={comm.proposalRef || ''}
                      placeholder="#NDS-0104"
                      onChange={(e) => onChangeCommercial({ ...comm, proposalRef: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => onChangeCommercial({ ...comm, proposalRef: generateProposalRef() })}
                      className="px-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shrink-0 cursor-pointer"
                      title="Gerar novo número REF"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Field>

                <Field label="Data de Emissão (DD/MM/AAAA)">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      className={`${inputCls} font-mono text-xs`}
                      value={dateInput}
                      placeholder="DD/MM/AAAA"
                      onChange={(e) => handleDateMaskChange(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={handleUseToday}
                      className="px-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shrink-0 cursor-pointer"
                      title="Usar data de hoje"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Field>

                <Field label="Validade da Proposta">
                  <input
                    className={`${inputCls} text-xs`}
                    value={comm.validityText ?? `${comm.validityDays || 7} dias corridos`}
                    placeholder="07 dias corridos"
                    onChange={(e) => onChangeCommercial({ ...comm, validityText: e.target.value })}
                  />
                </Field>

                <Field label="Desconto Final (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    className={`${inputCls} font-mono text-xs`}
                    value={comm.discountPercent}
                    onChange={(e) =>
                      onChangeCommercial({
                        ...comm,
                        discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                  />
                </Field>
              </div>

              {/* Editable optional Material Margin block */}
              <div className="rounded-md bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0B1B34] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyMargin}
                    onChange={(e) => onChangeCommercial({ ...comm, applyMaterialMargin: e.target.checked })}
                    className="rounded border-slate-300 text-[#0284C7]"
                  />
                  Aplicar margem nos materiais / equipamentos (interno)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600">Margem Materiais (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    step={0.5}
                    disabled={!applyMargin}
                    className="w-24 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono text-right disabled:opacity-50"
                    value={comm.marginPercent}
                    onChange={(e) =>
                      onChangeCommercial({
                        ...comm,
                        marginPercent: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                  <span className="text-[11px] font-mono text-emerald-700 whitespace-nowrap">
                    +{formatBRL(calc.commercial.marginValue)}
                  </span>
                </div>
              </div>
            </div>

            {/* Items & Photos */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0B1B34]">
                    Itens, Custos & Fotos ({comm.items.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Ao importar do projeto, custos e fotos salvos no <strong>Banco de Dados → Preços Base</strong> são preenchidos automaticamente.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`} onClick={importFromBom}>
                    <RefreshCw className="w-3.5 h-3.5" />
                    Importar do Projeto ({calc.materials.length})
                  </button>
                  <button className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`} onClick={addEmptyItem}>
                    <Plus className="w-3.5 h-3.5" />
                    Item Avulso
                  </button>
                </div>
              </div>

              {comm.items.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-xs text-slate-600">Nenhum item adicionado à proposta ainda.</p>
                  <button className={`${btnPrimaryCls} mt-3`} onClick={importFromBom}>
                    Importar lista automática de materiais
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {comm.items.map((it) => {
                    const isPending = (Number(it.unitPrice) || 0) <= 0;
                    const saleUnit = computeSaleUnitPrice(it.unitPrice, comm);
                    const saleTotal = Math.max(0, it.quantity) * saleUnit;

                    return (
                      <div
                        key={it.id}
                        className={`p-3 space-y-2.5 ${isPending ? 'bg-amber-50/40' : 'bg-white'}`}
                      >
                        <div className="flex flex-col sm:flex-row gap-3 items-start">
                          {/* Photo thumbnail & upload from PC */}
                          <div className="w-full sm:w-24 shrink-0 space-y-1.5">
                            <div className="relative w-20 h-20 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden mx-auto sm:mx-0">
                              {it.photoUrl ? (
                                <>
                                  <img
                                    src={it.photoUrl}
                                    alt={it.description || 'Equipamento'}
                                    className="w-full h-full object-contain p-0.5 bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => updateItem(it.id, { photoUrl: undefined })}
                                    className="absolute top-0.5 right-0.5 bg-black/65 text-white rounded-full p-0.5 cursor-pointer hover:bg-black"
                                    title="Remover foto"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </>
                              ) : (
                                <ImagePlus className="w-5 h-5 text-slate-300" />
                              )}
                            </div>
                            <label className="block text-center text-[10px] font-medium text-[#0284C7] hover:text-[#0369A1] border border-sky-200 bg-sky-50/60 rounded py-1 px-1 cursor-pointer">
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleUploadItemPhoto(it.id, f);
                                  e.target.value = '';
                                }}
                              />
                              Carregar Foto
                            </label>
                          </div>

                          {/* Fields */}
                          <div className="flex-1 min-w-0 w-full space-y-2">
                            <div className="flex items-start gap-2">
                              <textarea
                                rows={2}
                                className={`${inputCls} py-1.5 text-xs leading-snug resize-y min-h-[44px] flex-1`}
                                value={it.description}
                                onChange={(e) => updateItem(it.id, { description: e.target.value })}
                                placeholder="Descrição completa do equipamento / material"
                              />
                              <div className="flex flex-col gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => removeItem(it.id)}
                                  className="text-red-600 hover:text-red-800 p-1 rounded hover:bg-red-50 cursor-pointer"
                                  title="Remover item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={!it.description.trim()}
                                  onClick={() =>
                                    onSaveToPriceCatalog({
                                      category: it.category,
                                      description: it.description.trim(),
                                      unit: it.unit || 'un',
                                      unitCost: Math.max(0, Number(it.unitPrice) || 0),
                                      photoUrl: it.photoUrl,
                                    })
                                  }
                                  className="text-[#0284C7] hover:text-[#0369A1] disabled:opacity-30 p-1 rounded hover:bg-sky-50 cursor-pointer"
                                  title="Salvar custo e foto no Catálogo de Preços Base"
                                >
                                  <BookmarkPlus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                              <label className="block col-span-2 sm:col-span-1">
                                <span className="text-[10px] text-slate-500">Categoria</span>
                                <select
                                  className={`${inputCls} py-1 px-1.5 text-[11px] mt-0.5`}
                                  value={it.category}
                                  onChange={(e) =>
                                    updateItem(it.id, { category: e.target.value as CommercialLineItem['category'] })
                                  }
                                >
                                  <option value="Equipamento">Equipamento</option>
                                  <option value="Cabeamento">Cabeamento</option>
                                  <option value="Infraestrutura">Infraestrutura</option>
                                  <option value="Instalação">Instalação</option>
                                  <option value="Mão de Obra">Mão de Obra</option>
                                </select>
                              </label>
                              <label className="block">
                                <span className="text-[10px] text-slate-500">Qtd</span>
                                <input
                                  type="number"
                                  min={0}
                                  className={`${inputCls} py-1 px-2 text-xs font-mono text-right mt-0.5`}
                                  value={it.quantity}
                                  onChange={(e) => updateItem(it.id, { quantity: Math.max(0, Number(e.target.value) || 0) })}
                                />
                              </label>
                              <label className="block">
                                <span className="text-[10px] text-slate-500">Un.</span>
                                <input
                                  className={`${inputCls} py-1 px-2 text-xs mt-0.5`}
                                  value={it.unit}
                                  onChange={(e) => updateItem(it.id, { unit: e.target.value })}
                                />
                              </label>
                              <label className="block">
                                <span className="text-[10px] font-semibold text-slate-600">
                                  Custo Unit. (R$)
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step={0.01}
                                  className={`${inputCls} py-1 px-2 text-xs font-mono text-right mt-0.5 ${
                                    isPending ? 'border-amber-400 bg-amber-50' : ''
                                  }`}
                                  value={it.unitPrice}
                                  onChange={(e) =>
                                    updateItem(it.id, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                                  }
                                />
                              </label>
                              <div className="block text-right">
                                <span className="text-[10px] text-slate-500 block">Venda (Unit. / Total)</span>
                                <div className="font-mono text-[11px] font-semibold text-[#0B1B34] mt-1 leading-tight">
                                  <div>{formatBRL(saleUnit)}</div>
                                  <div className="text-[#0284C7]">{formatBRL(saleTotal)}</div>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="url"
                                className="flex-1 min-w-[160px] rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                                placeholder="Ou cole URL da imagem (https://...)"
                                value={it.photoUrl?.startsWith('data:') ? '' : it.photoUrl || ''}
                                onChange={(e) => updateItem(it.id, { photoUrl: e.target.value.trim() || undefined })}
                              />
                              {isPending ? (
                                <span className="text-[10px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                                  Pendente
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Dedicated Labor & Installation Block */}
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#0B1B34] border-b border-slate-100 pb-2">
                Mão de Obra & Instalação (bloco dedicado)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Valor Mão de Obra (R$)">
                  <input
                    type="number"
                    min={0}
                    step={10}
                    className={`${inputCls} font-mono text-xs`}
                    value={comm.laborCost}
                    onChange={(e) =>
                      onChangeCommercial({ ...comm, laborCost: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </Field>
                <Field label="Instalação / Deslocamento (R$)">
                  <input
                    type="number"
                    min={0}
                    step={10}
                    className={`${inputCls} font-mono text-xs`}
                    value={comm.installationCost}
                    onChange={(e) =>
                      onChangeCommercial({ ...comm, installationCost: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </Field>
                <Field label="Prazo / Duração Estimada">
                  <input
                    className={`${inputCls} text-xs`}
                    placeholder="Ex.: 2 dias"
                    value={comm.laborDuration || ''}
                    onChange={(e) => onChangeCommercial({ ...comm, laborDuration: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Descrição Geral dos Serviços">
                <textarea
                  rows={2}
                  className={`${inputCls} text-xs resize-y leading-relaxed`}
                  placeholder="Ex.: Fixação de câmeras, passagem de cabeamento, configuração de rede/NVR e testes."
                  value={comm.laborDescription || ''}
                  onChange={(e) => onChangeCommercial({ ...comm, laborDescription: e.target.value })}
                />
              </Field>
            </div>

            {/* Terms, Deadlines, Warranty & Payment */}
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#0B1B34] border-b border-slate-100 pb-2">
                Prazos, Garantias e Pagamento
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Prazo de Execução">
                  <input
                    className={`${inputCls} text-xs`}
                    placeholder="Ex.: 2 dias úteis após aprovação"
                    value={comm.executionDeadline || ''}
                    onChange={(e) => onChangeCommercial({ ...comm, executionDeadline: e.target.value })}
                  />
                </Field>
                <Field label="Garantia">
                  <input
                    className={`${inputCls} text-xs`}
                    placeholder="12 meses para equipamentos"
                    value={comm.warrantyText || ''}
                    onChange={(e) => onChangeCommercial({ ...comm, warrantyText: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Formas de Pagamento">
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  {PAYMENT_CHIPS.map((chip) => {
                    const selected = (comm.paymentTerms || '').toLowerCase().includes(chip.toLowerCase());
                    return (
                      <button
                        type="button"
                        key={chip}
                        onClick={() => handleTogglePaymentChip(chip)}
                        className={`text-[10px] px-2 py-0.5 rounded border cursor-pointer ${
                          selected
                            ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
                <input
                  className={`${inputCls} text-xs`}
                  value={comm.paymentTerms}
                  onChange={(e) => onChangeCommercial({ ...comm, paymentTerms: e.target.value })}
                />
              </Field>
              <Field label="Observações Comerciais">
                <textarea
                  rows={3}
                  className={`${inputCls} text-xs min-h-[76px] resize-y leading-relaxed`}
                  value={comm.notes}
                  onChange={(e) => onChangeCommercial({ ...comm, notes: e.target.value })}
                  placeholder="Exclusões de infraestrutura civil, horário de acesso, observações gerais."
                />
              </Field>
            </div>

            {/* Editable Company Data (global NDS profile) */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCompanyForm((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-display text-sm font-bold text-[#0B1B34]">
                  <Building2 className="w-4 h-4 text-[#0284C7]" />
                  Dados da Empresa (editáveis e reutilizados em todas as propostas)
                </span>
                <span className="text-xs text-[#0284C7] font-medium">
                  {showCompanyForm ? 'Ocultar' : 'Editar'}
                </span>
              </button>
              {showCompanyForm ? (
                <div className="p-4 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-28 h-14 rounded border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                      {companyProfile.logoUrl ? (
                        <img src={companyProfile.logoUrl} alt="Logo" className="max-w-full max-h-full object-contain p-1" />
                      ) : (
                        <span className="text-[10px] text-slate-400">Sem logo</span>
                      )}
                    </div>
                    <input
                      ref={logoFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadLogo(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`}
                      onClick={() => logoFileRef.current?.click()}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Carregar Logo
                    </button>
                    <input
                      type="url"
                      className={`${inputCls} text-xs flex-1 min-w-[180px]`}
                      placeholder="Ou URL da logo (https://...)"
                      value={companyProfile.logoUrl.startsWith('data:') ? '' : companyProfile.logoUrl}
                      onChange={(e) => onChangeCompanyProfile({ ...companyProfile, logoUrl: e.target.value })}
                    />
                    {companyProfile.logoUrl ? (
                      <button
                        type="button"
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                        onClick={() => onChangeCompanyProfile({ ...companyProfile, logoUrl: '' })}
                      >
                        Remover
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Razão Social / Nome Fantasia">
                      <input
                        className={`${inputCls} text-xs`}
                        value={companyProfile.legalName}
                        onChange={(e) => onChangeCompanyProfile({ ...companyProfile, legalName: e.target.value })}
                      />
                    </Field>
                    <Field label="CNPJ">
                      <input
                        className={`${inputCls} font-mono text-xs`}
                        placeholder="00.000.000/0001-00"
                        value={companyProfile.cnpj}
                        onChange={(e) => onChangeCompanyProfile({ ...companyProfile, cnpj: e.target.value })}
                      />
                    </Field>
                    <Field label="Telefone / WhatsApp">
                      <input
                        className={`${inputCls} text-xs`}
                        value={companyProfile.phone}
                        onChange={(e) => onChangeCompanyProfile({ ...companyProfile, phone: e.target.value })}
                      />
                    </Field>
                    <Field label="Site">
                      <input
                        className={`${inputCls} text-xs`}
                        value={companyProfile.website}
                        onChange={(e) => onChangeCompanyProfile({ ...companyProfile, website: e.target.value })}
                      />
                    </Field>
                    <Field label="Responsável Técnico">
                      <input
                        className={`${inputCls} text-xs`}
                        value={companyProfile.technicalLead}
                        placeholder={project.technicalLead || 'Nome do responsável'}
                        onChange={(e) => onChangeCompanyProfile({ ...companyProfile, technicalLead: e.target.value })}
                      />
                    </Field>
                    <Field label="Endereço">
                      <input
                        className={`${inputCls} text-xs`}
                        value={companyProfile.address}
                        onChange={(e) => onChangeCompanyProfile({ ...companyProfile, address: e.target.value })}
                      />
                    </Field>
                  </div>
                  <Field label="Frase de Rodapé">
                    <input
                      className={`${inputCls} text-xs`}
                      value={companyProfile.footerPhrase}
                      onChange={(e) => onChangeCompanyProfile({ ...companyProfile, footerPhrase: e.target.value })}
                    />
                  </Field>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* RIGHT COLUMN: REAL-TIME CLIENT PROPOSAL PREVIEW (ZERO INTERNAL COST/MARGIN EXPOSED!) */}
        {viewMode !== 'editor' ? (
          <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden xl:sticky xl:top-20">
            {/* Document Header */}
            <div className="bg-[#0B1B34] text-white px-5 py-4 border-b-4 border-[#0284C7] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {companyProfile.logoUrl ? (
                  <img
                    src={companyProfile.logoUrl}
                    alt={companyProfile.legalName}
                    className="h-11 max-w-[110px] object-contain bg-white rounded px-1.5 py-1 shrink-0"
                  />
                ) : null}
                <div className="min-w-0">
                  <div className="font-display text-sm font-extrabold tracking-tight truncate">
                    {companyProfile.legalName || 'NDS CFTV Digital'}
                  </div>
                  {companyProfile.cnpj ? (
                    <div className="text-[10px] text-slate-300 font-mono">CNPJ: {companyProfile.cnpj}</div>
                  ) : null}
                  <div className="text-[10px] text-sky-300 truncate">
                    {[companyProfile.phone, companyProfile.website].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">Proposta Comercial</div>
                <div className="font-mono text-sm font-bold text-white">{proposalRef}</div>
                <div className="text-[10px] text-slate-300">Emissão: {issueDateDisplay}</div>
              </div>
            </div>

            <div className="p-5 space-y-5 text-xs text-slate-700">
              {/* Client & Project */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-md p-3">
                <div>
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Cliente</div>
                  <div className="font-semibold text-[#0B1B34]">{project.clientName || '—'}</div>
                  {project.companyName ? <div className="text-[11px] text-slate-600">{project.companyName}</div> : null}
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Projeto / Local</div>
                  <div className="font-semibold text-[#0B1B34]">{project.projectTitle || '—'}</div>
                  <div className="text-[11px] text-slate-600 truncate">{project.address || '—'}</div>
                </div>
                <div className="col-span-2 pt-1.5 border-t border-slate-200 text-[11px]">
                  <strong className="text-[#0B1B34]">Modalidade:</strong> {selectedPlan.title}
                </div>
              </div>

              {/* Items Table (SALE PRICES ONLY!) */}
              <div className="space-y-2">
                <h4 className="font-display text-xs font-bold uppercase tracking-wide text-[#0B1B34]">
                  Equipamentos e Materiais
                </h4>
                {comm.items.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic py-2">Importe os materiais do projeto para visualizar a lista.</p>
                ) : (
                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-100 text-slate-600 border-b border-slate-200">
                          <th className="py-1.5 px-2 w-11">Foto</th>
                          <th className="py-1.5 px-2">Descrição</th>
                          <th className="py-1.5 px-1.5 text-center w-14">Qtd</th>
                          <th className="py-1.5 px-2 text-right w-20">Unitário</th>
                          <th className="py-1.5 px-2 text-right w-22">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {comm.items.map((it) => {
                          const saleUnit = computeSaleUnitPrice(it.unitPrice, comm);
                          const saleTotal = Math.max(0, it.quantity) * saleUnit;
                          return (
                            <tr key={it.id} className="align-middle">
                              <td className="p-1.5">
                                <div className="w-9 h-9 rounded border border-slate-200 bg-white flex items-center justify-center overflow-hidden">
                                  {it.photoUrl ? (
                                    <img src={it.photoUrl} alt="" className="w-full h-full object-contain" />
                                  ) : (
                                    <span className="text-[8px] text-slate-300">—</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-slate-800 leading-snug">{it.description || '—'}</td>
                              <td className="py-1.5 px-1.5 text-center font-mono whitespace-nowrap">
                                {it.quantity} {it.unit}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono whitespace-nowrap">
                                {formatBRL(saleUnit)}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono font-semibold text-[#0B1B34] whitespace-nowrap">
                                {formatBRL(saleTotal)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Dedicated Labor & Installation Preview Block */}
              {(laborTotal > 0 || comm.laborDuration || comm.laborDescription) ? (
                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="font-display text-xs font-bold uppercase tracking-wide text-[#0B1B34]">
                      Mão de Obra &amp; Instalação
                    </span>
                    <span className="font-mono text-sm font-bold text-[#0B1B34] whitespace-nowrap">
                      {formatBRL(laborTotal)}
                    </span>
                  </div>
                  {comm.laborDuration ? (
                    <div className="text-[11px] text-slate-600">
                      <strong className="text-slate-800">Duração estimada:</strong> {comm.laborDuration}
                    </div>
                  ) : null}
                  {comm.laborDescription ? (
                    <p className="text-[11px] text-slate-600 leading-relaxed">{comm.laborDescription}</p>
                  ) : null}
                </div>
              ) : null}

              {/* Totals Box with comfortable visual breathing room */}
              <div className="space-y-2 pt-1">
                <div className="flex justify-between gap-4 text-[11px] text-slate-600 px-1">
                  <span>Subtotal Equipamentos e Materiais</span>
                  <span className="font-mono font-medium text-slate-800 whitespace-nowrap">
                    {formatBRL(calc.commercial.equipmentSubtotal)}
                  </span>
                </div>
                {laborTotal > 0 ? (
                  <div className="flex justify-between gap-4 text-[11px] text-slate-600 px-1">
                    <span>Mão de Obra e Instalação</span>
                    <span className="font-mono font-medium text-slate-800 whitespace-nowrap">
                      {formatBRL(laborTotal)}
                    </span>
                  </div>
                ) : null}
                {comm.discountPercent > 0 ? (
                  <div className="flex justify-between gap-4 text-[11px] text-emerald-700 px-1">
                    <span>Desconto Comercial ({formatNumberBR(comm.discountPercent, 1)}%)</span>
                    <span className="font-mono font-medium whitespace-nowrap">
                      - {formatBRL(calc.commercial.discountValue)}
                    </span>
                  </div>
                ) : null}

                <div className="mt-2 rounded-lg bg-[#0B1B34] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                      Valor Total da Proposta
                    </div>
                    <div className="text-[11px] text-slate-300">Validade: {validityLabel}</div>
                  </div>
                  <div className="font-mono text-xl font-extrabold tracking-tight whitespace-nowrap">
                    {formatBRL(calc.commercial.finalPrice)}
                  </div>
                </div>
              </div>

              {/* Conditions & Terms */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] border-t border-slate-200 pt-3.5">
                <div>
                  <span className="font-semibold text-[#0B1B34] block">Validade</span>
                  <span>{validityLabel}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#0B1B34] block">Prazo de Execução</span>
                  <span>{comm.executionDeadline || 'A combinar'}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#0B1B34] block">Garantia</span>
                  <span>{comm.warrantyText || '12 meses para equipamentos'}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#0B1B34] block">Pagamento</span>
                  <span>{comm.paymentTerms || '—'}</span>
                </div>
                {comm.notes ? (
                  <div className="sm:col-span-2">
                    <span className="font-semibold text-[#0B1B34] block">Observações</span>
                    <span className="text-slate-600 leading-relaxed">{comm.notes}</span>
                  </div>
                ) : null}
              </div>

              {/* Signature Boxes */}
              <div className="grid grid-cols-2 gap-4 pt-6 border-t border-slate-100">
                <div className="text-center">
                  <div className="border-b border-slate-400 h-9 mb-1.5" />
                  <div className="text-[10px] font-semibold text-[#0B1B34]">Assinatura do Cliente</div>
                  <div className="text-[9px] text-slate-500 truncate">{project.clientName || 'Aceite da proposta'}</div>
                </div>
                <div className="text-center">
                  <div className="border-b border-slate-400 h-9 mb-1.5" />
                  <div className="text-[10px] font-semibold text-[#0B1B34]">Assinatura da Empresa</div>
                  <div className="text-[9px] text-slate-500 truncate">
                    {companyProfile.technicalLead || project.technicalLead || companyProfile.legalName}
                  </div>
                </div>
              </div>

              {/* Document Footer */}
              <div className="text-center text-[10px] text-slate-500 pt-3 border-t border-slate-200 space-y-0.5">
                {companyProfile.address ? <div>{companyProfile.address}</div> : null}
                <div>{companyProfile.footerPhrase || 'Inteligência que dimensiona. Engenharia que protege.'}</div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
