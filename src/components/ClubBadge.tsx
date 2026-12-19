import React, { useState } from 'react';

interface ClubBadgeProps {
  logoUrl?: string | null;
  name: string;
  code?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ClubBadgeProps['size']>, { box: string; img: string; text: string }> = {
  xs: { box: 'w-6 h-6 rounded-md', img: 'w-4 h-4', text: 'text-[11px]' },
  sm: { box: 'w-7 h-7 rounded-lg', img: 'w-5 h-5', text: 'text-[11px]' },
  md: { box: 'w-8 h-8 rounded-lg', img: 'w-6 h-6', text: 'text-xs' },
  lg: { box: 'w-12 h-12 sm:w-14 sm:h-14 rounded-xl', img: 'w-9 h-9 sm:w-10 sm:h-10', text: 'text-sm' },
};

export const ClubBadge: React.FC<ClubBadgeProps> = ({
  logoUrl,
  name,
  code,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = SIZE_CLASSES[size];
  const fallbackLabel = (code || name.slice(0, 3)).slice(0, 4).toUpperCase();

  return (
    <span
      className={`${spec.box} bg-slate-100 border border-slate-200 dark:bg-white/[0.06] dark:border-white/[0.08] flex items-center justify-center shrink-0 overflow-hidden ${className}`}
      title={name}
    >
      {logoUrl && !imgFailed ? (
        <img
          src={logoUrl}
          alt={`Logo ${name}`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${spec.img} object-contain select-none`}
        />
      ) : (
        <span className={`${spec.text} font-mono font-semibold text-slate-800 dark:text-slate-200`}>
          {fallbackLabel}
        </span>
      )}
    </span>
  );
};
