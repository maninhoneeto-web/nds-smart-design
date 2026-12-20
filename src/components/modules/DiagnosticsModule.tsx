import { useState } from 'react';
import { FileDown } from 'lucide-react';
import type { ProjectCalculations } from '../../engine/calculations';
import type { DiagnosticSeverity } from '../../types/project';
import { btnPrimaryCls, btnSecondaryCls, SectionHeader, StatusIndicator } from '../shared/UiPrimitives';

export function DiagnosticsModule({
  calc,
  onOpenPdfCenter,
  onExportTechnicalWithPlan,
}: {
  calc: ProjectCalculations;
  onOpenPdfCenter?: () => void;
  onExportTechnicalWithPlan?: () => void;
}) {
  const [filter, setFilter] = useState<'all' | DiagnosticSeverity>('all');

  const items = calc.diagnostics.filter((d) => filter === 'all' || d.severity === filter);
  const counts = {
    critical: calc.diagnostics.filter((d) => d.severity === 'critical').length,
    warning: calc.diagnostics.filter((d) => d.severity === 'warning').length,
    info: calc.diagnostics.filter((d) => d.severity === 'info').length,
    ok: calc.diagnostics.filter((d) => d.severity === 'ok').length,
  };

  return (
    <div>
      <SectionHeader
        index="07"
        title="Diagnóstico Inteligente & Fórmulas Auditáveis"
        subtitle="Análise automática de gargalos, limites normativos, riscos de PoE/armazenamento e premissas de cálculo."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {[
                { id: 'all', label: `Todos (${calc.diagnostics.length})` },
                { id: 'critical', label: `Críticos (${counts.critical})` },
                { id: 'warning', label: `Atenção (${counts.warning})` },
                { id: 'info', label: `Info (${counts.info})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setFilter(t.id as 'all' | DiagnosticSeverity)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === t.id ? 'bg-white text-[#0B1B34] shadow-xs' : 'text-slate-600 hover:text-[#0B1B34]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {onExportTechnicalWithPlan ? (
              <button className={btnSecondaryCls} onClick={onExportTechnicalWithPlan}>
                <FileDown className="w-4 h-4 text-[#0284C7]" />
                Diagnóstico + Planta PDF
              </button>
            ) : null}
            {onOpenPdfCenter ? (
              <button className={btnPrimaryCls} onClick={onOpenPdfCenter}>
                <FileDown className="w-4 h-4" />
                Exportar PDF
              </button>
            ) : null}
          </div>
        }
      />

      <div className="space-y-3 mb-8">
        {items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-600">
            Nenhum item nesta categoria de severidade.
          </div>
        ) : (
          items.map((d) => (
            <div key={d.id} className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-3">
                  <StatusIndicator severity={d.severity} />
                  <span className="text-xs text-slate-500">{d.category}</span>
                </div>
                {d.metric ? <span className="font-mono tabular-nums text-xs font-medium text-slate-700">{d.metric}</span> : null}
              </div>
              <h3 className="font-display text-base font-bold text-[#0B1B34]">{d.title}</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3 pt-3 border-t border-slate-100 text-xs leading-relaxed">
                <div>
                  <div className="font-semibold text-slate-700 mb-0.5">Possível consequência</div>
                  <p className="text-slate-600">{d.consequence}</p>
                </div>
                <div>
                  <div className="font-semibold text-slate-700 mb-0.5">Recomendação técnica</div>
                  <p className="text-slate-600">{d.recommendation}</p>
                </div>
                <div>
                  <div className="font-semibold text-slate-700 mb-0.5">Sugestão de correção</div>
                  <p className="text-[#0369A1] font-medium">{d.fixSuggestion}</p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Auditable Formulas Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-[#0B1B34]">Memória de Cálculo e Premissas</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Conferência técnica transparente de todas as fórmulas aplicadas no dimensionamento atual.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <th className="py-2.5 px-4 font-semibold">Módulo</th>
                <th className="py-2.5 px-4 font-semibold">Parâmetro</th>
                <th className="py-2.5 px-4 font-semibold">Fórmula Aplicada</th>
                <th className="py-2.5 px-4 font-semibold text-right">Resultado</th>
                <th className="py-2.5 px-4 font-semibold">Premissa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {calc.formulas.map((f, idx) => (
                <tr key={idx} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-medium text-[#0284C7] whitespace-nowrap">{f.module}</td>
                  <td className="py-3 px-4 font-semibold text-[#0B1B34]">{f.label}</td>
                  <td className="py-3 px-4 font-mono text-slate-700">{f.formula}</td>
                  <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0B1B34] text-right whitespace-nowrap">
                    {f.result}
                  </td>
                  <td className="py-3 px-4 text-slate-500 max-w-xs">{f.assumption}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
