// Client-side image compression and PDF resolution helpers.
// Compressing local uploads keeps thumbnails crisp in preview/PDF while staying well under Firestore (1 MB) and localStorage limits.

export async function compressImageFileToDataUrl(
  file: File,
  options?: { maxDim?: number; quality?: number; preserveTransparency?: boolean }
): Promise<string> {
  const maxDim = options?.maxDim ?? 300;
  const quality = options?.quality ?? 0.8;
  const preserveTransparency = Boolean(options?.preserveTransparency);

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      if (!preserveTransparency) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      if (preserveTransparency && (file.type === 'image/png' || file.type === 'image/webp')) {
        resolve(canvas.toDataURL('image/png'));
      } else {
        resolve(canvas.toDataURL('image/jpeg', quality));
      }
    };
    img.onerror = () => reject(new Error('Formato de imagem inválido ou corrompido.'));
    img.src = rawDataUrl;
  });
}

export interface ResolvedPdfImage {
  dataUrl: string;
  format: 'JPEG' | 'PNG';
}

export async function resolveImageForPdf(
  url?: string
): Promise<ResolvedPdfImage | null> {
  const clean = (url || '').trim();
  if (!clean) return null;

  if (clean.startsWith('data:image/')) {
    const isPng = clean.startsWith('data:image/png');
    return { dataUrl: clean, format: isPng ? 'PNG' : 'JPEG' };
  }

  if (!/^https?:\/\//i.test(clean)) return null;

  // Best-effort conversion for external URLs (gracefully returns null if blocked by CORS)
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const maxDim = 320;
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dataUrl: canvas.toDataURL('image/png'), format: 'PNG' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = clean;
  });
}
