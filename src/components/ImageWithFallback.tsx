import React, { useState } from 'react';
import { Shield } from 'lucide-react';

interface ImageWithFallbackProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle = 'KOVIX07',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-white to-slate-200 border border-slate-200 text-slate-900 dark:from-[#0B1220] dark:via-[#091628] dark:to-[#060A13] dark:border-sky-200/12 dark:text-white ${className}`}
        role="img"
        aria-label={alt}
      >
        <Shield className="w-8 h-8 text-emerald-600 dark:text-[#4ADE80] mb-2 opacity-90" />
        <span className="text-sm font-semibold tracking-wide text-slate-900 dark:text-white">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
