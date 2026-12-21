import React, { useEffect, useRef, useState } from 'react';

interface KpiCardProps {
  value: number | null;
  decimals?: number;
  suffix?: string;
  unit?: string;
  label: string;
  isAlert?: boolean;
  tooltipText?: string;
  delayMs?: number;
  reducedMotion?: boolean;
}

function useCountUp(target: number | null, reducedMotion: boolean, start: boolean): number | null {
  const [display, setDisplay] = useState<number | null>(target === null ? null : 0);
  const prevRef = useRef<number>(0);

  useEffect(() => {
    if (target === null) {
      setDisplay(null);
      return;
    }
    if (!start) return;
    if (reducedMotion) {
      prevRef.current = target;
      setDisplay(target);
      return;
    }
    const from = prevRef.current;
    const to = target;
    if (Math.abs(to - from) < 0.0001) {
      setDisplay(to);
      return;
    }
    const startTime = performance.now();
    const duration = 520;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * ease);
      if (t < 1) frame = requestAnimationFrame(tick);
      else prevRef.current = to;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, reducedMotion, start]);

  return display;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  value,
  decimals = 1,
  suffix = '',
  unit,
  label,
  isAlert,
  tooltipText,
  delayMs = 0,
  reducedMotion = false,
}) => {
  const [tipOpen, setTipOpen] = useState(false);
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (inView || !ref.current) return;
    const el = ref.current;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);

  const animated = useCountUp(value, reducedMotion, inView);
  const text =
    animated === null || Number.isNaN(animated)
      ? '—'
      : animated.toLocaleString('id-ID', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        });

  return (
    <div
      ref={ref}
      className="hero-kpi-card hero-anim"
      style={{ animationDelay: `${delayMs}ms` }}
      onMouseLeave={() => setTipOpen(false)}
    >
      <div className="hero-kpi-card__top">
        <div className={`hero-kpi-card__val mono${isAlert ? ' is-alert' : ''}`}>
          {text}
          {suffix}
          {unit && <span className="hero-kpi-card__unit">{unit}</span>}
        </div>
        {tooltipText && (
          <div className="hero-kpi-tip-wrap">
            <button
              type="button"
              className="hero-kpi-tip-btn"
              aria-label={`Info ambang ${label}: ${tooltipText}`}
              aria-expanded={tipOpen}
              title={tooltipText}
              onClick={() => setTipOpen((v) => !v)}
              onFocus={() => setTipOpen(true)}
              onBlur={() => setTipOpen(false)}
            >
              ?
            </button>
            {tipOpen && (
              <div className="hero-kpi-popover" role="tooltip">
                {tooltipText}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="hero-kpi-card__label">{label}</div>
    </div>
  );
};
