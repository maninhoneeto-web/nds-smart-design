import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eraser, PenTool, X } from 'lucide-react';
import type { CommercialAcceptance } from '../../types/project';
import { btnPrimaryCls, btnSecondaryCls, Field, inputCls } from './UiPrimitives';

export function DigitalAcceptanceModal({
  open,
  defaultSignerName,
  existing,
  onClose,
  onSave,
}: {
  open: boolean;
  defaultSignerName: string;
  existing?: CommercialAcceptance;
  onClose: () => void;
  onSave: (acceptance: CommercialAcceptance) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [signerName, setSignerName] = useState(existing?.signerName || defaultSignerName || '');
  const [signerDocument, setSignerDocument] = useState(existing?.signerDocument || '');
  const [mode, setMode] = useState<'signature' | 'text'>(existing?.mode || 'signature');
  const [hasInk, setHasInk] = useState(Boolean(existing?.signatureDataUrl));

  useEffect(() => {
    if (!open) return;
    setSignerName(existing?.signerName || defaultSignerName || '');
    setSignerDocument(existing?.signerDocument || '');
    setMode(existing?.mode || 'signature');
    setHasInk(Boolean(existing?.signatureDataUrl));
  }, [open, existing, defaultSignerName]);

  useEffect(() => {
    if (!open || mode !== 'signature') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (existing?.signatureDataUrl) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = existing.signatureDataUrl;
    }
  }, [open, mode, existing?.signatureDataUrl]);

  if (!open) return null;

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const p = getPos(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.strokeStyle = '#0B1B34';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    setHasInk(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const handleConfirm = () => {
    const trimmed = signerName.trim();
    if (!trimmed) return;
    const signatureDataUrl =
      mode === 'signature' && hasInk && canvasRef.current
        ? canvasRef.current.toDataURL('image/png')
        : undefined;
    onSave({
      acceptedAtIso: new Date().toISOString(),
      signerName: trimmed,
      signerDocument: signerDocument.trim() || undefined,
      signatureDataUrl,
      mode: signatureDataUrl ? 'signature' : 'text',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="bg-[#0B1B34] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-sky-300" />
            <div>
              <h3 className="font-display text-sm font-bold leading-tight">
                Registrar Aceite / Assinatura Digital
              </h3>
              <p className="text-[11px] text-sky-200/90 mt-0.5">
                A assinatura é salva no projeto e aplicada automaticamente no PDF comercial.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Nome Completo do Responsável">
              <input
                className={`${inputCls} text-xs`}
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Ex.: Carlos Mendes"
              />
            </Field>
            <Field label="CPF / CNPJ (opcional)">
              <input
                className={`${inputCls} font-mono text-xs`}
                value={signerDocument}
                onChange={(e) => setSignerDocument(e.target.value)}
                placeholder="000.000.000-00"
              />
            </Field>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Forma de Confirmação</span>
              <div className="inline-flex rounded border border-slate-200 overflow-hidden text-[11px]">
                <button
                  type="button"
                  onClick={() => setMode('signature')}
                  className={`px-2.5 py-1 font-semibold cursor-pointer ${
                    mode === 'signature' ? 'bg-[#0B1B34] text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  Assinar na Tela
                </button>
                <button
                  type="button"
                  onClick={() => setMode('text')}
                  className={`px-2.5 py-1 font-semibold border-l border-slate-200 cursor-pointer ${
                    mode === 'text' ? 'bg-[#0B1B34] text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  Aceite Nominal
                </button>
              </div>
            </div>

            {mode === 'signature' ? (
              <div className="space-y-1.5">
                <div className="relative rounded-lg border-2 border-dashed border-slate-300 bg-white overflow-hidden">
                  <canvas
                    ref={canvasRef}
                    width={520}
                    height={150}
                    className="w-full h-36 touch-none cursor-crosshair block"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                  />
                  {!hasInk ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                      Desenhe a assinatura do cliente aqui
                    </div>
                  ) : null}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <Eraser className="w-3 h-3" />
                    Limpar assinatura
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                O aceite será registrado com o nome informado, documento (se preenchido) e data/hora atual.
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 flex items-center justify-end gap-2">
          <button type="button" className={btnSecondaryCls} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            disabled={!signerName.trim()}
            className={`${btnPrimaryCls} disabled:opacity-40`}
            onClick={handleConfirm}
          >
            <CheckCircle2 className="w-4 h-4" />
            Confirmar Aceite
          </button>
        </div>
      </div>
    </div>
  );
}
