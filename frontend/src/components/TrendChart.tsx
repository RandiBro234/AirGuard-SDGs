import React, { useMemo, useState } from 'react';
import {
  ALERT_THRESHOLD,
  ProyeksiPoint,
  TrenLinePoint,
  formatPm25,
  formatSumbuTanggal,
  formatTanggalPendek,
} from '../hooks/useLandingData';

const W = 720;
const H = 260;
const PAD = { top: 22, right: 20, bottom: 32, left: 42 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

function buildLinePath(
  pts: Array<{ x: number; y: number | null }>
): string {
  let d = '';
  let open = false;
  for (const pt of pts) {
    if (pt.y === null || Number.isNaN(pt.y)) {
      open = false;
      continue;
    }
    d += `${open ? 'L' : 'M'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    open = true;
  }
  return d;
}

function buildBandPath(
  pts: Array<{ x: number; lo: number | null; hi: number | null }>
): string {
  const valid = pts.filter(
    (p): p is { x: number; lo: number; hi: number } =>
      p.lo !== null && p.hi !== null && !Number.isNaN(p.lo) && !Number.isNaN(p.hi)
  );
  if (valid.length < 2) return '';
  const top = valid.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.hi.toFixed(1)}`).join('');
  const bottom = [...valid]
    .reverse()
    .map((p) => `L${p.x.toFixed(1)},${p.lo.toFixed(1)}`)
    .join('');
  return `${top}${bottom}Z`;
}

interface TrendChartProps {
  points: TrenLinePoint[];
  tanggalObservasi?: string | null;
  batasBahaya?: number;
}

export const TrendChart: React.FC<TrendChartProps> = ({
  points,
  tanggalObservasi,
  batasBahaya = ALERT_THRESHOLD,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const computed = useMemo(() => {
    if (!points.length) return null;
    let maxVal = batasBahaya * 1.15;
    for (const p of points) {
      for (const v of [p.aktual, p.pred_h1, p.pred_h2, p.band_atas_h1]) {
        if (v !== null && v !== undefined && v > maxVal) maxVal = v;
      }
    }
    const yMax = Math.ceil(maxVal / 10) * 10;
    const xAt = (i: number) =>
      PAD.left + (points.length === 1 ? PLOT_W / 2 : (i / (points.length - 1)) * PLOT_W);
    const yAt = (v: number | null | undefined) =>
      v === null || v === undefined ? null : PAD.top + (1 - Math.max(0, v) / yMax) * PLOT_H;

    const aktualPath = buildLinePath(
      points.map((p, i) => ({ x: xAt(i), y: yAt(p.aktual) }))
    );
    const h1Path = buildLinePath(
      points.map((p, i) => ({ x: xAt(i), y: yAt(p.pred_h1) }))
    );
    const h2Path = buildLinePath(
      points.map((p, i) => ({ x: xAt(i), y: yAt(p.pred_h2) }))
    );
    const bandPath = buildBandPath(
      points.map((p, i) => ({
        x: xAt(i),
        lo: yAt(p.band_bawah_h1),
        hi: yAt(p.band_atas_h1),
      }))
    );

    const todayIdx = tanggalObservasi
      ? points.findIndex((p) => p.tanggal === tanggalObservasi)
      : -1;

    const yTicks = [0, Math.round(yMax * 0.33), Math.round(yMax * 0.66), yMax];
    const xTickStep = Math.max(1, Math.floor(points.length / 5));
    const xTicks: number[] = [];
    for (let i = 0; i < points.length; i += xTickStep) xTicks.push(i);
    const lastIdx = points.length - 1;
    if (xTicks[xTicks.length - 1] !== lastIdx) {
      if (lastIdx - xTicks[xTicks.length - 1] < Math.max(2, Math.floor(xTickStep * 0.6))) {
        xTicks[xTicks.length - 1] = lastIdx;
      } else {
        xTicks.push(lastIdx);
      }
    }

    return { yMax, xAt, yAt, aktualPath, h1Path, h2Path, bandPath, todayIdx, yTicks, xTicks };
  }, [points, tanggalObservasi, batasBahaya]);

  if (!computed) {
    return <div className="state-msg">Belum ada data tren harian.</div>;
  }

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const thresholdY = computed.yAt(batasBahaya)!;

  return (
    <div>
      <div className="chart-legend">
        <span className="chart-legend__item">
          <span className="chart-legend__line" style={{ background: '#102028', height: 2.5 }} />
          Aktual
        </span>
        <span className="chart-legend__item">
          <span
            className="chart-legend__line"
            style={{ borderTop: '2px dashed #0f5c5c', height: 0 }}
          />
          Prediksi H+1
        </span>
        <span className="chart-legend__item">
          <span
            className="chart-legend__line"
            style={{ borderTop: '2px dotted #7a898d', height: 0 }}
          />
          Prediksi H+2
        </span>
        <span className="chart-legend__item">
          <span
            className="chart-legend__line"
            style={{ background: 'rgba(15, 92, 92, 0.2)', height: 8, borderRadius: 2 }}
          />
          Pita ketidakpastian H+1
        </span>
        <span className="chart-legend__item">
          <span
            className="chart-legend__line"
            style={{ borderTop: '1.5px dashed #c43d1e', height: 0 }}
          />
          Ambang 55,4 µg/m³
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Grafik tren PM2.5 aktual dan prediksi H+1 serta H+2"
        style={{ width: '100%', height: 'auto' }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal Y grid */}
        {computed.yTicks.map((tick) => {
          const ty = computed.yAt(tick)!;
          return (
            <g key={tick}>
              <line
                x1={PAD.left}
                y1={ty}
                x2={W - PAD.right}
                y2={ty}
                stroke="#e0e7e5"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={ty + 3}
                textAnchor="end"
                fontSize={9}
                fontFamily="var(--font-mono)"
                fill="#7a898d"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Uncertainty band */}
        {computed.bandPath && (
          <path d={computed.bandPath} fill="rgba(15, 92, 92, 0.12)" stroke="none" />
        )}

        {/* Alert threshold 55.4 */}
        <line
          x1={PAD.left}
          y1={thresholdY}
          x2={W - PAD.right}
          y2={thresholdY}
          stroke="#c43d1e"
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
        <text
          x={W - PAD.right - 4}
          y={thresholdY - 5}
          textAnchor="end"
          fontSize={9}
          fontFamily="var(--font-mono)"
          fontWeight={600}
          fill="#c43d1e"
        >
          Ambang 55,4 µg/m³
        </text>

        {/* Hari ini marker */}
        {computed.todayIdx >= 0 && (
          <g>
            <line
              x1={computed.xAt(computed.todayIdx)}
              y1={PAD.top}
              x2={computed.xAt(computed.todayIdx)}
              y2={H - PAD.bottom}
              stroke="#0f5c5c"
              strokeOpacity={0.5}
              strokeDasharray="3 3"
            />
            <text
              x={computed.xAt(computed.todayIdx)}
              y={PAD.top - 6}
              textAnchor="middle"
              fontSize={9}
              fontFamily="var(--font-mono)"
              fontWeight={600}
              fill="#0f5c5c"
            >
              hari ini
            </text>
          </g>
        )}

        {/* Series paths */}
        <path
          d={computed.h2Path}
          fill="none"
          stroke="#7a898d"
          strokeWidth={1.8}
          strokeDasharray="2 3"
        />
        <path
          d={computed.h1Path}
          fill="none"
          stroke="#0f5c5c"
          strokeWidth={2}
          strokeDasharray="5 4"
        />
        <path
          d={computed.aktualPath}
          fill="none"
          stroke="#102028"
          strokeWidth={2.2}
        />

        {/* X axis labels */}
        {computed.xTicks.map((idx) => (
          <text
            key={idx}
            x={computed.xAt(idx)}
            y={H - 10}
            textAnchor="middle"
            fontSize={9}
            fontFamily="var(--font-mono)"
            fill="#7a898d"
          >
            {formatSumbuTanggal(points[idx].tanggal)}
          </text>
        ))}

        {/* Hover line & invisible hit bands */}
        {hoverIdx !== null && (
          <line
            x1={computed.xAt(hoverIdx)}
            y1={PAD.top}
            x2={computed.xAt(hoverIdx)}
            y2={H - PAD.bottom}
            stroke="#102028"
            strokeOpacity={0.25}
          />
        )}
        {points.map((p, i) => {
          const sliceW = PLOT_W / Math.max(1, points.length - 1);
          const rx = computed.xAt(i) - sliceW / 2;
          return (
            <rect
              key={p.tanggal}
              x={Math.max(PAD.left, rx)}
              y={PAD.top}
              width={sliceW}
              height={PLOT_H}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>

      {activePoint && (
        <div
          className="mono"
          style={{
            marginTop: 6,
            fontSize: 11.5,
            color: 'var(--muted)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <strong>{formatTanggalPendek(activePoint.tanggal)}</strong>
          <span>Aktual: {formatPm25(activePoint.aktual)} µg/m³</span>
          <span>H+1: {formatPm25(activePoint.pred_h1)} µg/m³</span>
          <span>H+2: {formatPm25(activePoint.pred_h2)} µg/m³</span>
        </div>
      )}
    </div>
  );
};

interface ProyeksiChartProps {
  points: ProyeksiPoint[];
  batasBahaya?: number;
}

export const ProyeksiChart: React.FC<ProyeksiChartProps> = ({
  points,
  batasBahaya = ALERT_THRESHOLD,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const computed = useMemo(() => {
    if (!points.length) return null;
    let maxVal = batasBahaya * 1.15;
    for (const p of points) {
      for (const v of [p.aktual, p.proyeksi, p.batas_atas]) {
        if (v !== null && v !== undefined && v > maxVal) maxVal = v;
      }
    }
    const yMax = Math.ceil(maxVal / 10) * 10;
    const xAt = (i: number) =>
      PAD.left + (points.length === 1 ? PLOT_W / 2 : (i / (points.length - 1)) * PLOT_W);
    const yAt = (v: number | null | undefined) =>
      v === null || v === undefined ? null : PAD.top + (1 - Math.max(0, v) / yMax) * PLOT_H;

    const aktualPath = buildLinePath(
      points.map((p, i) => ({ x: xAt(i), y: yAt(p.aktual) }))
    );
    const proyeksiPath = buildLinePath(
      points.map((p, i) => ({ x: xAt(i), y: yAt(p.proyeksi) }))
    );
    const bandPath = buildBandPath(
      points.map((p, i) => ({
        x: xAt(i),
        lo: yAt(p.batas_bawah),
        hi: yAt(p.batas_atas),
      }))
    );

    const yTicks = [0, Math.round(yMax * 0.33), Math.round(yMax * 0.66), yMax];
    const xTickStep = Math.max(1, Math.floor(points.length / 6));
    const xTicks: number[] = [];
    for (let i = 0; i < points.length; i += xTickStep) xTicks.push(i);
    const lastIdx = points.length - 1;
    if (xTicks[xTicks.length - 1] !== lastIdx) {
      if (lastIdx - xTicks[xTicks.length - 1] < Math.max(2, Math.floor(xTickStep * 0.6))) {
        xTicks[xTicks.length - 1] = lastIdx;
      } else {
        xTicks.push(lastIdx);
      }
    }

    return { yMax, xAt, yAt, aktualPath, proyeksiPath, bandPath, yTicks, xTicks };
  }, [points, batasBahaya]);

  if (!computed) {
    return <div className="state-msg">Belum ada data proyeksi harian.</div>;
  }

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const thresholdY = computed.yAt(batasBahaya)!;

  return (
    <div>
      <div className="chart-legend">
        <span className="chart-legend__item">
          <span className="chart-legend__line" style={{ background: '#102028', height: 2.5 }} />
          Historis 120 hari
        </span>
        <span className="chart-legend__item">
          <span
            className="chart-legend__line"
            style={{ borderTop: '2px dashed #0f5c5c', height: 0 }}
          />
          Proyeksi musiman 30 hari
        </span>
        <span className="chart-legend__item">
          <span
            className="chart-legend__line"
            style={{ background: 'rgba(15, 92, 92, 0.2)', height: 8, borderRadius: 2 }}
          />
          Pita simpangan klimatologi
        </span>
        <span className="chart-legend__item">
          <span
            className="chart-legend__line"
            style={{ borderTop: '1.5px dashed #c43d1e', height: 0 }}
          />
          Ambang 55,4 µg/m³
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Grafik seri historis 120 hari dan proyeksi musiman 30 hari"
        style={{ width: '100%', height: 'auto' }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {computed.yTicks.map((tick) => {
          const ty = computed.yAt(tick)!;
          return (
            <g key={tick}>
              <line x1={PAD.left} y1={ty} x2={W - PAD.right} y2={ty} stroke="#e0e7e5" strokeWidth={1} />
              <text
                x={PAD.left - 8}
                y={ty + 3}
                textAnchor="end"
                fontSize={9}
                fontFamily="var(--font-mono)"
                fill="#7a898d"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {computed.bandPath && (
          <path d={computed.bandPath} fill="rgba(15, 92, 92, 0.12)" stroke="none" />
        )}

        <line
          x1={PAD.left}
          y1={thresholdY}
          x2={W - PAD.right}
          y2={thresholdY}
          stroke="#c43d1e"
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
        <text
          x={W - PAD.right - 4}
          y={thresholdY - 5}
          textAnchor="end"
          fontSize={9}
          fontFamily="var(--font-mono)"
          fontWeight={600}
          fill="#c43d1e"
        >
          Ambang 55,4 µg/m³
        </text>

        <path
          d={computed.proyeksiPath}
          fill="none"
          stroke="#0f5c5c"
          strokeWidth={2}
          strokeDasharray="5 4"
        />
        <path d={computed.aktualPath} fill="none" stroke="#102028" strokeWidth={2} />

        {computed.xTicks.map((idx) => (
          <text
            key={idx}
            x={computed.xAt(idx)}
            y={H - 10}
            textAnchor="middle"
            fontSize={9}
            fontFamily="var(--font-mono)"
            fill="#7a898d"
          >
            {formatSumbuTanggal(points[idx].tanggal)}
          </text>
        ))}

        {hoverIdx !== null && (
          <line
            x1={computed.xAt(hoverIdx)}
            y1={PAD.top}
            x2={computed.xAt(hoverIdx)}
            y2={H - PAD.bottom}
            stroke="#102028"
            strokeOpacity={0.25}
          />
        )}
        {points.map((p, i) => {
          const sliceW = PLOT_W / Math.max(1, points.length - 1);
          const rx = computed.xAt(i) - sliceW / 2;
          return (
            <rect
              key={p.tanggal}
              x={Math.max(PAD.left, rx)}
              y={PAD.top}
              width={sliceW}
              height={PLOT_H}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>

      {activePoint && (
        <div
          className="mono"
          style={{
            marginTop: 6,
            fontSize: 11.5,
            color: 'var(--muted)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <strong>{formatTanggalPendek(activePoint.tanggal)}</strong>
          {activePoint.aktual !== null && (
            <span>Aktual: {formatPm25(activePoint.aktual)} µg/m³</span>
          )}
          {activePoint.proyeksi !== null && (
            <span>
              Proyeksi: {formatPm25(activePoint.proyeksi)} µg/m³ (
              {formatPm25(activePoint.batas_bawah)}–{formatPm25(activePoint.batas_atas)})
            </span>
          )}
          {activePoint.musim && <span>Musim: {activePoint.musim}</span>}
        </div>
      )}
    </div>
  );
};
