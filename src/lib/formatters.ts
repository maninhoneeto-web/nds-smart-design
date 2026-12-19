export function formatBRL(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return safe.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatNumberBR(val: number, decimals = 1): string {
  const safe = Number.isFinite(val) ? val : 0;
  return safe.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatIntBR(val: number): string {
  const safe = Number.isFinite(val) ? Math.round(val) : 0;
  return safe.toLocaleString('pt-BR');
}

/**
 * Converte data ISO (YYYY-MM-DD ou ISO timestamp) para o padrão brasileiro DD/MM/AAAA
 * sem sofrer deslocamento de fuso horário.
 */
export function formatDateBR(raw?: string | null): string {
  if (!raw) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (match) {
    const [, year, month, day] = match;
    return `${day}/${month}/${year}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('pt-BR');
}

/**
 * Arredondamento único e seguro para compra de cabos (em metros inteiros para cima),
 * eliminando artefatos de ponto flutuante como 927.0000000001 virar 928.
 */
export function roundUpCableMeters(rawMeters: number): number {
  if (!Number.isFinite(rawMeters) || rawMeters <= 0) return 0;
  return Math.ceil(Math.round(rawMeters * 100) / 100);
}

export function formatMetersBR(rawMeters: number, decimals = 0): string {
  return `${formatNumberBR(rawMeters, decimals)} m`;
}

export function formatWattsBR(val: number, decimals = 1): string {
  return `${formatNumberBR(val, decimals)} W`;
}

export function formatTBBR(val: number, decimals = 1): string {
  return `${formatNumberBR(val, decimals)} TB`;
}

export function formatMbpsBR(val: number, decimals = 0): string {
  return `${formatNumberBR(val, decimals)} Mbps`;
}

export function formatPctBR(val: number, decimals = 0): string {
  return `${formatNumberBR(val, decimals)}%`;
}

/**
 * Formata a contagem de discos deixando explícito se é o total com múltiplos NVRs.
 */
export function formatDiskAllocation(
  recommendedDiskCount: number,
  diskCapacityTB: number,
  nvrCount: number
): string {
  const cap = `${formatIntBR(diskCapacityTB)} TB`;
  if (nvrCount <= 1) {
    return `${formatIntBR(recommendedDiskCount)}× ${cap}`;
  }
  const perNvr = Math.ceil(recommendedDiskCount / nvrCount);
  const even = recommendedDiskCount % nvrCount === 0;
  return `${formatIntBR(recommendedDiskCount)}× ${cap} no total (${even ? `${perNvr}` : `~${perNvr}`}/NVR)`;
}
