import { formatTanggalPendek } from '../hooks/useLandingData';
import type { TrenPoint } from '../hooks/useLandingData';

const W = 640;
const H = 280;
const M = { top: 18, right: 26, bottom: 34, left: 42 };
const IW = W - M.left - M.right;
const IH = H - M.top - M.bottom;

function linePath(
  points: TrenPoint[],
  getter: (p: TrenPoint) => number | null,
  xOf: (i: number) => number,
  yOf: (v: number) => number,
): string {
  let d = '';
  let open = false;
  points.forEach((p, i) => {
    const v = getter(p);
    if (v == null) {
      open = false;
      return;
    }
    const x = xOf(i).toFixed(1);
    const y = yOf(v).toFixed(1);
    d += `${open ? ' L' : ' M'}${x},${y}`;
    open = true;
  });
  return d.trim();
}

function bandPath(
  points: TrenPoint[],
  upper: (p: TrenPoint) => number | null,
  lower: (p: TrenPoint) => number | null,
  xOf: (i: number) => number,
  yOf: (v: number) => number,
): string {
  const valid: { i: number; up: number; lo: number }[] = [];
  points.forEach((p, i) => {
    const u = upper(p);
    const l = lower(p);
    if (u != null && l != null) valid.push({ i, up: u, lo: l });
  });
  if (valid.length < 2) return '';
  const top = valid
    .map((v, idx) => `${idx === 0 ? 'M' : 'L'}${xOf(v.i).toFixed(1)},${yOf(v.up).toFixed(1)}`)
    .join(' ');
  const bottom = [...valid]
    .reverse()
    .map((v) => `L${xOf(v.i).toFixed(1)},${yOf(v.lo).toFixed(1)}`)
    .join(' ');
  return `${top} ${bottom} Z`;
}

function lastIndexWhere(points: TrenPoint[], getter: (p: TrenPoint) => number | null): number {
  for (let i = points.length - 1; i >= 0; i -= 1) {
    if (getter(points[i]) != null) return i;
  }
  return -1;
}

export function TrendChart({
  points,
  batasBahaya = 55.4,
}: {
  points: TrenPoint[];
  batasBahaya?: number;
}) {
  if (points.length < 2) {
    return <p className="chart-empty">Data tren belum tersedia.</p>;
  }

  const n = points.length;
  const xOf = (i: number) => M.left + (i / (n - 1)) * IW;

  let maxVal = batasBahaya + 8;
  points.forEach((p) => {
    [p.aktual, p.pred_h1, p.pred_h2, p.band_atas_h1, p.band_atas_h2].forEach((v) => {
      if (v != null && v > maxVal) maxVal = v;
    });
  });
  const yMax = Math.max(80, Math.ceil(maxVal / 20) * 20);
  const yOf = (v: number) => M.top + IH - (v / yMax) * IH;

  const ticks = [0, yMax * 0.2, yMax * 0.4, yMax * 0.6, yMax * 0.8, yMax];
  const labelIdxs = Array.from(
    new Set([0, Math.round((n - 1) * 0.25), Math.round((n - 1) * 0.5), Math.round((n - 1) * 0.75), n - 1]),
  );

  const pathAktual = linePath(points, (p) => p.aktual, xOf, yOf);
  const pathH1 = linePath(points, (p) => p.pred_h1, xOf, yOf);
  const pathH2 = linePath(points, (p) => p.pred_h2, xOf, yOf);
  const bandH1 = bandPath(points, (p) => p.band_atas_h1, (p) => p.band_bawah_h1, xOf, yOf);

  const lastActualIdx = lastIndexWhere(points, (p) => p.aktual);
  const lastActualVal = lastActualIdx >= 0 ? points[lastActualIdx].aktual : null;

  return (
    <svg
      className="trend-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Grafik garis PM2.5 aktual dan prediksi H+1 serta H+2 dengan ambang 55,4 mikrogram per meter kubik"
    >
      <g className="chart-grid">
        {ticks.map((t) => {
          const y = yOf(t);
          return (
            <g key={t}>
              <line x1={M.left} x2={W - M.right} y1={y} y2={y} className="chart-gridline" />
              <text x={M.left - 9} y={y + 3} textAnchor="end" className="chart-axis-text">
                {Math.round(t)}
              </text>
            </g>
          );
        })}
      </g>

      {bandH1 && <path d={bandH1} className="chart-band" />}

      <line
        x1={M.left}
        x2={W - M.right}
        y1={yOf(batasBahaya)}
        y2={yOf(batasBahaya)}
        className="chart-threshold"
      />
      <g className="chart-threshold-label">
        <rect
          x={W - M.right - 112}
          y={yOf(batasBahaya) - 19}
          width={112}
          height={16}
          rx={3}
          className="chart-threshold-bg"
        />
        <text x={W - M.right - 6} y={yOf(batasBahaya) - 7} textAnchor="end">
          Ambang 55,4
        </text>
      </g>

      {pathH2 && <path d={pathH2} className="chart-line chart-line--h2" />}
      {pathH1 && <path d={pathH1} className="chart-line chart-line--h1" />}
      {pathAktual && <path d={pathAktual} className="chart-line chart-line--aktual" />}

      {lastActualIdx >= 0 && lastActualVal != null && (
        <g>
          <circle cx={xOf(lastActualIdx)} cy={yOf(lastActualVal)} r={4} className="chart-dot" />
          <line
            x1={xOf(lastActualIdx)}
            x2={xOf(lastActualIdx)}
            y1={M.top}
            y2={M.top + IH}
            className="chart-now-line"
          />
          <text x={xOf(lastActualIdx)} y={M.top - 5} textAnchor="middle" className="chart-now-label">
            hari ini
          </text>
        </g>
      )}

      <g>
        {labelIdxs.map((i) => (
          <text key={i} x={xOf(i)} y={H - 11} textAnchor="middle" className="chart-axis-text">
            {formatTanggalPendek(points[i].tanggal)}
          </text>
        ))}
      </g>
    </svg>
  );
}
