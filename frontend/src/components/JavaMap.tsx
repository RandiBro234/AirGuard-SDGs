import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import provinsiGeoJson from '../assets/jawa-provinsi.json';
import {
  EwsRow,
  HorizonKey,
  KategoriName,
  NO_DATA_FILL,
  formatPm25,
  getCategoryFill,
  getKategoriStyle,
  getRowKategori,
  getRowValue,
  normalizeKode,
} from '../hooks/useLandingData';
import type { BasemapMode } from '../hooks/useMapSelection';
import { CategoryChip, MinusIcon, PlusIcon, ResetViewIcon } from './Marks';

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

interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface PreparedPath {
  kode: string;
  nama: string;
  d: string;
  bbox: BBox;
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

/* Satellite / Dashboard exact coordinate space (3000x1458, bbox 102.0..117.5 / -11.2..-3.6) */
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

/* Paper basemap projection for Landing Hero (105.0..114.8 / -8.9..-5.62) */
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

function buildFeaturePathAndBbox(
  geom: GeoFeature['geometry'],
  project: (lon: number, lat: number) => [number, number]
): { d: string; bbox: BBox } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const trackRing = (ring: Ring) => {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = project(ring[i][0], ring[i][1]);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  };

  let d = '';
  if (geom.type === 'Polygon') {
    d = geom.coordinates.map((r) => buildRingPath(r, project)).join('');
    geom.coordinates.forEach(trackRing);
  } else {
    d = geom.coordinates
      .map((poly) => {
        poly.forEach(trackRing);
        return poly.map((r) => buildRingPath(r, project)).join('');
      })
      .join('');
  }

  return {
    d,
    bbox: { minX, minY, maxX, maxY },
  };
}

function clampViewBox(vb: ViewBox, containerAspect: number): ViewBox {
  const maxW = Math.min(SAT_W, SAT_H * containerAspect);
  const minW = Math.min(maxW, 110);
  const w = Math.max(minW, Math.min(maxW, vb.w));
  const h = w / containerAspect;
  const x = Math.max(0, Math.min(SAT_W - w, vb.x));
  const y = Math.max(0, Math.min(SAT_H - h, vb.y));
  return { x, y, w, h };
}

function computeJavaBbox(): BBox {
  const [minX, minY] = projectSatellite(104.85, -5.5);
  const [maxX, maxY] = projectSatellite(114.9, -8.9);
  return { minX, minY, maxX, maxY };
}

const JAVA_BBOX = computeJavaBbox();

function computeFitViewBox(
  bbox: BBox,
  containerAspect: number,
  padScale = 1.12,
  minWidth = 0
): ViewBox {
  const bw = Math.max(20, (bbox.maxX - bbox.minX) * padScale);
  const bh = Math.max(20, (bbox.maxY - bbox.minY) * padScale);
  const cx = (bbox.minX + bbox.maxX) / 2;
  const cy = (bbox.minY + bbox.maxY) / 2;

  let vw = Math.max(minWidth, bw, bh * containerAspect);
  const maxW = Math.min(SAT_W, SAT_H * containerAspect);
  if (vw > maxW) vw = maxW;
  let vh = vw / containerAspect;
  if (vh > SAT_H) {
    vh = SAT_H;
    vw = vh * containerAspect;
  }

  return clampViewBox(
    {
      x: cx - vw / 2,
      y: cy - vh / 2,
      w: vw,
      h: vh,
    },
    containerAspect
  );
}

const PROVINCE_LABELS: { nama: string; lon: number; lat: number }[] = [
  { nama: 'Banten', lon: 105.62, lat: -5.88 },
  { nama: 'DKI Jakarta', lon: 106.85, lat: -5.78 },
  { nama: 'Jawa Barat', lon: 107.6, lat: -8.02 },
  { nama: 'Jawa Tengah', lon: 110.1, lat: -6.22 },
  { nama: 'DIY', lon: 110.35, lat: -8.35 },
  { nama: 'Jawa Timur', lon: 113.2, lat: -6.45 },
];

/* ---------- Memoized 119-Polygon Layer (Never re-renders on mouse hover) ---------- */

interface KabkotaLayerProps {
  paths: PreparedPath[];
  itemByKode: Map<string, EwsRow>;
  horizon: HorizonKey;
  basemap: BasemapMode;
  selectedKode: string | null;
  activeProvince: string;
  activeCategories?: Set<KategoriName>;
  onSelect: (kode: string) => void;
}

const KabkotaLayer: React.FC<KabkotaLayerProps> = React.memo(
  ({
    paths,
    itemByKode,
    horizon,
    basemap,
    selectedKode,
    activeProvince,
    activeCategories,
    onSelect,
  }) => {
    const strokeColor =
      basemap === 'terang'
        ? '#ffffff'
        : basemap === 'gelap'
        ? 'rgba(255,255,255,0.55)'
        : 'rgba(255,255,255,0.72)';

    const mutedFill = basemap === 'gelap' ? '#1c2f3b' : '#dfe5e3';

    return (
      <g>
        {paths.map((p) => {
          const row = itemByKode.get(p.kode);
          const val = row ? getRowValue(row, horizon) : null;
          const kat = row ? getRowKategori(row, horizon) : null;
          const st = getKategoriStyle(kat, val);
          const { fill, opacity } = getCategoryFill(kat, val);

          const isCategoryVisible =
            !activeCategories || !st || activeCategories.has(st.nama);
          const isProvinceMatch = !activeProvince || row?.provinsi === activeProvince;
          const isOtherDimmed = Boolean(selectedKode && selectedKode !== p.kode);

          let finalFill = isCategoryVisible ? fill : mutedFill;
          let finalOpacity = isCategoryVisible ? opacity : 0.25;

          if (!isProvinceMatch) {
            finalOpacity *= 0.28;
          } else if (isOtherDimmed) {
            finalOpacity *= 0.58;
          }

          if (basemap === 'satelit' && isCategoryVisible) {
            finalOpacity = Math.min(0.88, finalOpacity * 0.92);
          }

          return (
            <path
              key={p.kode}
              data-kode={p.kode}
              d={p.d}
              className="jawa-map__poly"
              fill={finalFill}
              fillOpacity={finalOpacity}
              stroke={strokeColor}
              strokeWidth={0.75}
              vectorEffect="non-scaling-stroke"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(p.kode);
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
      </g>
    );
  }
);

KabkotaLayer.displayName = 'KabkotaLayer';

/* ---------- Isolated Hover Overlay (Updates independently of 119 paths) ---------- */

interface HoverPayload {
  kode: string;
  x: number;
  y: number;
  fromList?: boolean;
}

interface HoverHandle {
  setHover: (payload: HoverPayload | null) => void;
}

const MapHoverTooltip = React.forwardRef<
  HoverHandle,
  {
    itemByKode: Map<string, EwsRow>;
    horizon: HorizonKey;
  }
>(({ itemByKode, horizon }, ref) => {
  const [hover, setHover] = useState<HoverPayload | null>(null);

  useImperativeHandle(ref, () => ({ setHover }), []);

  if (!hover || hover.fromList) return null;
  const row = itemByKode.get(hover.kode);
  if (!row) return null;
  const val = getRowValue(row, horizon);
  const kat = getRowKategori(row, horizon);

  return (
    <div
      className="map-hover-tip"
      role="status"
      style={{
        left: hover.x,
        top: hover.y,
      }}
    >
      <div className="map-hover-tip__name">{row.nama_kabkota}</div>
      <div className="map-hover-tip__row">
        <span className="mono" style={{ fontWeight: 600 }}>
          {formatPm25(val)} µg/m³
        </span>
        <CategoryChip kategori={kat} fallbackValue={val} />
      </div>
    </div>
  );
});

MapHoverTooltip.displayName = 'MapHoverTooltip';

const MapHoverHighlightSvg = React.forwardRef<
  { setKode: (kode: string | null) => void },
  {
    pathByKode: Map<string, PreparedPath>;
    basemap: BasemapMode;
  }
>(({ pathByKode, basemap }, ref) => {
  const [hoverKode, setHoverKode] = useState<string | null>(null);
  useImperativeHandle(ref, () => ({ setKode: setHoverKode }), []);

  if (!hoverKode) return null;
  const p = pathByKode.get(hoverKode);
  if (!p) return null;

  return (
    <path
      d={p.d}
      fill={basemap === 'gelap' ? 'rgba(255,255,255,0.14)' : 'rgba(15,92,92,0.12)'}
      stroke={basemap === 'terang' ? '#0B1F2A' : '#ffffff'}
      strokeWidth={1.8}
      vectorEffect="non-scaling-stroke"
      pointerEvents="none"
    />
  );
});

MapHoverHighlightSvg.displayName = 'MapHoverHighlightSvg';

/* ---------- Memoized Paper Map Layer (skips re-render on hover) ---------- */

interface PaperKabLayerProps {
  paths: PreparedPath[];
  itemByKode: Map<string, EwsRow>;
  horizon: HorizonKey;
  activeCategory: string | null;
  highlightThreshold: number | null;
  highestKode: string | null;
  selectedKode: string | null;
  reducedMotion: boolean;
  onSelect: (kode: string) => void;
  onHover: (
    e: React.MouseEvent<SVGPathElement>,
    kode: string,
    nama: string,
    val: number | null,
    kat: string | null
  ) => void;
  onLeave: (kode: string) => void;
}

const PaperKabLayer: React.FC<PaperKabLayerProps> = React.memo(
  ({
    paths,
    itemByKode,
    horizon,
    activeCategory,
    highlightThreshold,
    highestKode,
    selectedKode,
    reducedMotion,
    onSelect,
    onHover,
    onLeave,
  }) => (
    <g>
      {paths.map((p) => {
        const row = itemByKode.get(p.kode);
        const val = row ? getRowValue(row, horizon) : null;
        const kat = row ? getRowKategori(row, horizon) : null;
        const st = getKategoriStyle(kat, val);
        const fill = st ? st.fill : NO_DATA_FILL;
        const isAlertCat = st?.nama === 'Tidak Sehat';
        const isHighest = highestKode === p.kode;
        const isSelected = selectedKode === p.kode;
        const dimmedByLegend = Boolean(activeCategory && st?.nama !== activeCategory);
        const meetsProfile =
          highlightThreshold !== null &&
          val !== null &&
          val !== undefined &&
          val >= highlightThreshold;
        const baseOpacity = isAlertCat ? 0.94 : 0.56;
        const fillOpacity = dimmedByLegend ? 0.12 : baseOpacity;
        const strokeColor = isSelected
          ? '#0B1F2A'
          : isHighest
          ? '#c43d1e'
          : meetsProfile
          ? '#e8b923'
          : '#ffffff';
        const strokeWidth = isSelected ? 2.4 : isHighest ? 2 : meetsProfile ? 1.6 : 0.65;

        return (
          <path
            key={p.kode}
            data-kode={p.kode}
            d={p.d}
            className={`java-map-paper__poly${isAlertCat && !reducedMotion ? ' is-pulse' : ''}`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            vectorEffect="non-scaling-stroke"
            onMouseEnter={(e) =>
              onHover(e, p.kode, row?.nama_kabkota ?? p.nama, val, st?.nama ?? null)
            }
            onMouseMove={(e) =>
              onHover(e, p.kode, row?.nama_kabkota ?? p.nama, val, st?.nama ?? null)
            }
            onMouseLeave={() => onLeave(p.kode)}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(p.kode);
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
    </g>
  )
);

PaperKabLayer.displayName = 'PaperKabLayer';

/* ---------- Main JavaMap Component ---------- */

interface JavaMapProps {
  mode: 'paper' | 'satellite' | 'dashboard';
  items: EwsRow[];
  horizon: HorizonKey;
  selectedKode?: string | null;
  onSelectWilayah?: (kode: string | null) => void;
  basemap?: BasemapMode;
  activeProvince?: string;
  activeCategories?: Set<KategoriName>;
  highlightRegister?: (fn: (kode: string | null) => void) => void;
  bottomLeftSlot?: React.ReactNode;
  /* Landing paper-mode interactivity */
  activeCategory?: string | null;
  highlightThreshold?: number | null;
  reducedMotion?: boolean;
}

export const JavaMap: React.FC<JavaMapProps> = ({
  mode,
  items,
  horizon,
  selectedKode,
  onSelectWilayah,
  basemap = 'satelit',
  activeProvince = '',
  activeCategories,
  highlightRegister,
  bottomLeftSlot,
  activeCategory = null,
  highlightThreshold = null,
  reducedMotion = false,
}) => {
  const [kabkotaFeatures, setKabkotaFeatures] = useState<GeoFeature[]>([]);
  const [geoError, setGeoError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const paperWrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const hoverTipRef = useRef<HoverHandle | null>(null);
  const hoverPolyRef = useRef<{ setKode: (kode: string | null) => void } | null>(null);
  const lastHoverKodeRef = useRef<string | null>(null);

  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1200, h: 680 });
  const [vb, setVb] = useState<ViewBox>(() => computeFitViewBox(JAVA_BBOX, 1.75));
  const vbRef = useRef<ViewBox>(vb);
  vbRef.current = vb;
  const animFrameRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Paper mode hover state (only used in Landing Hero)
  const [paperHovered, setPaperHovered] = useState<{
    kode: string;
    nama: string;
    val: number | null;
    kat: string | null;
    x: number;
    y: number;
  } | null>(null);
  const [paperVb, setPaperVb] = useState<ViewBox>({
    x: 0,
    y: 0,
    w: PAPER_W,
    h: PAPER_H,
  });
  const paperVbRef = useRef<ViewBox>(paperVb);
  paperVbRef.current = paperVb;
  const paperAnimRef = useRef<number | null>(null);
  const [paperSize, setPaperSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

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

  const kabPaths = useMemo<PreparedPath[]>(
    () =>
      kabkotaFeatures.map((f) => {
        const kode = normalizeKode(f.properties.kode);
        const { d, bbox } = buildFeaturePathAndBbox(f.geometry, projectFn);
        return { kode, nama: f.properties.nama, d, bbox };
      }),
    [kabkotaFeatures, projectFn]
  );

  const pathByKode = useMemo(() => {
    const map = new Map<string, PreparedPath>();
    for (const p of kabPaths) map.set(p.kode, p);
    return map;
  }, [kabPaths]);

  const provinceBboxMap = useMemo(() => {
    const map = new Map<string, BBox>();
    for (const p of kabPaths) {
      const row = itemByKode.get(p.kode);
      if (!row) continue;
      const prev = map.get(row.provinsi);
      if (!prev) {
        map.set(row.provinsi, { ...p.bbox });
      } else {
        prev.minX = Math.min(prev.minX, p.bbox.minX);
        prev.minY = Math.min(prev.minY, p.bbox.minY);
        prev.maxX = Math.max(prev.maxX, p.bbox.maxX);
        prev.maxY = Math.max(prev.maxY, p.bbox.maxY);
      }
    }
    return map;
  }, [kabPaths, itemByKode]);

  const provPaths = useMemo(
    () =>
      PROV_GEO.features.map((f) => ({
        kode: f.properties.kode,
        nama: f.properties.nama,
        d: buildFeaturePathAndBbox(f.geometry, projectFn).d,
      })),
    [projectFn]
  );

  const containerAspect = size.w > 0 && size.h > 0 ? size.w / size.h : 1.75;

  const getTargetFitVb = useCallback(
    (aspect: number) => {
      if (normalizedSelected && pathByKode.has(normalizedSelected)) {
        return computeFitViewBox(pathByKode.get(normalizedSelected)!.bbox, aspect, 2.2, 220);
      }
      if (activeProvince && provinceBboxMap.has(activeProvince)) {
        return computeFitViewBox(provinceBboxMap.get(activeProvince)!, aspect, 1.2, 280);
      }
      return computeFitViewBox(JAVA_BBOX, aspect, 1.08);
    },
    [normalizedSelected, activeProvince, pathByKode, provinceBboxMap]
  );

  const animateViewBoxTo = useCallback((target: ViewBox) => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setVb(target);
      return;
    }
    const start = vbRef.current;
    const startTime = performance.now();
    const duration = 600;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setVb({
        x: start.x + (target.x - start.x) * ease,
        y: start.y + (target.y - start.y) * ease,
        w: start.w + (target.w - start.w) * ease,
        h: start.h + (target.h - start.h) * ease,
      });
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(tick);
      } else {
        animFrameRef.current = null;
      }
    };
    animFrameRef.current = requestAnimationFrame(tick);
  }, []);

  // Re-fit smoothly when selectedKode or activeProvince changes
  useEffect(() => {
    if (mode === 'paper') return;
    if (!kabPaths.length) return;
    animateViewBoxTo(getTargetFitVb(containerAspect));
  }, [mode, normalizedSelected, activeProvince, kabPaths.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Paper mode wrapper size for leader line geometry
  useEffect(() => {
    if (mode !== 'paper' || !paperWrapRef.current) return;
    const el = paperWrapRef.current;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) setPaperSize({ w: rect.width, h: rect.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  // Paper mode: flyTo selected wilayah bbox, reset when cleared
  useEffect(() => {
    if (mode !== 'paper') return;
    if (paperAnimRef.current !== null) {
      cancelAnimationFrame(paperAnimRef.current);
      paperAnimRef.current = null;
    }
    let target: ViewBox = { x: 0, y: 0, w: PAPER_W, h: PAPER_H };
    const norm = selectedKode ? normalizeKode(selectedKode) : null;
    const p = norm ? pathByKode.get(norm) : null;
    if (p) {
      const bw = Math.max(8, p.bbox.maxX - p.bbox.minX);
      const bh = Math.max(8, p.bbox.maxY - p.bbox.minY);
      const pad = 1.9;
      const vw = Math.min(PAPER_W, Math.max(bw * pad, bh * pad * (PAPER_W / PAPER_H)));
      const vh = vw * (PAPER_H / PAPER_W);
      const cx = (p.bbox.minX + p.bbox.maxX) / 2;
      const cy = (p.bbox.minY + p.bbox.maxY) / 2;
      target = {
        x: Math.max(0, Math.min(PAPER_W - vw, cx - vw / 2)),
        y: Math.max(0, Math.min(PAPER_H - vh, cy - vh / 2)),
        w: vw,
        h: vh,
      };
    }
    if (reducedMotion) {
      setPaperVb(target);
      return;
    }
    const start = paperVbRef.current;
    const startTime = performance.now();
    const duration = 520;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setPaperVb({
        x: start.x + (target.x - start.x) * ease,
        y: start.y + (target.y - start.y) * ease,
        w: start.w + (target.w - start.w) * ease,
        h: start.h + (target.h - start.h) * ease,
      });
      if (t < 1) paperAnimRef.current = requestAnimationFrame(tick);
      else paperAnimRef.current = null;
    };
    paperAnimRef.current = requestAnimationFrame(tick);
    return () => {
      if (paperAnimRef.current !== null) {
        cancelAnimationFrame(paperAnimRef.current);
        paperAnimRef.current = null;
      }
    };
  }, [mode, selectedKode, pathByKode, reducedMotion]);

  // ResizeObserver keeps full Java / selected area framed when drawer opens/closes
  useEffect(() => {
    if (mode === 'paper' || !containerRef.current) return;
    const el = containerRef.current;
    const onResize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nextAspect = rect.width / rect.height;
      setSize({ w: rect.width, h: rect.height });
      setVb(getTargetFitVb(nextAspect));
    };
    onResize();
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode, getTargetFitVb]);

  // Register external highlight callback (e.g. from Top5List hover) without re-rendering 119 paths
  useEffect(() => {
    if (!highlightRegister) return;
    highlightRegister((kode) => {
      const norm = kode ? normalizeKode(kode) : null;
      hoverPolyRef.current?.setKode(norm);
    });
  }, [highlightRegister]);

  const defaultFitVb = useMemo(
    () => getTargetFitVb(containerAspect),
    [getTargetFitVb, containerAspect]
  );

  const isModified = useMemo(() => {
    return (
      Math.abs(vb.x - defaultFitVb.x) > 4 ||
      Math.abs(vb.y - defaultFitVb.y) > 4 ||
      Math.abs(vb.w - defaultFitVb.w) > 4
    );
  }, [vb, defaultFitVb]);

  const zoomAt = useCallback(
    (factor: number, normX = 0.5, normY = 0.5) => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      setVb((curr) => {
        const nextW = curr.w * factor;
        return clampViewBox(
          {
            x: curr.x + (curr.w - nextW) * normX,
            y: curr.y + (curr.h - nextW / containerAspect) * normY,
            w: nextW,
            h: nextW / containerAspect,
          },
          containerAspect
        );
      });
    },
    [containerAspect]
  );

  const resetView = useCallback(() => {
    animateViewBoxTo(computeFitViewBox(JAVA_BBOX, containerAspect, 1.08));
  }, [animateViewBoxTo, containerAspect]);

  useEffect(() => {
    if (mode === 'paper') return;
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
    if (mode === 'paper') return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startVb: vbRef.current,
        moved: false,
      };
      pinchRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { dist, vb: vbRef.current };
      dragRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode === 'paper') return;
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
    if (drag && drag.pointerId === e.pointerId) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;

      if (!drag.moved && Math.hypot(dx, dy) > 4) {
        drag.moved = true;
        setIsDragging(true);
        if (animFrameRef.current !== null) {
          cancelAnimationFrame(animFrameRef.current);
          animFrameRef.current = null;
        }
        try {
          svg.setPointerCapture(e.pointerId);
        } catch {
          // ignore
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
        return;
      }
    }

    // Zero-rerender delegated hover tracking
    const target = e.target as SVGElement | null;
    const kode = target?.getAttribute('data-kode') || null;
    if (kode) {
      if (lastHoverKodeRef.current !== kode) {
        lastHoverKodeRef.current = kode;
        hoverPolyRef.current?.setKode(kode);
      }
      hoverTipRef.current?.setHover({
        kode,
        x: Math.max(12, Math.min(rect.width - 12, e.clientX - rect.left)),
        y: Math.max(12, e.clientY - rect.top),
      });
    } else if (lastHoverKodeRef.current !== null) {
      lastHoverKodeRef.current = null;
      hoverPolyRef.current?.setKode(null);
      hoverTipRef.current?.setHover(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode === 'paper') return;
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

  const handleSelectPath = useCallback(
    (kode: string) => {
      if (justDraggedRef.current) return;
      onSelectWilayah?.(kode);
    },
    [onSelectWilayah]
  );

  const handlePaperHover = useCallback(
    (
      e: React.MouseEvent<SVGPathElement>,
      kode: string,
      nama: string,
      val: number | null,
      kat: string | null
    ) => {
      const rect = paperWrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = Math.max(12, Math.min(rect.width - 12, e.clientX - rect.left));
      const y = Math.max(12, e.clientY - rect.top);
      setPaperHovered((curr) =>
        curr && curr.kode === kode
          ? { ...curr, x, y }
          : { kode, nama, val, kat, x, y }
      );
    },
    []
  );

  const handlePaperLeave = useCallback((kode: string) => {
    setPaperHovered((curr) => (curr && curr.kode === kode ? null : curr));
  }, []);

  const highestPoint = useMemo(() => {
    if (!highestRow) return null;
    return projectFn(highestRow.longitude, highestRow.latitude);
  }, [highestRow, projectFn]);

  if (geoError) {
    return <div className="state-msg state-msg--error">{geoError}</div>;
  }

  /* ---------- LANDING HERO PAPER MODE (Unchanged visual behavior) ---------- */
  if (mode === 'paper') {
    const lonLines = [106, 108, 110, 112, 114];
    const latLines = [-6, -7, -8];

    const highestShort = highestRow
      ? highestRow.nama_kabkota.replace(/^Kabupaten\s+/i, 'Kab. ')
      : '';
    const highestVal = highestRow ? getRowValue(highestRow, horizon) : null;
    const highestKode = highestRow ? normalizeKode(highestRow.kode_kabkota) : null;

    return (
      <div
        ref={paperWrapRef}
        className="java-map-paper"
        onMouseLeave={() => setPaperHovered(null)}
      >
        <svg
          viewBox={`${paperVb.x} ${paperVb.y} ${paperVb.w} ${paperVb.h}`}
          role="img"
          aria-label="Peta choropleth PM2.5 119 kabupaten/kota di Pulau Jawa"
          style={{ width: '100%', height: 'auto' }}
        >
          <rect x={0} y={0} width={PAPER_W} height={PAPER_H} fill="#d9e5e3" />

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

          <PaperKabLayer
            paths={kabPaths}
            itemByKode={itemByKode}
            horizon={horizon}
            activeCategory={activeCategory}
            highlightThreshold={highlightThreshold}
            highestKode={highestKode}
            selectedKode={normalizedSelected}
            reducedMotion={reducedMotion}
            onSelect={handleSelectPath}
            onHover={handlePaperHover}
            onLeave={handlePaperLeave}
          />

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

          {paperHovered && pathByKode.get(paperHovered.kode) && (
            <path
              d={pathByKode.get(paperHovered.kode)!.d}
              fill="rgba(15,92,92,0.12)"
              stroke="#102028"
              strokeWidth={1.6}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}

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

          {highestPoint && (
            <g pointerEvents="none">
              {paperSize.w > 0 && paperSize.h > 0 && (
                <line
                  x1={highestPoint[0]}
                  y1={highestPoint[1]}
                  x2={
                    paperVb.x +
                    ((paperSize.w - 110) / paperSize.w) * paperVb.w
                  }
                  y2={paperVb.y + (36 / paperSize.h) * paperVb.h}
                  stroke="#c43d1e"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                  opacity={0.85}
                />
              )}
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

        {paperHovered && (
          <div
            className="map-hover-tip"
            role="status"
            style={{
              left: paperHovered.x,
              top: paperHovered.y,
            }}
          >
            <div className="map-hover-tip__name">{paperHovered.nama}</div>
            <div className="map-hover-tip__row">
              <span className="mono" style={{ fontWeight: 600 }}>
                {formatPm25(paperHovered.val)} µg/m³
              </span>
              <CategoryChip kategori={paperHovered.kat} fallbackValue={paperHovered.val} />
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ---------- DASHBOARD INTERACTIVE MODE (Terang | Gelap | Satelit) ---------- */
  const selectedPath = normalizedSelected ? pathByKode.get(normalizedSelected) : null;
  const selectedRow = normalizedSelected ? itemByKode.get(normalizedSelected) : null;
  const selectedVal = selectedRow ? getRowValue(selectedRow, horizon) : null;
  const selectedKat = selectedRow ? getRowKategori(selectedRow, horizon) : null;
  const selectedFillInfo = getCategoryFill(selectedKat, selectedVal);

  const seaBg =
    basemap === 'terang' ? '#f2f5f6' : basemap === 'gelap' ? '#0d1922' : '#0c2130';
  const landBackdrop =
    basemap === 'terang' ? '#e5ebe9' : basemap === 'gelap' ? '#162632' : 'transparent';
  const provStroke =
    basemap === 'terang'
      ? 'rgba(16, 32, 40, 0.28)'
      : basemap === 'gelap'
      ? 'rgba(255, 255, 255, 0.34)'
      : 'rgba(255, 255, 255, 0.55)';
  const seaTextFill =
    basemap === 'terang' ? 'rgba(16, 32, 40, 0.32)' : 'rgba(255, 255, 255, 0.28)';

  return (
    <div
      ref={containerRef}
      className={`jawa-map jawa-map--${basemap}`}
      style={{ background: seaBg }}
      onMouseLeave={() => {
        if (lastHoverKodeRef.current !== null) {
          lastHoverKodeRef.current = null;
          hoverPolyRef.current?.setKode(null);
          hoverTipRef.current?.setHover(null);
        }
      }}
    >
      <svg
        ref={svgRef}
        className={`jawa-map__svg${isDragging ? ' is-dragging' : ''}`}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Peta interaktif risiko PM2.5 119 kabupaten/kota Pulau Jawa"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={() => {
          if (justDraggedRef.current) return;
          onSelectWilayah?.(null);
        }}
      >
        {basemap === 'satelit' ? (
          <image
            href="/jawa-satelit-102.jpg"
            x={0}
            y={0}
            width={SAT_W}
            height={SAT_H}
            preserveAspectRatio="none"
          />
        ) : (
          <>
            <rect x={0} y={0} width={SAT_W} height={SAT_H} fill={seaBg} />
            {provPaths.map((p) => (
              <path
                key={`bg-${p.kode}`}
                d={p.d}
                fill={landBackdrop}
                stroke="none"
                pointerEvents="none"
              />
            ))}
            <text
              x={projectSatellite(109.5, -5.6)[0]}
              y={projectSatellite(109.5, -5.6)[1]}
              fontSize={12}
              fontFamily="var(--font-mono)"
              letterSpacing="0.22em"
              fill={seaTextFill}
              textAnchor="middle"
              pointerEvents="none"
            >
              LAUT JAWA
            </text>
            <text
              x={projectSatellite(109.5, -8.85)[0]}
              y={projectSatellite(109.5, -8.85)[1]}
              fontSize={12}
              fontFamily="var(--font-mono)"
              letterSpacing="0.22em"
              fill={seaTextFill}
              textAnchor="middle"
              pointerEvents="none"
            >
              SAMUDRA HINDIA
            </text>
          </>
        )}

        {/* 119 Kab/Kota Polygons (Memoized — zero re-render on hover) */}
        <KabkotaLayer
          paths={kabPaths}
          itemByKode={itemByKode}
          horizon={horizon}
          basemap={basemap}
          selectedKode={normalizedSelected}
          activeProvince={activeProvince}
          activeCategories={activeCategories}
          onSelect={handleSelectPath}
        />

        {/* Province outline overlay */}
        {provPaths.map((p) => (
          <path
            key={p.kode}
            d={p.d}
            fill="none"
            stroke={provStroke}
            strokeWidth={1.1}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        ))}

        {/* Hover highlight layer (isolated from 119 paths) */}
        <MapHoverHighlightSvg
          ref={hoverPolyRef}
          pathByKode={pathByKode}
          basemap={basemap}
        />

        {/* Selected polygon raised to top with crisp highlight + subtle glow */}
        {selectedPath && (
          <path
            d={selectedPath.d}
            className="jawa-map__selected-poly"
            fill={selectedFillInfo.fill}
            fillOpacity={Math.min(0.96, selectedFillInfo.opacity + 0.06)}
            stroke={basemap === 'satelit' ? '#ffffff' : '#0B1F2A'}
            strokeWidth={3}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        )}
      </svg>

      {/* Cursor-following HTML Tooltip (isolated from 119 paths) */}
      <MapHoverTooltip ref={hoverTipRef} itemByKode={itemByKode} horizon={horizon} />

      {/* Bottom-left stack: Zoom controls above Legend */}
      <div className="jawa-map__bottom-left">
        <div className="jawa-map__controls" aria-label="Kontrol zoom peta">
          <button
            type="button"
            className="map-ctrl-btn"
            aria-label="Perbesar peta"
            onClick={() => zoomAt(0.75)}
          >
            <PlusIcon size={16} />
          </button>
          <button
            type="button"
            className="map-ctrl-btn"
            aria-label="Perkecil peta"
            onClick={() => zoomAt(1.33)}
          >
            <MinusIcon size={16} />
          </button>
          {isModified && (
            <button
              type="button"
              className="map-ctrl-btn"
              aria-label="Reset posisi peta"
              title="Reset posisi peta"
              onClick={resetView}
            >
              <ResetViewIcon size={16} />
            </button>
          )}
        </div>
        {bottomLeftSlot}
      </div>
    </div>
  );
};
