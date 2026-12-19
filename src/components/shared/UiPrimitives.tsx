import React from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { DiagnosticSeverity } from '../../types/project';

export function SectionHeader({
  index,
  title,
  subtitle,
  action,
}: {
  index?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4 mb-6">
      <div>
        <h2 className="font-display text-xl font-bold tracking-tight text-[#0B1B34]">
          {index ? <span className="font-mono text-sm font-semibold text-[#0284C7] mr-2.5">{index}</span> : null}
          {title}
        </h2>
        {subtitle ? <p className="text-sm text-slate-600 mt-1 max-w-2xl">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex items-center gap-2 shrink-0">{action}</div> : null}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sublabel,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  sublabel?: string;
  tone?: 'neutral' | 'ok' | 'warning' | 'critical' | 'tech';
}) {
  const toneClass =
    tone === 'ok'
      ? 'text-emerald-700'
      : tone === 'warning'
      ? 'text-amber-700'
      : tone === 'critical'
      ? 'text-red-700'
      : tone === 'tech'
      ? 'text-[#0284C7]'
      : 'text-[#0B1B34]';

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-4 py-3.5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`font-mono tabular-nums text-2xl font-semibold mt-1 tracking-tight ${toneClass}`}>
        {value}
      </div>
      {sublabel ? <div className="text-xs text-slate-500 mt-1 leading-snug break-words">{sublabel}</div> : null}
    </div>
  );
}

export function StatusIndicator({ severity, label }: { severity: DiagnosticSeverity; label?: string }) {
  if (severity === 'critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        {label || 'Crítico'}
      </span>
    );
  }
  if (severity === 'warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {label || 'Atenção'}
      </span>
    );
  }
  if (severity === 'ok') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {label || 'Nominal'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] whitespace-nowrap shrink-0">
      <Info className="w-3.5 h-3.5 shrink-0" />
      {label || 'Info'}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-700 mb-1.5">{label}</span>
      {children}
      {hint ? <span className="block text-[11px] text-slate-500 mt-1">{hint}</span> : null}
    </label>
  );
}

export const inputCls =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 transition-colors';

export const btnPrimaryCls =
  'inline-flex items-center justify-center gap-2 rounded-md bg-[#0B1B34] px-4 py-2 text-sm font-medium text-white hover:bg-[#13294B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer';

export const btnTechCls =
  'inline-flex items-center justify-center gap-2 rounded-md bg-[#0284C7] px-4 py-2 text-sm font-medium text-white hover:bg-[#0369A1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer';

export const btnSecondaryCls =
  'inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer';

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Erro inesperado.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA] p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="font-display text-lg font-bold text-[#0B1B34]">Ocorreu uma falha de execução</h2>
            <p className="text-sm text-slate-600 mt-2">{this.state.message}</p>
            <button
              className={`${btnPrimaryCls} mt-4`}
              onClick={() => this.setState({ hasError: false, message: '' })}
            >
              Tentar novamente
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
