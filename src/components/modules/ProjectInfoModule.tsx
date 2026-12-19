import { useEffect, useRef, useState } from 'react';
import { Copy, Download, Plus, RefreshCw, Upload } from 'lucide-react';
import { formatDateBR } from '../../lib/formatters';
import type {
  ClientRecord,
  InstallationType,
  ProjectRecord,
  ProjectStatus,
} from '../../types/project';
import {
  btnSecondaryCls,
  Field,
  inputCls,
  SectionHeader,
} from '../shared/UiPrimitives';

const INSTALLATION_TYPES: InstallationType[] = [
  'Residencial',
  'Comercial',
  'Industrial',
  'Condomínio',
  'Corporativo',
  'Hospitalar',
  'Educacional',
];

const STATUSES: ProjectStatus[] = ['Rascunho', 'Em Análise', 'Aprovado', 'Proposta Enviada'];

export function ProjectInfoModule({
  project,
  clients,
  onChange,
  onSyncClient,
  onNewProject,
  onDuplicateProject,
  onExportBackup,
  onImportBackup,
}: {
  project: ProjectRecord;
  clients: ClientRecord[];
  onChange: (patch: Partial<ProjectRecord>) => void;
  onSyncClient: () => void;
  onNewProject: () => void;
  onDuplicateProject: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}) {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [dateInput, setDateInput] = useState(() => {
    const br = formatDateBR(project.projectDate);
    return br === '—' ? '' : br;
  });

  useEffect(() => {
    const br = formatDateBR(project.projectDate);
    setDateInput(br === '—' ? '' : br);
  }, [project.projectDate]);

  const handleDateChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let masked = digits;
    if (digits.length > 4) masked = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    else if (digits.length > 2) masked = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    setDateInput(masked);

    if (digits.length === 8) {
      const dd = Number(digits.slice(0, 2));
      const mm = Number(digits.slice(2, 4));
      const yyyy = Number(digits.slice(4, 8));
      const check = new Date(yyyy, mm - 1, dd);
      if (
        yyyy >= 1990 &&
        yyyy <= 2100 &&
        check.getFullYear() === yyyy &&
        check.getMonth() === mm - 1 &&
        check.getDate() === dd
      ) {
        onChange({
          projectDate: `${String(yyyy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`,
        });
      }
    } else if (digits.length === 0) {
      onChange({ projectDate: '' });
    }
  };
  const handleSelectClient = (clientId: string) => {
    const found = clients.find((c) => c.id === clientId);
    if (!found) {
      onChange({ clientId: '' });
      return;
    }
    onChange({
      clientId: found.id,
      clientName: found.name,
      companyName: found.company,
      address: found.address || project.address,
    });
  };

  return (
    <div>
      <SectionHeader
        index="01"
        title="Cadastro do Projeto"
        subtitle="Dados de identificação do cliente, local de instalação, responsável técnico e objetivo do escopo."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,.nds.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackup(f);
                e.target.value = '';
              }}
            />
            <button className={btnSecondaryCls} onClick={() => backupInputRef.current?.click()} title="Importar arquivo .nds.json com projeto e planta">
              <Upload className="w-4 h-4" />
              Importar (.nds)
            </button>
            <button className={btnSecondaryCls} onClick={onExportBackup} title="Baixar backup completo com câmera, rede, NVR, comercial e imagem/PDF da planta">
              <Download className="w-4 h-4" />
              Backup (.nds)
            </button>
            <button className={btnSecondaryCls} onClick={onDuplicateProject}>
              <Copy className="w-4 h-4" />
              Duplicar
            </button>
            <button className={btnSecondaryCls} onClick={onNewProject}>
              <Plus className="w-4 h-4" />
              Novo Projeto
            </button>
          </div>
        }
      />

      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <Field label="Título do Projeto">
              <input
                type="text"
                className={inputCls}
                value={project.projectTitle}
                onChange={(e) => onChange({ projectTitle: e.target.value })}
                placeholder="Ex.: Unidade Matriz — CFTV IP"
              />
            </Field>
          </div>
          <Field label="Status do Projeto">
            <select
              className={inputCls}
              value={project.status}
              onChange={(e) => onChange({ status: e.target.value as ProjectStatus })}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </Field>

          <div className="lg:col-span-3 flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <Field
                label="Selecionar Cliente Cadastrado (Opcional)"
                hint="Ao salvar o projeto, o cliente/empresa informado abaixo é sincronizado automaticamente em Banco de Dados → Clientes."
              >
                <select
                  className={inputCls}
                  value={project.clientId}
                  onChange={(e) => handleSelectClient(e.target.value)}
                >
                  <option value="">Preencher manualmente…</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.company || 'Pessoa Física'}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <button
              type="button"
              className={`${btnSecondaryCls} shrink-0 mb-0.5`}
              onClick={onSyncClient}
              title="Criar ou atualizar imediatamente na aba Clientes do Banco de Dados"
            >
              <RefreshCw className="w-4 h-4" />
              Sincronizar Cliente
            </button>
          </div>

          <Field label="Nome do Cliente">
            <input
              type="text"
              className={inputCls}
              value={project.clientName}
              onChange={(e) => onChange({ clientName: e.target.value })}
              placeholder="Nome completo do contato"
            />
          </Field>

          <Field label="Nome da Empresa">
            <input
              type="text"
              className={inputCls}
              value={project.companyName}
              onChange={(e) => onChange({ companyName: e.target.value })}
              placeholder="Razão social ou nome fantasia"
            />
          </Field>

          <Field label="Tipo de Instalação">
            <select
              className={inputCls}
              value={project.installationType}
              onChange={(e) => onChange({ installationType: e.target.value as InstallationType })}
            >
              {INSTALLATION_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </Field>

          <div className="md:col-span-2">
            <Field label="Endereço da Instalação">
              <input
                type="text"
                className={inputCls}
                value={project.address}
                onChange={(e) => onChange({ address: e.target.value })}
                placeholder="Rua, número, bairro, cidade — UF"
              />
            </Field>
          </div>

          <Field label="Data do Projeto (DD/MM/AAAA)">
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              className={`${inputCls} font-mono tabular-nums`}
              value={dateInput}
              onChange={(e) => handleDateChange(e.target.value)}
              placeholder="DD/MM/AAAA"
            />
          </Field>

          <Field label="Responsável Técnico">
            <input
              type="text"
              className={inputCls}
              value={project.technicalLead}
              onChange={(e) => onChange({ technicalLead: e.target.value })}
              placeholder="Nome do engenheiro ou projetista"
            />
          </Field>
        </div>

        <Field label="Objetivo do Projeto (exibido no Relatório Técnico em PDF)">
          <textarea
            rows={4}
            className={inputCls}
            value={project.objective}
            onChange={(e) => onChange({ objective: e.target.value })}
            placeholder="Descreva o escopo, áreas monitoradas e premissas do projeto."
          />
        </Field>
      </div>
    </div>
  );
}
