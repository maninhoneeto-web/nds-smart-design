import { FileDown, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import type { ProjectCalculations } from '../../engine/calculations';
import { makeId } from '../../engine/defaults';
import { formatBRL, formatNumberBR } from '../../lib/formatters';
import type {
  CommercialConfig,
  CommercialLineItem,
  PlanTier,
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

export function CommercialModule({
  project,
  calc,
  onChangeCommercial,
  onSaveProposalHistory,
  onExportProposalPdf,
}: {
  project: ProjectRecord;
  calc: ProjectCalculations;
  onChangeCommercial: (next: CommercialConfig) => void;
  onSaveProposalHistory: () => void;
  onExportProposalPdf: () => void;
}) {
  const comm = project.commercial;

  const importFromBom = () => {
    const existingPriceMap = new Map<string, number>();
    comm.items.forEach((it) => existingPriceMap.set(it.description, it.unitPrice));

    const imported: CommercialLineItem[] = calc.materials.map((m) => ({
      id: makeId('cli'),
      category: m.category,
      description: m.description,
      unit: m.unit,
      quantity: m.quantity,
      // Never invent prices: preserve only what the user already typed, otherwise 0
      unitPrice: existingPriceMap.get(m.description) ?? 0,
    }));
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

  return (
    <div>
      <SectionHeader
        index="08"
        title="Módulo Comercial NDS"
        subtitle="Transforme o projeto técnico em proposta comercial. Os valores unitários são sempre inseridos manualmente — nenhum preço é inventado."
        action={
          <>
            <button className={btnSecondaryCls} onClick={onSaveProposalHistory}>
              <Save className="w-4 h-4" />
              Registrar no Histórico
            </button>
            <button className={btnPrimaryCls} onClick={onExportProposalPdf}>
              <FileDown className="w-4 h-4" />
              Gerar Proposta PDF
            </button>
          </>
        }
      />

      {/* 3 NDS Service Tiers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {PLANS.map((p) => {
          const active = comm.selectedPlan === p.id;
          return (
            <button
              key={p.id}
              onClick={() => onChangeCommercial({ ...comm, selectedPlan: p.id })}
              className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
                active
                  ? 'border-[#0284C7] bg-sky-50/50 ring-1 ring-[#0284C7]'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="font-display text-sm font-bold text-[#0B1B34]">{p.title}</div>
              <div className="text-xs font-medium text-[#0284C7] mt-0.5">{p.subtitle}</div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">{p.deliverables}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Materiais / Equipamentos" value={formatBRL(calc.commercial.equipmentSubtotal)} />
        <KpiCard label="Instalação + Mão de Obra" value={formatBRL(calc.commercial.servicesSubtotal)} />
        <KpiCard label="Custo Base Total" value={formatBRL(calc.commercial.baseCost)} sublabel={`Margem: ${formatNumberBR(comm.marginPercent, 1)}%`} />
        <KpiCard label="Valor Final da Proposta" value={formatBRL(calc.commercial.finalPrice)} tone="ok" sublabel={`Desconto: ${formatNumberBR(comm.discountPercent, 1)}%`} />
      </div>

      {/* BOM & Manual Pricing */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#0B1B34]">Lista de Materiais e Preços Manuais</h3>
            <p className="text-xs text-slate-500">Importe os itens calculados pelo projeto e preencha os preços reais de cotação.</p>
          </div>
          <div className="flex items-center gap-2">
            <button className={btnSecondaryCls} onClick={importFromBom}>
              <RefreshCw className="w-4 h-4" />
              Importar do Projeto ({calc.materials.length})
            </button>
            <button className={btnSecondaryCls} onClick={addEmptyItem}>
              <Plus className="w-4 h-4" />
              Item Avulso
            </button>
          </div>
        </div>

        {comm.items.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-600">Nenhum item lançado na proposta comercial ainda.</p>
            <button className={`${btnPrimaryCls} mt-3`} onClick={importFromBom}>
              Importar lista automática de materiais
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-3 font-semibold min-w-[280px]">Descrição</th>
                  <th className="py-2.5 px-3 font-semibold w-44 min-w-[160px]">Categoria</th>
                  <th className="py-2.5 px-3 font-semibold w-20 text-right">Qtd</th>
                  <th className="py-2.5 px-3 font-semibold w-20">Un.</th>
                  <th className="py-2.5 px-3 font-semibold w-36 text-right">Preço Unit. (R$)</th>
                  <th className="py-2.5 px-3 font-semibold w-32 text-right">Subtotal</th>
                  <th className="py-2.5 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {comm.items.map((it) => {
                  const sub = Math.max(0, it.quantity) * Math.max(0, it.unitPrice);
                  return (
                    <tr key={it.id} className="align-top">
                      <td className="p-2 min-w-[290px]">
                        <textarea
                          rows={2}
                          className={`${inputCls} py-1.5 text-xs leading-snug resize-y min-h-[46px]`}
                          value={it.description}
                          onChange={(e) => updateItem(it.id, { description: e.target.value })}
                          placeholder="Descrição completa do item"
                        />
                      </td>
                      <td className="p-2 min-w-[160px]">
                        <select
                          className={`${inputCls} py-1.5 text-xs`}
                          value={it.category}
                          onChange={(e) => updateItem(it.id, { category: e.target.value as CommercialLineItem['category'] })}
                        >
                          <option value="Equipamento">Equipamento</option>
                          <option value="Cabeamento">Cabeamento</option>
                          <option value="Infraestrutura">Infraestrutura</option>
                          <option value="Instalação">Instalação</option>
                          <option value="Mão de Obra">Mão de Obra</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min={0}
                          className={`${inputCls} py-1.5 text-xs font-mono text-right tabular-nums`}
                          value={it.quantity}
                          onChange={(e) => updateItem(it.id, { quantity: Math.max(0, Number(e.target.value) || 0) })}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          className={`${inputCls} py-1.5 text-xs`}
                          value={it.unit}
                          onChange={(e) => updateItem(it.id, { unit: e.target.value })}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          className={`${inputCls} py-1.5 text-xs font-mono text-right tabular-nums`}
                          value={it.unitPrice}
                          onChange={(e) => updateItem(it.id, { unitPrice: Math.max(0, Number(e.target.value) || 0) })}
                        />
                      </td>
                      <td className="p-2 font-mono tabular-nums font-semibold text-right text-[#0B1B34] whitespace-nowrap">
                        {formatBRL(sub)}
                      </td>
                      <td className="p-2 text-center">
                        <button
                          onClick={() => removeItem(it.id)}
                          className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                          title="Remover linha"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Costs, Margins and Terms */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-4">
          <Field label="Custo de Instalação (R$)">
            <input
              type="number"
              min={0}
              step={10}
              className={`${inputCls} font-mono tabular-nums`}
              value={comm.installationCost}
              onChange={(e) => onChangeCommercial({ ...comm, installationCost: Math.max(0, Number(e.target.value) || 0) })}
            />
          </Field>
          <Field label="Mão de Obra Técnica (R$)">
            <input
              type="number"
              min={0}
              step={10}
              className={`${inputCls} font-mono tabular-nums`}
              value={comm.laborCost}
              onChange={(e) => onChangeCommercial({ ...comm, laborCost: Math.max(0, Number(e.target.value) || 0) })}
            />
          </Field>
          <Field label="Margem Comercial (%)">
            <input
              type="number"
              min={0}
              max={200}
              className={`${inputCls} font-mono tabular-nums`}
              value={comm.marginPercent}
              onChange={(e) => onChangeCommercial({ ...comm, marginPercent: Math.max(0, Number(e.target.value) || 0) })}
            />
          </Field>
          <Field label="Desconto (%)">
            <input
              type="number"
              min={0}
              max={100}
              className={`${inputCls} font-mono tabular-nums`}
              value={comm.discountPercent}
              onChange={(e) => onChangeCommercial({ ...comm, discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
            />
          </Field>
          <Field label="Validade (dias)">
            <input
              type="number"
              min={1}
              className={`${inputCls} font-mono tabular-nums`}
              value={comm.validityDays}
              onChange={(e) => onChangeCommercial({ ...comm, validityDays: Math.max(1, Number(e.target.value) || 15) })}
            />
          </Field>
        </div>
        <div className="space-y-4">
          <Field label="Condições de Pagamento">
            <input
              className={inputCls}
              value={comm.paymentTerms}
              onChange={(e) => onChangeCommercial({ ...comm, paymentTerms: e.target.value })}
            />
          </Field>
          <Field label="Observações Comerciais">
            <textarea
              rows={3}
              className={`${inputCls} min-h-[84px] resize-y leading-relaxed`}
              value={comm.notes}
              onChange={(e) => onChangeCommercial({ ...comm, notes: e.target.value })}
              placeholder="Garantia, prazo de entrega, exclusões de infraestrutura civil ou observações da proposta."
            />
          </Field>
        </div>
      </div>
    </div>
  );
}
