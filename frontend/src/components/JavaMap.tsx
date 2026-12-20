import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import provinsiGeoJson from '../assets/jawa-provinsi.json';
import {
  EwsRow,
  HorizonKey,
  NO_DATA_FILL,
  formatPm25,
  getKategoriStyle,
  getRowKategori,
  getRowValue,
  normalizeKode,
} from '../hooks/useLandingData';
import { CategoryChip } from './Marks';

type Ring = number[][];

interface GeoFeature {
  type: 'Feature';
  properties: {
    kode: string;
    nama: string;
  };
  geometry:
    | { type: 'Polygon'; coordinates: Ring[] }
    | { type: 'MultiPolygon'; coordinates: Ring[][] };
}

interface GeoCollection {
  type: 'FeatureCollection';
  features: GeoFeature[];
}

interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PROV_GEO = provinsiGeoJson as unknown as GeoCollection;

let kabkotaCache: Promise<GeoCollection> | null = null;
function loadKabkotaGeo(): Promise<GeoCollection> {
  if (!kabkotaCache) {
    kabkotaCache = fetch('/jawa-kabkota.json').then((res) => {
      if (!res.ok) throw new Error('Gagal memuat peta kab/kota');
      return res.json() as Promise<GeoCollection>;
    });
  }
  return kabkotaCache;
}

/* Satellite image exact coordinate space (3000x1458, bbox 102.0..117.5 / -11.2..-3.6) */
const SAT_W = 1550;
const SAT_H = 753.3;
const SAT_LON_MIN = 102.0;
const SAT_LON_SPAN = 15.5;
const SAT_LAT_MAX = -3.6;
const SAT_LAT_SPAN = 7.6;

function projectSatellite(lon: number, lat: number): [number, number] {
  const x = ((lon - SAT_LON_MIN) / SAT_LON_SPAN) * SAT_W;
  const y = ((SAT_LAT_MAX - lat) / SAT_LAT_SPAN) * SAT_H;
  return [x, y];
}

/* Paper basemap projection (105.0..114.8 / -8.9..-5.62, padding 10, width 1000, cos 7.3 deg) */
const PAPER_W = 1000;
const PAPER_PAD = 10;
const PAPER_LON_MIN = 105.0;
const PAPER_LON_MAX = 114.8;
const PAPER_LAT_MIN = -8.9;
const PAPER_LAT_MAX = -5.62;
const COS_73 = Math.cos((7.3 * Math.PI) / 180);
const PAPER_X_SCALE = (PAPER_W - PAPER_PAD * 2) / (PAPER_LON_MAX - PAPER_LON_MIN);
const PAPER_Y_SCALE = PAPER_X_SCALE * COS_73;
const PAPER_H = Math.round((PAPER_LAT_MAX - PAPER_LAT_MIN) * PAPER_Y_SCALE + PAPER_PAD * 2);

function projectPaper(lon: number, lat: number): [number, number] {
  const x = PAPER_PAD + (lon - PAPER_LON_MIN) * PAPER_X_SCALE;
  const y = PAPER_PAD + (PAPER_LAT_MAX - lat) * PAPER_Y_SCALE;
  return [x, y];
}

function buildRingPath(ring: Ring, project: (lon: number, lat: number) => [number, number]): string {
  if (!ring.length) return '';
  let d = '';
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = project(ring[i][0], ring[i][1]);
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return `${d}Z`;
}

function buildFeaturePath(
  geom: GeoFeature['geometry'],
  project: (lon: number, lat: number) => [number, number]
): string {
  if (geom.type === 'Polygon') {
    return geom.coordinates.map((r) => buildRingPath(r, project)).join('');
  }
  return geom.coordinates
    .map((poly) => poly.map((r) => buildRingPath(r, project)).join(''))
    .join('');
}

function computeInitialSatViewBox(containerW: number, containerH: number): ViewBox {
  const aspect = containerW > 0 && containerH > 0 ? containerW / containerH : 1.75;
  // Target Java bbox inside satellite coordinate space
  const [jx0, jy0] = projectSatellite(104.8, -5.4);
  const [jx1, jy1] = projectSatellite(114.95, -8.95);
  const javaW = jx1 - jx0;
  const javaH = jy1 - jy0;
  const javaCx = (jx0 + jx1) / 2;
  const javaCy = (jy0 + jy1) / 2;

  const maxW = Math.min(SAT_W, SAT_H * aspect);
  let vw = Math.max(javaW, javaH * aspect);
  if (vw > maxW) vw = maxW;
  let vh = vw / aspect;
  if (vh > SAT_H) {
    vh = SAT_H;
    vw = vh * aspect;
  }

  let vx = javaCx - vw / 2;
  let vy = javaCy - vh / 2;
  vx = Math.max(0, Math.min(SAT_W - vw, vx));
  vy = Math.max(0, Math.min(SAT_H - vh, vy));
  return { x: vx, y: vy, w: vw, h: vh };
}

function clampViewBox(vb: ViewBox, containerAspect: number): ViewBox {
  const maxW = Math.min(SAT_W, SAT_H * containerAspect);
  const minW = Math.min(maxW, 140);
  const w = Math.max(minW, Math.min(maxW, vb.w));
  const h = w / containerAspect;
  const x = Math.max(0, Math.min(SAT_W - w, vb.x));
  const y = Math.max(0, Math.min(SAT_H - h, vb.y));
  return { x, y, w, h };
}

const PROVINCE_LABELS: { nama: string; lon: number; lat: number }[] = [
  { nama: 'Banten', lon: 105.62, lat: -5.88 },
  { nama: 'DKI Jakarta', lon: 106.85, lat: -5.78 },
  { nama: 'Jawa Barat', lon: 107.6, lat: -8.02 },
  { nama: 'Jawa Tengah', lon: 110.1, lat: -6.22 },
  { nama: 'DIY', lon: 110.35, lat: -8.35 },
  { nama: 'Jawa Timur', lon: 113.2, lat: -6.45 },
];

interface JavaMapProps {
  mode: 'paper' | 'satellite';
  items: EwsRow[];
  horizon: HorizonKey;
  selectedKode?: string | null;
  onSelectWilayah?: (kode: string | null) => void;
}

export const JavaMap: React.FC<JavaMapProps> = ({
  mode,
  items,
  horizon,
  selectedKode,
  onSelectWilayah,
}) => {
  const [kabkotaFeatures, setKabkotaFeatures] = useState<GeoFeature[]>([]);
  const [geoError, setGeoError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const paperWrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hovered, setHovered] = useState<{
    kode: string;
    nama: string;
    val: number | null;
    kat: string | null;
    x: number;
    y: number;
  } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1200, h: 680 });
  const [vb, setVb] = useState<ViewBox>(() => computeInitialSatViewBox(1200, 680));
  const initialVbRef = useRef<ViewBox>(computeInitialSatViewBox(1200, 680));
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startVb: ViewBox;
    moved: boolean;
  } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; vb: ViewBox } | null>(null);
  const justDraggedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    loadKabkotaGeo()
      .then((geo) => {
        if (alive) setKabkotaFeatures(geo.features);
      })
      .catch(() => {
        if (alive) setGeoError('Peta kabupaten/kota gagal dimuat.');
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (mode !== 'satellite' || !containerRef.current) return;
    const el = containerRef.current;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      setSize({ w: rect.width, h: rect.height });
      const nextInit = computeInitialSatViewBox(rect.width, rect.height);
      const prevInit = initialVbRef.current;
      initialVbRef.current = nextInit;
      setVb((curr) => {
        const atDefault =
          Math.abs(curr.x - prevInit.x) < 2 &&
          Math.abs(curr.y - prevInit.y) < 2 &&
          Math.abs(curr.w - prevInit.w) < 2;
        if (atDefault) return nextInit;
        return clampViewBox(
          { ...curr, h: curr.w / (rect.width / rect.height) },
          rect.width / rect.height
        );
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  const itemByKode = useMemo(() => {
    const map = new Map<string, EwsRow>();
    for (const row of items) {
      map.set(normalizeKode(row.kode_kabkota), row);
    }
    return map;
  }, [items]);

  const highestRow = useMemo(() => {
    let best: EwsRow | null = null;
    let bestVal = -Infinity;
    for (const row of items) {
      const v = getRowValue(row, horizon);
      if (v !== null && v > bestVal) {
        bestVal = v;
        best = row;
      }
    }
    return best;
  }, [items, horizon]);

  const normalizedSelected = selectedKode ? normalizeKode(selectedKode) : null;

  const projectFn = mode === 'paper' ? projectPaper : projectSatellite;

  const kabPaths = useMemo(
    () =>
      kabkotaFeatures.map((f) => ({
        kode: normalizeKode(f.properties.kode),
        nama: f.properties.nama,
        d: buildFeaturePath(f.geometry, projectFn),
      })),
    [kabkotaFeatures, projectFn]
  );

  const provPaths = useMemo(
    () =>
      PROV_GEO.features.map((f) => ({
        kode: f.properties.kode,
        nama: f.properties.nama,
        d: buildFeaturePath(f.geometry, projectFn),
      })),
    [projectFn]
  );

  const containerAspect = size.w > 0 && size.h > 0 ? size.w / size.h : 1.75;

  const isModified = useMemo(() => {
    const init = initialVbRef.current;
    return (
      Math.abs(vb.x - init.x) > 3 ||
      Math.abs(vb.y - init.y) > 3 ||
      Math.abs(vb.w - init.w) > 3
    );
  }, [vb]);

  const zoomAt = useCallback(
    (factor: number, normX = 0.5, normY = 0.5) => {
      setVb((curr) => {
        const nextW = curr.w * factor;
        const clamped = clampViewBox(
          {
            x: curr.x + (curr.w - nextW) * normX,
            y: curr.y + (curr.h - nextW / containerAspect) * normY,
            w: nextW,
            h: nextW / containerAspect,
          },
          containerAspect
        );
        return clamped;
      });
    },
    [containerAspect]
  );

  const resetView = useCallback(() => {
    setVb(initialVbRef.current);
  }, []);

  useEffect(() => {
    if (mode !== 'satellite') return;
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const nx = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      const ny = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      const factor = e.deltaY > 0 ? 1.16 : 0.86;
      zoomAt(factor, nx, ny);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [mode, zoomAt]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode !== 'satellite') return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startVb: vb,
        moved: false,
      };
      pinchRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { dist, vb };
      dragRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode !== 'satellite') return;
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 10 && pinchRef.current.dist > 10) {
        const ratio = pinchRef.current.dist / dist;
        const base = pinchRef.current.vb;
        const nextW = base.w * ratio;
        const midX = ((pts[0].x + pts[1].x) / 2 - rect.left) / rect.width;
        const midY = ((pts[0].y + pts[1].y) / 2 - rect.top) / rect.height;
        setVb(
          clampViewBox(
            {
              x: base.x + (base.w - nextW) * midX,
              y: base.y + (base.h - nextW / containerAspect) * midY,
              w: nextW,
              h: nextW / containerAspect,
            },
            containerAspect
          )
        );
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      setIsDragging(true);
      try {
        svg.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unavailable
      }
    }

    if (drag.moved) {
      const shiftX = (dx / rect.width) * drag.startVb.w;
      const shiftY = (dy / rect.height) * drag.startVb.h;
      setVb(
        clampViewBox(
          {
            x: drag.startVb.x - shiftX,
            y: drag.startVb.y - shiftY,
            w: drag.startVb.w,
            h: drag.startVb.h,
          },
          containerAspect
        )
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode !== 'satellite') return;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    const drag = dragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      if (drag.moved) {
        justDraggedRef.current = true;
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 80);
        try {
          if (svgRef.current?.hasPointerCapture(e.pointerId)) {
            svgRef.current.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      }
      dragRef.current = null;
      setIsDragging(false);
    }
  };

  const highestPoint = useMemo(() => {
    if (!highestRow) return null;
    return projectFn(highestRow.longitude, highestRow.latitude);
  }, [highestRow, projectFn]);

  if (geoError) {
    return <div className="state-msg state-msg--error">{geoError}</div>;
  }

  if (mode === 'paper') {
    const lonLines = [106, 108, 110, 112, 114];
    const latLines = [-6, -7, -8];

    const handlePaperMove = (
      e: React.MouseEvent<SVGPathElement>,
      kode: string,
      nama: string,
      val: number | null,
      kat: string | null
    ) => {
      const rect = paperWrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      setHovered({
        kode,
        nama,
        val,
        kat,
        x: Math.max(12, Math.min(rect.width - 12, e.clientX - rect.left)),
        y: Math.max(12, e.clientY - rect.top),
      });
    };

    const highestShort = highestRow
      ? highestRow.nama_kabkota.replace(/^Kabupaten\s+/i, 'Kab. ')
      : '';
    const highestVal = highestRow ? getRowValue(highestRow, horizon) : null;

    return (
      <div
        ref={paperWrapRef}
        className="java-map-paper"
        onMouseLeave={() => setHovered(null)}
      >
        <svg
          viewBox={`0 0 ${PAPER_W} ${PAPER_H}`}
          role="img"
          aria-label="Peta choropleth PM2.5 119 kabupaten/kota di Pulau Jawa"
          style={{ width: '100%', height: 'auto' }}
        >
          <rect x={0} y={0} width={PAPER_W} height={PAPER_H} fill="#d9e5e3" />

          {/* Coordinate grid */}
          {lonLines.map((lon) => {
            const [gx] = projectPaper(lon, -7);
            return (
              <line
                key={`lon-${lon}`}
                x1={gx}
                y1={0}
                x2={gx}
                y2={PAPER_H}
                stroke="#0b2f36"
                strokeOpacity={0.14}
                strokeWidth={0.8}
                strokeDasharray="3 4"
              />
            );
          })}
          {latLines.map((lat) => {
            const [, gy] = projectPaper(109, lat);
            return (
              <line
                key={`lat-${lat}`}
                x1={0}
                y1={gy}
                x2={PAPER_W}
                y2={gy}
                stroke="#0b2f36"
                strokeOpacity={0.14}
                strokeWidth={0.8}
                strokeDasharray="3 4"
              />
            );
          })}

          {/* Sea labels */}
          <text
            x={projectPaper(108.55, -5.92)[0]}
            y={projectPaper(108.55, -5.92)[1]}
            fontSize={10}
            fontFamily="var(--font-mono)"
            letterSpacing="0.18em"
            fill="rgba(15,28,36,0.42)"
            textAnchor="middle"
            pointerEvents="none"
          >
            LAUT JAWA
          </text>
          <text
            x={projectPaper(108.4, -8.62)[0]}
            y={projectPaper(108.4, -8.62)[1]}
            fontSize={10}
            fontFamily="var(--font-mono)"
            letterSpacing="0.18em"
            fill="rgba(15,28,36,0.42)"
            textAnchor="middle"
            pointerEvents="none"
          >
            SAMUDRA HINDIA
          </text>

          {/* 119 Kabupaten/Kota choropleth */}
          {kabPaths.map((p) => {
            const row = itemByKode.get(p.kode);
            const val = row ? getRowValue(row, horizon) : null;
            const kat = row ? getRowKategori(row, horizon) : null;
            const st = getKategoriStyle(kat, val);
            const fill = st ? st.fill : NO_DATA_FILL;
            const isAlertCat =
              st?.nama === 'Tidak Sehat' ||
              st?.nama === 'Sangat Tidak Sehat' ||
              st?.nama === 'Berbahaya';
            const isHovered = hovered?.kode === p.kode;
            const baseOpacity = isAlertCat ? 0.94 : 0.56;
            const activeOpacity = isAlertCat ? 1 : 0.8;

            return (
              <path
                key={p.kode}
                d={p.d}
                className="java-map-paper__poly"
                fill={fill}
                fillOpacity={isHovered ? activeOpacity : baseOpacity}
                stroke={isHovered ? '#102028' : '#ffffff'}
                strokeWidth={isHovered ? 1.4 : 0.65}
                onMouseEnter={(e) =>
                  handlePaperMove(e, p.kode, row?.nama_kabkota ?? p.nama, val, st?.nama ?? null)
                }
                onMouseMove={(e) =>
                  handlePaperMove(e, p.kode, row?.nama_kabkota ?? p.nama, val, st?.nama ?? null)
                }
                onMouseLeave={() => setHovered((curr) => (curr?.kode === p.kode ? null : curr))}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectWilayah?.(p.kode);
                }}
              >
                <title>
                  {row
                    ? `${row.nama_kabkota}: ${formatPm25(val)} µg/m³ (${st?.nama ?? '—'})`
                    : p.nama}
                </title>
              </path>
            );
          })}

          {/* Province borders */}
          {provPaths.map((p) => (
            <path
              key={p.kode}
              d={p.d}
              fill="none"
              stroke="#0b2f36"
              strokeOpacity={0.38}
              strokeWidth={1.0}
              pointerEvents="none"
            />
          ))}

          {/* Province labels placed outside polygons */}
          {PROVINCE_LABELS.map((lbl) => {
            const [lx, ly] = projectPaper(lbl.lon, lbl.lat);
            return (
              <text
                key={lbl.nama}
                x={lx}
                y={ly}
                fontSize={9}
                fontWeight={600}
                fontFamily="var(--font-mono)"
                textAnchor="middle"
                fill="rgba(15,28,36,0.58)"
                stroke="rgba(217,229,227,0.85)"
                strokeWidth={2.5}
                paintOrder="stroke"
                pointerEvents="none"
              >
                {lbl.nama}
              </text>
            );
          })}

          {/* Highest region pulse */}
          {highestPoint && (
            <g pointerEvents="none">
              <circle
                cx={highestPoint[0]}
                cy={highestPoint[1]}
                r={12}
                fill="none"
                stroke="#c43d1e"
                strokeWidth={1.6}
                className="map-pulse-ring"
              />
              <circle
                cx={highestPoint[0]}
                cy={highestPoint[1]}
                r={4}
                fill="#c43d1e"
                stroke="#ffffff"
                strokeWidth={1.4}
              />
            </g>
          )}
        </svg>

        {highestRow && highestVal !== null && (
          <div className="map-highest-callout" aria-live="polite">
            <span className="map-highest-callout__dot" aria-hidden="true" />
            <span>
              Tertinggi: <strong>{highestShort}</strong>{' '}
              <span className="mono">{formatPm25(highestVal)} µg/m³</span>
            </span>
          </div>
        )}

        {hovered && (
          <div
            className="map-hover-tip"
            role="status"
            style={{
              left: hovered.x,
              top: hovered.y,
            }}
          >
            <div className="map-hover-tip__name">{hovered.nama}</div>
            <div className="map-hover-tip__row">
              <span className="mono" style={{ fontWeight: 600 }}>
                {formatPm25(hovered.val)} µg/m³
              </span>
              <CategoryChip kategori={hovered.kat} fallbackValue={hovered.val} />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="jawa-map">
      <svg
        ref={svgRef}
        className={`jawa-map__svg${isDragging ? ' is-dragging' : ''}`}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Peta satelit interaktif risiko PM2.5 119 kabupaten/kota Pulau Jawa"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={() => {
          if (justDraggedRef.current) return;
          onSelectWilayah?.(null);
        }}
      >
        <image
          href="/jawa-satelit-102.jpg"
          x={0}
          y={0}
          width={SAT_W}
          height={SAT_H}
          preserveAspectRatio="none"
        />

        {/* 119 Kab/Kota Polygons */}
        {kabPaths.map((p) => {
          const row = itemByKode.get(p.kode);
          const val = row ? getRowValue(row, horizon) : null;
          const kat = row ? getRowKategori(row, horizon) : null;
          const st = getKategoriStyle(kat, val);
          const fill = st ? st.fill : NO_DATA_FILL;
          const isSelected = normalizedSelected === p.kode;

          return (
            <path
              key={p.kode}
              d={p.d}
              className="jawa-map__poly"
              fill={fill}
              fillOpacity={isSelected ? 0.88 : 0.68}
              stroke={isSelected ? '#ffffff' : 'rgba(255,255,255,0.72)'}
              strokeWidth={isSelected ? 2.4 : 0.75}
              vectorEffect="non-scaling-stroke"
              onClick={(e) => {
                e.stopPropagation();
                if (justDraggedRef.current) return;
                onSelectWilayah?.(p.kode);
              }}
            >
              <title>
                {row ? `${row.nama_kabkota}: ${formatPm25(val)} µg/m³ (${st?.nama ?? '—'})` : p.nama}
              </title>
            </path>
          );
        })}

        {/* Province outline overlay */}
        {provPaths.map((p) => (
          <path
            key={p.kode}
            d={p.d}
            fill="none"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth={1.2}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        ))}

        {/* Highest PM2.5 pulse marker */}
        {highestPoint && (
          <g pointerEvents="none">
            <circle
              cx={highestPoint[0]}
              cy={highestPoint[1]}
              r={(vb.w / 1000) * 14}
              fill="none"
              stroke="#ffffff"
              strokeWidth={1.6}
              vectorEffect="non-scaling-stroke"
              opacity={0.85}
            />
            <circle
              cx={highestPoint[0]}
              cy={highestPoint[1]}
              r={(vb.w / 1000) * 4.5}
              fill="#c43d1e"
              stroke="#ffffff"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )}
      </svg>

      {/* Zoom Controls */}
      <div className="jawa-map__controls" aria-label="Kontrol zoom peta">
        <button
          type="button"
          className="map-ctrl-btn"
          aria-label="Perbesar peta"
          onClick={() => zoomAt(0.75)}
        >
          +
        </button>
        <button
          type="button"
          className="map-ctrl-btn"
          aria-label="Perkecil peta"
          onClick={() => zoomAt(1.33)}
        >
          −
        </button>
        {isModified && (
          <button
            type="button"
            className="map-ctrl-btn"
            aria-label="Reset posisi peta"
            title="Reset posisi peta"
            onClick={resetView}
          >
            ⟲
          </button>
        )}
      </div>
    </div>
  );
};
