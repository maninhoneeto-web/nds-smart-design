import { formatBRL, formatIntBR, formatNumberBR } from './formatters';
import type {
  CommercialConfig,
  CompanyProfile,
  PlanTier,
  ProjectRecord,
} from '../types/project';

export interface FinancingSummary {
  enabled: boolean;
  baseTotal: number;
  pixDiscountPercent: number;
  pixValue: number;
  downPayment: number;
  financedPrincipal: number;
  installments: number;
  monthlyInterestPercent: number;
  installmentValue: number;
  totalWithInstallments: number;
}

export function computeFinancingSummary(
  finalPrice: number,
  comm: CommercialConfig
): FinancingSummary {
  const baseTotal = Math.max(0, Number(finalPrice) || 0);
  const fin = comm.financing || {};
  const enabled = Boolean(fin.enabled);
  const pixDiscountPercent = Math.min(40, Math.max(0, Number(fin.pixDiscountPercent) || 0));
  const pixValue = baseTotal * (1 - pixDiscountPercent / 100);
  const rawDown = Math.max(0, Number(fin.downPaymentValue) || 0);
  const downPayment = Math.min(baseTotal, rawDown);
  const financedPrincipal = Math.max(0, baseTotal - downPayment);
  const installments = Math.min(24, Math.max(1, Math.round(Number(fin.installments) || 1)));
  const monthlyInterestPercent = Math.min(15, Math.max(0, Number(fin.monthlyInterestPercent) || 0));
  const i = monthlyInterestPercent / 100;

  let installmentValue = 0;
  if (financedPrincipal > 0) {
    if (i <= 0 || installments === 1) {
      installmentValue = financedPrincipal / installments;
    } else {
      const factor = Math.pow(1 + i, installments);
      installmentValue = (financedPrincipal * (i * factor)) / (factor - 1);
    }
  }
  const totalWithInstallments = downPayment + installmentValue * installments;

  return {
    enabled,
    baseTotal,
    pixDiscountPercent,
    pixValue,
    downPayment,
    financedPrincipal,
    installments,
    monthlyInterestPercent,
    installmentValue,
    totalWithInstallments,
  };
}

export interface PlanComparisonCard {
  id: PlanTier;
  badge: string;
  name: string;
  price: number;
  highlighted: boolean;
  bullets: string[];
}

export function buildPlanComparisonCards(
  finalPrice: number,
  selectedPlan: PlanTier,
  cameraCount: number
): PlanComparisonCard[] {
  const base = Math.max(0, Number(finalPrice) || 0);
  // Derive transparent tier estimates anchored on the selected plan
  const anchorFactor = selectedPlan === 'diagnostico' ? 0.18 : selectedPlan === 'executivo' ? 0.35 : 1;
  const fullProjectEstimate = anchorFactor > 0 ? base / anchorFactor : base;

  const diagPrice = selectedPlan === 'diagnostico' ? base : Math.max(0, fullProjectEstimate * 0.18);
  const execPrice = selectedPlan === 'executivo' ? base : Math.max(0, fullProjectEstimate * 0.35);
  const implPrice = selectedPlan === 'implantacao' ? base : Math.max(0, fullProjectEstimate);

  const camLabel = cameraCount > 0 ? `${formatIntBR(cameraCount)} câmeras` : 'Câmeras IP';

  return [
    {
      id: 'diagnostico',
      badge: 'Essencial',
      name: 'Diagnóstico Técnico',
      price: diagPrice,
      highlighted: selectedPlan === 'diagnostico',
      bullets: [
        'Vistoria e levantamento local',
        `Análise de cobertura (${camLabel})`,
        'Recomendações de rede e NVR',
      ],
    },
    {
      id: 'executivo',
      badge: 'Profissional',
      name: 'Projeto Executivo',
      price: execPrice,
      highlighted: selectedPlan === 'executivo',
      bullets: [
        'Tudo do Diagnóstico Técnico',
        'Planta baixa com locação de pontos',
        'Lista de materiais e memorial',
      ],
    },
    {
      id: 'implantacao',
      badge: 'Mais Escolhido',
      name: 'Projeto + Implantação',
      price: implPrice,
      highlighted: selectedPlan === 'implantacao',
      bullets: [
        'Equipamentos, cabos e instalação',
        'Configuração de rede, NVR e app',
        'Entrega pronta e garantia técnica',
      ],
    },
  ];
}

export function cleanWhatsAppDigits(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function buildWhatsAppProposalMessage({
  project,
  company,
  finalPrice,
  cameraCount,
}: {
  project: ProjectRecord;
  company: CompanyProfile;
  finalPrice: number;
  cameraCount: number;
}): string {
  const comm = project.commercial;
  const brand = company.tradeName?.trim() || 'NDS CFTV Digital';
  const ref = comm.proposalRef || '#NDS-0104';
  const validity = comm.validityText?.trim() || `${formatIntBR(comm.validityDays || 7)} dias corridos`;
  const client = project.clientName?.trim() || project.companyName?.trim() || 'cliente';
  const planName =
    comm.selectedPlan === 'diagnostico'
      ? 'Diagnóstico Técnico'
      : comm.selectedPlan === 'executivo'
      ? 'Projeto Executivo'
      : 'Projeto e Implantação';
  const fin = computeFinancingSummary(finalPrice, comm);

  const lines: string[] = [
    `Olá, ${client}! Tudo bem?`,
    `Segue o resumo da proposta comercial *${ref}* da *${brand}*:`,
    '',
    `*Projeto:* ${project.projectTitle || 'Sistema de CFTV IP'}`,
    `*Modalidade:* ${planName}`,
  ];
  if (cameraCount > 0) lines.push(`*Escopo:* ${formatIntBR(cameraCount)} câmera(s) IP`);
  lines.push(`*Investimento:* ${formatBRL(finalPrice)}`);

  if (fin.enabled) {
    if (fin.pixDiscountPercent > 0) {
      lines.push(
        `*À vista no PIX (${formatNumberBR(fin.pixDiscountPercent, 1)}% desc.):* ${formatBRL(fin.pixValue)}`
      );
    }
    if (fin.installments > 1) {
      const interestTxt =
        fin.monthlyInterestPercent > 0
          ? ` (${formatNumberBR(fin.monthlyInterestPercent, 2)}% a.m.)`
          : ' sem juros';
      const downTxt = fin.downPayment > 0 ? `entrada ${formatBRL(fin.downPayment)} + ` : '';
      lines.push(`*Parcelado:* ${downTxt}${fin.installments}× de ${formatBRL(fin.installmentValue)}${interestTxt}`);
    }
  }

  lines.push(`*Validade:* ${validity}`);
  if (comm.executionDeadline?.trim()) lines.push(`*Prazo:* ${comm.executionDeadline.trim()}`);
  lines.push('');
  lines.push('Estou à disposição para tirar dúvidas ou confirmar a aprovação.');
  if (company.phone?.trim()) lines.push(`${brand} · ${company.phone.trim()}`);

  return lines.join('\n');
}

export function buildWhatsAppShareUrl(phoneRaw: string | undefined, message: string): string {
  const digits = cleanWhatsAppDigits(phoneRaw);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
