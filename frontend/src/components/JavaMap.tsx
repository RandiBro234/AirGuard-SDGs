import jawaGeo from '../assets/jawa-provinsi.json';
import { KATEGORI_WARNA, formatAngka } from '../hooks/useLandingData';

type Geometry = {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
};

type ProvinceFeature = {
  type: 'Feature';
  properties: { kode: string; nama: string };
  geometry: Geometry;
};

type GeoCollection = {
  type: 'FeatureCollection';
  features: ProvinceFeature[];
};

export type MapPoint = {
  id: string;
  nama: string;
  provinsi: string;
  kategori: string | null;
  value: number | null;
  lat: number;
  lon: number;
};

const LON_MIN = 105.0;
const LON_MAX = 114.8;
const LAT_MIN = -8.9;
const LAT_MAX = -5.7;
const PAD = 18;
const VIEW_W = 1000;
const INNER_W = VIEW_W - PAD * 2;
const DEG_LON = (LON_MAX - LON_MIN);
const PX_LON = INNER_W / DEG_LON;
const PX_LAT = PX_LON * Math.cos((7.3 * Math.PI) / 180);
const INNER_H = (LAT_MAX - LAT_MIN) * PX_LAT;
const VIEW_H = Math.round(INNER_H + PAD * 2);

function project(lon: number, lat: number): [number, number] {
  return [PAD + (lon - LON_MIN) * PX_LON, PAD + (LAT_MAX - lat) * PX_LAT];
}

function ringToPath(ring: number[][]): string {
  return ring
    .map(([lon, lat], idx) => {
      const [x, y] = project(lon, lat);
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ') + ' Z';
}

function geometryToPath(geometry: Geometry): string {
  if (geometry.type === 'Polygon') {
    return (geometry.coordinates as number[][][]).map(ringToPath).join(' ');
  }
  const polys = (geometry.coordinates as number[][][][]).filter((poly) => {
    const ring = poly[0];
    const lons = ring.map((c) => c[0]);
    const lats = ring.map((c) => c[1]);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    // Buang pulau di luar bingkai Pulau Jawa (mis. Kangean/Masolembok di atas 114.8 BT)
    return maxLon >= LON_MIN && minLon <= LON_MAX && maxLat >= LAT_MIN && minLat <= LAT_MAX;
  });
  return polys.map((poly) => poly.map(ringToPath).join(' ')).join(' ');
}

const PROVINCE_FILL: Record<string, string> = {
  Banten: '#E2ECE7',
  'DKI Jakarta': '#F1E6D8',
  'Jawa Barat': '#D9E9E2',
  'Jawa Tengah': '#E6EFE9',
  'DI Yogyakarta': '#F1E8D8',
  'Jawa Timur': '#D6E6E1',
};

const PROVINCE_LABEL: Record<string, { short: string; lon: number; lat: number }> = {
  Banten: { short: 'BANTEN', lon: 106.18, lat: -6.55 },
  'DKI Jakarta': { short: 'DKI', lon: 106.86, lat: -6.16 },
  'Jawa Barat': { short: 'JABAR', lon: 107.62, lat: -6.95 },
  'Jawa Tengah': { short: 'JATENG', lon: 110.35, lat: -7.22 },
  'DI Yogyakarta': { short: 'DIY', lon: 110.42, lat: -7.88 },
  'Jawa Timur': { short: 'JATIM', lon: 112.6, lat: -7.72 },
};

const PROVINCE_PATHS = (jawaGeo as unknown as GeoCollection).features.map((f) => ({
  nama: f.properties.nama,
  d: geometryToPath(f.geometry),
}));

const PROVINCE_LABELS = Object.entries(PROVINCE_LABEL).map(([nama, meta]) => {
  const [x, y] = project(meta.lon, meta.lat);
  return { nama, short: meta.short, x, y };
});

export function JavaMap({
  points,
  variant = 'hero',
}: {
  points: MapPoint[];
  variant?: 'hero' | 'detail';
}) {
  return (
    <svg
      className={`jawa-map jawa-map--${variant}`}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role="img"
      aria-label="Peta Pulau Jawa dengan enam provinsi dan titik risiko kualitas udara"
    >
      <g className="jawa-map__provinces">
        {PROVINCE_PATHS.map((p) => (
          <path
            key={p.nama}
            d={p.d}
            fill={PROVINCE_FILL[p.nama] ?? '#E2ECE7'}
            stroke="#0F5C5C"
            strokeOpacity={variant === 'hero' ? 0.55 : 0.42}
            strokeWidth={variant === 'hero' ? 1.15 : 1}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>

      {variant === 'detail' && (
        <g className="jawa-map__labels" aria-hidden="true">
          {PROVINCE_LABELS.map((l) => (
            <text
              key={l.nama}
              x={l.x}
              y={l.y}
              textAnchor="middle"
              className="map-province-label"
            >
              {l.short}
            </text>
          ))}
        </g>
      )}

      <g className="jawa-map__points">
        {points.map((pt, idx) => {
          const [x, y] = project(pt.lon, pt.lat);
          const color = KATEGORI_WARNA[pt.kategori ?? ''] ?? '#D64B2A';
          const showLabel = variant === 'detail' ? idx < 2 : idx === 0;
          const anchor = x > 820 ? 'end' : x < 180 ? 'start' : 'middle';
          const dy = variant === 'detail' && idx === 1 ? 18 : idx === 0 ? -13 : 14;
          const label = variant === 'detail' ? `${pt.nama} · ${formatAngka(pt.value)}` : pt.nama;
          return (
            <g key={`${pt.id}-${idx}`} className="map-point">
              <title>
                {pt.nama} ({pt.provinsi}) — {formatAngka(pt.value)} µg/m³
              </title>
              {idx === 0 && (
                <circle
                  cx={x}
                  cy={y}
                  r={14}
                  fill={color}
                  opacity={0.16}
                  className="map-point__pulse"
                />
              )}
              <circle cx={x} cy={y} r={idx === 0 ? 6.2 : 4.8} fill={color} stroke="#FBFAF7" strokeWidth={1.8} />
              {showLabel && (
                <text x={x} y={y + dy} textAnchor={anchor} className="map-point-label">
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
