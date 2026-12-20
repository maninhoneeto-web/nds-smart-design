import type { CompanyProfile } from '../types/project';

const COMPANY_STORAGE_KEY = 'nds_sd_company_profile_v1';

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  logoUrl: '',
  tradeName: 'NDS CFTV',
  brandSubtitle: 'DIGITAL',
  legalName: '',
  email: '',
  cnpj: '',
  address: '',
  phone: '(61) 99830-8655',
  website: 'www.ndscftvdigital.com.br',
  technicalLead: '',
  tagline: 'Soluções de monitoramento de alta performance',
  footerPhrase: 'Inteligência que dimensiona. Engenharia que protege.',
};

export function loadCompanyProfile(): CompanyProfile {
  try {
    const raw = localStorage.getItem(COMPANY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_COMPANY_PROFILE };
    const parsed = JSON.parse(raw) as Partial<CompanyProfile>;
    return {
      ...DEFAULT_COMPANY_PROFILE,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_COMPANY_PROFILE };
  }
}

export function saveCompanyProfile(profile: CompanyProfile): void {
  try {
    localStorage.setItem(COMPANY_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
