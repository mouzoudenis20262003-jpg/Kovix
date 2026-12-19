import React, { useEffect, useState } from 'react';
import { Brain, Check, Play, RotateCw } from 'lucide-react';
import { AutoScrollText } from './AutoScrollText';

interface ColoredProseProps {
  text: string;
  homeName?: string;
  awayName?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'sky';
  compact?: boolean;
  className?: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function trimVerboseProse(raw: string, maxSentences = 2): string {
  if (!raw) return '';
  const sentences = raw
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= maxSentences) return raw;
  return sentences.slice(0, maxSentences).join(' ');
}

export const ColoredProse: React.FC<ColoredProseProps> = ({
  text,
  homeName,
  awayName,
  tone = 'default',
  compact = false,
  className = '',
}) => {
  const source = compact ? trimVerboseProse(text, 2) : text;

  const baseToneClass =
    tone === 'emerald'
      ? 'text-slate-900 dark:text-white'
      : tone === 'amber'
      ? 'text-slate-900 dark:text-white'
      : tone === 'sky'
      ? 'text-slate-900 dark:text-white'
      : 'text-slate-900 dark:text-white';

  const partsToMatch: string[] = [
    String.raw`\d+(?:[.,]\d+)?%`,
    String.raw`(?:BTTS\s+(?:Oui|Non)|Plus\s+de\s+\d+[.,]\d+\s+buts?|Moins\s+de\s+\d+[.,]\d+\s+buts?|Double\s+Chance|Remboursé\s+si\s+nul|1ère\s+MT|DNB\s+[12]|1X|X2)`,
    String.raw`(?:Cote|Fair)\s+\d+(?:[.,]\d+)?`,
    String.raw`(?:Elo\s+\d+|\d+(?:[.,]\d+)?\s+but\(s\)|λ\s*\d+(?:[.,]\d+)?)`,
    String.raw`\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?%?(?:\s*\/\s*\d+(?:[.,]\d+)?%?)?`,
  ];

  if (homeName && homeName.trim().length >= 3) {
    partsToMatch.unshift(escapeRegExp(homeName.trim()));
  }
  if (awayName && awayName.trim().length >= 3) {
    partsToMatch.unshift(escapeRegExp(awayName.trim()));
  }

  const regex = new RegExp(`(${partsToMatch.join('|')})`, 'gi');
  const tokens = source.split(regex).filter((t) => t !== '');

  return (
    <span className={`font-semibold ${baseToneClass} ${className}`}>
      {tokens.map((tok, idx) => {
        const lower = tok.toLowerCase();
        if (homeName && lower === homeName.trim().toLowerCase()) {
          return (
            <span key={idx} className="text-sky-700 dark:text-sky-300 font-extrabold">
              {tok}
            </span>
          );
        }
        if (awayName && lower === awayName.trim().toLowerCase()) {
          return (
            <span key={idx} className="text-amber-700 dark:text-amber-300 font-extrabold">
              {tok}
            </span>
          );
        }
        if (/^\d+(?:[.,]\d+)?%$/.test(tok)) {
          const num = parseFloat(tok.replace(',', '.'));
          const color =
            num >= 60
              ? 'text-[#007A40] bg-emerald-100 dark:text-[#00FF85] dark:bg-[#00FF85]/15'
              : num >= 50
              ? 'text-amber-800 bg-amber-100 dark:text-[#D4AF37] dark:bg-[#D4AF37]/20'
              : 'text-sky-800 bg-sky-100 dark:text-sky-300 dark:bg-sky-500/15';
          return (
            <span key={idx} className={`font-mono tabular-nums font-bold px-1.5 py-0.5 rounded ${color}`}>
              {tok}
            </span>
          );
        }
        if (/^(?:Cote|Fair)\s+\d/i.test(tok)) {
          return (
            <span
              key={idx}
              className="font-mono tabular-nums font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-[#D4AF37]/20 dark:text-[#D4AF37]"
            >
              {tok}
            </span>
          );
        }
        if (/^(?:BTTS|Plus|Moins|Double|Remboursé|1ère|DNB|1X|X2)/i.test(tok)) {
          return (
            <span
              key={idx}
              className="text-violet-800 bg-violet-100 dark:text-violet-200 dark:bg-violet-500/20 font-extrabold px-1.5 py-0.5 rounded"
            >
              {tok}
            </span>
          );
        }
        if (/^(?:Elo|λ|\d+(?:[.,]\d+)?\s+but)/i.test(tok) || /\//.test(tok)) {
          return (
            <span key={idx} className="font-mono tabular-nums text-cyan-700 dark:text-cyan-300 font-bold">
              {tok}
            </span>
          );
        }
        return <React.Fragment key={idx}>{tok}</React.Fragment>;
      })}
    </span>
  );
};

interface AiScanTriggerBarProps {
  matchLabel: string;
  recommendedSelection?: string;
  recommendedProbability?: number | null;
  onScanComplete?: () => void;
  buttonLabel?: string;
}

const SCAN_ENGINES = [
  { label: 'Dixon-Coles', color: 'text-emerald-700 dark:text-[#4ADE80]' },
  { label: 'Glicko-2', color: 'text-sky-700 dark:text-sky-300' },
  { label: 'Momentum', color: 'text-violet-700 dark:text-violet-300' },
  { label: 'Proxy xG', color: 'text-cyan-700 dark:text-cyan-300' },
  { label: 'Monte Carlo 10k', color: 'text-amber-700 dark:text-[#FACC15]' },
  { label: 'Shin Marché', color: 'text-emerald-800 dark:text-emerald-300' },
  { label: 'Fatigue / Enjeu', color: 'text-rose-700 dark:text-rose-300' },
  { label: 'NegBin / xG FPL', color: 'text-sky-800 dark:text-cyan-200' },
];

export const AiScanTriggerBar: React.FC<AiScanTriggerBarProps> = ({
  matchLabel,
  recommendedSelection,
  recommendedProbability,
  onScanComplete,
  buttonLabel = 'Analyser ce match (IA)',
}) => {
  const [scanning, setScanning] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [justFinished, setJustFinished] = useState(false);

  useEffect(() => {
    if (!scanning) return;
    let current = 0;
    const stepTimer = window.setInterval(() => {
      current += 1;
      if (current < SCAN_ENGINES.length) {
        setStepIdx(current);
      }
    }, 85);

    const endTimer = window.setTimeout(() => {
      window.clearInterval(stepTimer);
      setScanning(false);
      setJustFinished(true);
      onScanComplete?.();
    }, 560);

    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(endTimer);
    };
  }, [scanning, onScanComplete]);

  const handleLaunch = () => {
    setJustFinished(false);
    setStepIdx(0);
    setScanning(true);
  };

  return (
    <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-emerald-50 via-white to-sky-50 dark:from-[#071D1A] dark:via-[#0B172B] dark:to-[#0A1324] border border-emerald-300 dark:border-emerald-400/45 p-4 sm:p-5 card-3d">
      {scanning && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#22C55E]/30 to-transparent animate-kovix-sweep"
        />
      )}

      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5 text-[18px] sm:text-[20px]">
            <Brain className={`w-6 h-6 shrink-0 text-neon-green ${scanning ? 'animate-spin' : ''}`} />
            <div className="min-w-0 flex-1">
              <AutoScrollText className="font-display font-bold text-[var(--text-primary)]" title={matchLabel}>
                {matchLabel}
              </AutoScrollText>
            </div>
            {recommendedSelection && (
              <span className="typo-badge rounded-md bg-emerald-100 border border-emerald-300 text-[#007A40] dark:bg-[#00FF85]/15 dark:border-[#00FF85]/40 dark:text-[#00FF85]">
                Top : {recommendedSelection}{' '}
                {recommendedProbability ? `(${recommendedProbability.toFixed(0)}%)` : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px]">
            {SCAN_ENGINES.map((eng, idx) => {
              const active = scanning && idx <= stepIdx;
              return (
                <span
                  key={eng.label}
                  className={`font-semibold transition-opacity duration-150 ${
                    scanning
                      ? active
                        ? `${eng.color} opacity-100`
                        : 'text-muted-ink opacity-50'
                      : `${eng.color} opacity-100`
                  }`}
                >
                  {eng.label}
                  {idx < SCAN_ENGINES.length - 1 ? <span className="text-muted-ink ml-2">·</span> : null}
                </span>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleLaunch}
          disabled={scanning}
          className={`btn-3d btn-3d-sheen typo-btn inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
            scanning
              ? 'btn-3d-sky opacity-90'
              : 'btn-3d-emerald'
          }`}
        >
          {scanning ? (
            <>
              <RotateCw className="w-4 h-4 animate-spin" />
              <span>Calcul 8 modèles...</span>
            </>
          ) : justFinished ? (
            <>
              <Check className="w-4 h-4" />
              <span>Analyse prête · Relancer</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" />
              <span>{buttonLabel}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
