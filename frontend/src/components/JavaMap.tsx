import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import provinsiGeo from '../assets/jawa-provinsi.json';
import type { EwsItem } from '../hooks/useLandingData';

type Geometry = {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
};

type Feature<P> = {
  type: 'Feature';
  properties: P;
  geometry: Geometry;
};

type GeoCollection<P> = {
  type: 'FeatureCollection';
  features: Feature<P>[];
};

const LON_MIN = 105.0;
const LON_MAX = 114.8;
const LAT_MIN = -8.9;
const LAT_MAX = -5.62;
const PAD = 10;
const SAT_LON_MIN = 103.6;
const SAT_LON_MAX = 116.0;
const SAT_LAT_MIN = -10.8;
const SAT_LAT_MAX = -3.8;
const VIEW_W = 1000;
const PX_LON = (VIEW_W - PAD * 2) / (LON_MAX - LON_MIN);
const PX_LAT = PX_LON * Math.cos((7.3 * Math.PI) / 180);
const VIEW_H = Math.round((LAT_MAX - LAT_MIN) * PX_LAT + PAD * 2);

function project(lon: number, lat: number): [number, number] {
  return [PAD + (lon - LON_MIN) * PX_LON, PAD + (LAT_MAX - lat) * PX_LAT];
}

function ringToPath(ring: number[][]): string {
  let d = '';
  let prevLat = 0;
  let prevLon = 0;
  ring.forEach(([lon, lat], idx) => {
    const [x, y] = project(lon, lat);
    // Lewati titik yang hampir sama agar SVG ringan
    if (idx > 0 && idx < ring.length - 2) {
      if (Math.abs(lat - prevLat) < 0.001 && Math.abs(lon - prevLon) < 0.001) return;
    }
    d += `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    prevLat = lat;
    prevLon = lon;
  });
  return `${d} Z`;
}

function geometryToPath(geometry: Geometry): string {
  const polys: number[][][][] =
    geometry.type === 'Polygon'
      ? [geometry.coordinates as number[][][]]
      : (geometry.coordinates as number[][][][]);
  const kept = polys.filter((poly) => {
    const ring = poly[0];
    let minLon = Infinity;
    let maxLon = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    return maxLon >= LON_MIN && minLon <= LON_MAX && maxLat >= LAT_MIN && minLat <= LAT_MAX;
  });
  return kept.map((poly) => poly.map(ringToPath).join(' ')).join(' ');
}

export type MapPoint = {
  id: string;
  nama: string;
  provinsi: string;
  kategori: string | null;
  value: number | null;
  lat: number;
  lon: number;
};

type KabPath = { kode: string; nama: string; d: string };

let kabCache: KabPath[] | null = null;
let kabPromise: Promise<KabPath[]> | null = null;

function loadKabPaths(): Promise<KabPath[]> {
  if (kabCache) return Promise.resolve(kabCache);
  if (!kabPromise) {
    kabPromise = fetch('/jawa-kabkota.json')
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status}`);
        return res.json() as Promise<GeoCollection<{ kode: string; nama: string }>>;
      })
      .then((geo) => {
        kabCache = geo.features.map((f) => ({
          kode: normKode(f.properties.kode),
          nama: f.properties.nama,
          d: geometryToPath(f.geometry),
        }));
        return kabCache;
      })
      .catch((err) => {
        kabPromise = null;
        throw err;
      });
  }
  return kabPromise;
}

const PROV_PATHS: string[] = (
  provinsiGeo as unknown as GeoCollection<{ kode: string; nama: string }>
).features.map((f) => geometryToPath(f.geometry));

const CAT_FILL: Record<string, string> = {
  Baik: '#3aa873',
  Sedang: '#3f90c6',
  'Tidak Sehat': '#e8a52f',
  'Sangat Tidak Sehat': '#d24c3b',
  Berbahaya: '#8258b3',
};

const OCEAN_FILL = '#d9e5e3';
const COAST_INK = '#0b2f36';

const SEA_LABELS: { text: string; lon: number; lat: number; anchor: 'start' | 'middle' | 'end' }[] = [
  { text: 'LAUT JAWA', lon: 108.7, lat: -5.74, anchor: 'middle' },
  { text: 'SAMUDRA HINDIA', lon: 108.4, lat: -8.5, anchor: 'middle' },
];

const PROVINCE_LABELS: { text: string; lon: number; lat: number }[] = [
  { text: 'BANTEN', lon: 106.05, lat: -6.52 },
  { text: 'JAWA BARAT', lon: 107.5, lat: -7.02 },
  { text: 'JAWA TENGAH', lon: 110.0, lat: -7.12 },
  { text: 'D.I. YOGYAKARTA', lon: 110.45, lat: -7.94 },
  { text: 'JAWA TIMUR', lon: 112.65, lat: -7.52 },
];

const PROVINCE_BUBBLES: { provinsi: string; lon: number; lat: number }[] = [
  { provinsi: 'Banten', lon: 105.98, lat: -6.56 },
  { provinsi: 'DKI Jakarta', lon: 106.88, lat: -6.12 },
  { provinsi: 'Jawa Barat', lon: 107.62, lat: -7.02 },
  { provinsi: 'Jawa Tengah', lon: 110.02, lat: -7.12 },
  { provinsi: 'DI Yogyakarta', lon: 110.42, lat: -7.93 },
  { provinsi: 'Jawa Timur', lon: 112.72, lat: -7.62 },
];

function normKode(kode: string): string {
  // Kode EWS kadang kehilangan nol di belakang (32.1 = 32.10); samakan sebagai angka
  const n = Number(kode);
  return Number.isNaN(n) ? kode : String(n);
}

function warnaKategoriNilai(v: number): string {
  if (v <= 15.5) return CAT_FILL.Baik;
  if (v <= 55.4) return CAT_FILL.Sedang;
  if (v <= 150.4) return CAT_FILL['Tidak Sehat'];
  if (v <= 250.4) return CAT_FILL['Sangat Tidak Sehat'];
  return CAT_FILL.Berbahaya;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function JavaMap({
  items,
  variant = 'hero',
  colorBy = 'h1',
  selectedKode,
  onSelect,
  onClear,
  basemap = 'paper',
  showRisk = true,
  showLabels = true,
  interactive = false,
}: {
  items: EwsItem[];
  variant?: 'hero' | 'detail';
  colorBy?: 'now' | 'h1' | 'h2';
  selectedKode?: string | null;
  onSelect?: (item: EwsItem) => void;
  onClear?: () => void;
  basemap?: 'paper' | 'satellite';
  showRisk?: boolean;
  showLabels?: boolean;
  interactive?: boolean;
}) {
  const [kabPaths, setKabPaths] = useState<KabPath[] | null>(kabCache);
  const [failed, setFailed] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ active: boolean; moved: boolean; x: number; y: number; vb: ViewBox }>({
    active: false,
    moved: false,
    x: 0,
    y: 0,
    vb: { x: 0, y: 0, w: VIEW_W },
  });
  const [vb, setVb] = useState<ViewBox>({ x: 0, y: 0, w: VIEW_W });
  const vbRef = useRef(vb);
  vbRef.current = vb;

  type ViewBox = { x: number; y: number; w: number };
  const vbH = (vb.w * VIEW_H) / VIEW_W;

  useEffect(() => {
    if (kabCache) {
      setKabPaths(kabCache);
      return;
    }
    let alive = true;
    loadKabPaths()
      .then((paths) => {
        if (alive) setKabPaths(paths);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const zoomAt = useCallback((px: number, py: number, factor: number) => {
    setVb((cur) => {
      const curH = (cur.w * VIEW_H) / VIEW_W;
      const nw = clamp(cur.w / factor, VIEW_W / 5, VIEW_W);
      const nh = (nw * VIEW_H) / VIEW_W;
      const k = nw / cur.w;
      const nx = clamp(px - (px - cur.x) * k, 0, VIEW_W - nw);
      const ny = clamp(py - (py - cur.y) * k, 0, VIEW_H - nh);
      void curH;
      return { x: nx, y: ny, w: nw };
    });
  }, []);

  useEffect(() => {
    if (!interactive) return;
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cur = vbRef.current;
      const curH = (cur.w * VIEW_H) / VIEW_W;
      const px = ((e.clientX - rect.left) / rect.width) * cur.w + cur.x;
      const py = ((e.clientY - rect.top) / rect.height) * curH + cur.y;
      zoomAt(px, py, e.deltaY < 0 ? 1.25 : 0.8);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [interactive, zoomAt]);

  useEffect(() => {
    if (!interactive) setVb({ x: 0, y: 0, w: VIEW_W });
  }, [interactive]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    const cur = vbRef.current;
    dragRef.current = { active: true, moved: false, x: e.clientX, y: e.clientY, vb: { ...cur } };
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!interactive || !d.active) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) d.moved = true;
    if (!d.moved) return;
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const curH = (d.vb.w * VIEW_H) / VIEW_W;
    const nx = clamp(d.vb.x - (dx / rect.width) * d.vb.w, 0, VIEW_W - d.vb.w);
    const ny = clamp(d.vb.y - (dy / rect.height) * curH, 0, VIEW_H - curH);
    setVb({ x: nx, y: ny, w: d.vb.w });
  };

  const endDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragRef.current.active) {
      try {
        (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId);
      } catch {
        /* pointer may already be released */
      }
    }
    dragRef.current.active = false;
  };

  const byKode = useMemo(() => {
    const map = new Map<string, EwsItem>();
    for (const it of items) map.set(normKode(it.kode_kabkota), it);
    return map;
  }, [items]);

  const valOf = useCallback(
    (it: EwsItem) => (colorBy === 'h2' ? it.pm25_h2 : colorBy === 'now' ? it.pm25_hari_ini : it.pm25_h1),
    [colorBy],
  );

  const katOf = useCallback(
    (it: EwsItem) =>
      colorBy === 'h2' ? it.kategori_h2 : colorBy === 'now' ? it.kategori_hari_ini : it.kategori_h1,
    [colorBy],
  );

  const topSorted = useMemo(() => {
    return [...items]
      .filter((it) => valOf(it) != null)
      .sort((a, b) => (valOf(b) ?? 0) - (valOf(a) ?? 0))
      .slice(0, 3);
  }, [items, valOf]);

  const provAverages = useMemo(() => {
    const agg = new Map<string, { sum: number; n: number }>();
    for (const it of items) {
      const v = valOf(it);
      if (v == null) continue;
      const cur = agg.get(it.provinsi) ?? { sum: 0, n: 0 };
      cur.sum += v;
      cur.n += 1;
      agg.set(it.provinsi, cur);
    }
    return agg;
  }, [items, valOf]);

  const isSat = basemap === 'satellite';
  const isPaperDetail = variant === 'detail' && !isSat && showLabels;

  return (
    <div className={`jawa-map-wrap ${interactive ? 'jawa-map-wrap--interactive' : ''}`}>
      <svg
        ref={svgRef}
        className={`jawa-map jawa-map--${variant} ${isSat ? 'jawa-map--sat' : ''}`}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vbH}`}
        role="img"
        aria-label="Peta choropleth risiko kualitas udara 119 kabupaten/kota di Pulau Jawa"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={(e) => {
          if (dragRef.current.moved) return;
          if (e.target === e.currentTarget && onClear) onClear();
        }}
      >
        {isSat ? (
          <g className="jawa-map__sat" aria-hidden="true">
            <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="#0c2130" />
            <image
              href="/jawa-satelit.jpg"
              x={PAD + (SAT_LON_MIN - LON_MIN) * PX_LON}
              y={PAD + (LAT_MAX - SAT_LAT_MAX) * PX_LAT}
              width={(SAT_LON_MAX - SAT_LON_MIN) * PX_LON}
              height={(SAT_LAT_MAX - SAT_LAT_MIN) * PX_LAT}
              preserveAspectRatio="none"
            />
            <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="#06141c" opacity={0.14} />
          </g>
        ) : (
          <g className="jawa-map__basemap" aria-hidden="true">
            <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill={OCEAN_FILL} />
            {[106, 108, 110, 112, 114].map((lon) => {
              const [x] = project(lon, LAT_MAX);
              return (
                <line
                  key={`lon-${lon}`}
                  x1={x}
                  y1={0}
                  x2={x}
                  y2={VIEW_H}
                  stroke="#0b2f36"
                  strokeOpacity={0.14}
                  strokeWidth={0.6}
                  strokeDasharray="2 4"
                />
              );
            })}
            {[-6, -7, -8].map((lat) => {
              const [, y] = project(LON_MIN, lat);
              return (
                <line
                  key={`lat-${lat}`}
                  x1={0}
                  y1={y}
                  x2={VIEW_W}
                  y2={y}
                  stroke="#0b2f36"
                  strokeOpacity={0.14}
                  strokeWidth={0.6}
                  strokeDasharray="2 4"
                />
              );
            })}
            {SEA_LABELS.map((s) => {
              const [x, y] = project(s.lon, s.lat);
              return (
                <text key={s.text} x={x} y={y} textAnchor={s.anchor} className="map-sea-label">
                  {s.text}
                </text>
              );
            })}
            <g className="map-scale" transform={`translate(22, ${VIEW_H - 24})`}>
              <rect x={0} y={0} width={90.6} height={3} fill={COAST_INK} opacity={0.75} />
              <rect x={0} y={0} width={45.3} height={3} fill="#fbfaf5" opacity={0.85} />
              <line x1={0} y1={-3} x2={0} y2={2} stroke={COAST_INK} strokeWidth={1} />
              <line x1={90.6} y1={-3} x2={90.6} y2={2} stroke={COAST_INK} strokeWidth={1} />
              <text x={0} y={12} className="map-scale-label">0</text>
              <text x={90.6} y={12} textAnchor="end" className="map-scale-label">100 km</text>
            </g>
            <g className="map-north" transform={`translate(${VIEW_W - 26}, 26)`}>
              <path d="M0 -11 L5 7 L0 4 L-5 7 Z" fill={COAST_INK} opacity={0.8} />
              <text x={0} y={18} textAnchor="middle" className="map-scale-label">U</text>
            </g>
          </g>
        )}

        <g className="jawa-map__kabkota">
          {kabPaths ? (
            kabPaths.map((k) => {
              const it = byKode.get(k.kode);
              const kategori = it ? katOf(it) : null;
              const val = it ? valOf(it) : null;
              const fill = kategori ? CAT_FILL[kategori] ?? '#c9d4d2' : '#d7dedb';
              const active = selectedKode ? normKode(selectedKode) === k.kode : false;
              return (
                <path
                  key={k.kode}
                  d={k.d}
                  fill={showRisk ? fill : 'transparent'}
                  fillOpacity={showRisk ? (isSat ? 0.68 : 0.92) : 0}
                  stroke={
                    isSat
                      ? active
                        ? '#ffffff'
                        : `rgba(255,255,255,${showRisk ? 0.72 : 0.32})`
                      : active
                        ? '#0f1c24'
                        : 'rgba(251,250,245,0.62)'
                  }
                  strokeWidth={isSat ? (active ? 2.4 : 0.55) : active ? 1.8 : 0.45}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  className="kab-path"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragRef.current.moved) return;
                    if (it && onSelect) onSelect(it);
                  }}
                >
                  <title>
                    {k.nama}
                    {it
                      ? ` — ${val == null ? '-' : val.toFixed(1)} µg/m³ · ${kategori ?? '-'}`
                      : ' — data belum tersedia'}
                  </title>
                </path>
              );
            })
          ) : (
            <text x={VIEW_W / 2} y={VIEW_H / 2} textAnchor="middle" className="map-loading">
              {failed ? 'Peta kabupaten/kota gagal dimuat.' : 'Memuat batas kabupaten/kota…'}
            </text>
          )}
        </g>

        <g className="jawa-map__outline" aria-hidden="true">
          {PROV_PATHS.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke={isSat ? 'rgba(255,255,255,0.55)' : COAST_INK}
              strokeWidth={isSat ? 0.8 : variant === 'hero' ? 1.35 : 1.2}
              strokeOpacity={0.9}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>

        {isPaperDetail && (
          <g className="jawa-map__prov-labels" aria-hidden="true">
            {PROVINCE_LABELS.map((p) => {
              const [x, y] = project(p.lon, p.lat);
              return (
                <text key={p.text} x={x} y={y} textAnchor="middle" className="map-prov-label">
                  {p.text}
                </text>
              );
            })}
          </g>
        )}

        {isSat && showRisk && showLabels && (
          <g className="jawa-map__bubbles">
            {PROVINCE_BUBBLES.map((p) => {
              const agg = provAverages.get(p.provinsi);
              if (!agg || agg.n === 0) return null;
              const avg = agg.sum / agg.n;
              const [x, y] = project(p.lon, p.lat);
              const r = 17;
              return (
                <g key={p.provinsi} transform={`translate(${x},${y})`} className="map-bubble">
                  <title>{`${p.provinsi} — rata-rata ${avg.toFixed(1)} µg/m³`}</title>
                  <circle r={r} fill="#ffffff" stroke={warnaKategoriNilai(avg)} strokeWidth={3} />
                  <text y={4.5} textAnchor="middle" className="map-bubble__val">
                    {Math.round(avg)}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {!isSat && (
          <g className="jawa-map__top">
            {topSorted.map((it, idx) => {
              const [x, y] = project(it.longitude, it.latitude);
              const val = valOf(it);
              const kategori = katOf(it);
              const showLabel = variant === 'detail' && idx < 2;
              const anchor = x > VIEW_W - 190 ? 'end' : x < 170 ? 'start' : 'middle';
              const label = it.nama_kabkota.replace(/^(Kabupaten|Kota) /, '');
              const below = variant === 'detail' && idx === 1;
              const boxX = anchor === 'end' ? -98 : anchor === 'start' ? 0 : -49;
              const textX = anchor === 'end' ? -92 : anchor === 'start' ? 6 : -43;
              const boxY = below ? 12 : -40;
              const textY = below ? 25 : -27;
              const lineY2 = below ? 12 : -20;
              return (
                <g key={it.kode_kabkota} className="map-top-point">
                  <circle cx={x} cy={y} r={5} fill="#0f1c24" stroke="#fbfaf5" strokeWidth={2} />
                  {showLabel && (
                    <g transform={`translate(${x},${y})`}>
                      <line x1={0} y1={below ? 6 : -6} x2={0} y2={lineY2} stroke="#0f1c24" strokeWidth={1.2} />
                      <rect x={boxX} y={boxY} width={98} height={20} rx={4} fill="#0f1c24" />
                      <text x={textX} y={textY} className="map-top-label">
                        {label} · {val == null ? '-' : val.toFixed(0)}
                      </text>
                    </g>
                  )}
                  {idx === 0 && (
                    <circle
                      cx={x}
                      cy={y}
                      r={11}
                      fill="none"
                      stroke={kategori ? CAT_FILL[kategori] ?? '#c43d1e' : '#c43d1e'}
                      strokeWidth={2}
                      className="map-point__pulse"
                    />
                  )}
                </g>
              );
            })}
          </g>
        )}
      </svg>

      {interactive && (
        <div className="jawa-map__controls">
          <button
            type="button"
            aria-label="Perbesar peta"
            onClick={() => {
              const cur = vbRef.current;
              const curH = (cur.w * VIEW_H) / VIEW_W;
              zoomAt(cur.x + cur.w / 2, cur.y + curH / 2, 1.4);
            }}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Perkecil peta"
            onClick={() => {
              const cur = vbRef.current;
              const curH = (cur.w * VIEW_H) / VIEW_W;
              zoomAt(cur.x + cur.w / 2, cur.y + curH / 2, 1 / 1.4);
            }}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Reset tampilan peta"
            className={vb.w < VIEW_W - 1 ? '' : 'is-hidden'}
            onClick={() => setVb({ x: 0, y: 0, w: VIEW_W })}
          >
            ⟲
          </button>
        </div>
      )}
    </div>
  );
}
