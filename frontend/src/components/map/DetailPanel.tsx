import React, { useEffect, useRef, useState } from 'react';
import {
  ALERT_THRESHOLD,
  EwsRow,
  HorizonKey,
  TrendPoint,
  WilayahDetailOut,
  fetchApi,
  formatInt,
  formatPm25,
  formatTanggalPendek,
  getKategoriStyle,
  getRowKategori,
  getRowValue,
} from '../../hooks/useLandingData';
import { CategoryChip, CloseIcon } from '../Marks';

interface DetailPanelProps {
  row: EwsRow | null;
  horizon: HorizonKey;
  tanggalObs: string | null;
  tanggalH1: string | null;
  tanggalH2: string | null;
  onClose: () => void;
}

type SheetSnap = 'half' | 'full';

const MiniSparkline: React.FC<{
  d0: number;
  d1: number | null;
  d2: number | null;
}> = ({ d0, d1, d2 }) => {
  const vals = [d0, d1 ?? d0, d2 ?? d1 ?? d0];
  const maxVal = Math.max(ALERT_THRESHOLD * 1.15, ...vals, 30);
  const minVal = 0;
  const W = 280;
  const H = 56;
  const PAD_X = 18;
  const PAD_Y = 10;
  const plotW = W - PAD_X * 2;
  const plotH = H - PAD_Y * 2;

  const pts = vals.map((v, idx) => ({
    x: PAD_X + (idx / 2) * plotW,
    y: PAD_Y + (1 - (v - minVal) / (maxVal - minVal)) * plotH,
    v,
    st: getKategoriStyle(null, v),
  }));

  const thresholdY = PAD_Y + (1 - ALERT_THRESHOLD / maxVal) * plotH;
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y.toFixed(1)}`).join('');

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="detail-sparkline"
      role="img"
      aria-label={`Tren PM2.5: Aktual ${formatPm25(d0)}, H+1 ${formatPm25(d1)}, H+2 ${formatPm25(d2)}`}
    >
      <line
        x1={PAD_X}
        y1={thresholdY}
        x2={W - PAD_X}
        y2={thresholdY}
        stroke="#c43d1e"
        strokeWidth={1}
        strokeDasharray="3 3"
        opacity={0.65}
      />
      <path d={pathD} fill="none" stroke="#0f5c5c" strokeWidth={2} strokeLinecap="round" />
      {pts.map((p, idx) => (
        <circle
          key={idx}
          cx={p.x}
          cy={p.y}
          r={4}
          fill={p.st?.fill ?? '#0f5c5c'}
          stroke="#ffffff"
          strokeWidth={1.5}
        />
      ))}
    </svg>
  );
};

const HistorySparkline: React.FC<{ points: TrendPoint[] }> = ({ points }) => {
  const vals = points
    .map((p) => p.pm25_aktual)
    .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));
  if (vals.length < 2) {
    return <div className="detail-history__empty">Riwayat 30 hari belum tersedia.</div>;
  }
  const W = 300;
  const H = 54;
  const PAD_X = 6;
  const PAD_Y = 8;
  const maxVal = Math.max(ALERT_THRESHOLD * 1.25, ...vals, 30);
  const plotW = W - PAD_X * 2;
  const plotH = H - PAD_Y * 2;
  const pts = vals.map((v, i) => ({
    x: PAD_X + (i / (vals.length - 1)) * plotW,
    y: PAD_Y + (1 - v / maxVal) * plotH,
  }));
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
  const thresholdY = PAD_Y + (1 - ALERT_THRESHOLD / maxVal) * plotH;
  const last = vals[vals.length - 1];
  const lastPt = pts[pts.length - 1];
  const lastStyle = getKategoriStyle(null, last);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="detail-sparkline"
      role="img"
      aria-label={`Riwayat ${vals.length} hari terakhir, terakhir ${formatPm25(last)} µg/m³`}
    >
      <line
        x1={PAD_X}
        y1={thresholdY}
        x2={W - PAD_X}
        y2={thresholdY}
        stroke="#c43d1e"
        strokeWidth={1}
        strokeDasharray="3 3"
        opacity={0.55}
      />
      <path d={pathD} fill="none" stroke="#0f5c5c" strokeWidth={1.8} strokeLinecap="round" />
      <circle
        cx={lastPt.x}
        cy={lastPt.y}
        r={3.5}
        fill={lastStyle?.fill ?? '#0f5c5c'}
        stroke="#ffffff"
        strokeWidth={1.5}
      />
    </svg>
  );
};

export const DetailPanel: React.FC<DetailPanelProps> = ({
  row,
  horizon,
  tanggalObs,
  tanggalH1,
  tanggalH2,
  onClose,
}) => {
  const [snap, setSnap] = useState<SheetSnap>('half');
  const [adviceOpen, setAdviceOpen] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const dragStartRef = useRef<{ y: number; pointerId: number } | null>(null);
  const [history, setHistory] = useState<TrendPoint[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Fetch 30-day history for selected region
  const selectedKode = row?.kode_kabkota ?? null;
  useEffect(() => {
    if (!selectedKode) {
      setHistory([]);
      return;
    }
    let alive = true;
    setHistoryLoading(true);
    setHistory([]);
    fetchApi<WilayahDetailOut>(`/api/ews/${encodeURIComponent(selectedKode)}`)
      .then((data) => {
        if (!alive) return;
        setHistory(data.riwayat_harian ?? []);
      })
      .catch(() => {
        if (alive) setHistory([]);
      })
      .finally(() => {
        if (alive) setHistoryLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedKode]);

  // Reset bottom sheet snap to half when opening a new region
  useEffect(() => {
    if (row) {
      setSnap('half');
      setDragOffsetY(0);
      setAdviceOpen(false);
    }
  }, [row?.kode_kabkota]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc key closes detail panel
  useEffect(() => {
    if (!row) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [row, onClose]);

  if (!row) return null;

  const activeVal = getRowValue(row, horizon);
  const activeKat = getRowKategori(row, horizon);
  const activeStyle = getKategoriStyle(activeKat, activeVal);
  const activeDate =
    horizon === 'd0' ? tanggalObs : horizon === 'd1' ? tanggalH1 : tanggalH2;

  const rek =
    horizon === 'd1'
      ? row.rekomendasi_h1 || activeStyle?.rekomendasiDefault
      : horizon === 'd2'
      ? row.rekomendasi_h2 || activeStyle?.rekomendasiDefault
      : activeStyle?.rekomendasiDefault;

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = { y: e.clientY, pointerId: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;
    const dy = e.clientY - dragStartRef.current.y;
    setDragOffsetY(dy);
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;
    const dy = e.clientY - dragStartRef.current.y;
    dragStartRef.current = null;
    setDragOffsetY(0);
    if (dy > 90) {
      if (snap === 'full') {
        setSnap('half');
      } else {
        onClose();
      }
    } else if (dy < -70) {
      setSnap('full');
    }
  };

  return (
    <aside
      className={`map-detail-drawer is-${snap}`}
      style={dragOffsetY !== 0 ? { transform: `translateY(${Math.max(-120, dragOffsetY)}px)` } : undefined}
      aria-label={`Detail wilayah ${row.nama_kabkota}`}
    >
      {/* Mobile Bottom Sheet Drag Handle */}
      <div
        className="sheet-handle-bar"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
      >
        <span className="sheet-handle" aria-hidden="true" />
      </div>

      <div className="map-detail__head">
        <div>
          <div className="eyebrow">
            {horizon === 'd0' ? 'AKTUAL' : horizon === 'd1' ? 'BESOK H+1' : 'LUSA H+2'} ·{' '}
            {formatTanggalPendek(activeDate).toUpperCase()}
          </div>
          <h2 className="map-detail__title">{row.nama_kabkota}</h2>
          <div className="map-detail__prov">{row.provinsi}</div>
        </div>
        <button
          type="button"
          className="map-detail__close"
          aria-label="Tutup panel detail"
          onClick={onClose}
        >
          <CloseIcon size={14} />
        </button>
      </div>

      <div className="map-detail__metric">
        <div>
          <span className="map-detail__val mono">{formatPm25(activeVal)}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 4 }}>
            µg/m³
          </span>
        </div>
        <CategoryChip kategori={activeKat} fallbackValue={activeVal} />
      </div>

      <div className="map-detail__range">
        Rentang ambang BMKG/ISPU: {activeStyle?.rangeLabel ?? '—'}
      </div>

      {rek && (
        <div className="map-detail__rek-wrap">
          <button
            type="button"
            className="map-detail__rek-toggle"
            aria-expanded={adviceOpen}
            onClick={() => setAdviceOpen((v) => !v)}
          >
            {adviceOpen ? 'Sembunyikan saran' : 'Lihat saran kelompok sensitif'}
          </button>
          <div className={`map-detail__rek${adviceOpen ? ' is-open' : ''}`}>{rek}</div>
        </div>
      )}

      <div className="map-detail__meta">
        <div className="map-detail__meta-item">
          <div className="map-detail__meta-k">Angin</div>
          <div className="mono" style={{ fontWeight: 600 }}>
            {row.wind_speed_10m !== null && row.wind_speed_10m !== undefined
              ? `${formatPm25(row.wind_speed_10m)} m/s`
              : '—'}
          </div>
        </div>
        <div className="map-detail__meta-item">
          <div className="map-detail__meta-k">Penduduk</div>
          <div className="mono" style={{ fontWeight: 600 }}>
            {formatInt(row.penduduk)}
          </div>
        </div>
        <div className="map-detail__meta-item">
          <div className="map-detail__meta-k">Klaster</div>
          <div style={{ fontWeight: 600 }}>{row.zona_klaster ?? '—'}</div>
        </div>
      </div>

      <div className="map-detail__history">
        <div className="eyebrow" style={{ marginBottom: 4 }}>
          Riwayat 30 Hari
        </div>
        {historyLoading ? (
          <div className="detail-history__empty">Memuat riwayat…</div>
        ) : (
          <HistorySparkline points={history} />
        )}
      </div>

      <div className="map-detail__trend">
        <div className="eyebrow" style={{ marginBottom: 4 }}>
          Ringkasan 3 Horizon
        </div>
        <MiniSparkline d0={row.pm25_hari_ini} d1={row.pm25_h1} d2={row.pm25_h2} />
        <div className="map-detail__horizons">
          <div className="map-detail__hrow">
            <span className="mono" style={{ color: 'var(--muted)' }}>
              Aktual
            </span>
            <span className="mono" style={{ fontWeight: 600 }}>
              {formatPm25(row.pm25_hari_ini)} µg/m³
            </span>
            <CategoryChip kategori={row.kategori_hari_ini} fallbackValue={row.pm25_hari_ini} />
          </div>
          <div className="map-detail__hrow">
            <span className="mono" style={{ color: 'var(--muted)' }}>
              Besok H+1
            </span>
            <span className="mono" style={{ fontWeight: 600 }}>
              {formatPm25(row.pm25_h1)} µg/m³
            </span>
            <CategoryChip kategori={row.kategori_h1} fallbackValue={row.pm25_h1} />
          </div>
          <div className="map-detail__hrow">
            <span className="mono" style={{ color: 'var(--muted)' }}>
              Lusa H+2
            </span>
            <span className="mono" style={{ fontWeight: 600 }}>
              {formatPm25(row.pm25_h2)} µg/m³
            </span>
            <CategoryChip kategori={row.kategori_h2} fallbackValue={row.pm25_h2} />
          </div>
        </div>
      </div>
    </aside>
  );
};
