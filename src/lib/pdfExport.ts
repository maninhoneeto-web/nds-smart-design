import { jsPDF } from 'jspdf';
import { computeSaleUnitPrice, type ProjectCalculations } from '../engine/calculations';
import type { CompanyProfile, PlanTier, ProjectRecord } from '../types/project';
import { DEFAULT_COMPANY_PROFILE } from './companyStore';
import {
  formatBRL,
  formatDateBR,
  formatDiskAllocation,
  formatIntBR,
  formatNumberBR,
} from './formatters';
import { resolveImageForPdf } from './imageUtils';

export { formatBRL };

const NAVY: [number, number, number] = [11, 27, 52];
const NAVY_MID: [number, number, number] = [19, 41, 75];
const TECH: [number, number, number] = [2, 132, 199];
const SLATE_TEXT: [number, number, number] = [30, 41, 59];
const MUTED: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [226, 232, 240];
const GREEN: [number, number, number] = [22, 163, 74];
const AMBER: [number, number, number] = [217, 119, 6];
const RED: [number, number, number] = [220, 38, 38];

export async function svgElementToPngDataUrl(
  svgEl: SVGSVGElement | null,
  targetWidth = 1600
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
    cloned.setAttribute('width', String(outW));
    cloned.setAttribute('height', String(outH));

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

function addPageHeader(doc: jsPDF, title: string, project: ProjectRecord, pageNum: number) {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pw, 16, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('NDS SMART DESIGN  |  NDS CFTV Digital', 14, 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`${title}  ·  ${project.projectTitle}`, pw - 14, 10.5, { align: 'right' });

  doc.setDrawColor(...BORDER);
  doc.line(14, 282, pw - 14, 282);
  doc.setTextColor(...MUTED);
  doc.setFontSize(7.5);
  doc.text('Inteligência que dimensiona. Engenharia que protege.  ·  Valores estimados sujeitos a conferência em campo.', 14, 288);
  doc.text(`Página ${pageNum}`, pw - 14, 288, { align: 'right' });
}

function sectionTitle(doc: jsPDF, y: number, num: string, text: string): number {
  const pw = doc.internal.pageSize.getWidth();
  doc.setTextColor(...TECH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(num, 14, y);
  doc.setTextColor(...NAVY);
  doc.setFontSize(13);
  doc.text(text, 23, y);
  doc.setDrawColor(...BORDER);
  doc.line(14, y + 3, pw - 14, y + 3);
  return y + 10;
}

function drawKeyValueRow(doc: jsPDF, y: number, pairs: [string, string][]): number {
  const colW = (doc.internal.pageSize.getWidth() - 28) / pairs.length;
  pairs.forEach(([k, v], i) => {
    const x = 14 + i * colW;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(k, x, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(v || '—', x, y + 4.5);
  });
  return y + 11;
}

export async function exportTechnicalReportPdf(
  project: ProjectRecord,
  calc: ProjectCalculations,
  topologySvgEl?: SVGSVGElement | null
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  let pageNum = 1;

  // COVER PAGE
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pw, ph, 'F');
  doc.setFillColor(...TECH);
  doc.rect(0, 0, 8, ph, 'F');

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('NDS CFTV DIGITAL', 24, 38);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(30);
  doc.text('NDS SMART DESIGN', 24, 56);

  doc.setTextColor(56, 189, 248);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text('Inteligência que dimensiona. Engenharia que protege.', 24, 66);

  doc.setDrawColor(...NAVY_MID);
  doc.line(24, 82, pw - 24, 82);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('RELATÓRIO TÉCNICO DE ENGENHARIA', 24, 102);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(203, 213, 225);
  doc.text('Dimensionamento de CFTV IP e Redes Estruturadas', 24, 111);

  // Project box on cover
  doc.setFillColor(...NAVY_MID);
  doc.roundedRect(24, 134, pw - 48, 86, 3, 3, 'F');
  const coverRows: [string, string][] = [
    ['Projeto', project.projectTitle],
    ['Cliente / Empresa', `${project.clientName || '—'}  ·  ${project.companyName || '—'}`],
    ['Endereço da Instalação', project.address || '—'],
    ['Tipo de Instalação', project.installationType],
    ['Responsável Técnico', project.technicalLead || '—'],
    ['Data do Projeto', formatDateBR(project.projectDate || new Date().toISOString().slice(0, 10))],
  ];
  let cy = 148;
  coverRows.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(k, 32, cy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text(doc.splitTextToSize(v, pw - 80)[0] || '—', 32, cy + 5);
    cy += 12.5;
  });

  // Summary strip
  const kpis: [string, string][] = [
    ['Câmeras', `${formatIntBR(calc.cameras.totalCameras)} un`],
    ['Orç. PoE Req.', `${formatNumberBR(calc.poe.requiredBudgetWithMarginsW, 0)} W`],
    ['Tráfego Total', `${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)} Mbps`],
    ['Retenção', `${formatNumberBR(calc.storage.requiredNetStorageTB, 1)} TB`],
  ];
  kpis.forEach(([label, val], idx) => {
    const bx = 24 + idx * 41.5;
    doc.setFillColor(14, 32, 60);
    doc.roundedRect(bx, 236, 38, 22, 2, 2, 'F');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.text(label, bx + 4, 244);
    doc.setFontSize(11.5);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text(val, bx + 4, 252);
  });

  // PAGE 2: OBJECTIVE, CAMERAS, CABLING, POE
  doc.addPage();
  pageNum++;
  addPageHeader(doc, 'Relatório Técnico', project, pageNum);
  let y = 26;

  y = sectionTitle(doc, y, '01', 'Objetivo e Escopo Técnico');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE_TEXT);
  const objLines = doc.splitTextToSize(project.objective || 'Dimensionamento técnico completo do sistema CFTV IP.', pw - 28);
  doc.text(objLines, 14, y);
  y += objLines.length * 4.8 + 8;

  y = sectionTitle(doc, y, '02', 'Dimensionamento de Câmeras IP');
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 4, pw - 28, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text('Grupo / Modelo', 16, y + 0.8);
  doc.text('Tipo', 72, y + 0.8);
  doc.text('Qtd', 94, y + 0.8);
  doc.text('Res. / FPS', 106, y + 0.8);
  doc.text('Codec', 129, y + 0.8);
  doc.text('Bitrate', 146, y + 0.8);
  doc.text('Potência', 164, y + 0.8);
  doc.text('Alim.', 182, y + 0.8);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  calc.cameras.groupMetrics.forEach((m) => {
    const g = m.group;
    doc.setTextColor(...SLATE_TEXT);
    doc.text(doc.splitTextToSize(`${g.name}${g.model ? ` (${g.model})` : ''}`, 53)[0], 16, y);
    doc.text(g.cameraType, 72, y);
    doc.text(String(g.quantity), 94, y);
    doc.text(`${g.resolution === 'Personalizada' ? g.customResolution || 'Pers.' : g.resolution} / ${g.fps}`, 106, y);
    doc.text(g.codec, 129, y);
    doc.text(`${formatNumberBR(g.bitrateMbps, 1)} Mbps`, 146, y);
    doc.text(`${formatNumberBR(g.powerWatts, 1)} W`, 164, y);
    doc.text(g.powerMethod, 182, y);
    doc.setDrawColor(...BORDER);
    doc.line(14, y + 2, pw - 14, y + 2);
    y += 6.2;
  });
  y += 5;

  y = sectionTitle(doc, y, '03', 'Cabeamento Estruturado (Ref. 90 m / 100 m)');
  y = drawKeyValueRow(doc, y, [
    ['Categoria / Blindagem', `${project.cabling.category} · ${project.cabling.shielding}`],
    ['Ambiente', project.cabling.environment],
    ['Total de Pontos', `${formatIntBR(calc.cabling.totalPoints)} pts`],
    ['Distância Máxima', `${formatNumberBR(calc.cabling.maxDistanceM, 1)} m`],
  ]);
  y = drawKeyValueRow(doc, y, [
    ['Metragem Permanente', `${formatNumberBR(calc.cabling.totalPermanentCableM, 1)} m`],
    ['Total c/ Sobras e Term.', `${formatIntBR(calc.cabling.totalWithSlackRoundedM)} m`],
    ['Caixas 305 m', `${formatIntBR(calc.cabling.boxes305m)} cx`],
    ['Patch Panels / Cords', `${formatIntBR(calc.cabling.patchPanels24p)} pp / ${formatIntBR(calc.cabling.patchCords)} pc`],
  ]);
  y += 4;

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
    [
      'Switches (Inst. / Ref.)',
      `${formatIntBR(calc.switches.totalSwitchUnits)} inst. / ${formatIntBR(calc.poe.recommendedSwitchCount24x370W)} ref.`,
    ],
  ]);
  y += 4;

  const nvrCount = Math.max(1, Math.round(project.storage.nvrCount || 1));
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
    ['RAID / Discos', `${project.storage.raidLevel} · ${formatDiskAllocation(calc.storage.recommendedDiskCount, project.storage.diskCapacityTB, nvrCount)}`],
  ]);
  y = drawKeyValueRow(doc, y, [
    ['Capacidade Útil RAID', `${formatNumberBR(calc.storage.usableCapacityTB, 2)} TB`],
    ['Retenção (Alvo / Est.)', `${formatIntBR(project.storage.retentionDays)}d / ~${formatNumberBR(calc.storage.retentionEstimateWithRecommendedDisksDays, 0)}d`],
    ['Canais NVR', `${formatIntBR(calc.cameras.totalCameras)}/${formatIntBR(calc.storage.nvrTotalChannels)}`],
    ['Throughput NVR', `${formatNumberBR(calc.network.totalEstimatedTrafficMbps, 0)}/${formatIntBR(calc.storage.nvrTotalIncomingMbps)} Mbps`],
  ]);

  // PAGE 3: TOPOLOGY & DIAGNOSTICS
  doc.addPage();
  pageNum++;
  addPageHeader(doc, 'Topologia e Diagnóstico', project, pageNum);
  y = 26;

  if (topologySvgEl) {
    y = sectionTitle(doc, y, '06', 'Diagrama de Topologia da Infraestrutura');
    const img = await svgElementToPngDataUrl(topologySvgEl, 1500);
    if (img) {
      const boxW = pw - 28;
      const boxH = Math.min(92, (img.height / img.width) * boxW);
      doc.setDrawColor(...BORDER);
      doc.rect(14, y, boxW, boxH);
      doc.addImage(img.dataUrl, 'PNG', 14, y, boxW, boxH);
      y += boxH + 10;
    }
  }

  y = sectionTitle(doc, y, '07', 'Diagnóstico Inteligente e Recomendações');
  calc.diagnostics.slice(0, 7).forEach((d) => {
    if (y > 250) {
      doc.addPage();
      pageNum++;
      addPageHeader(doc, 'Diagnóstico (cont.)', project, pageNum);
      y = 26;
    }
    const color =
      d.severity === 'critical' ? RED : d.severity === 'warning' ? AMBER : d.severity === 'ok' ? GREEN : TECH;
    const tag =
      d.severity === 'critical' ? 'CRÍTICO' : d.severity === 'warning' ? 'ATENÇÃO' : d.severity === 'ok' ? 'OK' : 'INFO';
    const tagLabel = `[${tag}] ${d.category}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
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
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE_TEXT);
    const rec = doc.splitTextToSize(`Recomendação: ${d.recommendation}  Correção: ${d.fixSuggestion}`, pw - 28);
    doc.text(rec, 14, y);
    y += rec.length * 3.8 + 4;
  });

  // PAGE 4: BOM & CONCLUSION
  doc.addPage();
  pageNum++;
  addPageHeader(doc, 'Lista de Materiais e Conclusão', project, pageNum);
  y = 26;

  y = sectionTitle(doc, y, '08', 'Lista de Materiais Estimada');
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 4, pw - 28, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text('Item / Especificação', 16, y + 0.8);
  doc.text('Categoria', 132, y + 0.8);
  doc.text('Qtd', 168, y + 0.8);
  doc.text('Un.', 182, y + 0.8);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  calc.materials.forEach((m) => {
    if (y > 235) {
      doc.addPage();
      pageNum++;
      addPageHeader(doc, 'Lista de Materiais (cont.)', project, pageNum);
      y = 26;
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
    doc.addPage();
    pageNum++;
    addPageHeader(doc, 'Conclusão Técnica', project, pageNum);
    y = 26;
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
  doc.text(`Responsável Técnico: ${project.technicalLead || '_____________________'}`, 14, y + 17);
  doc.text(`Data: ${formatDateBR(project.projectDate)}`, pw - 14, y + 17, { align: 'right' });

  doc.save(`NDS-Relatorio-Tecnico-${project.projectTitle.replace(/\s+/g, '-')}.pdf`);
}

const PLAN_LABELS: Record<PlanTier, { name: string; desc: string }> = {
  diagnostico: {
    name: 'Plano 1 — Diagnóstico Técnico',
    desc: 'Levantamento em campo, avaliação da infraestrutura existente, identificação de gargalos e parecer técnico.',
  },
  executivo: {
    name: 'Plano 2 — Projeto Executivo',
    desc: 'Dimensionamento completo de câmeras, cabeamento, PoE, switches, NVR, topologia, planta técnica e lista de materiais.',
  },
  implantacao: {
    name: 'Plano 3 — Projeto e Implantação',
    desc: 'Projeto executivo completo, fornecimento de equipamentos, instalação, configuração lógica (VLAN/QoS) e testes finais.',
  },
};

export async function exportCommercialProposalPdf(
  project: ProjectRecord,
  calc: ProjectCalculations,
  companyInput?: CompanyProfile
): Promise<void> {
  const company = companyInput || DEFAULT_COMPANY_PROFILE;
  const comm = project.commercial;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const plan = PLAN_LABELS[comm.selectedPlan];

  const proposalRef = comm.proposalRef || '#NDS-0100';
  const issueDateStr = formatDateBR(comm.issueDate || project.projectDate || new Date().toISOString().slice(0, 10));
  const validityLabel = comm.validityText?.trim() || `${formatIntBR(comm.validityDays || 7)} dias corridos`;
  const laborTotal = Math.max(0, comm.laborCost || 0) + Math.max(0, comm.installationCost || 0);

  // Pre-resolve logo and item photos safely (CORS failures return null without crashing)
  const [logoImg, ...itemImgs] = await Promise.all([
    resolveImageForPdf(company.logoUrl),
    ...comm.items.map((it) => resolveImageForPdf(it.photoUrl)),
  ]);

  const drawFooter = () => {
    doc.setDrawColor(...BORDER);
    doc.line(14, ph - 16, pw - 14, ph - 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    const leftLine = [company.address, company.phone, company.website].filter(Boolean).join('  ·  ');
    if (leftLine) doc.text(leftLine, pw / 2, ph - 11.5, { align: 'center' });
    doc.text(
      company.footerPhrase || 'Inteligência que dimensiona. Engenharia que protege.',
      pw / 2,
      ph - 7.5,
      { align: 'center' }
    );
  };

  // Corporate header with logo & company info
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pw, 42, 'F');
  doc.setFillColor(...TECH);
  doc.rect(0, 42, pw, 2.2, 'F');

  let textStartX = 14;
  if (logoImg) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(14, 9, 26, 22, 1.5, 1.5, 'F');
      doc.addImage(logoImg.dataUrl, logoImg.format, 15.5, 10.5, 23, 19, undefined, 'FAST');
      textStartX = 45;
    } catch {
      textStartX = 14;
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text(company.legalName || 'NDS CFTV Digital', textStartX, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  if (company.cnpj) doc.text(`CNPJ: ${company.cnpj}`, textStartX, 24);
  doc.setTextColor(125, 211, 252);
  doc.text([company.phone, company.website].filter(Boolean).join('  ·  '), textStartX, company.cnpj ? 29.5 : 24.5);

  // Proposal REF & Date right-aligned
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('PROPOSTA COMERCIAL', pw - 14, 15, { align: 'right' });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(proposalRef, pw - 14, 22.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Emissão: ${issueDateStr}`, pw - 14, 29, { align: 'right' });
  doc.text(plan.name, pw - 14, 34.5, { align: 'right' });

  let y = 54;
  y = drawKeyValueRow(doc, y, [
    ['Cliente', project.clientName || '—'],
    ['Empresa', project.companyName || '—'],
    ['Projeto', project.projectTitle || '—'],
    ['Validade', validityLabel],
  ]);

  if (project.address) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...MUTED);
    doc.text(`Local da instalação: ${project.address}`, 14, y - 1);
    y += 6;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(...SLATE_TEXT);
  const scopeLines = doc.splitTextToSize(`Escopo: ${plan.desc}`, pw - 28);
  doc.text(scopeLines, 14, y + 1);
  y += scopeLines.length * 4 + 7;

  // 01 — Items Table (SALE PRICES ONLY — internal cost and margin are never shown!)
  y = sectionTitle(doc, y, '01', 'Equipamentos e Materiais');
  const headerH = 7;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 4, pw - 28, headerH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text('Foto', 16, y + 0.8);
  doc.text('Descrição', 32, y + 0.8);
  doc.text('Qtd', 124, y + 0.8, { align: 'center' });
  doc.text('Unitário (R$)', 158, y + 0.8, { align: 'right' });
  doc.text('Total (R$)', pw - 16, y + 0.8, { align: 'right' });
  y += 6.5;

  comm.items.forEach((it, idx) => {
    const descLines = doc.splitTextToSize(it.description || '—', 84).slice(0, 3);
    const hasImg = Boolean(itemImgs[idx]);
    const rowH = Math.max(hasImg ? 13 : 8.5, descLines.length * 3.8 + 4);
    if (y + rowH > ph - 30) {
      drawFooter();
      doc.addPage();
      y = 20;
    }

    const img = itemImgs[idx];
    if (img) {
      try {
        doc.setDrawColor(...BORDER);
        doc.rect(15.5, y - 1, 12, 11);
        doc.addImage(img.dataUrl, img.format, 16, y - 0.5, 11, 10, undefined, 'FAST');
      } catch {
        // Ignore bad image gracefully
      }
    } else {
      doc.setFontSize(7);
      doc.setTextColor(...MUTED);
      doc.text('—', 21.5, y + 4.5, { align: 'center' });
    }

    const saleUnit = computeSaleUnitPrice(it.unitPrice, comm);
    const saleTotal = Math.max(0, it.quantity) * saleUnit;
    const midY = y + (hasImg ? 5 : 3.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(descLines, 32, y + 3);
    doc.text(`${it.quantity} ${it.unit}`, 124, midY, { align: 'center' });
    doc.text(formatBRL(saleUnit), 158, midY, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(formatBRL(saleTotal), pw - 16, midY, { align: 'right' });

    y += rowH;
    doc.setDrawColor(...BORDER);
    doc.line(14, y - 1, pw - 14, y - 1);
  });

  // 02 — Dedicated Labor & Installation Block
  if (laborTotal > 0 || comm.laborDuration || comm.laborDescription) {
    y += 5;
    if (y > ph - 60) {
      drawFooter();
      doc.addPage();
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
    drawFooter();
    doc.addPage();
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
    doc.text(k, 100, y);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(v, pw - 14, y, { align: 'right' });
    y += 6;
  });

  y += 2;
  doc.setFillColor(...NAVY);
  doc.roundedRect(96, y, pw - 110, 18, 2.5, 2.5, 'F');
  doc.setTextColor(125, 211, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('VALOR TOTAL DA PROPOSTA', 102, y + 6.5);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.text(formatBRL(calc.commercial.finalPrice), pw - 18, y + 12.2, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(203, 213, 225);
  doc.text(`Validade: ${validityLabel}`, 102, y + 13.5);
  y += 26;

  // Conditions, Deadlines, Warranty & Signatures (never split across pages)
  const notesLines = comm.notes ? doc.splitTextToSize(comm.notes, pw - 28) : [];
  const bottomBlockNeeded = 68 + notesLines.length * 4;
  if (y + bottomBlockNeeded > ph - 20) {
    drawFooter();
    doc.addPage();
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
  const sigY = Math.max(y + 10, ph - 52);
  const boxW = (pw - 44) / 2;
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
  doc.text(project.clientName || 'Aceite da proposta comercial', 16 + boxW / 2, sigY + 21.5, { align: 'center' });
  doc.text(
    company.technicalLead || project.technicalLead || company.legalName || 'NDS CFTV Digital',
    28 + boxW * 1.5,
    sigY + 21.5,
    { align: 'center' }
  );

  drawFooter();
  doc.save(`NDS-Proposta-${proposalRef.replace(/[^a-zA-Z0-9_-]/g, '')}-${project.projectTitle.replace(/\s+/g, '-')}.pdf`);
}

export async function exportFloorPlanPdf(
  svgEl: SVGSVGElement | null,
  project: ProjectRecord,
  format: 'a4' | 'a3' = 'a3'
): Promise<boolean> {
  const img = await svgElementToPngDataUrl(svgEl, format === 'a3' ? 2400 : 1800);
  if (!img) return false;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const margin = 10;
  const titleBarH = 22;

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.rect(margin, margin, pw - margin * 2, ph - margin * 2);

  const availW = pw - margin * 2 - 4;
  const availH = ph - margin * 2 - titleBarH - 4;
  const ratio = Math.min(availW / img.width, availH / img.height);
  const drawW = img.width * ratio;
  const drawH = img.height * ratio;
  const dx = margin + 2 + (availW - drawW) / 2;
  const dy = margin + 2 + (availH - drawH) / 2;

  doc.addImage(img.dataUrl, 'PNG', dx, dy, drawW, drawH);

  // Engineering title block (carimbo)
  const ty = ph - margin - titleBarH;
  doc.setFillColor(...NAVY);
  doc.rect(margin, ty, pw - margin * 2, titleBarH, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('NDS SMART PLAN  |  PLANTA TÉCNICA CFTV IP', margin + 6, ty + 9);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Projeto: ${project.projectTitle}  ·  Cliente: ${project.clientName || '—'}  ·  Formato: ${format.toUpperCase()}`, margin + 6, ty + 16);

  const camCount = project.floorPlan.nodes.filter((n) => n.type === 'camera').length;
  const swCount = project.floorPlan.nodes.filter((n) => n.type === 'switch').length;
  const cableTotal = project.floorPlan.cables.reduce((a, c) => a + c.estimatedLengthM, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(56, 189, 248);
  doc.text(
    `Câmeras: ${formatIntBR(camCount)}  ·  Switches: ${formatIntBR(swCount)}  ·  Cabeamento: ${formatNumberBR(cableTotal, 1)} m  ·  Data: ${formatDateBR(project.projectDate)}`,
    pw - margin - 6,
    ty + 9,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Escala: ${project.floorPlan.scaleMetersPerPx ? `${formatNumberBR(1 / project.floorPlan.scaleMetersPerPx, 1)} px = 1 m` : 'Não calibrada'}  ·  NDS CFTV Digital`,
    pw - margin - 6,
    ty + 16,
    { align: 'right' }
  );

  doc.save(`NDS-Planta-${format.toUpperCase()}-${project.projectTitle.replace(/\s+/g, '-')}.pdf`);
  return true;
}
