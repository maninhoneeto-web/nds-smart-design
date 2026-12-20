import { useRef, useState } from 'react';
import { Building2, Trash2, Upload, X } from 'lucide-react';
import { compressImageFileToDataUrl } from '../../lib/imageUtils';
import type { CompanyProfile } from '../../types/project';
import { btnSecondaryCls, Field, inputCls } from './UiPrimitives';

export function CompanyProfileForm({
  profile,
  onChange,
  defaultTechnicalLead = '',
}: {
  profile: CompanyProfile;
  onChange: (next: CompanyProfile) => void;
  defaultTechnicalLead?: string;
}) {
  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleUploadLogo = async (file: File) => {
    setUploadError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxDim: 320,
        quality: 0.9,
        preserveTransparency: true,
      });
      onChange({ ...profile, logoUrl: dataUrl });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Falha ao carregar logo.');
    }
  };

  return (
    <div className="space-y-4">
      {uploadError ? (
        <div className="rounded-md bg-red-50 border border-red-200 text-red-800 px-3 py-2 text-xs flex items-center justify-between">
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}

      {/* Logo Upload Card */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-24 h-24 rounded-xl border border-slate-200 bg-white shadow-xs flex items-center justify-center overflow-hidden shrink-0">
          {profile.logoUrl ? (
            <img
              src={profile.logoUrl}
              alt={profile.tradeName || profile.legalName || 'Logo da empresa'}
              className="w-full h-full object-contain p-1.5"
            />
          ) : (
            <Building2 className="w-8 h-8 text-slate-300" />
          )}
        </div>
        <div className="flex-1 space-y-2 min-w-0">
          <div>
            <div className="text-xs font-bold text-[#0B1B34]">Logo da Empresa</div>
            <p className="text-[11px] text-slate-500">
              Envie uma imagem do seu PC (PNG/JPG) ou informe uma URL. Salva automaticamente e aplicada na prévia e nos PDFs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              className={`${btnSecondaryCls} px-3 py-1.5 text-xs`}
              onClick={() => logoFileRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              Carregar Logo do PC
            </button>
            {profile.logoUrl ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-800 px-2 py-1 cursor-pointer"
                onClick={() => onChange({ ...profile, logoUrl: '' })}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover
              </button>
            ) : null}
          </div>
          <input
            type="url"
            className={`${inputCls} text-xs bg-white`}
            placeholder="Ou cole a URL pública da logo (https://...)"
            value={profile.logoUrl.startsWith('data:') ? '' : profile.logoUrl}
            onChange={(e) => onChange({ ...profile, logoUrl: e.target.value })}
          />
        </div>
      </div>

      {/* Brand & Company Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Nome em Destaque (Marca)">
          <input
            className={`${inputCls} text-xs font-semibold`}
            placeholder="Ex.: NDS CFTV"
            value={profile.tradeName || ''}
            onChange={(e) => onChange({ ...profile, tradeName: e.target.value })}
          />
        </Field>
        <Field label="Subtítulo Laranja da Marca">
          <input
            className={`${inputCls} text-xs`}
            placeholder="Ex.: DIGITAL"
            value={profile.brandSubtitle || ''}
            onChange={(e) => onChange({ ...profile, brandSubtitle: e.target.value })}
          />
        </Field>
        <Field label="Razão Social">
          <input
            className={`${inputCls} text-xs`}
            placeholder="Ex.: Sua Empresa - ME"
            value={profile.legalName}
            onChange={(e) => onChange({ ...profile, legalName: e.target.value })}
          />
        </Field>
        <Field label="CNPJ">
          <input
            className={`${inputCls} font-mono text-xs`}
            placeholder="00.000.000/0001-00"
            value={profile.cnpj}
            onChange={(e) => onChange({ ...profile, cnpj: e.target.value })}
          />
        </Field>
        <Field label="Telefone / WhatsApp">
          <input
            className={`${inputCls} text-xs`}
            placeholder="(61) 99830-8655"
            value={profile.phone}
            onChange={(e) => onChange({ ...profile, phone: e.target.value })}
          />
        </Field>
        <Field label="E-mail Comercial">
          <input
            type="email"
            className={`${inputCls} text-xs`}
            placeholder="contato@suaempresa.com.br"
            value={profile.email || ''}
            onChange={(e) => onChange({ ...profile, email: e.target.value })}
          />
        </Field>
        <Field label="Site">
          <input
            className={`${inputCls} text-xs`}
            placeholder="www.ndscftvdigital.com.br"
            value={profile.website}
            onChange={(e) => onChange({ ...profile, website: e.target.value })}
          />
        </Field>
        <Field label="Responsável Técnico (Assinatura)">
          <input
            className={`${inputCls} text-xs`}
            placeholder={defaultTechnicalLead || 'Nome completo do responsável'}
            value={profile.technicalLead}
            onChange={(e) => onChange({ ...profile, technicalLead: e.target.value })}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Endereço Completo">
            <input
              className={`${inputCls} text-xs`}
              placeholder="Rua, lote/número, bairro, cidade — UF · CEP"
              value={profile.address}
              onChange={(e) => onChange({ ...profile, address: e.target.value })}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Frase de Destaque (lado direito dos dados do cliente)">
            <input
              className={`${inputCls} text-xs`}
              placeholder="Soluções de monitoramento de alta performance"
              value={profile.tagline || ''}
              onChange={(e) => onChange({ ...profile, tagline: e.target.value })}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Frase de Rodapé">
            <input
              className={`${inputCls} text-xs`}
              placeholder="Inteligência que dimensiona. Engenharia que protege."
              value={profile.footerPhrase}
              onChange={(e) => onChange({ ...profile, footerPhrase: e.target.value })}
            />
          </Field>
        </div>
      </div>
    </div>
  );
}
