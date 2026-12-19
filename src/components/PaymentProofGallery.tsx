import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Loader2, Maximize2, X } from 'lucide-react';
import { authFetch } from '../lib/firebase';

interface PaymentProofGalleryProps {
  paymentId: number;
  count: number;
  reference?: string;
  compact?: boolean;
}

export const PaymentProofGallery: React.FC<PaymentProofGalleryProps> = ({
  paymentId,
  count,
  reference,
  compact = false,
}) => {
  const [urls, setUrls] = useState<(string | null)[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!count || count <= 0) {
      setUrls([]);
      return;
    }

    let cancelled = false;
    const objectUrls: string[] = [];
    setLoading(true);
    setError(null);

    Promise.all(
      Array.from({ length: count }).map(async (_, idx) => {
        const res = await authFetch(`/api/payments/${paymentId}/proof/${idx}`);
        if (!res.ok) {
          throw new Error('Impossible de charger une capture.');
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        objectUrls.push(url);
        return url;
      })
    )
      .then((loaded) => {
        if (!cancelled) {
          setUrls(loaded);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erreur de chargement.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      for (const u of objectUrls) {
        URL.revokeObjectURL(u);
      }
    };
  }, [paymentId, count]);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIndex(null);
      if (e.key === 'ArrowRight') setActiveIndex((prev) => (prev === null ? null : (prev + 1) % urls.length));
      if (e.key === 'ArrowLeft')
        setActiveIndex((prev) => (prev === null ? null : (prev - 1 + urls.length) % urls.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, urls.length]);

  if (!count || count <= 0) {
    return (
      <div className="inline-flex items-center gap-2 text-[14px] text-secondary-ink italic">
        <ImageIcon className="w-4 h-4 opacity-70" />
        <span>Aucune capture jointe</span>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="inline-flex items-center gap-2 text-[14px] text-secondary-ink py-2">
        <Loader2 className="w-4 h-4 animate-spin text-neon-green" />
        <span>Chargement des captures ({count})...</span>
      </div>
    );
  }

  if (error) {
    return <div className="text-[14px] text-rose-700 dark:text-rose-300">{error}</div>;
  }

  return (
    <>
      <div className="flex flex-wrap gap-3">
        {urls.map((src, idx) =>
          src ? (
            <button
              key={`${paymentId}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`group relative overflow-hidden rounded-xl border border-slate-300 dark:border-sky-200/20 bg-slate-100 dark:bg-[#070C17] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D4AF37] ${
                compact ? 'w-20 h-20' : 'w-28 h-28 sm:w-32 sm:h-32'
              }`}
              title={`Agrandir la capture ${idx + 1}`}
            >
              <img
                src={src}
                alt={`Preuve dépôt MTN MoMo ${idx + 1}`}
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                <Maximize2 className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </span>
              <span className="absolute bottom-1 left-1 right-1 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-mono font-bold text-white text-center">
                #{idx + 1}
              </span>
            </button>
          ) : null
        )}
      </div>

      {activeIndex !== null && urls[activeIndex] && (
        <div
          className="fixed inset-0 z-[100] bg-black/88 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Aperçu de la capture de paiement"
        >
          <div
            className="relative max-w-4xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-white px-2">
              <div className="text-[15px] font-bold">
                Preuve #{activeIndex + 1} / {urls.length}
                {reference ? ` · ${reference}` : ''}
              </div>
              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                aria-label="Fermer l’aperçu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative w-full max-h-[80vh] flex items-center justify-center">
              {urls.length > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex - 1 + urls.length) % urls.length)}
                  className="absolute left-2 p-2.5 rounded-full bg-black/65 hover:bg-black/85 text-white cursor-pointer z-10"
                  aria-label="Capture précédente"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <img
                src={urls[activeIndex] || ''}
                alt={`Capture plein écran ${activeIndex + 1}`}
                className="max-h-[78vh] max-w-full rounded-xl border border-white/20 object-contain shadow-2xl bg-black"
              />

              {urls.length > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex + 1) % urls.length)}
                  className="absolute right-2 p-2.5 rounded-full bg-black/65 hover:bg-black/85 text-white cursor-pointer z-10"
                  aria-label="Capture suivante"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
