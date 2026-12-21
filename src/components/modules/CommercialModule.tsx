import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  CreditCard,
  Eye,
  FileDown,
  Globe,
  ImagePlus,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  PenLine,
  PenTool,
  Phone,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  computeSaleUnitPrice,
  getEffectiveMaterialMarginPercent,
  type ProjectCalculations,
} from '../../engine/calculations';
import { makeId } from '../../engine/defaults';
import {
  buildPlanComparisonCards,
  buildWhatsAppProposalMessage,
  buildWhatsAppShareUrl,
  computeFinancingSummary,
} from '../../lib/commercialClosing';
import { formatBRL, formatDateBR, formatNumberBR } from '../../lib/formatters';
import { compressImageFileToDataUrl } from '../../lib/imageUtils';
import type {
  CommercialConfig,
  CommercialFinancingConfig,
  CommercialLineItem,
  CompanyProfile,
  PlanTier,
  PriceCatalogItem,
  ProjectRecord,
} from '../../types/project';
import { CompanyProfileForm } from '../shared/CompanyProfileForm';
import { DigitalAcceptanceModal } from '../shared/DigitalAcceptanceModal';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  Field,
  inputCls,
  KpiCard,
  SectionHeader,
} from '../shared/UiPrimitives';

type EditorTab = 'cliente' | 'data' | 'itens' | 'mao_de_obra' | 'empresa';

const PLANS: { id: PlanTier; title: string; subtitle: string }[] = [
  { id: 'diagnostico', title: 'Plano 1 — Diagnóstico Técnico', subtitle: 'Levantamento e avaliação da infraestrutura' },
  { id: 'executivo', title: 'Plano 2 — Projeto Executivo', subtitle: 'Documentação completa de engenharia' },
  { id: 'implantacao', title: 'Plano 3 — Projeto e Implantação', subtitle: 'Entrega chave na mão (turnkey)' },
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
  const num = Math.floor(100000 + Math.random() * 899999);
  return `#ND${num}#`;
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
  onChangeProjectInfo,
  onSaveToPriceCatalog,
  onChangeCommercial,
  onSaveProposalHistory,
  onExportProposalPdf,
  onOpenPdfCenter,
}: {
  project: ProjectRecord;
  calc: ProjectCalculations;
  companyProfile: CompanyProfile;
  priceCatalog: PriceCatalogItem[];
  onChangeCompanyProfile: (next: CompanyProfile) => void;
  onChangeProjectInfo: (patch: Partial<Pick<ProjectRecord, 'clientName' | 'companyName' | 'address' | 'projectTitle'>>) => void;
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
  onOpenPdfCenter?: () => void;
}) {
  const comm = project.commercial;
  const [editorTab, setEditorTab] = useState<EditorTab>('cliente');
  const [viewMode, setViewMode] = useState<'split' | 'editor' | 'preview'>('split');
  const [dateInput, setDateInput] = useState(() => isoToBrMask(comm.issueDate || project.projectDate));
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [acceptanceModalOpen, setAcceptanceModalOpen] = useState(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  useEffect(() => {
    setDateInput(isoToBrMask(comm.issueDate || project.projectDate));
  }, [project.id, comm.issueDate, project.projectDate]);

  const effectiveMarginPct = getEffectiveMaterialMarginPercent(comm);
  const applyMargin = comm.applyMaterialMargin !== false;
  const pendingCount = comm.items.filter((it) => (Number(it.unitPrice) || 0) <= 0).length;

  const issueDateIso = comm.issueDate || project.projectDate || new Date().toISOString().slice(0, 10);
  const issueDateDisplay = formatDateBR(issueDateIso);
  const validityLabel = comm.validityText?.trim() || `${comm.validityDays || 7} dias corridos`;
  const proposalRef = comm.proposalRef || '#NDS-0104';
  const laborTotal = Math.max(0, comm.laborCost || 0) + Math.max(0, comm.installationCost || 0);
  const selectedPlan = PLANS.find((p) => p.id === comm.selectedPlan) || PLANS[1];

  const brandMain = companyProfile.tradeName?.trim() || 'NDS CFTV';
  const brandSub = companyProfile.brandSubtitle?.trim() || 'DIGITAL';
  const tagline = companyProfile.tagline?.trim() || 'Soluções de monitoramento de alta performance';

  const fin = computeFinancingSummary(calc.commercial.finalPrice, comm);
  const planCards = buildPlanComparisonCards(
    calc.commercial.finalPrice,
    comm.selectedPlan,
    calc.cameras.totalCameras
  );
  const waMessage = buildWhatsAppProposalMessage({
    project,
    company: companyProfile,
    finalPrice: calc.commercial.finalPrice,
    cameraCount: calc.cameras.totalCameras,
  });
  const waUrl = buildWhatsAppShareUrl(comm.clientWhatsApp, waMessage);

  const updateFinancing = (patch: Partial<CommercialFinancingConfig>) => {
    onChangeCommercial({
      ...comm,
      financing: {
        enabled: comm.financing?.enabled ?? false,
        pixDiscountPercent: comm.financing?.pixDiscountPercent ?? 5,
        downPaymentValue: comm.financing?.downPaymentValue ?? 0,
        installments: comm.financing?.installments ?? 10,
        monthlyInterestPercent: comm.financing?.monthlyInterestPercent ?? 0,
        ...patch,
      },
    });
  };

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setCopiedWhatsApp(true);
      window.setTimeout(() => setCopiedWhatsApp(false), 2500);
    } catch {
      setCopiedWhatsApp(false);
    }
  };

  const acceptance = comm.acceptance;
  const acceptanceDateLabel = acceptance?.acceptedAtIso
    ? (() => {
        const dt = new Date(acceptance.acceptedAtIso);
        return Number.isNaN(dt.getTime())
          ? ''
          : dt.toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });
      })()
    : '';

  const importFromBom = () => {
    const existingMap = new Map<string, CommercialLineItem>();
    comm.items.forEach((it) => existingMap.set(normDesc(it.description), it));

    const catalogMap = new Map<string, PriceCatalogItem>();
    priceCatalog.forEach((c) => catalogMap.set(normDesc(c.description), c));

    const imported: CommercialLineItem[] = calc.materials.map((m) => {
      const key = normDesc(m.description);
      const prev = existingMap.get(key);
      const cat = catalogMap.get(key);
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

  const tabs: { id: EditorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'cliente', label: 'Cliente', icon: User },
    { id: 'data', label: 'Data & Prazos', icon: Calendar },
    { id: 'itens', label: 'Itens', icon: Package },
    { id: 'mao_de_obra', label: 'Mão de Obra', icon: Wrench },
    { id: 'empresa', label: 'Empresa', icon: Building2 },
  ];

  return (
    <div className="space-y-4">
      <SectionHeader
        index="08"
        title="Módulo Comercial NDS"
        subtitle="Monte propostas comerciais profissionais com logo, fotos, margem opcional sobre materiais, mão de obra dedicada e prévia em tempo real. Nenhum preço é inventado."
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
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-semibold transition-colors shadow-xs"
              title="Abrir resumo da proposta pronto no WhatsApp"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp
            </a>
            <button className={btnSecondaryCls} onClick={onSaveProposalHistory}>
              <Save className="w-4 h-4" />
              Salvar Histórico
            </button>
            <button
              className={btnPrimaryCls}
              onClick={onOpenPdfCenter || onExportProposalPdf}
            >
              <FileDown className="w-4 h-4" />
              Exportar PDF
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

      {/* Internal KPI bar */}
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
          sublabel={comm.laborDuration ? `Duração est.: ${comm.laborDuration}` : 'Valor direto (sem margem)'}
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
            ? 'grid grid-cols-1 xl:grid-cols-2 gap-5 items-start'
            : 'grid grid-cols-1 gap-5'
        }
      >
        {/* LEFT COLUMN: 5-TAB EDITOR (styled like proposta-nds.vercel.app) */}
        {viewMode !== 'preview' ? (
          <div className="space-y-4 min-w-0">
            {/* 5-Tab Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl p-1.5 flex flex-wrap xl:flex-nowrap gap-1 shadow-xs">
              {tabs.map((t) => {
                const Icon = t.icon;
                const active = editorTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setEditorTab(t.id)}
                    className={`flex-1 flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[10px] font-bold uppercase tracking-tight transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#EA580C] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1B34]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Tab Panel */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
              {editorTab === 'cliente' ? (
                <div className="space-y-4">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="font-display text-sm font-bold text-[#0B1B34]">Dados do Cliente &amp; Modalidade</h3>
                    <p className="text-[11px] text-slate-500">Alterações aqui refletem diretamente na proposta e no cadastro do projeto.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Nome do Cliente / Responsável">
                      <input
                        className={`${inputCls} text-xs`}
                        value={project.clientName}
                        placeholder="Ex.: Carlos Mendes"
                        onChange={(e) => onChangeProjectInfo({ clientName: e.target.value })}
                      />
                    </Field>
                    <Field label="Empresa / Condomínio">
                      <input
                        className={`${inputCls} text-xs`}
                        value={project.companyName}
                        placeholder="Ex.: Horizonte Logística Ltda"
                        onChange={(e) => onChangeProjectInfo({ companyName: e.target.value })}
                      />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label="Endereço da Instalação">
                        <input
                          className={`${inputCls} text-xs`}
                          value={project.address}
                          placeholder="Rua, número, bairro, cidade — UF"
                          onChange={(e) => onChangeProjectInfo({ address: e.target.value })}
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Título do Projeto / Referência">
                        <input
                          className={`${inputCls} text-xs`}
                          value={project.projectTitle}
                          onChange={(e) => onChangeProjectInfo({ projectTitle: e.target.value })}
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="WhatsApp do Cliente (com DDD)">
                        <input
                          className={`${inputCls} font-mono text-xs`}
                          value={comm.clientWhatsApp || ''}
                          placeholder="Ex.: (11) 99999-9999"
                          onChange={(e) => onChangeCommercial({ ...comm, clientWhatsApp: e.target.value })}
                        />
                      </Field>
                    </div>
                  </div>

                  {/* Quick WhatsApp Share Card */}
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                          Envio Rápido pelo WhatsApp
                        </div>
                        <p className="text-[11px] text-emerald-800/90 mt-0.5">
                          Mensagem pronta com REF, escopo, valor de venda e condições (sem custos internos).
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Abrir WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyWhatsApp()}
                        className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white hover:bg-emerald-100/70 text-emerald-900 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {copiedWhatsApp ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Mensagem copiada!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copiar Mensagem
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-2">Modalidade de Serviço NDS</span>
                    <div className="grid grid-cols-1 gap-2">
                      {PLANS.map((p) => {
                        const active = comm.selectedPlan === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onChangeCommercial({ ...comm, selectedPlan: p.id })}
                            className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                              active
                                ? 'border-[#EA580C] bg-orange-50/60 ring-1 ring-[#EA580C]'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="font-display text-xs font-bold text-[#0B1B34]">{p.title}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{p.subtitle}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}

              {editorTab === 'data' ? (
                <div className="space-y-4">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="font-display text-sm font-bold text-[#0B1B34]">Data, REF, Prazos, Garantias &amp; Margem</h3>
                    <p className="text-[11px] text-slate-500">Margem e custo ficam estritamente ocultos para o cliente na prévia e no PDF.</p>
                  </div>

                  <div
                    className={`grid gap-3 ${
                      viewMode === 'split'
                        ? 'grid-cols-1 2xl:grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-2'
                    }`}
                  >
                    <Field label="REF da Proposta">
                      <div className="flex gap-1.5 min-w-0">
                        <input
                          className={`${inputCls} font-mono text-xs min-w-0 flex-1`}
                          value={comm.proposalRef || ''}
                          placeholder="#NDS-0104"
                          onChange={(e) => onChangeCommercial({ ...comm, proposalRef: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => onChangeCommercial({ ...comm, proposalRef: generateProposalRef() })}
                          className="px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shrink-0 cursor-pointer"
                          title="Gerar novo REF"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </Field>

                    <Field label="Data de Emissão (DD/MM/AAAA)">
                      <div className="flex gap-1.5 min-w-0">
                        <input
                          type="text"
                          inputMode="numeric"
                          className={`${inputCls} font-mono text-xs min-w-0 flex-1`}
                          value={dateInput}
                          placeholder="DD/MM/AAAA"
                          onChange={(e) => handleDateMaskChange(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={handleUseToday}
                          className="px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium shrink-0 cursor-pointer whitespace-nowrap"
                          title="Usar data de hoje"
                        >
                          Hoje
                        </button>
                      </div>
                    </Field>

                    <Field label="Validade da Proposta">
                      <input
                        className={`${inputCls} text-xs min-w-0`}
                        value={comm.validityText ?? `${comm.validityDays || 7} dias corridos`}
                        placeholder="07 dias corridos"
                        onChange={(e) => onChangeCommercial({ ...comm, validityText: e.target.value })}
                      />
                    </Field>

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

                  {/* Optional Editable Material Margin */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0B1B34] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyMargin}
                        onChange={(e) => onChangeCommercial({ ...comm, applyMaterialMargin: e.target.checked })}
                        className="rounded border-slate-300 text-[#EA580C]"
                      />
                      Aplicar margem nos materiais (interno)
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-600">Margem (%)</span>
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

                  {/* 3-Plan Comparison Toggle */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <Layers className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-[#0B1B34]">Comparativo de 3 Planos na Proposta</div>
                        <p className="text-[11px] text-slate-500">
                          Exibe Essencial, Profissional e Projeto + Implantação na prévia e no PDF.
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(comm.showPlanComparison)}
                      onChange={(e) =>
                        onChangeCommercial({ ...comm, showPlanComparison: e.target.checked })
                      }
                      className="rounded border-slate-300 text-[#EA580C] h-4 w-4 cursor-pointer shrink-0"
                    />
                  </div>

                  {/* Financing / Installments & PIX Simulation */}
                  <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-start gap-2">
                        <CreditCard className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-xs font-bold text-[#0B1B34]">
                            Simulação de Pagamento / Parcelamento
                          </div>
                          <p className="text-[11px] text-slate-600">
                            Destaque desconto à vista no PIX e parcelas direto na proposta e no PDF.
                          </p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={fin.enabled}
                        onChange={(e) => updateFinancing({ enabled: e.target.checked })}
                        className="rounded border-slate-300 text-[#0284C7] h-4 w-4 cursor-pointer shrink-0"
                      />
                    </div>

                    {fin.enabled ? (
                      <div className="space-y-3 pt-1 border-t border-sky-200/70">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Field label="Desconto à vista PIX (%)">
                            <input
                              type="number"
                              min={0}
                              max={40}
                              step={0.5}
                              className={`${inputCls} font-mono text-xs bg-white`}
                              value={comm.financing?.pixDiscountPercent ?? 5}
                              onChange={(e) =>
                                updateFinancing({
                                  pixDiscountPercent: Math.min(40, Math.max(0, Number(e.target.value) || 0)),
                                })
                              }
                            />
                          </Field>
                          <Field label="Entrada opcional (R$)">
                            <input
                              type="number"
                              min={0}
                              step={50}
                              className={`${inputCls} font-mono text-xs bg-white`}
                              value={comm.financing?.downPaymentValue ?? 0}
                              onChange={(e) =>
                                updateFinancing({
                                  downPaymentValue: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                            />
                          </Field>
                          <Field label="Parcelas">
                            <input
                              type="number"
                              min={1}
                              max={24}
                              step={1}
                              className={`${inputCls} font-mono text-xs bg-white`}
                              value={fin.installments}
                              onChange={(e) =>
                                updateFinancing({
                                  installments: Math.min(24, Math.max(1, Math.round(Number(e.target.value) || 1))),
                                })
                              }
                            />
                          </Field>
                          <Field label="Juros (% a.m.)">
                            <input
                              type="number"
                              min={0}
                              max={15}
                              step={0.1}
                              className={`${inputCls} font-mono text-xs bg-white`}
                              value={comm.financing?.monthlyInterestPercent ?? 0}
                              onChange={(e) =>
                                updateFinancing({
                                  monthlyInterestPercent: Math.min(15, Math.max(0, Number(e.target.value) || 0)),
                                })
                              }
                            />
                          </Field>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-semibold text-slate-500 mr-1">Atalhos:</span>
                          {[1, 3, 6, 10, 12].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => updateFinancing({ installments: n })}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                                fin.installments === n
                                  ? 'bg-[#0B1B34] text-white border-[#0B1B34]'
                                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {n}×
                            </button>
                          ))}
                        </div>

                        <div className="rounded-lg bg-white border border-sky-200 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          {fin.pixDiscountPercent > 0 ? (
                            <span className="text-emerald-800 font-semibold">
                              PIX ({formatNumberBR(fin.pixDiscountPercent, 1)}% desc.):{' '}
                              <strong className="font-mono">{formatBRL(fin.pixValue)}</strong>
                            </span>
                          ) : null}
                          <span className="text-[#0B1B34] font-semibold">
                            {fin.downPayment > 0 ? `Entrada ${formatBRL(fin.downPayment)} + ` : ''}
                            <strong className="font-mono">
                              {fin.installments}× de {formatBRL(fin.installmentValue)}
                            </strong>
                            <span className="text-slate-500 font-normal">
                              {fin.monthlyInterestPercent > 0
                                ? ` (${formatNumberBR(fin.monthlyInterestPercent, 2)}% a.m.)`
                                : ' sem juros'}
                            </span>
                          </span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {editorTab === 'itens' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#0B1B34]">
                        Itens, Custos &amp; Fotos ({comm.items.length})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Importa automaticamente os preços salvos em <strong>Banco de Dados → Preços Base</strong>.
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
                    <div className="p-8 text-center bg-slate-50 rounded-lg border border-dashed border-slate-300">
                      <p className="text-xs text-slate-600">Nenhum item lançado ainda.</p>
                      <button className={`${btnPrimaryCls} mt-3`} onClick={importFromBom}>
                        Importar lista automática de materiais
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {comm.items.map((it, idx) => {
                        const isPending = (Number(it.unitPrice) || 0) <= 0;
                        const saleUnit = computeSaleUnitPrice(it.unitPrice, comm);
                        const saleTotal = Math.max(0, it.quantity) * saleUnit;
                        return (
                          <div
                            key={it.id}
                            className={`rounded-xl border p-3 ${
                              isPending ? 'bg-amber-50/40 border-amber-300' : 'bg-slate-50/50 border-slate-200'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row gap-3 items-start">
                              <div className="w-full sm:w-20 shrink-0 space-y-1.5">
                                <div className="relative w-16 h-16 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden mx-auto sm:mx-0">
                                  {it.photoUrl ? (
                                    <>
                                      <img src={it.photoUrl} alt="" className="w-full h-full object-contain p-0.5" />
                                      <button
                                        type="button"
                                        onClick={() => updateItem(it.id, { photoUrl: undefined })}
                                        className="absolute top-0.5 right-0.5 bg-black/65 text-white rounded-full p-0.5 cursor-pointer"
                                        title="Remover foto"
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <ImagePlus className="w-5 h-5 text-slate-300" />
                                  )}
                                </div>
                                <label className="block text-center text-[10px] font-medium text-[#EA580C] border border-orange-200 bg-orange-50 rounded py-1 cursor-pointer hover:bg-orange-100">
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
                                  Foto PC
                                </label>
                              </div>

                              <div className="flex-1 min-w-0 w-full space-y-2">
                                <div className="flex items-start gap-2">
                                  <span className="font-mono text-[10px] font-bold text-slate-400 pt-2">
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <textarea
                                    rows={2}
                                    className={`${inputCls} py-1.5 text-xs leading-snug resize-y min-h-[42px] flex-1 bg-white`}
                                    value={it.description}
                                    onChange={(e) => updateItem(it.id, { description: e.target.value })}
                                    placeholder="Descrição do equipamento ou serviço"
                                  />
                                  <div className="flex flex-col gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => removeItem(it.id)}
                                      className="text-red-600 hover:bg-red-50 p-1 rounded cursor-pointer"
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
                                      className="text-[#0284C7] hover:bg-sky-50 disabled:opacity-30 p-1 rounded cursor-pointer"
                                      title="Salvar custo e foto no Catálogo de Preços Base"
                                    >
                                      <BookmarkPlus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-12 gap-2 text-xs items-end">
                                  <label className="block col-span-12 sm:col-span-6 min-w-0">
                                    <span className="text-[10px] text-slate-500">Categoria</span>
                                    <select
                                      className={`${inputCls} py-1.5 px-2 text-xs mt-0.5 bg-white w-full`}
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
                                  <label className="block col-span-6 sm:col-span-3">
                                    <span className="text-[10px] text-slate-500">Qtd</span>
                                    <input
                                      type="number"
                                      min={0}
                                      className={`${inputCls} py-1.5 px-2 text-xs font-mono text-right mt-0.5 bg-white`}
                                      value={it.quantity}
                                      onChange={(e) =>
                                        updateItem(it.id, { quantity: Math.max(0, Number(e.target.value) || 0) })
                                      }
                                    />
                                  </label>
                                  <label className="block col-span-6 sm:col-span-3">
                                    <span className="text-[10px] text-slate-500">Un.</span>
                                    <input
                                      className={`${inputCls} py-1.5 px-2 text-xs mt-0.5 bg-white`}
                                      value={it.unit}
                                      onChange={(e) => updateItem(it.id, { unit: e.target.value })}
                                    />
                                  </label>
                                  <label className="block col-span-6">
                                    <span className="text-[10px] font-semibold text-slate-600">Custo Unit. (R$)</span>
                                    <input
                                      type="number"
                                      min={0}
                                      step={0.01}
                                      className={`${inputCls} py-1.5 px-2 text-xs font-mono text-right mt-0.5 ${
                                        isPending ? 'border-amber-400 bg-amber-50' : 'bg-white'
                                      }`}
                                      value={it.unitPrice}
                                      onChange={(e) =>
                                        updateItem(it.id, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                                      }
                                    />
                                  </label>
                                  <div className="block col-span-6 text-right pb-0.5">
                                    <span className="text-[10px] text-slate-500 block">Venda (Unit./Total)</span>
                                    <div className="font-mono text-[11px] font-semibold text-[#0B1B34] mt-0.5 leading-tight">
                                      <div>{formatBRL(saleUnit)}</div>
                                      <div className="text-[#EA580C]">{formatBRL(saleTotal)}</div>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="url"
                                    className="flex-1 min-w-[150px] rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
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
              ) : null}

              {editorTab === 'mao_de_obra' ? (
                <div className="space-y-4">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="font-display text-sm font-bold text-[#0B1B34]">Mão de Obra &amp; Instalação</h3>
                    <p className="text-[11px] text-slate-500">Valor direto dos serviços — não sofre acréscimo da margem de materiais.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <label className="block min-w-0">
                      <span className="block text-xs font-medium text-slate-700 mb-1 whitespace-nowrap">
                        Valor Mão de Obra (R$)
                      </span>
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
                    </label>
                    <label className="block min-w-0">
                      <span className="block text-xs font-medium text-slate-700 mb-1 whitespace-nowrap">
                        Instalação / Deslocamento (R$)
                      </span>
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
                    </label>
                    <div className="sm:col-span-2">
                      <Field label="Prazo / Duração Estimada">
                        <input
                          className={`${inputCls} text-xs`}
                          placeholder="Ex.: 2 dias"
                          value={comm.laborDuration || ''}
                          onChange={(e) => onChangeCommercial({ ...comm, laborDuration: e.target.value })}
                        />
                      </Field>
                    </div>
                  </div>
                  <Field label="Descrição Geral dos Serviços">
                    <textarea
                      rows={4}
                      className={`${inputCls} text-xs resize-y leading-relaxed`}
                      placeholder="Descreva os serviços incluídos: fixação de câmeras, passagem e certificação de cabos, configuração de rede/NVR e testes finais."
                      value={comm.laborDescription || ''}
                      onChange={(e) => onChangeCommercial({ ...comm, laborDescription: e.target.value })}
                    />
                  </Field>
                </div>
              ) : null}

              {editorTab === 'empresa' ? (
                <div className="space-y-4">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="font-display text-sm font-bold text-[#0B1B34]">Logo e Dados da Sua Empresa</h3>
                    <p className="text-[11px] text-slate-500">
                      Salvo globalmente no navegador e reutilizado automaticamente em todas as propostas e em <strong>Projeto &amp; Cliente → Minha Empresa &amp; Logo</strong>.
                    </p>
                  </div>
                  <CompanyProfileForm
                    profile={companyProfile}
                    onChange={onChangeCompanyProfile}
                    defaultTechnicalLead={project.technicalLead}
                  />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* RIGHT COLUMN: REAL-TIME EXECUTIVE PROPOSAL PREVIEW (styled after proposta-nds.vercel.app) */}
        {viewMode !== 'editor' ? (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-md overflow-hidden xl:sticky xl:top-20">
            <div className="p-6 space-y-5 text-xs text-slate-700">
              {/* Executive Header matching the screenshot */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-slate-200 bg-white shadow-xs flex items-center justify-center overflow-hidden shrink-0">
                    {companyProfile.logoUrl ? (
                      <img
                        src={companyProfile.logoUrl}
                        alt={brandMain}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Building2 className="w-7 h-7 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-display text-lg font-extrabold tracking-tight text-[#0B1B34] leading-none">
                      {brandMain}
                    </div>
                    {brandSub ? (
                      <div className="text-[10px] font-extrabold tracking-[0.22em] text-[#EA580C] uppercase">
                        {brandSub}
                      </div>
                    ) : null}
                    <div className="pt-1.5 space-y-0.5 text-[10px] text-slate-600">
                      {companyProfile.phone ? (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-2.5 h-2.5 text-[#EA580C] shrink-0" />
                          <span>{companyProfile.phone}</span>
                        </div>
                      ) : null}
                      {companyProfile.email ? (
                        <div className="flex items-center gap-1.5 uppercase">
                          <Mail className="w-2.5 h-2.5 text-[#EA580C] shrink-0" />
                          <span className="break-all">{companyProfile.email}</span>
                        </div>
                      ) : null}
                      {companyProfile.website ? (
                        <div className="flex items-center gap-1.5 uppercase">
                          <Globe className="w-2.5 h-2.5 text-[#EA580C] shrink-0" />
                          <span className="break-all">{companyProfile.website}</span>
                        </div>
                      ) : null}
                      {companyProfile.legalName ? (
                        <div className="flex items-center gap-1.5 uppercase font-semibold text-slate-700">
                          <Building2 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                          <span className="break-words">{companyProfile.legalName}</span>
                        </div>
                      ) : null}
                      {companyProfile.cnpj ? (
                        <div className="flex items-center gap-1.5 font-mono">
                          <ShieldCheck className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                          <span>CNPJ: {companyProfile.cnpj}</span>
                        </div>
                      ) : null}
                      {companyProfile.address ? (
                        <div className="flex items-start gap-1.5 uppercase">
                          <MapPin className="w-2.5 h-2.5 text-[#EA580C] shrink-0 mt-0.5" />
                          <span className="leading-snug">{companyProfile.address}</span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="sm:text-right shrink-0 space-y-1.5">
                  <div className="font-display text-2xl font-black tracking-tight text-[#0B1B34] leading-none">
                    PROPOSTA
                  </div>
                  <div className="inline-block rounded-full bg-[#EA580C] text-white text-[9px] font-extrabold uppercase tracking-wider px-3 py-1">
                    Comercial Profissional
                  </div>
                  <div className="pt-1 text-[10px] space-y-0.5">
                    <div>
                      <span className="text-slate-400 font-semibold uppercase">Emissão: </span>
                      <span className="font-mono font-bold text-[#0B1B34]">{issueDateDisplay}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-semibold uppercase">REF: </span>
                      <span className="font-mono font-bold text-slate-600">{proposalRef}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Client Card */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 italic">
                    Dados do Cliente
                  </div>
                  <div className="font-display text-sm font-extrabold text-[#0B1B34] uppercase break-words leading-snug">
                    {project.companyName || project.clientName || '—'}
                  </div>
                  {project.companyName && project.clientName ? (
                    <div className="text-[10px] text-slate-600">A/C: {project.clientName}</div>
                  ) : null}
                  {project.address ? (
                    <div className="text-[10px] text-slate-600 uppercase">
                      <span className="font-semibold text-slate-700">Endereço:</span> {project.address}
                    </div>
                  ) : null}
                </div>
                <div className="sm:text-right shrink-0 space-y-0.5">
                  <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500 italic max-w-[200px] sm:ml-auto">
                    {tagline}
                  </div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    {selectedPlan.title}
                  </div>
                </div>
              </div>

              {/* Numbered Items Table (SALE PRICES ONLY!) */}
              <div>
                {comm.items.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic py-4 text-center border border-dashed border-slate-200 rounded-lg">
                    Adicione ou importe itens na aba <strong>Itens</strong> para visualizar a proposta.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="text-[9.5px] font-bold uppercase tracking-wider text-[#0B1B34] italic border-b-2 border-[#0B1B34]/15">
                        <th className="py-2 px-1 w-9 text-center">Item</th>
                        <th className="py-2 px-2">Descrição</th>
                        <th className="py-2 px-1.5 text-center w-12">Qtd</th>
                        <th className="py-2 px-2 text-right w-20">Unitário</th>
                        <th className="py-2 px-2 text-right w-22">Valor Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {comm.items.map((it, idx) => {
                        const saleUnit = computeSaleUnitPrice(it.unitPrice, comm);
                        const saleTotal = Math.max(0, it.quantity) * saleUnit;
                        return (
                          <tr key={it.id} className="align-middle">
                            <td className="py-2.5 px-1 text-center font-mono text-[10px] text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-2">
                              <div className="flex items-center gap-2.5">
                                {it.photoUrl ? (
                                  <div className="w-10 h-10 rounded-md border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                                    <img src={it.photoUrl} alt="" className="w-full h-full object-contain p-0.5" />
                                  </div>
                                ) : null}
                                <span className="font-semibold text-[#0B1B34] leading-snug uppercase text-[10.5px]">
                                  {it.description || '—'}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-1.5 text-center font-mono text-[10.5px] whitespace-nowrap">
                              {it.quantity}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono text-[10.5px] whitespace-nowrap text-slate-600">
                              {formatBRL(saleUnit)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono text-[10.5px] font-bold text-[#0B1B34] whitespace-nowrap">
                              {formatBRL(saleTotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Dedicated Labor & Installation Block */}
              {(laborTotal > 0 || comm.laborDuration || comm.laborDescription) ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="font-display text-[11px] font-extrabold uppercase tracking-wide text-[#0B1B34]">
                      Mão de Obra &amp; Instalação
                    </span>
                    <span className="font-mono text-sm font-bold text-[#0B1B34] whitespace-nowrap">
                      {formatBRL(laborTotal)}
                    </span>
                  </div>
                  {comm.laborDuration ? (
                    <div className="text-[10.5px] text-slate-600">
                      <strong className="text-slate-800">Duração estimada:</strong> {comm.laborDuration}
                    </div>
                  ) : null}
                  {comm.laborDescription ? (
                    <p className="text-[10.5px] text-slate-600 leading-relaxed">{comm.laborDescription}</p>
                  ) : null}
                </div>
              ) : null}

              {/* Totals Box with comfortable breathing room */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between gap-4 text-[11px] text-slate-600 px-1">
                  <span>Subtotal Equipamentos e Materiais</span>
                  <span className="font-mono font-semibold text-slate-800 whitespace-nowrap">
                    {formatBRL(calc.commercial.equipmentSubtotal)}
                  </span>
                </div>
                {laborTotal > 0 ? (
                  <div className="flex justify-between gap-4 text-[11px] text-slate-600 px-1">
                    <span>Mão de Obra e Instalação</span>
                    <span className="font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {formatBRL(laborTotal)}
                    </span>
                  </div>
                ) : null}
                {comm.discountPercent > 0 ? (
                  <div className="flex justify-between gap-4 text-[11px] text-emerald-700 px-1">
                    <span>Desconto Comercial ({formatNumberBR(comm.discountPercent, 1)}%)</span>
                    <span className="font-mono font-semibold whitespace-nowrap">
                      - {formatBRL(calc.commercial.discountValue)}
                    </span>
                  </div>
                ) : null}

                <div className="mt-2 rounded-xl bg-[#0B1B34] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-orange-400 font-bold">
                      Valor Total da Proposta
                    </div>
                    <div className="text-[10.5px] text-slate-300">Validade: {validityLabel}</div>
                  </div>
                  <div className="font-mono text-xl font-extrabold tracking-tight whitespace-nowrap">
                    {formatBRL(calc.commercial.finalPrice)}
                  </div>
                </div>

                {/* PIX & Installments highlight */}
                {fin.enabled && (fin.pixDiscountPercent > 0 || fin.installments > 1) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {fin.pixDiscountPercent > 0 ? (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-emerald-800">
                          À vista PIX (-{formatNumberBR(fin.pixDiscountPercent, 1)}%)
                        </span>
                        <span className="font-mono text-xs font-extrabold text-emerald-900 whitespace-nowrap">
                          {formatBRL(fin.pixValue)}
                        </span>
                      </div>
                    ) : null}
                    {fin.installments > 1 ? (
                      <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-sky-900">
                          {fin.downPayment > 0 ? `Entr. ${formatBRL(fin.downPayment)} + ` : ''}
                          {fin.installments}×
                          {fin.monthlyInterestPercent > 0 ? '' : ' s/ juros'}
                        </span>
                        <span className="font-mono text-xs font-extrabold text-[#0B1B34] whitespace-nowrap">
                          {formatBRL(fin.installmentValue)}/mês
                        </span>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* 3-Plan Comparison Cards */}
              {comm.showPlanComparison ? (
                <div className="space-y-2 border-t border-slate-200 pt-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Comparativo de Modalidades
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {planCards.map((card) => (
                      <div
                        key={card.id}
                        className={`rounded-xl border p-2.5 space-y-1.5 ${
                          card.highlighted
                            ? 'border-[#EA580C] bg-orange-50/50 ring-1 ring-[#EA580C]/60'
                            : 'border-slate-200 bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-[9px] font-extrabold uppercase tracking-wide ${
                              card.highlighted ? 'text-[#EA580C]' : 'text-slate-500'
                            }`}
                          >
                            {card.badge}
                          </span>
                          {card.highlighted ? (
                            <span className="text-[8px] font-bold uppercase bg-[#EA580C] text-white px-1.5 py-0.5 rounded">
                              Selecionado
                            </span>
                          ) : null}
                        </div>
                        <div className="font-display text-[11px] font-bold text-[#0B1B34] leading-tight">
                          {card.name}
                        </div>
                        <div className="font-mono text-xs font-extrabold text-[#0B1B34]">
                          {formatBRL(card.price)}
                        </div>
                        <ul className="space-y-0.5 text-[9.5px] text-slate-600 leading-snug">
                          {card.bullets.map((b) => (
                            <li key={b}>• {b}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Conditions & Terms */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[10.5px] border-t border-slate-200 pt-3.5">
                <div>
                  <span className="font-bold text-[#0B1B34] block">Validade</span>
                  <span>{validityLabel}</span>
                </div>
                <div>
                  <span className="font-bold text-[#0B1B34] block">Prazo de Execução</span>
                  <span>{comm.executionDeadline || 'A combinar'}</span>
                </div>
                <div>
                  <span className="font-bold text-[#0B1B34] block">Garantia</span>
                  <span>{comm.warrantyText || '12 meses para equipamentos'}</span>
                </div>
                <div>
                  <span className="font-bold text-[#0B1B34] block">Formas de Pagamento</span>
                  <span>{comm.paymentTerms || '—'}</span>
                </div>
                {comm.notes ? (
                  <div className="sm:col-span-2">
                    <span className="font-bold text-[#0B1B34] block">Observações</span>
                    <span className="text-slate-600 leading-relaxed">{comm.notes}</span>
                  </div>
                ) : null}
              </div>

              {/* Signature Boxes */}
              <div className="space-y-2.5 pt-5 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-5">
                  <div className="text-center">
                    <div className="border-b border-slate-400 h-12 mb-1.5 flex items-end justify-center pb-1">
                      {acceptance?.signatureDataUrl ? (
                        <img
                          src={acceptance.signatureDataUrl}
                          alt={`Assinatura de ${acceptance.signerName}`}
                          className="max-h-11 max-w-full object-contain"
                        />
                      ) : acceptance ? (
                        <div className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[9.5px] font-bold text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" />
                          Aceite Digital Registrado
                        </div>
                      ) : null}
                    </div>
                    <div className="text-[10px] font-bold text-[#0B1B34]">Assinatura do Cliente</div>
                    <div className="text-[9px] text-slate-500 truncate">
                      {acceptance
                        ? `${acceptance.signerName}${acceptance.signerDocument ? ` · ${acceptance.signerDocument}` : ''}`
                        : project.clientName || project.companyName || 'Aceite da proposta'}
                    </div>
                    {acceptanceDateLabel ? (
                      <div className="text-[8.5px] text-emerald-700 font-mono mt-0.5">
                        Aprovado em {acceptanceDateLabel}
                      </div>
                    ) : null}
                  </div>
                  <div className="text-center">
                    <div className="border-b border-slate-400 h-12 mb-1.5" />
                    <div className="text-[10px] font-bold text-[#0B1B34]">Assinatura da Empresa</div>
                    <div className="text-[9px] text-slate-500 truncate">
                      {companyProfile.technicalLead || project.technicalLead || brandMain}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAcceptanceModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1B34] px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer"
                  >
                    <PenTool className="w-3 h-3 text-[#EA580C]" />
                    {acceptance ? 'Atualizar Aceite Digital' : 'Registrar Aceite Digital'}
                  </button>
                  {acceptance ? (
                    <button
                      type="button"
                      onClick={() => onChangeCommercial({ ...comm, acceptance: undefined })}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600 hover:text-red-700 px-2 py-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remover aceite
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Footer */}
              <div className="text-center text-[10px] text-slate-500 pt-3 border-t border-slate-200 space-y-0.5">
                {companyProfile.footerPhrase || 'Inteligência que dimensiona. Engenharia que protege.'}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <DigitalAcceptanceModal
        open={acceptanceModalOpen}
        defaultSignerName={project.clientName || project.companyName || ''}
        existing={acceptance}
        onClose={() => setAcceptanceModalOpen(false)}
        onSave={(nextAcceptance) => onChangeCommercial({ ...comm, acceptance: nextAcceptance })}
      />
    </div>
  );
}
