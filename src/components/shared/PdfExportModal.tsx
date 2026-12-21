import { useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Cpu,
  FileDown,
  FileStack,
  Map as MapIcon,
  X,
} from 'lucide-react';
import { btnPrimaryCls, btnSecondaryCls } from './UiPrimitives';

export interface PdfSectionsSelection {
  commercial: boolean;
  floorPlan: boolean;
  technical: boolean;
}

export function PdfExportModal({
  open,
  projectTitle,
  hasFloorPlan,
  floorPlanReadyCount = 0,
  missingClientFields,
  exporting,
  onClose,
  onOpenSmartPlan,
  onOpenProjectInfo,
  onExportUnified,
  onExportSingle,
}: {
  open: boolean;
  projectTitle: string;
  hasFloorPlan: boolean;
  floorPlanReadyCount?: number;
  missingClientFields: string[];
  exporting: boolean;
  onClose: () => void;
  onOpenSmartPlan: () => void;
  onOpenProjectInfo: () => void;
  onExportUnified: (sections: PdfSectionsSelection) => void;
  onExportSingle: (docType: 'commercial' | 'floorPlan' | 'technical') => void;
}) {
  const [sections, setSections] = useState<PdfSectionsSelection>({
    commercial: true,
    floorPlan: true,
    technical: false,
  });

  if (!open) return null;

  const showEmptyPlanWarning = sections.floorPlan && !hasFloorPlan;
  const effectiveAnySelected =
    sections.commercial || (sections.floorPlan && hasFloorPlan) || sections.technical;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print">
      <div className="w-full max-w-2xl rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#0B1B34] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold leading-tight">
              Central de Exportação de PDF
            </h3>
            <p className="text-xs text-sky-200/90 mt-0.5 truncate">
              {projectTitle || 'Projeto CFTV'} — PDF único ou documentos separados
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 rounded cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Missing Client Info gentle notice */}
          {missingClientFields.length > 0 ? (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Campos vazios que aparecerão como <strong className="font-mono">—</strong>:{' '}
                  <strong>{missingClientFields.join(', ')}</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProjectInfo();
                }}
                className="text-[#0369A1] font-semibold whitespace-nowrap hover:underline cursor-pointer shrink-0"
              >
                Preencher
              </button>
            </div>
          ) : null}

          {/* Checkboxes */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Selecione o que incluir no PDF Único
            </div>

            <label
              className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors ${
                sections.commercial
                  ? 'border-[#EA580C] bg-orange-50/40'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={sections.commercial}
                onChange={(e) => setSections((s) => ({ ...s, commercial: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300 text-[#EA580C]"
              />
              <Briefcase className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#0B1B34]">Proposta Comercial Limpa</div>
                <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                  Itens com foto, modelo, quantidade, valor unitário/total de venda, mão de obra,
                  prazo, garantia, formas de pagamento e assinaturas. Sem jargões técnicos ou custos internos.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors ${
                sections.floorPlan
                  ? 'border-[#0284C7] bg-sky-50/40'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={sections.floorPlan}
                onChange={(e) => setSections((s) => ({ ...s, floorPlan: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300 text-[#0284C7]"
              />
              <MapIcon className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#0B1B34]">
                    Planta Baixa &amp; Locação de Pontos
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                      hasFloorPlan
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {hasFloorPlan
                      ? floorPlanReadyCount > 1
                        ? `${floorPlanReadyCount} plantas prontas`
                        : 'Pronta para exportar'
                      : 'Planta vazia'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                  Alta resolução em paisagem ou retrato automático sem cortes, com ambientes, medidas,
                  câmeras numeradas (C01, C02…), cones de visão e legenda limpa.
                </p>
              </div>
            </label>

            {showEmptyPlanWarning ? (
              <div className="rounded-lg bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>
                  A planta baixa deste projeto está vazia. Nenhuma página em branco será gerada — você pode continuar sem ela ou abrir o Smart Plan.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSmartPlan();
                  }}
                  className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                >
                  Abrir Smart Plan
                </button>
              </div>
            ) : null}

            <label
              className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors ${
                sections.technical
                  ? 'border-[#0B1B34] bg-slate-100/70'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={sections.technical}
                onChange={(e) => setSections((s) => ({ ...s, technical: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300 text-[#0B1B34]"
              />
              <Cpu className="w-4 h-4 text-[#0B1B34] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#0B1B34]">
                  Relatório Técnico &amp; Diagnóstico <span className="text-xs font-normal text-slate-500">(opcional)</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                  Indicado para clientes corporativos ou síndicos que pedirem PoE, switches, NVR,
                  topologia e memória de cálculo. Inclui a Planta Baixa automaticamente quando desenhada.
                </p>
              </div>
            </label>
          </div>

          {/* Primary Action: Unified PDF */}
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={exporting || !effectiveAnySelected}
              onClick={() => onExportUnified(sections)}
              className={`${btnPrimaryCls} w-full justify-center py-2.5 text-sm`}
            >
              <FileStack className="w-4 h-4" />
              {exporting ? 'Gerando PDF…' : 'Gerar PDF Único (com capa e numeração)'}
            </button>
          </div>

          {/* Individual PDFs */}
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Ou baixar PDFs separados
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => onExportSingle('commercial')}
                className={`${btnSecondaryCls} justify-center text-xs py-2 px-3 whitespace-nowrap`}
              >
                <FileDown className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                <span>Proposta Comercial.pdf</span>
              </button>
              <button
                type="button"
                disabled={exporting || !hasFloorPlan}
                title={!hasFloorPlan ? 'Desenhe ou importe uma planta no Smart Plan primeiro' : undefined}
                onClick={() => onExportSingle('floorPlan')}
                className={`${btnSecondaryCls} justify-center text-xs py-2 px-3 whitespace-nowrap`}
              >
                <FileDown className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                <span>Planta Baixa.pdf</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                title={
                  hasFloorPlan
                    ? 'Inclui automaticamente a Planta Baixa junto ao Relatório Técnico'
                    : 'Gera o Relatório Técnico sem página em branco (planta vazia)'
                }
                onClick={() => onExportSingle('technical')}
                className={`${btnSecondaryCls} justify-center text-xs py-2 px-3 whitespace-nowrap`}
              >
                <FileDown className="w-3.5 h-3.5 text-[#0B1B34] shrink-0" />
                <span>Relatório Técnico.pdf</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
