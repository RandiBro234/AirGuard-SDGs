import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const base = (props: IconProps) => ({
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...props,
});

export const IconArrowRight = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 12h15" />
    <path d="m13 6 6 6-6 6" />
  </svg>
);

export const IconArrowUpRight = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M7 17 17 7" />
    <path d="M8 7h9v9" />
  </svg>
);

export const IconLeaf = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M5 19c8 0 14-5 14-14-8 0-14 5-14 14Z" />
    <path d="M5 19c3-5 7-8 11-10" />
  </svg>
);

export const IconWind = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 8h11a3 3 0 1 0-3-3" />
    <path d="M3 12h16a3 3 0 1 1-3 3" />
    <path d="M3 16h7" />
  </svg>
);

export const IconPin = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z" />
    <circle cx="12" cy="10" r="2.4" />
  </svg>
);

export const IconBell = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" />
    <path d="M10 19a2.2 2.2 0 0 0 4 0" />
  </svg>
);

export const IconActivity = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 12h4l2.5-7 5 14 2.5-7h4" />
  </svg>
);

export const IconLayers = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
    <path d="m3 13 9 5 9-5" />
    <path d="m3 17 9 5 9-5" />
  </svg>
);

export const Spark = ({ className = '' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 40 40" aria-hidden="true" fill="none">
    <path d="M20 4v32M4 20h32M8.7 8.7l22.6 22.6M31.3 8.7 8.7 31.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    <circle cx="20" cy="20" r="4.2" fill="currentColor" />
  </svg>
);

export function ContourBackdrop({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 560 560" aria-hidden="true" fill="none">
      <g stroke="#0F5C5C" strokeWidth="1.1">
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const s = 1 - i * 0.13;
          return (
            <g key={i} transform={`translate(280 280) scale(${s}) translate(-280 -280)`} opacity={0.12 - i * 0.012}>
              <path d="M284 50C370 44 462 106 474 196c12 94-56 182-152 216-86 30-196 4-244-80-52-90-12-206 84-252 40-19 82-34 122-30Z" />
              <path d="M276 86c76-6 146 48 156 126 10 76-51 142-127 168-70 23-159 2-196-66-40-73-10-164 68-200 32-15 66-31 99-28Z" />
            </g>
          );
        })}
      </g>
      <g stroke="#0F5C5C" strokeWidth="1" strokeLinecap="round" opacity="0.28">
        <path d="M64 132c34-36 84-48 124-26" />
        <path d="M48 156c40-46 96-58 142-32" />
        <path d="M430 430c-20 24-48 36-78 36" />
        <path d="M444 446c-24 30-56 44-90 44" />
      </g>
      <g fill="#0F5C5C" opacity="0.35">
        <circle cx="86" cy="94" r="2.2" />
        <circle cx="482" cy="368" r="2.2" />
        <circle cx="474" cy="122" r="1.8" />
        <circle cx="70" cy="440" r="1.8" />
      </g>
      <g stroke="#0F5C5C" strokeWidth="1" opacity="0.3">
        <path d="M86 84v20M76 94h20" />
        <path d="M474 358v20M464 368h20" />
      </g>
    </svg>
  );
}

export function HeroScribbleLeft() {
  return (
    <svg className="hero-scribble hero-scribble--left" viewBox="0 0 120 80" aria-hidden="true" fill="none">
      <path d="M6 46c18-28 46-36 74-24 12 5 22 13 32 24" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M18 66c20-20 44-28 68-20 10 4 18 9 26 16" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.55" />
      <path d="M32 12c6 2 10 6 12 12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function HeroScribbleRight() {
  return (
    <svg className="hero-scribble hero-scribble--right" viewBox="0 0 120 90" aria-hidden="true" fill="none">
      <path d="M12 70c25-34 52-46 94-38" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M22 78c22-24 44-34 76-32" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.55" />
      <path d="M92 14v24M80 26h24" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}
