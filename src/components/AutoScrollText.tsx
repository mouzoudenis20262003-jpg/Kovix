import React, { useEffect, useRef, useState } from 'react';

interface AutoScrollTextProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  /** Reading speed in pixels per second (default: 36 px/s) */
  speedPxPerSec?: number;
  /** Optional accessible title showing full text */
  title?: string;
  /** Render as inline-block span or block div */
  as?: 'div' | 'span';
}

/**
 * Automatically scrolls overflowing text smoothly back-and-forth (ping-pong)
 * with start/end reading pauses so truncated text is always readable in full.
 * Static when it fits within its container.
 */
export const AutoScrollText: React.FC<AutoScrollTextProps> = ({
  children,
  className = '',
  innerClassName = '',
  speedPxPerSec = 36,
  title,
  as = 'div',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLSpanElement | null>(null);
  const [overflowPx, setOverflowPx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const measure = () => {
      const containerW = container.clientWidth;
      const contentW = content.scrollWidth;
      const diff = Math.ceil(contentW - containerW);
      setOverflowPx(diff > 4 ? diff + 12 : 0);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    ro.observe(content);

    let cancelled = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }

    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [children]);

  const isScrolling = overflowPx > 0;
  // Minimum 5.5s cycle so even short overflows glide comfortably; add pause overhead
  const travelSeconds = overflowPx / Math.max(18, speedPxPerSec);
  const durationSec = Math.max(5.5, travelSeconds * 2 + 2.8);

  const cssVars = isScrolling
    ? ({
        '--marquee-shift': `-${overflowPx}px`,
        '--marquee-duration': `${durationSec.toFixed(2)}s`,
      } as React.CSSProperties)
    : undefined;

  const Wrapper = as === 'span' ? 'span' : 'div';
  const baseWrapperClass =
    as === 'span'
      ? `block min-w-0 w-full overflow-hidden whitespace-nowrap align-bottom ${className}`
      : `min-w-0 w-full overflow-hidden whitespace-nowrap ${className}`;

  return (
    <Wrapper
      ref={containerRef as React.RefObject<HTMLDivElement & HTMLSpanElement>}
      title={title}
      onMouseEnter={() => {
        if (isScrolling) setPaused(true);
      }}
      onMouseLeave={() => {
        if (isScrolling) setPaused(false);
      }}
      className={`${baseWrapperClass} ${isScrolling ? 'kovix-marquee-mask' : ''}`}
    >
      <span
        ref={contentRef}
        style={cssVars}
        className={`inline-flex items-center whitespace-nowrap ${
          isScrolling ? 'kovix-marquee-track' : ''
        } ${paused ? 'kovix-marquee-paused' : ''} ${innerClassName}`}
      >
        {children}
      </span>
    </Wrapper>
  );
};
