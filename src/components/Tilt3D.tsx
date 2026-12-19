import React, { useRef } from 'react';

interface Tilt3DProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  maxTilt?: number;
  className?: string;
  glow?: boolean;
}

/**
 * Hardware-accelerated 3D perspective tilt wrapper with cursor-tracked specular sheen.
 * Mutates CSS custom properties directly via rAF so React never re-renders on pointer move.
 */
export const Tilt3D: React.FC<Tilt3DProps> = ({
  children,
  maxTilt = 4.5,
  className = '',
  glow = true,
  ...rest
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const rx = (0.5 - py) * 2 * maxTilt;
    const ry = (px - 0.5) * 2 * maxTilt;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty('--tilt-rx', `${rx.toFixed(2)}deg`);
      el.style.setProperty('--tilt-ry', `${ry.toFixed(2)}deg`);
      el.style.setProperty('--tilt-gx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--tilt-gy', `${(py * 100).toFixed(1)}%`);
      el.style.setProperty('--tilt-active', '1');
    });
  };

  const handlePointerLeave = () => {
    const el = ref.current;
    if (!el) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--tilt-active', '0');
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`tilt-3d-surface ${glow ? 'tilt-3d-glow' : ''} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};
