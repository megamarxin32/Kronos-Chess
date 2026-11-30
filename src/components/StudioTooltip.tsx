import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';

interface StudioTooltipProps {
  title: string;
  description: string;
  delayMs?: number;
  className?: string;
  children: React.ReactNode;
}

export const StudioTooltip: React.FC<StudioTooltipProps> = ({
  title,
  description,
  delayMs = 3000,
  className = 'inline-flex',
  children,
}) => {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; placement: 'top' | 'bottom' }>({
    left: 0,
    top: 0,
    placement: 'top',
  });

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hideTooltip = useCallback(() => {
    clearTimer();
    setVisible(false);
  }, [clearTimer]);

  const computePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipW = 280;
    const margin = 12;
    const rawLeft = rect.left + rect.width / 2 - tooltipW / 2;
    const clampedLeft = Math.max(margin, Math.min(window.innerWidth - tooltipW - margin, rawLeft));
    const showBelow = rect.top < 140;
    setCoords({
      left: clampedLeft,
      top: showBelow ? rect.bottom + 8 : rect.top - 8,
      placement: showBelow ? 'bottom' : 'top',
    });
  }, []);

  const handleMouseEnter = () => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      computePosition();
      setVisible(true);
    }, delayMs);
  };

  useEffect(() => {
    if (!visible) return;
    const handleScrollOrResize = () => hideTooltip();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [visible, hideTooltip]);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  return (
    <span
      ref={triggerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={hideTooltip}
      onMouseDown={hideTooltip}
      className={className}
    >
      {children}
      {visible &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              width: '280px',
              transform: coords.placement === 'top' ? 'translateY(-100%)' : 'translateY(0)',
            }}
            className="pointer-events-none fixed z-[140] rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--bg-elevated)] p-3 text-left shadow-2xl"
          >
            <div className="flex items-start gap-2">
              <HelpCircle className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                  {title}
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {description}
                </p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </span>
  );
};
