import { jsPDF } from 'jspdf';
import { computeSaleUnitPrice, sanitizeBitrateMbps, type ProjectCalculations } from '../engine/calculations';
import type { CompanyProfile, PlanTier, ProjectRecord } from '../types/project';
import { buildPlanComparisonCards, computeFinancingSummary } from './commercialClosing';
import { DEFAULT_COMPANY_PROFILE } from './companyStore';
import {
  formatBRL,
  formatDateBR,
  formatDiskAllocation,
  formatIntBR,
  formatNumberBR,
} from './formatters';
import { resolveImageForPdf, type ResolvedPdfImage } from './imageUtils';

export { formatBRL };

const NAVY: [number, number, number] = [11, 27, 52];
const NAVY_MID: [number, number, number] = [19, 41, 75];
const TECH: [number, number, number] = [2, 132, 199];
const ORANGE: [number, number, number] = [234, 88, 12];
const SLATE_TEXT: [number, number, number] = [30, 41, 59];
const MUTED: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [226, 232, 240];
const GREEN: [number, number, number] = [22, 163, 74];
const AMBER: [number, number, number] = [217, 119, 6];
const RED: [number, number, number] = [220, 38, 38];

const PLAN_LABELS: Record<PlanTier, { name: string; desc: string }> = {
  diagnostico: {
    name: 'Plano 1 — Diagnóstico Técnico',
    desc: 'Levantamento em campo, avaliação da infraestrutura existente e parecer técnico.',
  },
  executivo: {
    name: 'Plano 2 — Projeto Executivo',
    desc: 'Dimensionamento completo, planta baixa, lista de materiais e memorial técnico.',
  },
  implantacao: {
    name: 'Plano 3 — Projeto e Implantação',
    desc: 'Fornecimento de equipamentos, instalação, configuração e testes finais.',
  },
};

function safeFileSlug(title: string): string {
  return (title || 'projeto-nds')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'projeto-nds';
}

export async function svgElementToPngDataUrl(
  svgEl: SVGSVGElement | null,
  targetWidth = 2200
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!svgEl) return null;
  try {
    const viewBox = svgEl.viewBox?.baseVal;
    const w = viewBox && viewBox.width > 0 ? viewBox.width : svgEl.clientWidth || 1200;
    const h = viewBox && viewBox.height > 0 ? viewBox.height : svgEl.clientHeight || 760;
    const scale = targetWidth / w;
    const outW = Math.round(w * scale);
    const outH = Math.round(h * scale);

    const cloned = svgEl.cloneNode(true) as SVGSVGElement;
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloned.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    cloned.setAttribute('width', String(outW));
    cloned.setAttribute('height', String(outH));

    // Ensure embedded <image href="..."> works on strict SVG rasterizers
    cloned.querySelectorAll('image').forEach((imgEl) => {
      const href = imgEl.getAttribute('href') || imgEl.getAttribute('xlink:href');
      if (href) {
        imgEl.setAttribute('href', href);
        imgEl.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', href);
      }
    });

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(cloned);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Falha ao converter SVG'));
      img.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(url);
      return null;
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);
    URL.revokeObjectURL(url);
    return { dataUrl: canvas.toDataURL('image/png'), width: outW, height: outH };
  } catch {
    return null;
  }
}

function drawTopBar(doc: jsPDF, title: string, project: ProjectRecord, company?: CompanyProfile) {
  const pw = doc.internal.pageSize.getWidth();
  const brand = company?.tradeName?.trim() || 'NDS SMART DESIGN';
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pw, 15, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(`${brand}  |  NDS CFTV Digital`, 14, 9.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(`${title}  ·  ${project.projectTitle}`, pw - 14, 9.8, { align: 'right' });
}

function drawFooterLine(doc: jsPDF, company?: CompanyProfile, pageLabel?: string) {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...BORDER);
  doc.line(14, ph - 14, pw - 14, ph - 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...MUTED);
  const info = company
    ? [company.phone, company.website, company.footerPhrase || 'Inteligência que dimensiona. Engenharia que protege.']
        .filter(Boolean)
        .join('  ·  ')
    : 'Inteligência que dimensiona. Engenharia que protege.  ·  Valores estimados sujeitos a conferência em campo.';
  doc.text(info, 14, ph - 9);
  if (pageLabel) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_TEXT);
    doc.text(pageLabel, pw - 14, ph - 9, { align: 'right' });
  }
}

function stampUnifiedPageNumbers(doc: jsPDF, startPage = 2) {
  const total = doc.getNumberOfPages();
  for (let p = startPage; p <= total; p++) {
    doc.setPage(p);
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    doc.setFillColor(255, 255, 255);
    doc.rect(pw - 42, ph - 13, 30, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    doc.text(`Página ${p} de ${total}`, pw - 14, ph - 9, { align: 'right' });
  }
}

function sectionTitle(doc: jsPDF, y: number, num: string, text: string): number {
  const pw = doc.internal.pageSize.getWidth();
  doc.setTextColor(...TECH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(num, 14, y);
  doc.setTextColor(...NAVY);
  doc.setFontSize(12.5);
  doc.text(text, 23, y);
  doc.setDrawColor(...BORDER);
  doc.line(14, y + 3, pw - 14, y + 3);
  return y + 9.5;
}

/**
 * Wrapped key-value row: prevents long strings (such as RAID / Discos allocations)
 * from ever overflowing past their column or the right page margin.
 */
function drawKeyValueRow(doc: jsPDF, y: number, pairs: [string, string][]): number {
  const colW = (doc.internal.pageSize.getWidth() - 28) / pairs.length;
  let maxLines = 1;

  pairs.forEach(([k, v], i) => {
    const x = 14 + i * colW;
    const availW = colW - 3.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...MUTED);
    doc.text(k, x, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...SLATE_TEXT);
    const wrapped = doc.splitTextToSize(v || '—', availW).slice(0, 3);
    if (wrapped.length > maxLines) maxLines = wrapped.length;
    doc.text(wrapped, x, y + 4.3);
  });

  return y + 6.5 + maxLines * 4.2;
}

function renderStandardCoverPage(
  doc: jsPDF,
  project: ProjectRecord,
  company: CompanyProfile,
  calc: ProjectCalculations,
  subtitle: string,
  includedLabels: string[],
  logoImg: ResolvedPdfImage | null,
  showTechKpis: boolean
) {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const brandMain = company.tradeName?.trim() || 'NDS SMART DESIGN';
  const brandSub = company.brandSubtitle?.trim() || 'CFTV DIGITAL';
  const proposalRef = project.commercial.proposalRef || '#NDS-0104';
  const issueDateStr = formatDateBR(
    project.commercial.issueDate || project.projectDate || new Date().toISOString().slice(0, 10)
  );

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pw, ph, 'F');
  doc.setFillColor(...ORANGE);
  doc.rect(0, 0, 7.5, ph, 'F');

  let headerTextX = 24;
  if (logoImg) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(24, 28, 22, 22, 3, 3, 'F');
      doc.addImage(logoImg.dataUrl, logoImg.format, 25.5, 29.5, 19, 19, undefined, 'FAST');
      headerTextX = 52;
    } catch {
      headerTextX = 24;
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(brandMain.toUpperCase(), headerTextX, 37);
  doc.setTextColor(251, 146, 60);
  doc.setFontSize(9.5);
  doc.text(brandSub.toUpperCase(), headerTextX, 43);

  doc.setDrawColor(...NAVY_MID);
  doc.line(24, 62, pw - 24, 62);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(doc.splitTextToSize(project.projectTitle || 'Projeto de Monitoramento CFTV', pw - 48).slice(0, 2), 24, 80);

  doc.setTextColor(125, 211, 252);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.text(subtitle, 24, 98);

  if (includedLabels.length > 0) {
    doc.setFontSize(8.2);
    doc.setTextColor(203, 213, 225);
    doc.text(`CONTEÚDO:  ${includedLabels.join('  ·  ')}`, 24, 107);
  }

  // Project box
  doc.setFillColor(...NAVY_MID);
  doc.roundedRect(24, 124, pw - 48, 86, 3, 3, 'F');
  const coverRows: [string, string][] = [
    ['Cliente / Empresa', `${project.clientName || '—'}${project.companyName ? `  ·  ${project.companyName}` : ''}`],
    ['Endereço da Instalação', project.address || '—'],
    ['Tipo de Ambiente', project.installationType],
    ['Referência / Emissão', `${proposalRef}  ·  ${issueDateStr}`],
    ['Responsável Técnico', company.technicalLead || project.technicalLead || '—'],
    ['Contato', [company.phone, company.email, company.website].filter(Boolean).join('  ·  ') || '—'],
  ];
  let cy = 138;
  coverRows.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(148, 163, 184);
    doc.text(k, 32, cy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(doc.splitTextToSize(v, pw - 78)[0] || '—', 32, cy + 4.8);
    cy += 12.2;
  });

  if (showTechKpis) {
    const kpis: [string, string][] = [
      ['Câmeras', `${formatIntBR(calc.cameras.totalCameras)} un`],
      ['Orç. PoE Req.', `${formatNumberBR(calc.poe.requiredBudgetWithMarginsW, 0)} W`],
      ['Tráfego Vídeo', `${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)} Mbps`],
      ['Retenção', `${formatNumberBR(calc.storage.requiredNetStorageTB, 1)} TB`],
    ];
    kpis.forEach(([label, val], idx) => {
      const bx = 24 + idx * 41.5;
      doc.setFillColor(14, 32, 60);
      doc.roundedRect(bx, 228, 38, 22, 2, 2, 'F');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.setFont('helvetica', 'normal');
      doc.text(label, bx + 4, 236);
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.text(val, bx + 4, 244);
    });
  } else {
    doc.setFillColor(14, 32, 60);
    doc.roundedRect(24, 228, pw - 48, 22, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Resumo do Projeto: ${formatIntBR(calc.cameras.totalCameras)} câmera(s)  ·  ${formatIntBR(calc.cabling.boxes305m)} caixa(s) de cabo 305 m  ·  Investimento: ${formatBRL(calc.commercial.finalPrice)}`,
      pw / 2,
      241,
      { align: 'center' }
    );
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    company.footerPhrase || 'Inteligência que dimensiona. Engenharia que protege.',
    pw / 2,
    ph - 16,
    { align: 'center' }
  );
}

function appendCommercialPages(
  doc: jsPDF,
  project: ProjectRecord,
  calc: ProjectCalculations,
  company: CompanyProfile,
  logoImg: ResolvedPdfImage | null,
  itemImgs: (ResolvedPdfImage | null)[],
  acceptanceImg: ResolvedPdfImage | null,
  startNewPage: boolean
) {
  if (startNewPage) doc.addPage('a4', 'portrait');
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const comm = project.commercial;
  const plan = PLAN_LABELS[comm.selectedPlan];

  const proposalRef = comm.proposalRef || '#NDS-0104';
  const issueDateStr = formatDateBR(comm.issueDate || project.projectDate || new Date().toISOString().slice(0, 10));
  const validityLabel = comm.validityText?.trim() || `${formatIntBR(comm.validityDays || 7)} dias corridos`;
  const laborTotal = Math.max(0, comm.laborCost || 0) + Math.max(0, comm.installationCost || 0);
  const brandMain = company.tradeName?.trim() || 'NDS CFTV';
  const brandSub = company.brandSubtitle?.trim() || 'DIGITAL';
  const tagline = company.tagline?.trim() || 'Soluções de monitoramento de alta performance';

  // Clean executive white header (zero technical jargon, zero [CRÍTICO] tags)
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pw, 46, 'F');
  doc.setDrawColor(...BORDER);
  doc.line(14, 44, pw - 14, 44);

  let textStartX = 14;
  if (logoImg) {
    try {
      doc.setDrawColor(...BORDER);
      doc.roundedRect(14, 10, 24, 24, 2, 2, 'S');
      doc.addImage(logoImg.dataUrl, logoImg.format, 15, 11, 22, 22, undefined, 'FAST');
      textStartX = 43;
    } catch {
      textStartX = 14;
    }
  }

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(brandMain, textStartX, 16);
  if (brandSub) {
    doc.setTextColor(...ORANGE);
    doc.setFontSize(7.5);
    doc.text(brandSub.toUpperCase(), textStartX, 20.5);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...SLATE_TEXT);
  let cy = brandSub ? 25 : 21.5;
  if (company.phone) { doc.text(`Tel: ${company.phone}`, textStartX, cy); cy += 3.3; }
  if (company.email) { doc.text(`E-mail: ${company.email.toUpperCase()}`, textStartX, cy); cy += 3.3; }
  if (company.website) { doc.text(company.website.toUpperCase(), textStartX, cy); cy += 3.3; }
  if (company.legalName) { doc.text(company.legalName.toUpperCase(), textStartX, cy); cy += 3.3; }
  if (company.cnpj) { doc.text(`CNPJ: ${company.cnpj}`, textStartX, cy); cy += 3.3; }
  if (company.address) {
    const addrLines = doc.splitTextToSize(company.address.toUpperCase(), 85).slice(0, 2);
    doc.text(addrLines, textStartX, cy);
  }

  // Right side: PROPOSTA + orange badge + Emissão + REF
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text('PROPOSTA', pw - 14, 17, { align: 'right' });
  doc.setFillColor(...ORANGE);
  doc.roundedRect(pw - 64, 20, 50, 7.5, 3.5, 3.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(6.5);
  doc.text('COMERCIAL PROFISSIONAL', pw - 39, 24.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...MUTED);
  doc.text(`EMISSÃO: ${issueDateStr}`, pw - 14, 33, { align: 'right' });
  doc.text(`REF: ${proposalRef}`, pw - 14, 37.5, { align: 'right' });

  // Soft gray client card
  let y = 51;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(14, y, pw - 28, 22, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...MUTED);
  doc.text('DADOS DO CLIENTE', 18, y + 6);
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text((project.companyName || project.clientName || '—').toUpperCase(), 18, y + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_TEXT);
  const clientLine = [
    project.companyName && project.clientName ? `A/C: ${project.clientName}` : '',
    project.address ? `ENDEREÇO: ${project.address.toUpperCase()}` : '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  if (clientLine) doc.text(doc.splitTextToSize(clientLine, 110)[0], 18, y + 17.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...MUTED);
  doc.text(doc.splitTextToSize(tagline.toUpperCase(), 60), pw - 18, y + 8, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.text(plan.name.toUpperCase(), pw - 18, y + 16.5, { align: 'right' });

  y += 30;

  // Numbered Items Table (SALE PRICES ONLY — internal cost and margin strictly hidden!)
  const drawItemsHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y - 4, pw - 28, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...NAVY);
    doc.text('ITEM', 20, y + 0.8, { align: 'center' });
    doc.text('DESCRIÇÃO', 30, y + 0.8);
    doc.text('QTD', 130, y + 0.8, { align: 'center' });
    doc.text('UNITÁRIO', 160, y + 0.8, { align: 'right' });
    doc.text('VALOR TOTAL', pw - 16, y + 0.8, { align: 'right' });
    y += 6.5;
  };
  drawItemsHeader();

  comm.items.forEach((it, idx) => {
    const hasImg = Boolean(itemImgs[idx]);
    const textX = hasImg ? 45 : 30;
    const textW = hasImg ? 78 : 93;
    const descLines = doc.splitTextToSize((it.description || '—').toUpperCase(), textW).slice(0, 3);
    const rowH = Math.max(hasImg ? 13 : 8.5, descLines.length * 3.8 + 4);
    if (y + rowH > ph - 28) {
      drawFooterLine(doc, company);
      doc.addPage('a4', 'portrait');
      y = 20;
      drawItemsHeader();
    }

    const midY = y + (hasImg ? 5 : 3.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    doc.text(String(idx + 1), 20, midY, { align: 'center' });

    const img = itemImgs[idx];
    if (img) {
      try {
        doc.setDrawColor(...BORDER);
        doc.rect(30, y - 1, 11.5, 10.5);
        doc.addImage(img.dataUrl, img.format, 30.5, y - 0.5, 10.5, 9.5, undefined, 'FAST');
      } catch {
        // Ignore broken image gracefully
      }
    }

    const saleUnit = computeSaleUnitPrice(it.unitPrice, comm);
    const saleTotal = Math.max(0, it.quantity) * saleUnit;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...NAVY);
    doc.text(descLines, textX, y + 3.2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...SLATE_TEXT);
    doc.text(`${it.quantity}`, 130, midY, { align: 'center' });
    doc.text(formatBRL(saleUnit), 160, midY, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(formatBRL(saleTotal), pw - 16, midY, { align: 'right' });

    y += rowH;
    doc.setDrawColor(...BORDER);
    doc.line(14, y - 1, pw - 14, y - 1);
  });

  if (comm.items.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text('Nenhum item comercial adicionado ainda.', pw / 2, y + 4, { align: 'center' });
    y += 12;
  }

  // Dedicated Labor & Installation Block
  if (laborTotal > 0 || comm.laborDuration || comm.laborDescription) {
    y += 5;
    if (y > ph - 60) {
      drawFooterLine(doc, company);
      doc.addPage('a4', 'portrait');
      y = 20;
    }
    const laborDescLines = comm.laborDescription
      ? doc.splitTextToSize(comm.laborDescription, pw - 36)
      : [];
    const blockH = 17 + (comm.laborDuration ? 5 : 0) + laborDescLines.length * 4;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(14, y, pw - 28, blockH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...NAVY);
    doc.text('MÃO DE OBRA & INSTALAÇÃO', 18, y + 7);
    doc.text(formatBRL(laborTotal), pw - 18, y + 7, { align: 'right' });
    let ly = y + 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_TEXT);
    if (comm.laborDuration) {
      doc.text(`Prazo / duração estimada: ${comm.laborDuration}`, 18, ly);
      ly += 5;
    }
    if (laborDescLines.length > 0) {
      doc.setTextColor(...MUTED);
      doc.text(laborDescLines, 18, ly);
    }
    y += blockH + 6;
  } else {
    y += 6;
  }

  // Totals & Highlighted Final Proposal Value
  if (y > ph - 95) {
    drawFooterLine(doc, company);
    doc.addPage('a4', 'portrait');
    y = 22;
  }
  const summaryRows: [string, string][] = [
    ['Subtotal Equipamentos e Materiais', formatBRL(calc.commercial.equipmentSubtotal)],
  ];
  if (laborTotal > 0) summaryRows.push(['Mão de Obra & Instalação', formatBRL(laborTotal)]);
  if (comm.discountPercent > 0) {
    summaryRows.push([
      `Desconto Comercial (${formatNumberBR(comm.discountPercent, 1)}%)`,
      `- ${formatBRL(calc.commercial.discountValue)}`,
    ]);
  }
  summaryRows.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...MUTED);
    doc.text(k, 96, y);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(v, pw - 14, y, { align: 'right' });
    y += 6;
  });

  y += 2;
  doc.setFillColor(...NAVY);
  doc.roundedRect(92, y, pw - 106, 18, 2.5, 2.5, 'F');
  doc.setTextColor(125, 211, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text('VALOR TOTAL DA PROPOSTA', 98, y + 6.5);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.text(formatBRL(calc.commercial.finalPrice), pw - 18, y + 12.2, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(203, 213, 225);
  doc.text(`Validade: ${validityLabel}`, 98, y + 13.5);
  y += 22;

  // Financing / PIX & Installments highlight
  const fin = computeFinancingSummary(calc.commercial.finalPrice, comm);
  if (fin.enabled && (fin.pixDiscountPercent > 0 || fin.installments > 1)) {
    const finParts: string[] = [];
    if (fin.pixDiscountPercent > 0) {
      finParts.push(
        `PIX (${formatNumberBR(fin.pixDiscountPercent, 1)}% desc.): ${formatBRL(fin.pixValue)}`
      );
    }
    if (fin.installments > 1) {
      const interestTxt =
        fin.monthlyInterestPercent > 0
          ? ` (${formatNumberBR(fin.monthlyInterestPercent, 2)}% a.m.)`
          : ' sem juros';
      const downTxt = fin.downPayment > 0 ? `entrada ${formatBRL(fin.downPayment)} + ` : '';
      finParts.push(`${downTxt}${fin.installments}× de ${formatBRL(fin.installmentValue)}${interestTxt}`);
    }
    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(186, 230, 253);
    doc.roundedRect(92, y, pw - 106, 9.5, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...NAVY);
    doc.text(doc.splitTextToSize(finParts.join('  ·  '), pw - 112)[0] || '', pw - 17, y + 6, {
      align: 'right',
    });
    y += 14;
  } else {
    y += 4;
  }

  // Optional 3-Plan Comparison Strip
  if (comm.showPlanComparison) {
    const cards = buildPlanComparisonCards(
      calc.commercial.finalPrice,
      comm.selectedPlan,
      calc.cameras.totalCameras
    );
    const stripH = 33;
    if (y + stripH + 6 > ph - 22) {
      drawFooterLine(doc, company);
      doc.addPage('a4', 'portrait');
      y = 22;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    doc.text('COMPARATIVO DE MODALIDADES', 14, y);
    y += 3;
    const gap = 3.5;
    const cardW = (pw - 28 - gap * 2) / 3;
    cards.forEach((card, idx) => {
      const cx = 14 + idx * (cardW + gap);
      doc.setFillColor(card.highlighted ? 255 : 248, card.highlighted ? 247 : 250, card.highlighted ? 237 : 252);
      doc.setDrawColor(card.highlighted ? ORANGE[0] : BORDER[0], card.highlighted ? ORANGE[1] : BORDER[1], card.highlighted ? ORANGE[2] : BORDER[2]);
      doc.setLineWidth(card.highlighted ? 0.55 : 0.25);
      doc.roundedRect(cx, y, cardW, 28, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...(card.highlighted ? ORANGE : MUTED));
      doc.text(card.badge.toUpperCase() + (card.highlighted ? '  •  SELECIONADO' : ''), cx + 3, y + 5);
      doc.setFontSize(8);
      doc.setTextColor(...NAVY);
      doc.text(card.name, cx + 3, y + 9.5);
      doc.setFontSize(9.5);
      doc.text(formatBRL(card.price), cx + 3, y + 14.8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...SLATE_TEXT);
      card.bullets.slice(0, 3).forEach((b, bIdx) => {
        doc.text(doc.splitTextToSize(`• ${b}`, cardW - 6)[0] || '', cx + 3, y + 19.2 + bIdx * 3.1);
      });
    });
    doc.setLineWidth(0.2);
    y += 34;
  }

  // Conditions, Deadlines, Warranty & Signatures (never split across pages)
  const notesLines = comm.notes ? doc.splitTextToSize(comm.notes, pw - 28) : [];
  const bottomBlockNeeded = 68 + notesLines.length * 4;
  if (y + bottomBlockNeeded > ph - 20) {
    drawFooterLine(doc, company);
    doc.addPage('a4', 'portrait');
    y = 22;
  }

  y = sectionTitle(doc, y, '02', 'Condições, Prazos e Garantias');
  y = drawKeyValueRow(doc, y, [
    ['Validade', validityLabel],
    ['Prazo de Execução', comm.executionDeadline || 'A combinar'],
    ['Garantia', comm.warrantyText || '12 meses para equipamentos'],
  ]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('Formas de Pagamento:', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_TEXT);
  const payLines = doc.splitTextToSize(comm.paymentTerms || '—', pw - 64);
  doc.text(payLines, 50, y);
  y += Math.max(6, payLines.length * 4.2) + 2;

  if (notesLines.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text('Observações:', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...SLATE_TEXT);
    doc.text(notesLines, 14, y + 4.5);
    y += notesLines.length * 4 + 10;
  } else {
    y += 6;
  }

  // Signature Boxes
  const acceptance = comm.acceptance;
  const sigY = Math.max(y + 8, ph - 54);
  const boxW = (pw - 44) / 2;

  if (acceptanceImg) {
    try {
      doc.addImage(acceptanceImg.dataUrl, acceptanceImg.format, 16 + (boxW - 42) / 2, sigY - 2, 42, 13, undefined, 'FAST');
    } catch {
      // Ignore broken signature image gracefully
    }
  } else if (acceptance) {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(16 + (boxW - 48) / 2, sigY + 1.5, 48, 8.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...GREEN);
    doc.text('ACEITE DIGITAL REGISTRADO', 16 + boxW / 2, sigY + 6.9, { align: 'center' });
  }

  doc.setDrawColor(148, 163, 184);
  doc.line(16, sigY + 12, 16 + boxW, sigY + 12);
  doc.line(28 + boxW, sigY + 12, 28 + boxW * 2, sigY + 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text('Assinatura do Cliente', 16 + boxW / 2, sigY + 17, { align: 'center' });
  doc.text('Assinatura da Empresa', 28 + boxW * 1.5, sigY + 17, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED);
  const clientSigLabel = acceptance
    ? `${acceptance.signerName}${acceptance.signerDocument ? ` · ${acceptance.signerDocument}` : ''}`
    : project.clientName || 'Aceite da proposta comercial';
  doc.text(clientSigLabel, 16 + boxW / 2, sigY + 21.5, { align: 'center' });
  if (acceptance?.acceptedAtIso) {
    const dt = new Date(acceptance.acceptedAtIso);
    if (!Number.isNaN(dt.getTime())) {
      const ts = dt.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      doc.setFontSize(6.5);
      doc.setTextColor(...GREEN);
      doc.text(`Aprovado em ${ts}`, 16 + boxW / 2, sigY + 25.5, { align: 'center' });
    }
  }
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED);
  doc.text(
    company.technicalLead || project.technicalLead || company.legalName || 'NDS CFTV Digital',
    28 + boxW * 1.5,
    sigY + 21.5,
    { align: 'center' }
  );

  drawFooterLine(doc, company);
}

export interface FloorPlanPdfEntry {
  name: string;
  sheet: Pick<ProjectRecord['floorPlan'], 'nodes' | 'cables' | 'scaleMetersPerPx'>;
  svgEl: SVGSVGElement | null;
}

function appendFloorPlanPage(
  doc: jsPDF,
  img: { dataUrl: string; width: number; height: number },
  project: ProjectRecord,
  company: CompanyProfile,
  format: 'a4' | 'a3',
  startNewPage: boolean,
  sheetMeta?: {
    name?: string;
    index?: number;
    total?: number;
    sheet?: Pick<ProjectRecord['floorPlan'], 'nodes' | 'cables' | 'scaleMetersPerPx'>;
  }
) {
  const orientation: 'landscape' | 'portrait' = img.width >= img.height ? 'landscape' : 'portrait';
  if (startNewPage) {
    doc.addPage(format, orientation);
  }
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const margin = 10;
  const titleBarH = 22;

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.rect(margin, margin, pw - margin * 2, ph - margin * 2 - 4);

  const availW = pw - margin * 2 - 4;
  const availH = ph - margin * 2 - titleBarH - 8;
  const ratio = Math.min(availW / img.width, availH / img.height);
  const drawW = img.width * ratio;
  const drawH = img.height * ratio;
  const dx = margin + 2 + (availW - drawW) / 2;
  const dy = margin + 2 + (availH - drawH) / 2;

  doc.addImage(img.dataUrl, 'PNG', dx, dy, drawW, drawH, undefined, 'FAST');

  // Engineering title block (carimbo)
  const ty = ph - margin - titleBarH - 4;
  doc.setFillColor(...NAVY);
  doc.rect(margin, ty, pw - margin * 2, titleBarH, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  const pageLabel =
    sheetMeta && sheetMeta.total && sheetMeta.total > 1
      ? `PLANTA ${(sheetMeta.index ?? 0) + 1}/${sheetMeta.total}${sheetMeta.name ? ` — ${sheetMeta.name.toUpperCase()}` : ''}`
      : `PLANTA BAIXA${sheetMeta?.name ? ` — ${sheetMeta.name.toUpperCase()}` : ' & LOCAÇÃO DE PONTOS'}`;
  doc.text(`${company.tradeName?.trim() || 'NDS SMART PLAN'}  |  ${pageLabel}`, margin + 6, ty + 8.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    doc.splitTextToSize(
      `Projeto: ${project.projectTitle}  ·  Cliente: ${project.companyName || project.clientName || '—'}  ·  ${orientation === 'landscape' ? 'Paisagem' : 'Retrato'} ${format.toUpperCase()}`,
      pw - margin * 2 - 12
    )[0],
    margin + 6,
    ty + 15.5
  );

  const fpRef = sheetMeta?.sheet || project.floorPlan;
  const camCount = fpRef.nodes.filter((n) => n.type === 'camera').length;
  const swCount = fpRef.nodes.filter((n) => n.type === 'switch').length;
  const cableTotal = fpRef.cables.reduce((a, c) => a + c.estimatedLengthM, 0);
  if (orientation === 'landscape') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(56, 189, 248);
    doc.text(
      `Câmeras: ${formatIntBR(camCount)}  ·  Switches: ${formatIntBR(swCount)}  ·  Cabeamento: ${formatNumberBR(cableTotal, 1)} m  ·  ${formatDateBR(project.projectDate)}`,
      pw - margin - 6,
      ty + 8.5,
      { align: 'right' }
    );
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Escala: ${fpRef.scaleMetersPerPx ? `${formatNumberBR(1 / fpRef.scaleMetersPerPx, 1)} px = 1 m` : 'Não calibrada'}`,
      pw - margin - 6,
      ty + 15.5,
      { align: 'right' }
    );
  }
}

function appendTechnicalPages(
  doc: jsPDF,
  project: ProjectRecord,
  calc: ProjectCalculations,
  company: CompanyProfile,
  topologyImg: { dataUrl: string; width: number; height: number } | null,
  startNewPage: boolean
) {
  if (startNewPage) doc.addPage('a4', 'portrait');
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();

  drawTopBar(doc, 'Relatório Técnico', project, company);
  let y = 24;

  y = sectionTitle(doc, y, '01', 'Objetivo e Escopo Técnico');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(...SLATE_TEXT);
  const objLines = doc.splitTextToSize(
    project.objective || 'Dimensionamento técnico completo do sistema CFTV IP.',
    pw - 28
  );
  doc.text(objLines, 14, y);
  y += objLines.length * 4.6 + 7;

  y = sectionTitle(doc, y, '02', 'Dimensionamento de Câmeras IP');
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 4, pw - 28, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...NAVY);
  doc.text('Grupo / Modelo', 16, y + 0.8);
  doc.text('Tipo', 72, y + 0.8);
  doc.text('Qtd', 94, y + 0.8);
  doc.text('Res. / FPS', 106, y + 0.8);
  doc.text('Codec', 129, y + 0.8);
  doc.text('Bitrate', 145, y + 0.8);
  doc.text('Potência', 164, y + 0.8);
  doc.text('Alim.', 181, y + 0.8);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  calc.cameras.groupMetrics.forEach((m) => {
    const g = m.group;
    doc.setTextColor(...SLATE_TEXT);
    doc.text(doc.splitTextToSize(`${g.name}${g.model ? ` (${g.model})` : ''}`, 53)[0], 16, y);
    doc.text(g.cameraType, 72, y);
    doc.text(String(g.quantity), 94, y);
    doc.text(`${g.resolution === 'Personalizada' ? g.customResolution || 'Pers.' : g.resolution} / ${g.fps}`, 106, y);
    doc.text(g.codec, 129, y);
    doc.text(`${formatNumberBR(sanitizeBitrateMbps(g.bitrateMbps), 1)} Mbps`, 145, y);
    doc.text(`${formatNumberBR(g.powerWatts, 1)} W`, 164, y);
    doc.text(g.powerMethod, 181, y);
    doc.setDrawColor(...BORDER);
    doc.line(14, y + 2, pw - 14, y + 2);
    y += 6;
  });
  y += 5;

  y = sectionTitle(doc, y, '03', 'Cabeamento Estruturado (Ref. 90 m / 100 m)');
  y = drawKeyValueRow(doc, y, [
    ['Categoria / Blindagem', `${project.cabling.category} · ${project.cabling.shielding}`],
    ['Ambiente', project.cabling.environment],
    ['Total de Pontos', `${formatIntBR(calc.cabling.totalPoints)} pts`],
    ['Modo / Fonte', project.cabling.cablingMode === 'manual' ? 'Manual (definido)' : `Auto (${formatNumberBR(calc.cabling.maxDistanceM, 1)} m máx)`],
  ]);
  y = drawKeyValueRow(doc, y, [
    ['Metragem Permanente', `${formatNumberBR(calc.cabling.totalPermanentCableM, 1)} m`],
    ['Total c/ Sobras e Term.', `${formatIntBR(calc.cabling.totalWithSlackRoundedM)} m`],
    ['Caixas 305 m', `${formatIntBR(calc.cabling.boxes305m)} cx`],
    ['Patch Panels / Cords', `${formatIntBR(calc.cabling.patchPanels24p)} pp / ${formatIntBR(calc.cabling.patchCords)} pc`],
  ]);
  y += 3.5;

  y = sectionTitle(doc, y, '04', 'Dimensionamento PoE (IEEE 802.3af / at / bt)');
  y = drawKeyValueRow(doc, y, [
    ['Carga Nominal PD', `${formatNumberBR(calc.poe.totalPdNominalW, 1)} W`],
    ['Perda no Cabeamento', `${formatNumberBR(calc.poe.totalCableLossW, 1)} W (${formatNumberBR(project.network.cableLossPercent, 0)}%)`],
    ['Orç. Req. (c/ margens)', `${formatNumberBR(calc.poe.requiredBudgetWithMarginsW, 1)} W`],
    ['Orçamento Instalado', `${formatNumberBR(calc.poe.installedPoEBudgetW, 1)} W`],
  ]);
  y = drawKeyValueRow(doc, y, [
    ['Padrão Máx. Exigido', calc.cameras.highestPoEStandard],
    ['Maior Carga / Porta', `${formatNumberBR(calc.cameras.highestSingleCameraPdW, 1)} W`],
    ['Uso do Orçamento PoE', `${formatNumberBR(calc.poe.poeUtilizationPct, 1)}%`],
    ['Switches (Inst. / Ref.)', `${formatIntBR(calc.switches.totalSwitchUnits)} inst. / ${formatIntBR(calc.poe.recommendedSwitchCount24x370W)} ref.`],
  ]);
  y += 3.5;

  const nvrCount = Math.max(1, Math.round(project.storage.nvrCount || 1));
  if (y > ph - 65) {
    drawFooterLine(doc, company);
    doc.addPage('a4', 'portrait');
    drawTopBar(doc, 'Switches, Rede e Armazenamento', project, company);
    y = 24;
  }
  y = sectionTitle(doc, y, '05', 'Switches, Rede e Armazenamento NVR');
  y = drawKeyValueRow(doc, y, [
    ['Tráfego Vídeo Bruto', `${formatNumberBR(calc.network.rawVideoTrafficMbps, 1)} Mbps`],
    ['Tráfego c/ Margens', `${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 1)} Mbps`],
    ['Uso Uplink Principal', `${formatNumberBR(calc.network.uplinkUtilizationPct, 1)}% (${formatIntBR(calc.network.uplinkCapacityMbps)} Mbps)`],
    ['Backbone Fibra', calc.network.fiberBackboneRecommended ? 'Recomendado' : 'Opcional'],
  ]);
  y = drawKeyValueRow(doc, y, [
    ['Consumo Diário', `${formatNumberBR(calc.storage.dailyStorageTB, 3)} TB/dia`],
    ['Consumo Mensal', `${formatNumberBR(calc.storage.monthlyStorageTB, 2)} TB/mês`],
    ['Líquido Retenção', `${formatNumberBR(calc.storage.requiredNetStorageTB, 2)} TB`],
    [
      'RAID / Discos',
      `${project.storage.raidLevel} · ${formatDiskAllocation(calc.storage.recommendedDiskCount, project.storage.diskCapacityTB, nvrCount)}`,
    ],
  ]);
  y = drawKeyValueRow(doc, y, [
    ['Capacidade Útil RAID', `${formatNumberBR(calc.storage.usableCapacityTB, 2)} TB`],
    ['Retenção (Alvo / Est.)', `${formatIntBR(project.storage.retentionDays)}d / ~${formatNumberBR(calc.storage.retentionEstimateWithRecommendedDisksDays, 0)}d`],
    ['Canais NVR', `${formatIntBR(calc.cameras.totalCameras)}/${formatIntBR(calc.storage.nvrTotalChannels)}`],
    ['Throughput NVR', `${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)}/${formatIntBR(calc.storage.nvrTotalIncomingMbps)} Mbps`],
  ]);

  drawFooterLine(doc, company);

  // Topology & Diagnostics page
  doc.addPage('a4', 'portrait');
  drawTopBar(doc, 'Topologia e Diagnóstico', project, company);
  y = 24;

  if (topologyImg) {
    y = sectionTitle(doc, y, '06', 'Diagrama de Topologia da Infraestrutura');
    const boxW = pw - 28;
    const boxH = Math.min(92, (topologyImg.height / topologyImg.width) * boxW);
    doc.setDrawColor(...BORDER);
    doc.rect(14, y, boxW, boxH);
    doc.addImage(topologyImg.dataUrl, 'PNG', 14, y, boxW, boxH, undefined, 'FAST');
    y += boxH + 10;
  }

  y = sectionTitle(doc, y, '07', 'Diagnóstico Inteligente e Recomendações');
  calc.diagnostics.slice(0, 8).forEach((d) => {
    if (y > 250) {
      drawFooterLine(doc, company);
      doc.addPage('a4', 'portrait');
      drawTopBar(doc, 'Diagnóstico (cont.)', project, company);
      y = 24;
    }
    const color =
      d.severity === 'critical' ? RED : d.severity === 'warning' ? AMBER : d.severity === 'ok' ? GREEN : TECH;
    const tag =
      d.severity === 'critical' ? 'CRÍTICO' : d.severity === 'warning' ? 'ATENÇÃO' : d.severity === 'ok' ? 'OK' : 'INFO';
    const tagLabel = `[${tag}] ${d.category}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...color);
    doc.text(tagLabel, 14, y);
    const tagW = doc.getTextWidth(tagLabel);
    const titleX = 14 + tagW + 3;
    const availTitleW = pw - 14 - titleX;
    doc.setTextColor(...NAVY);
    if (availTitleW >= 60) {
      const titleLines = doc.splitTextToSize(d.title, availTitleW);
      doc.text(titleLines, titleX, y);
      y += Math.max(1, titleLines.length) * 4.2 + 0.6;
    } else {
      y += 4.2;
      const titleLines = doc.splitTextToSize(d.title, pw - 28);
      doc.text(titleLines, 14, y);
      y += Math.max(1, titleLines.length) * 4.2 + 0.6;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_TEXT);
    const rec = doc.splitTextToSize(`Recomendação: ${d.recommendation}  Correção: ${d.fixSuggestion}`, pw - 28);
    doc.text(rec, 14, y);
    y += rec.length * 3.8 + 4;
  });

  drawFooterLine(doc, company);

  // BOM & Conclusion page
  doc.addPage('a4', 'portrait');
  drawTopBar(doc, 'Lista de Materiais e Conclusão', project, company);
  y = 24;

  y = sectionTitle(doc, y, '08', 'Lista de Materiais Estimada');
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 4, pw - 28, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...NAVY);
  doc.text('Item / Especificação', 16, y + 0.8);
  doc.text('Categoria', 132, y + 0.8);
  doc.text('Qtd', 168, y + 0.8);
  doc.text('Un.', 182, y + 0.8);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  calc.materials.forEach((m) => {
    if (y > 235) {
      drawFooterLine(doc, company);
      doc.addPage('a4', 'portrait');
      drawTopBar(doc, 'Lista de Materiais (cont.)', project, company);
      y = 24;
    }
    doc.setTextColor(...SLATE_TEXT);
    doc.text(doc.splitTextToSize(m.description, 112)[0], 16, y);
    doc.text(m.category, 132, y);
    doc.text(String(m.quantity), 168, y);
    doc.text(m.unit, 182, y);
    doc.setDrawColor(...BORDER);
    doc.line(14, y + 2, pw - 14, y + 2);
    y += 5.8;
  });

  y += 8;
  if (y > 225) {
    drawFooterLine(doc, company);
    doc.addPage('a4', 'portrait');
    drawTopBar(doc, 'Conclusão Técnica', project, company);
    y = 24;
  }
  y = sectionTitle(doc, y, '09', 'Conclusão Técnica');
  const criticalCount = calc.diagnostics.filter((d) => d.severity === 'critical').length;
  const warningCount = calc.diagnostics.filter((d) => d.severity === 'warning').length;
  const conclusionText =
    criticalCount > 0
      ? `Foram identificados ${criticalCount} ponto(s) crítico(s) e ${warningCount} ponto(s) de atenção que devem ser corrigidos antes da implantação. Recomenda-se revisar os switches, enlaces excedentes e/ou capacidade de NVR conforme as diretrizes da seção 07.`
      : warningCount > 0
      ? `O dimensionamento encontra-se funcional com ${warningCount} recomendação(ões) de atenção preventiva. Recomenda-se validar as condições físicas em campo, aterramento e datasheets dos fabricantes antes da aquisição.`
      : `A arquitetura proposta encontra-se tecnicamente equilibrada para atender ${formatIntBR(calc.cameras.totalCameras)} câmeras IP, tráfego estimado de ${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 1)} Mbps, carga PoE com margens de ${formatNumberBR(calc.poe.requiredBudgetWithMarginsW, 1)} W e retenção alvo de ${formatIntBR(project.storage.retentionDays)} dias (estimativa ~${formatNumberBR(calc.storage.retentionEstimateWithRecommendedDisksDays, 0)} dias) em ${project.storage.raidLevel}.`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(doc.splitTextToSize(conclusionText, pw - 28), 14, y);
  y += 22;

  doc.setDrawColor(...BORDER);
  doc.line(14, y + 12, 92, y + 12);
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(`Responsável Técnico: ${company.technicalLead || project.technicalLead || '_____________________'}`, 14, y + 17);
  doc.text(`Data: ${formatDateBR(project.projectDate)}`, pw - 14, y + 17, { align: 'right' });

  drawFooterLine(doc, company);
}

export async function exportTechnicalReportPdf(
  project: ProjectRecord,
  calc: ProjectCalculations,
  topologySvgEl?: SVGSVGElement | null,
  companyInput?: CompanyProfile,
  floorPlanEntries?: FloorPlanPdfEntry[] | SVGSVGElement | null,
  hasFloorPlan = false
): Promise<{ exportedFloorPlan: boolean; floorPlanCount: number }> {
  const company = companyInput || DEFAULT_COMPANY_PROFILE;
  const entries: FloorPlanPdfEntry[] = Array.isArray(floorPlanEntries)
    ? floorPlanEntries.filter((e) => Boolean(e.svgEl))
    : hasFloorPlan && floorPlanEntries
    ? [{ name: 'Planta Baixa', sheet: project.floorPlan, svgEl: floorPlanEntries }]
    : [];

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const [logoImg, topologyImg, ...rawPlanImgs] = await Promise.all([
    resolveImageForPdf(company.logoUrl),
    svgElementToPngDataUrl(topologySvgEl || null, 1500),
    ...entries.map((e) => svgElementToPngDataUrl(e.svgEl, 2200)),
  ]);
  const planPairs = entries
    .map((e, idx) => ({ entry: e, img: rawPlanImgs[idx] }))
    .filter((p): p is { entry: FloorPlanPdfEntry; img: { dataUrl: string; width: number; height: number } } => Boolean(p.img));

  const includedLabels =
    planPairs.length > 0
      ? [planPairs.length > 1 ? `Plantas (${planPairs.length})` : 'Planta Baixa', 'Dimensionamento', 'Topologia', 'Diagnóstico', 'Lista de Materiais']
      : ['Dimensionamento', 'Topologia', 'Diagnóstico', 'Lista de Materiais'];

  renderStandardCoverPage(
    doc,
    project,
    company,
    calc,
    planPairs.length > 0
      ? 'Planta Baixa & Dimensionamento Técnico de CFTV IP'
      : 'Dimensionamento Técnico de CFTV IP e Rede Estruturada',
    includedLabels,
    logoImg,
    true
  );

  planPairs.forEach((p, idx) => {
    appendFloorPlanPage(doc, p.img, project, company, 'a4', true, {
      name: p.entry.name,
      index: idx,
      total: planPairs.length,
      sheet: p.entry.sheet,
    });
  });

  appendTechnicalPages(doc, project, calc, company, topologyImg, true);
  stampUnifiedPageNumbers(doc, 2);

  doc.save(`Relatório Técnico - ${safeFileSlug(project.projectTitle)}.pdf`);
  return { exportedFloorPlan: planPairs.length > 0, floorPlanCount: planPairs.length };
}

export async function exportCommercialProposalPdf(
  project: ProjectRecord,
  calc: ProjectCalculations,
  companyInput?: CompanyProfile
): Promise<void> {
  const company = companyInput || DEFAULT_COMPANY_PROFILE;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const [logoImg, acceptanceImg, ...itemImgs] = await Promise.all([
    resolveImageForPdf(company.logoUrl),
    resolveImageForPdf(project.commercial.acceptance?.signatureDataUrl),
    ...project.commercial.items.map((it) => resolveImageForPdf(it.photoUrl)),
  ]);

  appendCommercialPages(doc, project, calc, company, logoImg, itemImgs, acceptanceImg, false);
  stampUnifiedPageNumbers(doc, 1);

  doc.save(`Proposta Comercial - ${safeFileSlug(project.projectTitle)}.pdf`);
}

export async function exportFloorPlanPdf(
  floorPlanInput: FloorPlanPdfEntry[] | SVGSVGElement | null,
  project: ProjectRecord,
  format: 'a4' | 'a3' = 'a4',
  companyInput?: CompanyProfile
): Promise<boolean> {
  const company = companyInput || DEFAULT_COMPANY_PROFILE;
  const entries: FloorPlanPdfEntry[] = Array.isArray(floorPlanInput)
    ? floorPlanInput.filter((e) => Boolean(e.svgEl))
    : floorPlanInput
    ? [{ name: 'Planta Baixa', sheet: project.floorPlan, svgEl: floorPlanInput }]
    : [];
  if (entries.length === 0) return false;

  const imgs = await Promise.all(
    entries.map((e) => svgElementToPngDataUrl(e.svgEl, format === 'a3' ? 2600 : 2200))
  );
  const valid = entries
    .map((e, idx) => ({ entry: e, img: imgs[idx] }))
    .filter((p): p is { entry: FloorPlanPdfEntry; img: { dataUrl: string; width: number; height: number } } => Boolean(p.img));
  if (valid.length === 0) return false;

  const firstOrientation: 'landscape' | 'portrait' = valid[0].img.width >= valid[0].img.height ? 'landscape' : 'portrait';
  const doc = new jsPDF({ orientation: firstOrientation, unit: 'mm', format });
  valid.forEach((p, idx) => {
    appendFloorPlanPage(doc, p.img, project, company, format, idx > 0, {
      name: p.entry.name,
      index: idx,
      total: valid.length,
      sheet: p.entry.sheet,
    });
  });

  doc.save(`Planta Baixa - ${safeFileSlug(project.projectTitle)}.pdf`);
  return true;
}

export async function exportUnifiedPdf({
  project,
  calc,
  company,
  sections,
  floorPlanEntries,
  floorPlanSvgEl,
  topologySvgEl,
  hasFloorPlan,
}: {
  project: ProjectRecord;
  calc: ProjectCalculations;
  company: CompanyProfile;
  sections: {
    commercial: boolean;
    floorPlan: boolean;
    technical: boolean;
  };
  floorPlanEntries?: FloorPlanPdfEntry[];
  floorPlanSvgEl?: SVGSVGElement | null;
  topologySvgEl?: SVGSVGElement | null;
  hasFloorPlan: boolean;
}): Promise<{ exportedFloorPlan: boolean; floorPlanCount: number }> {
  const entries: FloorPlanPdfEntry[] =
    floorPlanEntries && floorPlanEntries.length > 0
      ? floorPlanEntries.filter((e) => Boolean(e.svgEl))
      : hasFloorPlan && floorPlanSvgEl
      ? [{ name: 'Planta Baixa', sheet: project.floorPlan, svgEl: floorPlanSvgEl }]
      : [];
  const includeFloorPlan = (sections.floorPlan || sections.technical) && entries.length > 0;
  const includedLabels: string[] = [];
  if (sections.commercial) includedLabels.push('Proposta Comercial');
  if (includeFloorPlan) includedLabels.push(entries.length > 1 ? `Plantas Baixas (${entries.length})` : 'Planta Baixa & Locação');
  if (sections.technical) includedLabels.push('Relatório Técnico');

  if (includedLabels.length === 0) {
    return { exportedFloorPlan: false, floorPlanCount: 0 };
  }

  const [logoImg, topologyImg, acceptanceImg, rawPlanImgs, itemImgs] = await Promise.all([
    resolveImageForPdf(company.logoUrl),
    sections.technical ? svgElementToPngDataUrl(topologySvgEl || null, 1500) : Promise.resolve(null),
    sections.commercial
      ? resolveImageForPdf(project.commercial.acceptance?.signatureDataUrl)
      : Promise.resolve(null),
    includeFloorPlan
      ? Promise.all(entries.map((e) => svgElementToPngDataUrl(e.svgEl, 2200)))
      : Promise.resolve([]),
    sections.commercial
      ? Promise.all(project.commercial.items.map((it) => resolveImageForPdf(it.photoUrl)))
      : Promise.resolve([]),
  ]);

  const planPairs = includeFloorPlan
    ? entries
        .map((e, idx) => ({ entry: e, img: rawPlanImgs[idx] }))
        .filter((p): p is { entry: FloorPlanPdfEntry; img: { dataUrl: string; width: number; height: number } } => Boolean(p.img))
    : [];

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const coverSubtitle = sections.technical
    ? 'Proposta Comercial, Planta Baixa & Memorial Técnico'
    : 'Proposta Comercial & Locação de Pontos CFTV';

  renderStandardCoverPage(
    doc,
    project,
    company,
    calc,
    coverSubtitle,
    includedLabels,
    logoImg,
    sections.technical
  );

  if (sections.commercial) {
    appendCommercialPages(doc, project, calc, company, logoImg, itemImgs, acceptanceImg, true);
  }

  planPairs.forEach((p, idx) => {
    appendFloorPlanPage(doc, p.img, project, company, 'a4', true, {
      name: p.entry.name,
      index: idx,
      total: planPairs.length,
      sheet: p.entry.sheet,
    });
  });

  if (sections.technical) {
    appendTechnicalPages(doc, project, calc, company, topologyImg, true);
  }

  stampUnifiedPageNumbers(doc, 2);

  const refSlug = (project.commercial.proposalRef || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const prefix = refSlug ? `NDS-${refSlug}` : 'NDS-Projeto';
  doc.save(`${prefix} - ${safeFileSlug(project.projectTitle)}.pdf`);

  return { exportedFloorPlan: planPairs.length > 0, floorPlanCount: planPairs.length };
}
