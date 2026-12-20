import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { JavaMap } from '../components/JavaMap';
import {
  AirGuardLogoMark,
  CategoryChip,
  DownloadIcon,
  SparkChatIcon,
} from '../components/Marks';
import { ProyeksiChart, TrendChart } from '../components/TrendChart';
import {
  API_BASE,
  AnalitikOut,
  BMKG_CATEGORIES,
  CHAT_ENABLED,
  EwsRow,
  EwsSummaryOut,
  HorizonKey,
  OverviewOut,
  ProyeksiOut,
  TrenLineOut,
  WilayahDetailOut,
  fetchApi,
  formatDecimal,
  formatInt,
  formatPercent,
  formatPm25,
  formatSigned,
  formatTanggalPendek,
  getDistribusi,
  getKategoriStyle,
  getRowKategori,
  getRowValue,
  isDataStale,
  normalizeKode,
} from '../hooks/useLandingData';

type DashTab = 'peta' | 'analisis' | 'proyeksi' | 'evaluasi' | 'wilayah';

const HASH_TO_TAB: Record<string, DashTab> = {
  '': 'peta',
  '#': 'peta',
  '#peta': 'peta',
  '#analisis': 'analisis',
  '#proyeksi': 'proyeksi',
  '#evaluasi': 'evaluasi',
  '#wilayah': 'wilayah',
};

const TAB_TO_HASH: Record<DashTab, string> = {
  peta: '',
  analisis: '#analisis',
  proyeksi: '#proyeksi',
  evaluasi: '#evaluasi',
  wilayah: '#wilayah',
};

const TAB_LIST: { id: DashTab; label: string }[] = [
  { id: 'peta', label: 'Peta' },
  { id: 'analisis', label: 'Analisis' },
  { id: 'proyeksi', label: 'Proyeksi' },
  { id: 'evaluasi', label: 'Evaluasi Model' },
  { id: 'wilayah', label: 'Semua Wilayah' },
];

function parseTabFromHash(): DashTab {
  const h = window.location.hash.toLowerCase();
  return HASH_TO_TAB[h] ?? 'peta';
}

function csvEscape(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

interface AsyncBox<T> {
  loading: boolean;
  error: string | null;
  data: T | null;
}

/* Proposed Hybrid RAG Drawer (rendered only when VITE_CHAT_ENABLED=true) */
interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  mode?: 'database' | 'dokumen' | 'hybrid';
  sitasi?: { judul: string; sumber: string }[];
}

const ProposedChatDrawer: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Halo. Tanyakan kondisi PM2.5 wilayah di Pulau Jawa atau konsep ambang BMKG/ISPU dan metodologi model.',
    },
  ]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const nextHistory = [...messages, { role: 'user' as const, content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    try {
      // PROPOSED endpoint (not yet implemented in backend)
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.ok) throw new Error('Chat unavailable');
      const data = (await res.json()) as {
        answer: string;
        mode?: 'database' | 'dokumen' | 'hybrid';
        sitasi?: { judul: string; sumber: string }[];
      };
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.answer, mode: data.mode, sitasi: data.sitasi },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Asisten belum aktif atau gagal menjawab. Coba lagi nanti.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          className="btn btn--solid chat-fab"
          onClick={() => setOpen(true)}
        >
          <SparkChatIcon size={16} />
          Tanya AirGuard
        </button>
      )}
      {open && (
        <aside className="chat-drawer" aria-label="Asisten Tanya AirGuard">
          <div className="chat-drawer__head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="brand__mark" style={{ width: 28, height: 28 }}>
                <SparkChatIcon size={15} />
              </span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Tanya AirGuard</div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--faint)' }}>
                  Hybrid RAG · angka dari database
                </div>
              </div>
            </div>
            <button
              type="button"
              className="map-detail__close"
              aria-label="Tutup asisten"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          <div className="chat-drawer__body">
            {messages.length === 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {[
                  'Wilayah mana yang Tidak Sehat besok?',
                  'Berapa PM2.5 di Kudus H+1?',
                  'Bagaimana ambang BMKG/ISPU?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="btn btn--ghost btn--sm"
                    style={{ fontSize: 11.5 }}
                    onClick={() => sendMessage(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`mock-bubble ${
                  m.role === 'user' ? 'mock-bubble--user' : 'mock-bubble--bot-light'
                }`}
              >
                {m.mode && (
                  <span className={`rag-route${m.mode === 'dokumen' ? ' rag-route--doc' : ''}`}>
                    {m.mode === 'database' ? 'QUERY DATABASE' : 'RAG DOKUMEN'}
                  </span>
                )}
                <div>{m.content}</div>
                {m.sitasi && m.sitasi.length > 0 && (
                  <div className="mono" style={{ fontSize: 10, marginTop: 4, color: 'var(--teal)' }}>
                    {m.sitasi.map((s, i) => `[${i + 1}] ${s.judul}`).join(' · ')}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>
                Mengambil jawaban…
              </div>
            )}
          </div>
          <form
            className="chat-drawer__foot"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
          >
            <input
              className="pill-input"
              placeholder="Tanya wilayah atau konsep…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn--solid btn--sm"
              disabled={!input.trim() || sending}
            >
              Kirim
            </button>
          </form>
        </aside>
      )}
    </>
  );
};

export const Dashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<DashTab>(parseTabFromHash);
  const [horizon, setHorizon] = useState<HorizonKey>('d1');
  const [selectedKode, setSelectedKode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const k = params.get('kode');
    return k ? normalizeKode(k) : null;
  });
  const [showTop5, setShowTop5] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 760 : true
  );

  // Core data states
  const [overviewBox, setOverviewBox] = useState<AsyncBox<OverviewOut>>({
    loading: true,
    error: null,
    data: null,
  });
  const [ewsBox, setEwsBox] = useState<AsyncBox<EwsSummaryOut>>({
    loading: true,
    error: null,
    data: null,
  });
  const [trenBox, setTrenBox] = useState<AsyncBox<TrenLineOut>>({
    loading: true,
    error: null,
    data: null,
  });

  // Tab 3: Proyeksi
  const [proyeksiProvinsi, setProyeksiProvinsi] = useState<string>('');
  const [proyeksiBox, setProyeksiBox] = useState<AsyncBox<ProyeksiOut>>({
    loading: false,
    error: null,
    data: null,
  });

  // Tab 4: Evaluasi Model
  const [analitikBox, setAnalitikBox] = useState<AsyncBox<AnalitikOut>>({
    loading: false,
    error: null,
    data: null,
  });
  const analitikFetchedRef = React.useRef(false);
  const [episodeHistoryKey, setEpisodeHistoryKey] = useState<string | null>(null);
  const [episodeHistoryBox, setEpisodeHistoryBox] = useState<AsyncBox<WilayahDetailOut>>({
    loading: false,
    error: null,
    data: null,
  });

  // Tab 5: Semua Wilayah filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProvinsi, setFilterProvinsi] = useState('');
  const [tableSortHorizon, setTableSortHorizon] = useState<HorizonKey>('d1');

  useEffect(() => {
    const onHash = () => setActiveTab(parseTabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const switchTab = useCallback((tab: DashTab) => {
    setActiveTab(tab);
    const nextHash = TAB_TO_HASH[tab];
    if (nextHash) {
      window.history.replaceState(null, '', `/dashboard${nextHash}`);
    } else {
      window.history.replaceState(null, '', '/dashboard');
    }
  }, []);

  // Load initial overview + ews + tren
  useEffect(() => {
    let alive = true;
    fetchApi<OverviewOut>('/api/overview')
      .then((data) => alive && setOverviewBox({ loading: false, error: null, data }))
      .catch(() =>
        alive && setOverviewBox({ loading: false, error: 'Ringkasan gagal dimuat.', data: null })
      );

    fetchApi<EwsSummaryOut>('/api/ews?horizon=1')
      .then((data) => alive && setEwsBox({ loading: false, error: null, data }))
      .catch(() =>
        alive && setEwsBox({ loading: false, error: 'Data wilayah gagal dimuat.', data: null })
      );

    fetchApi<TrenLineOut>('/api/tren?days=30')
      .then((data) => alive && setTrenBox({ loading: false, error: null, data }))
      .catch(() =>
        alive && setTrenBox({ loading: false, error: 'Grafik tren gagal dimuat.', data: null })
      );

    return () => {
      alive = false;
    };
  }, []);

  // Load Proyeksi when tab active or province changes
  useEffect(() => {
    if (activeTab !== 'proyeksi') return;
    let alive = true;
    setProyeksiBox((prev) => ({ ...prev, loading: true, error: null }));
    const qs = proyeksiProvinsi ? `?provinsi=${encodeURIComponent(proyeksiProvinsi)}` : '';
    fetchApi<ProyeksiOut>(`/api/proyeksi${qs}`, 15000)
      .then((data) => alive && setProyeksiBox({ loading: false, error: null, data }))
      .catch(() =>
        alive &&
        setProyeksiBox({ loading: false, error: 'Data proyeksi musiman gagal dimuat.', data: null })
      );
    return () => {
      alive = false;
    };
  }, [activeTab, proyeksiProvinsi]);

  // Load Analitik lazily when tab Evaluasi active
  useEffect(() => {
    if (activeTab !== 'evaluasi') return;
    if (analitikFetchedRef.current) return;
    analitikFetchedRef.current = true;
    setAnalitikBox({ loading: true, error: null, data: null });
    fetchApi<AnalitikOut>('/api/analitik', 20000)
      .then((data) => setAnalitikBox({ loading: false, error: null, data }))
      .catch(() => {
        analitikFetchedRef.current = false;
        setAnalitikBox({ loading: false, error: 'Data evaluasi model gagal dimuat.', data: null });
      });
  }, [activeTab]);

  const loadEpisodeHistory = (kode: string, mulai: string) => {
    const key = `${kode}-${mulai}`;
    if (episodeHistoryKey === key && episodeHistoryBox.data) {
      setEpisodeHistoryKey(null);
      return;
    }
    setEpisodeHistoryKey(key);
    setEpisodeHistoryBox({ loading: true, error: null, data: null });
    fetchApi<WilayahDetailOut>(`/api/ews/${encodeURIComponent(kode)}`)
      .then((data) => setEpisodeHistoryBox({ loading: false, error: null, data }))
      .catch(() =>
        setEpisodeHistoryBox({
          loading: false,
          error: 'Riwayat 14 hari wilayah gagal dimuat.',
          data: null,
        })
      );
  };

  const ewsItems = ewsBox.data?.items ?? [];
  const tanggalObs = ewsBox.data?.tanggal_observasi || overviewBox.data?.tanggal_akhir || null;
  const tanggalH1 = ewsBox.data?.tanggal_h1 || overviewBox.data?.tanggal_h1 || null;
  const tanggalH2 = ewsBox.data?.tanggal_h2 || overviewBox.data?.tanggal_h2 || null;

  const stale = Boolean(tanggalH1 && isDataStale(tanggalH1));
  const apiFailed = Boolean(ewsBox.error && overviewBox.error);

  const selectedRow: EwsRow | null = useMemo(() => {
    if (!selectedKode || !ewsItems.length) return null;
    const norm = normalizeKode(selectedKode);
    return ewsItems.find((r) => normalizeKode(r.kode_kabkota) === norm) ?? null;
  }, [selectedKode, ewsItems]);

  const top5Rows = useMemo(() => {
    return [...ewsItems]
      .sort((a, b) => (getRowValue(b, horizon) ?? -1) - (getRowValue(a, horizon) ?? -1))
      .slice(0, 5);
  }, [ewsItems, horizon]);

  const activeDist = useMemo(() => {
    const src = overviewBox.data ?? ewsBox.data;
    if (!src) return {};
    return getDistribusi(src, horizon);
  }, [overviewBox.data, ewsBox.data, horizon]);

  /* Analisis calculations */
  const analisisStats = useMemo(() => {
    if (!ewsItems.length) return null;
    const avg = (h: HorizonKey) => {
      const vals = ewsItems
        .map((r) => getRowValue(r, h))
        .filter((v): v is number => v !== null);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    };
    const avgD0 = avg('d0');
    const avgD1 = avg('d1');
    const avgD2 = avg('d2');
    const deltaPct = avgD0 > 0 ? ((avgD1 - avgD0) / avgD0) * 100 : 0;
    const alertD1 = ewsItems.filter((r) => (r.pm25_h1 ?? 0) > 55.4).length;
    const alertD2 = ewsItems.filter((r) => (r.pm25_h2 ?? 0) > 55.4).length;

    const provMap = new Map<string, { sum: number; count: number }>();
    for (const r of ewsItems) {
      const v = getRowValue(r, horizon);
      if (v === null) continue;
      const cur = provMap.get(r.provinsi) ?? { sum: 0, count: 0 };
      cur.sum += v;
      cur.count += 1;
      provMap.set(r.provinsi, cur);
    }
    const provRanking = Array.from(provMap.entries())
      .map(([provinsi, s]) => ({ provinsi, rata: s.sum / s.count, jumlah: s.count }))
      .sort((a, b) => b.rata - a.rata);

    const risers = [...ewsItems]
      .filter((r) => r.pm25_h1 !== null)
      .map((r) => ({ ...r, delta: (r.pm25_h1 ?? 0) - r.pm25_hari_ini }))
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 5);

    const activeAvg = horizon === 'd0' ? avgD0 : horizon === 'd1' ? avgD1 : avgD2;
    const dist = ewsBox.data ? getDistribusi(ewsBox.data, horizon) : {};
    const activeTidakSehat =
      (dist['Tidak Sehat'] ?? 0) +
      (dist['Sangat Tidak Sehat'] ?? 0) +
      (dist['Berbahaya'] ?? 0);

    return {
      avgD0,
      avgD1,
      avgD2,
      deltaPct,
      alertD1,
      alertD2,
      provRanking,
      risers,
      activeAvg,
      activeTidakSehat,
    };
  }, [ewsItems, ewsBox.data, horizon]);

  /* Semua Wilayah filtered & sorted */
  const filteredWilayah = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ewsItems
      .filter((r) => {
        if (filterProvinsi && r.provinsi !== filterProvinsi) return false;
        if (q && !r.nama_kabkota.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort(
        (a, b) =>
          (getRowValue(b, tableSortHorizon) ?? -1) - (getRowValue(a, tableSortHorizon) ?? -1)
      );
  }, [ewsItems, searchQuery, filterProvinsi, tableSortHorizon]);

  const exportCsv = () => {
    const headers = [
      'kode_kabkota',
      'nama_kabkota',
      'provinsi',
      'pm25_hari_ini',
      'kategori_hari_ini',
      'pm25_h1',
      'kategori_h1',
      'pm25_h2',
      'kategori_h2',
    ];
    const lines = [headers.join(',')];
    for (const r of filteredWilayah) {
      lines.push(
        [
          csvEscape(r.kode_kabkota),
          csvEscape(r.nama_kabkota),
          csvEscape(r.provinsi),
          csvEscape(r.pm25_hari_ini?.toFixed(2)),
          csvEscape(r.kategori_hari_ini),
          csvEscape(r.pm25_h1 !== null ? r.pm25_h1.toFixed(2) : ''),
          csvEscape(getRowKategori(r, 'd1')),
          csvEscape(r.pm25_h2 !== null ? r.pm25_h2.toFixed(2) : ''),
          csvEscape(getRowKategori(r, 'd2')),
        ].join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `airguard_${tableSortHorizon}_${tanggalObs ?? 'data'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const horizonLabelDate = (h: HorizonKey) =>
    formatTanggalPendek(h === 'd0' ? tanggalObs : h === 'd1' ? tanggalH1 : tanggalH2);

  return (
    <div className={`dash-shell${activeTab === 'peta' ? ' dash-shell--map' : ''}`}>
      {/* Topbar */}
      <header className="dash-topbar">
        <div className="container-wide dash-topbar__inner">
          <a href="/" className="brand">
            <span className="brand__mark">
              <AirGuardLogoMark size={18} />
            </span>
            <span className="brand__text">
              <span>AirGuard SDGs</span>
              <span className="brand__sub">Dashboard EWS</span>
            </span>
          </a>

          <div className="dash-tabs" role="tablist" aria-label="Tab dashboard AirGuard">
            {TAB_LIST.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`dash-tab${activeTab === tab.id ? ' is-active' : ''}`}
                onClick={() => switchTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="dash-topbar__right">
            <div className={`status-pill${stale || apiFailed ? ' status-pill--stale' : ''}`}>
              <span className={`status-dot${stale || apiFailed ? ' status-dot--warn' : ''}`} />
              <span>
                {apiFailed
                  ? 'API TERPUTUS'
                  : stale
                  ? `DATA TERTUNDA · ${formatTanggalPendek(tanggalObs)}`
                  : tanggalObs
                  ? `DATA LIVE · ${formatTanggalPendek(tanggalObs)}`
                  : 'MEMUAT…'}
              </span>
            </div>
            <a
              href="https://t.me/airguard_jawa_ews_bot"
              target="_blank"
              rel="noreferrer"
              className="btn btn--ghost btn--sm"
            >
              Telegram
            </a>
          </div>
        </div>
      </header>

      {/* Thin stale-data banner */}
      {stale && !apiFailed && (
        <div className="stale-banner" role="status">
          <div className="container-wide stale-banner__inner">
            <span>
              Data tertunda: observasi terakhir per <strong>{formatTanggalPendek(tanggalObs)}</strong>{' '}
              (target prediksi H+1: {formatTanggalPendek(tanggalH1)}).
            </span>
            <span className="mono">Sumber: Open-Meteo · Pipeline 06:00 WIB</span>
          </div>
        </div>
      )}

      {/* TAB 1: PETA */}
      {activeTab === 'peta' && (
        <main className="map-workspace">
          {ewsBox.error && !ewsItems.length ? (
            <div className="container" style={{ paddingTop: 40 }}>
              <div className="state-msg state-msg--error">{ewsBox.error}</div>
            </div>
          ) : (
            <JavaMap
              mode="satellite"
              items={ewsItems}
              horizon={horizon}
              selectedKode={selectedKode}
              onSelectWilayah={(kode) => setSelectedKode(kode)}
            />
          )}

          {/* Horizon Switcher top-left */}
          <div className="map-float-horizon" role="group" aria-label="Pilih horizon prediksi">
            {(
              [
                { id: 'd0', label: 'AKTUAL' },
                { id: 'd1', label: 'BESOK' },
                { id: 'd2', label: 'LUSA' },
              ] as const
            ).map((h) => (
              <button
                key={h.id}
                type="button"
                className={`map-float-horizon__btn${horizon === h.id ? ' is-active' : ''}`}
                onClick={() => {
                  setHorizon(h.id);
                  setSelectedKode(null);
                }}
              >
                <span className="map-float-horizon__kicker">{h.label}</span>
                <span className="map-float-horizon__date">{horizonLabelDate(h.id)}</span>
              </button>
            ))}
          </div>

          {/* Toggle Top 5 top-right */}
          <button
            type="button"
            className="btn btn--ghost btn--sm map-float-top5-toggle"
            onClick={() => setShowTop5((v) => !v)}
          >
            {showTop5 ? 'Sembunyikan Top 5' : 'Tampilkan Top 5'}
          </button>

          {/* Bottom-left Top 5 + Legend */}
          <div className="map-float-legend">
            {showTop5 && (
              <div className="map-top5-list">
                <div className="map-float-legend__title">
                  Top 5 PM2.5 · {horizon === 'd0' ? 'Aktual' : horizon === 'd1' ? 'Besok (H+1)' : 'Lusa (H+2)'}
                </div>
                {ewsBox.loading ? (
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    Memuat peringkat…
                  </div>
                ) : ewsBox.error ? (
                  <div style={{ fontSize: 12, color: 'var(--alert)' }}>{ewsBox.error}</div>
                ) : (
                  top5Rows.map((row, idx) => {
                    const val = getRowValue(row, horizon);
                    const st = getKategoriStyle(getRowKategori(row, horizon), val);
                    return (
                      <button
                        key={row.kode_kabkota}
                        type="button"
                        className="map-top5-row"
                        onClick={() => setSelectedKode(normalizeKode(row.kode_kabkota))}
                      >
                        <span className="map-top5-row__left">
                          <span className="map-top5-row__rank">{idx + 1}</span>
                          <span
                            className="legend-swatch"
                            style={{ background: st?.fill ?? '#9aa7aa' }}
                          />
                          <span className="map-top5-row__name">{row.nama_kabkota}</span>
                        </span>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                          {formatPm25(val)} µg/m³
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            <div className="map-float-legend__title">Kategori BMKG / ISPU</div>
            <div className="map-legend-grid">
              {BMKG_CATEGORIES.map((cat) => (
                <div key={cat.nama} className="map-legend-row">
                  <span className="map-legend-row__left">
                    <span className="legend-swatch" style={{ background: cat.fill }} />
                    <span>{cat.nama}</span>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--faint)' }}>
                      {cat.rangeLabel}
                    </span>
                  </span>
                  <span className="mono" style={{ fontWeight: 600 }}>
                    {formatInt(activeDist[cat.nama] ?? 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="map-disclaimer">
            Data PM2.5: Open-Meteo (model grid CAMS ~40 km). Kategori: BMKG/ISPU. Bukan klaim medis.
          </div>

          {/* Detail Panel */}
          {selectedRow && (
            <aside className="map-detail" aria-label={`Detail wilayah ${selectedRow.nama_kabkota}`}>
              {(() => {
                const activeVal = getRowValue(selectedRow, horizon);
                const activeKat = getRowKategori(selectedRow, horizon);
                const activeStyle = getKategoriStyle(activeKat, activeVal);
                const rek =
                  horizon === 'd1'
                    ? selectedRow.rekomendasi_h1 || activeStyle?.rekomendasiDefault
                    : horizon === 'd2'
                    ? selectedRow.rekomendasi_h2 || activeStyle?.rekomendasiDefault
                    : activeStyle?.rekomendasiDefault;

                return (
                  <>
                    <div className="map-detail__head">
                      <div>
                        <div className="eyebrow">
                          {horizon === 'd0' ? 'AKTUAL' : horizon === 'd1' ? 'BESOK H+1' : 'LUSA H+2'} ·{' '}
                          {horizonLabelDate(horizon).toUpperCase()}
                        </div>
                        <h3 className="map-detail__title">{selectedRow.nama_kabkota}</h3>
                      </div>
                      <button
                        type="button"
                        className="map-detail__close"
                        aria-label="Tutup panel detail"
                        onClick={() => setSelectedKode(null)}
                      >
                        ×
                      </button>
                    </div>
                    <div className="map-detail__prov">{selectedRow.provinsi}</div>

                    <div className="map-detail__metric">
                      <div>
                        <span className="map-detail__val">{formatPm25(activeVal)}</span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 4 }}>
                          µg/m³
                        </span>
                      </div>
                      <CategoryChip kategori={activeKat} fallbackValue={activeVal} />
                    </div>

                    <div className="map-detail__range">
                      Rentang ambang: {activeStyle?.rangeLabel ?? '—'}
                    </div>

                    {rek && <div className="map-detail__rek">{rek}</div>}

                    <div className="map-detail__meta">
                      <div className="map-detail__meta-item">
                        <div className="map-detail__meta-k">Angin</div>
                        <div className="mono" style={{ fontWeight: 600 }}>
                          {selectedRow.wind_speed_10m !== null &&
                          selectedRow.wind_speed_10m !== undefined
                            ? `${formatPm25(selectedRow.wind_speed_10m)} m/s`
                            : '—'}
                        </div>
                      </div>
                      <div className="map-detail__meta-item">
                        <div className="map-detail__meta-k">Penduduk</div>
                        <div className="mono" style={{ fontWeight: 600 }}>
                          {formatInt(selectedRow.penduduk)}
                        </div>
                      </div>
                      <div className="map-detail__meta-item">
                        <div className="map-detail__meta-k">Klaster</div>
                        <div style={{ fontWeight: 600 }}>{selectedRow.zona_klaster ?? '—'}</div>
                      </div>
                    </div>

                    <div className="map-detail__horizons">
                      <div className="map-detail__hrow">
                        <span className="mono" style={{ color: 'var(--muted)' }}>
                          Aktual
                        </span>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {formatPm25(selectedRow.pm25_hari_ini)} µg/m³
                        </span>
                        <CategoryChip
                          kategori={selectedRow.kategori_hari_ini}
                          fallbackValue={selectedRow.pm25_hari_ini}
                        />
                      </div>
                      <div className="map-detail__hrow">
                        <span className="mono" style={{ color: 'var(--muted)' }}>
                          Besok H+1
                        </span>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {formatPm25(selectedRow.pm25_h1)} µg/m³
                        </span>
                        <CategoryChip
                          kategori={selectedRow.kategori_h1}
                          fallbackValue={selectedRow.pm25_h1}
                        />
                      </div>
                      <div className="map-detail__hrow">
                        <span className="mono" style={{ color: 'var(--muted)' }}>
                          Lusa H+2
                        </span>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {formatPm25(selectedRow.pm25_h2)} µg/m³
                        </span>
                        <CategoryChip
                          kategori={selectedRow.kategori_h2}
                          fallbackValue={selectedRow.pm25_h2}
                        />
                      </div>
                    </div>
                  </>
                );
              })()}
            </aside>
          )}
        </main>
      )}

      {/* TAB 2: ANALISIS */}
      {activeTab === 'analisis' && (
        <main className="dash-page">
          <div className="container">
            <div className="dash-header">
              <div>
                <div className="eyebrow">
                  ANALISIS PM2.5 · PULAU JAWA · 6 PROVINSI · 119 KAB/KOTA
                </div>
                <h1 className="dash-header__title">Kondisi udara Pulau Jawa</h1>
                <div className="dash-header__meta">
                  DATA PER {formatTanggalPendek(tanggalObs).toUpperCase()} · H+1{' '}
                  {formatTanggalPendek(tanggalH1).toUpperCase()} · H+2{' '}
                  {formatTanggalPendek(tanggalH2).toUpperCase()} · 06:00 WIB
                </div>
              </div>

              <div className="map-tabs" role="group" aria-label="Pilih horizon analisis">
                {(
                  [
                    { id: 'd0', label: 'Aktual' },
                    { id: 'd1', label: 'Besok · H+1' },
                    { id: 'd2', label: 'Lusa · H+2' },
                  ] as const
                ).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className={`map-tabs__btn${horizon === h.id ? ' is-active' : ''}`}
                    onClick={() => setHorizon(h.id)}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            {ewsBox.loading ? (
              <div className="state-msg">Memuat ringkasan analisis Pulau Jawa…</div>
            ) : ewsBox.error || !analisisStats ? (
              <div className="state-msg state-msg--error">
                {ewsBox.error ?? 'Data analisis gagal dimuat.'}
              </div>
            ) : (
              <>
                <div className="kpi-grid">
                  <div className="dash-stat">
                    <div className="dash-stat__label">Rata-rata hari ini</div>
                    <div className="dash-stat__val">
                      {formatPm25(analisisStats.avgD0)}
                      <span className="dash-stat__unit">µg/m³</span>
                    </div>
                    <div className="dash-stat__sub">
                      {formatTanggalPendek(tanggalObs)} · 119 kab/kota
                    </div>
                  </div>

                  <div className="dash-stat">
                    <div className="dash-stat__label">Prediksi H+1</div>
                    <div className="dash-stat__val">
                      {formatPm25(analisisStats.avgD1)}
                      <span className="dash-stat__unit">µg/m³</span>
                    </div>
                    <div className="dash-stat__sub">
                      <span className={analisisStats.deltaPct >= 0 ? 'delta-up' : 'delta-down'}>
                        {formatSigned(analisisStats.deltaPct, 1, '%')}
                      </span>{' '}
                      vs hari ini
                    </div>
                  </div>

                  <div
                    className={`dash-stat${
                      analisisStats.alertD1 > 0 ? ' dash-stat--alert' : ''
                    }`}
                  >
                    <div className="dash-stat__label">Wilayah waspada H+1</div>
                    <div className="dash-stat__val">
                      {formatInt(analisisStats.alertD1)}
                      <span className="dash-stat__unit">/ 119</span>
                    </div>
                    <div className="dash-stat__sub">Melewati ambang &gt; 55,4 µg/m³</div>
                  </div>

                  <div className="dash-stat">
                    <div className="dash-stat__label">Prediksi H+2</div>
                    <div className="dash-stat__val">
                      {formatPm25(analisisStats.avgD2)}
                      <span className="dash-stat__unit">µg/m³</span>
                    </div>
                    <div className="dash-stat__sub">
                      {formatInt(analisisStats.alertD2)} wilayah Tidak Sehat
                    </div>
                  </div>
                </div>

                <div className="narrative-card">
                  Pada horizon{' '}
                  <strong>
                    {horizon === 'd0' ? 'Aktual' : horizon === 'd1' ? 'Besok (H+1)' : 'Lusa (H+2)'}
                  </strong>{' '}
                  ({horizonLabelDate(horizon)}), rata-rata PM2.5 Pulau Jawa tercatat{' '}
                  <strong className="mono">{formatPm25(analisisStats.activeAvg)} µg/m³</strong>{' '}
                  dengan{' '}
                  <strong className="mono">
                    {formatInt(analisisStats.activeTidakSehat)} kabupaten/kota
                  </strong>{' '}
                  berada pada kategori Tidak Sehat ke atas (&gt; 55,4 µg/m³). Provinsi dengan
                  rata-rata tertinggi adalah{' '}
                  <strong>{analisisStats.provRanking[0]?.provinsi ?? '—'}</strong> (
                  <span className="mono">
                    {formatPm25(analisisStats.provRanking[0]?.rata)} µg/m³
                  </span>
                  ).
                </div>

                <div className="dash-grid-main">
                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Deret Waktu 30 Hari</div>
                        <h2 className="dash-card__title">Tren aktual vs prediksi H+1 &amp; H+2</h2>
                      </div>
                      <span className="dash-card__right">
                        {trenBox.data?.nama_wilayah ?? 'Pulau Jawa'}
                      </span>
                    </div>
                    {trenBox.loading ? (
                      <div className="state-msg">Memuat grafik tren 30 hari…</div>
                    ) : trenBox.error || !trenBox.data ? (
                      <div className="state-msg state-msg--error">
                        {trenBox.error ?? 'Grafik tren gagal dimuat.'}
                      </div>
                    ) : (
                      <TrendChart
                        points={trenBox.data.titik}
                        tanggalObservasi={trenBox.data.tanggal_observasi}
                        batasBahaya={trenBox.data.batas_bahaya}
                      />
                    )}
                  </section>

                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Distribusi Wilayah</div>
                        <h2 className="dash-card__title">Komposisi risiko 5 kategori</h2>
                      </div>
                      <span className="dash-card__right">{horizon.toUpperCase()}</span>
                    </div>
                    <div className="bar-list">
                      {BMKG_CATEGORIES.map((cat) => {
                        const cnt = activeDist[cat.nama] ?? 0;
                        const pct = ewsItems.length ? cnt / ewsItems.length : 0;
                        return (
                          <div key={cat.nama} className="bar-row">
                            <div className="bar-row__top">
                              <span>{cat.nama}</span>
                              <span className="mono" style={{ fontWeight: 600 }}>
                                {formatInt(cnt)} ({formatPercent(pct, 0)})
                              </span>
                            </div>
                            <div className="bar-track">
                              <div
                                className="bar-fill"
                                style={{
                                  width: `${Math.min(100, pct * 100)}%`,
                                  background: cat.fill,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>

                <div className="dash-grid-2">
                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Perbandingan Provinsi</div>
                        <h2 className="dash-card__title">Rata-rata PM2.5 per provinsi</h2>
                      </div>
                      <span className="dash-card__right">{horizon.toUpperCase()}</span>
                    </div>
                    <div className="bar-list">
                      {analisisStats.provRanking.map((p) => {
                        const maxRata = analisisStats.provRanking[0]?.rata || 100;
                        const st = getKategoriStyle(null, p.rata);
                        return (
                          <div key={p.provinsi} className="bar-row">
                            <div className="bar-row__top">
                              <span>
                                {p.provinsi}{' '}
                                <span className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>
                                  ({p.jumlah})
                                </span>
                              </span>
                              <span className="mono" style={{ fontWeight: 600 }}>
                                {formatPm25(p.rata)} µg/m³
                              </span>
                            </div>
                            <div className="bar-track">
                              <div
                                className="bar-fill"
                                style={{
                                  width: `${Math.min(100, (p.rata / maxRata) * 100)}%`,
                                  background: st?.fill ?? 'var(--teal)',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Perubahan Harian (H+1 vs Aktual)</div>
                        <h2 className="dash-card__title">5 wilayah naik tercepat</h2>
                      </div>
                      <span className="dash-card__right">µg/m³</span>
                    </div>
                    <div className="riser-list">
                      {analisisStats.risers.map((r) => (
                        <div key={r.kode_kabkota} className="riser-row">
                          <div>
                            <div style={{ fontWeight: 600 }}>{r.nama_kabkota}</div>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{r.provinsi}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div className="mono" style={{ fontSize: 12.5 }}>
                              {formatPm25(r.pm25_hari_ini)} → {formatPm25(r.pm25_h1)}
                            </div>
                            <div
                              className={`mono ${r.delta >= 0 ? 'delta-up' : 'delta-down'}`}
                              style={{ fontSize: 11.5 }}
                            >
                              {formatSigned(r.delta, 1, ' µg/m³')}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </>
            )}
          </div>
        </main>
      )}

      {/* TAB 3: PROYEKSI */}
      {activeTab === 'proyeksi' && (
        <main className="dash-page">
          <div className="container">
            <div className="dash-header">
              <div>
                <div className="eyebrow">PROYEKSI MUSIMAN · KLIMATOLOGI HISTORIS</div>
                <h1 className="dash-header__title">Pola musiman &amp; proyeksi 30 hari</h1>
                <div className="dash-header__meta">
                  {proyeksiBox.data
                    ? `HISTORI ${formatTanggalPendek(
                        proyeksiBox.data.tanggal_awal_histori
                      ).toUpperCase()} – ${formatTanggalPendek(
                        proyeksiBox.data.tanggal_akhir_histori
                      ).toUpperCase()}`
                    : 'MEMUAT RENTANG HISTORI…'}
                </div>
              </div>

              <div>
                <label htmlFor="proyeksi-prov" className="eyebrow" style={{ display: 'block', marginBottom: 4 }}>
                  Filter Provinsi
                </label>
                <select
                  id="proyeksi-prov"
                  className="pill-select"
                  value={proyeksiProvinsi}
                  onChange={(e) => setProyeksiProvinsi(e.target.value)}
                >
                  <option value="">Semua provinsi</option>
                  {(ewsBox.data?.provinsi_list ?? []).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {proyeksiBox.loading ? (
              <div className="state-msg">Memuat proyeksi musiman…</div>
            ) : proyeksiBox.error || !proyeksiBox.data ? (
              <div className="state-msg state-msg--error">
                {proyeksiBox.error ?? 'Data proyeksi gagal dimuat.'}
              </div>
            ) : (
              <>
                <section className="dash-card">
                  <div className="dash-card__head">
                    <div>
                      <div className="eyebrow">Historis 120 Hari + Proyeksi 30 Hari</div>
                      <h2 className="dash-card__title">
                        Seri harian PM2.5 ({proyeksiProvinsi || 'Pulau Jawa'})
                      </h2>
                    </div>
                    <span className="dash-card__right">Ambang 55,4 µg/m³</span>
                  </div>
                  <ProyeksiChart
                    points={proyeksiBox.data.seri_harian}
                    batasBahaya={proyeksiBox.data.batas_bahaya}
                  />
                </section>

                <div className="dash-grid-2" style={{ marginBottom: 16 }}>
                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Pola Bulanan Historis</div>
                        <h2 className="dash-card__title">Klimatologi 12 bulan</h2>
                      </div>
                      <span className="dash-card__right">Urut menurun</span>
                    </div>
                    <div className="bar-list">
                      {[...proyeksiBox.data.klimatologi_bulanan]
                        .sort((a, b) => b.rata_rata - a.rata_rata)
                        .map((k, _, arr) => {
                          const maxR = arr[0]?.rata_rata || 80;
                          const st = getKategoriStyle(null, k.rata_rata);
                          return (
                            <div key={k.bulan} className="bar-row">
                              <div className="bar-row__top">
                                <span>{k.nama_bulan}</span>
                                <span className="mono" style={{ fontWeight: 600 }}>
                                  {formatPm25(k.rata_rata)} µg/m³{' '}
                                  <span style={{ color: 'var(--faint)', fontWeight: 400 }}>
                                    (±{formatPm25(k.std)})
                                  </span>
                                </span>
                              </div>
                              <div className="bar-track">
                                <div
                                  className="bar-fill"
                                  style={{
                                    width: `${Math.min(100, (k.rata_rata / maxR) * 100)}%`,
                                    background: st?.fill ?? 'var(--teal)',
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </section>

                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">24 Bulan Terakhir</div>
                        <h2 className="dash-card__title">Kalender risiko bulanan</h2>
                      </div>
                      <span className="dash-card__right">Rata-rata µg/m³</span>
                    </div>
                    <div className="cal-grid">
                      {proyeksiBox.data.kalender_risiko.slice(-24).map((cell) => {
                        const st = getKategoriStyle(null, cell.rata_rata);
                        return (
                          <div
                            key={`${cell.tahun}-${cell.bulan}`}
                            className="cal-cell"
                            title={`${cell.nama_bulan} ${cell.tahun}: ${formatPm25(
                              cell.rata_rata
                            )} µg/m³`}
                            style={{
                              background: st ? st.chipBg : 'var(--surface-soft)',
                              borderColor: st ? st.fill : 'var(--line)',
                            }}
                          >
                            <div className="cal-cell__period">
                              {cell.nama_bulan.slice(0, 3)} {String(cell.tahun).slice(-2)}
                            </div>
                            <div
                              className="cal-cell__val"
                              style={{ color: st ? st.chipText : 'var(--ink)' }}
                            >
                              {formatPm25(cell.rata_rata)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>

                <section className="dash-card">
                  <div className="dash-card__head">
                    <div>
                      <div className="eyebrow">Perencanaan Menengah</div>
                      <h2 className="dash-card__title">Rekomendasi &amp; catatan proyeksi</h2>
                    </div>
                  </div>
                  <ul style={{ margin: '0 0 14px', paddingLeft: 18, color: 'var(--ink)', display: 'grid', gap: 6 }}>
                    {proyeksiBox.data.rekomendasi.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                  <div className="method-note" style={{ marginTop: 0 }}>
                    Catatan: proyeksi musiman dihitung dari klimatologi bulanan historis (rata-rata
                    &amp; simpangan baku), bukan prediksi harian model LightGBM H+1/H+2.
                  </div>
                </section>
              </>
            )}
          </div>
        </main>
      )}

      {/* TAB 4: EVALUASI MODEL */}
      {activeTab === 'evaluasi' && (
        <main className="dash-page">
          <div className="container">
            <div className="dash-header">
              <div>
                <div className="eyebrow">EVALUASI MODEL · LIGHTGBM REGRESI H+1 &amp; H+2</div>
                <h1 className="dash-header__title">Transparansi kinerja model</h1>
                <div className="dash-header__meta">
                  SPLIT KRONOLOGIS · TRAIN 2022–2024 · VALIDASI 2025 · TEST 2026
                </div>
              </div>
            </div>

            {analitikBox.loading ? (
              <div className="state-msg">
                Memuat evaluasi model dari PostgreSQL (estimasi 3–4 detik)…
              </div>
            ) : analitikBox.error || !analitikBox.data ? (
              <div className="state-msg state-msg--error">
                {analitikBox.error ?? 'Data evaluasi model gagal dimuat.'}
              </div>
            ) : (
              <>
                <div className="dash-grid-2" style={{ marginBottom: 16 }}>
                  {analitikBox.data.metrik.map((m) => (
                    <section key={m.horizon_hari} className="dash-card">
                      <div className="dash-card__head">
                        <div>
                          <div className="eyebrow">Horizon H+{m.horizon_hari}</div>
                          <h2 className="dash-card__title">
                            LightGBM Regressor (H+{m.horizon_hari})
                          </h2>
                        </div>
                        <span className="dash-card__right">
                          N = {formatInt(m.jumlah_sampel)}
                        </span>
                      </div>

                      <div className="metrics-mini-grid">
                        <div className="metric-mini">
                          <div className="metric-mini__k">MAE</div>
                          <div className="metric-mini__v">{formatDecimal(m.mae, 2)}</div>
                        </div>
                        <div className="metric-mini">
                          <div className="metric-mini__k">RMSE</div>
                          <div className="metric-mini__v">{formatDecimal(m.rmse, 2)}</div>
                        </div>
                        <div className="metric-mini">
                          <div className="metric-mini__k">R²</div>
                          <div className="metric-mini__v">{formatDecimal(m.r2, 3)}</div>
                        </div>
                        <div className="metric-mini">
                          <div className="metric-mini__k">Bias</div>
                          <div className="metric-mini__v">{formatSigned(m.bias, 2)}</div>
                        </div>
                        <div className="metric-mini">
                          <div className="metric-mini__k">Persistence MAE</div>
                          <div className="metric-mini__v">
                            {formatDecimal(m.persistence_mae, 2)}
                          </div>
                        </div>
                        <div className="metric-mini">
                          <div className="metric-mini__k">Skill vs persistence</div>
                          <div className="metric-mini__v">
                            {formatPercent(m.skill_vs_persistence, 1)}
                          </div>
                        </div>
                        <div className="metric-mini">
                          <div className="metric-mini__k">Akurasi kategori</div>
                          <div className="metric-mini__v">
                            {formatPercent(m.akurasi_kategori, 1)}
                          </div>
                        </div>
                        <div className="metric-mini">
                          <div className="metric-mini__k">Macro F1</div>
                          <div className="metric-mini__v">{formatDecimal(m.macro_f1, 3)}</div>
                        </div>
                      </div>

                      <div className="eyebrow" style={{ marginBottom: 8 }}>
                        CONFUSION MATRIX 5 KATEGORI (baris: aktual, kolom: prediksi)
                      </div>
                      <div className="cm-scroll">
                        <table className="cm-table">
                          <thead>
                            <tr>
                              <th>Aktual \ Pred</th>
                              {m.labels.map((lbl) => (
                                <th key={lbl}>{lbl}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {m.confusion_matrix.map((rowVals, ri) => (
                              <tr key={m.labels[ri] ?? ri}>
                                <th style={{ textAlign: 'left' }}>{m.labels[ri] ?? ri}</th>
                                {rowVals.map((cell, ci) => (
                                  <td
                                    key={ci}
                                    className={`mono ${ri === ci ? 'cm-cell--diag' : ''}`}
                                  >
                                    {cell === 0 ? '·' : formatInt(cell)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--faint)' }}>
                        Confusion matrix dihitung dari prediksi regresi yang dipetakan ke 5 ambang
                        BMKG/ISPU; classifier 3 kelas (Baik/Sedang/Tidak Sehat) adalah model
                        pendukung, bukan sumber confusion matrix ini.
                      </p>
                    </section>
                  ))}
                </div>

                <div className="dash-grid-2" style={{ marginBottom: 16 }}>
                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Kontribusi Fitur</div>
                        <h2 className="dash-card__title">Feature importance (Top 10)</h2>
                      </div>
                      <span className="dash-card__right">Gain relatif</span>
                    </div>
                    <div className="bar-list">
                      {(() => {
                        const top10 = analitikBox.data.feature_importance.slice(0, 10);
                        const maxImp = Math.max(1, ...top10.map((f) => Number(f.importance) || 0));
                        return top10.map((f) => (
                          <div key={f.fitur} className="bar-row">
                            <div className="bar-row__top">
                              <span className="mono" style={{ fontSize: 12 }}>
                                {f.fitur}
                              </span>
                              <span className="mono" style={{ fontWeight: 600 }}>
                                {formatInt(Number(f.importance))}
                              </span>
                            </div>
                            <div className="bar-track">
                              <div
                                className="bar-fill"
                                style={{
                                  width: `${Math.min(100, (Number(f.importance) / maxImp) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </section>

                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Evaluasi Wilayah (H+1)</div>
                        <h2 className="dash-card__title">Galat per provinsi</h2>
                      </div>
                      <span className="dash-card__right">Urut MAE terburuk</span>
                    </div>
                    <div className="bar-list">
                      {(() => {
                        const h1Prov = analitikBox.data.galat_provinsi
                          .filter((g) => g.horizon_hari === 1)
                          .sort((a, b) => b.mae - a.mae);
                        const maxMae = Math.max(1, ...h1Prov.map((g) => g.mae));
                        return h1Prov.map((g) => (
                          <div key={g.provinsi} className="bar-row">
                            <div className="bar-row__top">
                              <span>
                                {g.provinsi}{' '}
                                <span className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>
                                  (n={formatInt(g.jumlah_sampel)})
                                </span>
                              </span>
                              <span className="mono" style={{ fontWeight: 600 }}>
                                MAE {formatDecimal(g.mae, 2)}
                              </span>
                            </div>
                            <div className="bar-track">
                              <div
                                className="bar-fill"
                                style={{
                                  width: `${Math.min(100, (g.mae / maxMae) * 100)}%`,
                                  background: '#c43d1e',
                                }}
                              />
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </section>
                </div>

                {/* Episode Polusi */}
                <section className="dash-card">
                  <div className="dash-card__head">
                    <div>
                      <div className="eyebrow">
                        Kejadian Beruntun &gt; 55,4 <span style={{ textTransform: 'none' }}>µg/m³</span>
                      </div>
                      <h2 className="dash-card__title">Episode polusi tercatat</h2>
                    </div>
                    <span className="dash-card__right">
                      {formatInt(analitikBox.data.episode_polusi.length)} episode
                    </span>
                  </div>

                  {analitikBox.data.episode_polusi.length === 0 ? (
                    <div className="state-msg">Belum ada data episode polusi.</div>
                  ) : (
                    <div className="table-scroll">
                      <table className="ews-table">
                        <thead>
                          <tr>
                            <th>Wilayah</th>
                            <th>Provinsi</th>
                            <th>Mulai</th>
                            <th>Selesai</th>
                            <th className="num-col">Durasi</th>
                            <th className="num-col">Puncak</th>
                            <th className="num-col">Rata-rata</th>
                            <th>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analitikBox.data.episode_polusi.map((ep, idx) => (
                            <React.Fragment key={`${ep.kode_kabkota}-${ep.mulai}-${idx}`}>
                              <tr>
                                <td style={{ fontWeight: 600 }}>{ep.nama_kabkota}</td>
                                <td>{ep.provinsi}</td>
                                <td className="mono">{formatTanggalPendek(ep.mulai)}</td>
                                <td className="mono">{formatTanggalPendek(ep.selesai)}</td>
                                <td className="num-col mono">{ep.durasi_hari} hari</td>
                                <td className="num-col mono" style={{ fontWeight: 600 }}>
                                  {formatPm25(ep.puncak_pm25)} µg/m³
                                </td>
                                <td className="num-col mono">
                                  {formatPm25(ep.rata_rata_pm25)} µg/m³
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn btn--ghost btn--sm"
                                    onClick={() => loadEpisodeHistory(ep.kode_kabkota, ep.mulai)}
                                  >
                                    {episodeHistoryKey === `${ep.kode_kabkota}-${ep.mulai}`
                                      ? 'Tutup'
                                      : 'Riwayat'}
                                  </button>
                                </td>
                              </tr>
                              {episodeHistoryKey === `${ep.kode_kabkota}-${ep.mulai}` && (
                                <tr>
                                  <td colSpan={8}>
                                    <div className="episode-strip">
                                      <div className="eyebrow">
                                        Riwayat 14 Hari Terakhir · {ep.nama_kabkota}
                                      </div>
                                      {episodeHistoryBox.loading ? (
                                        <div style={{ paddingTop: 8, color: 'var(--muted)' }}>
                                          Memuat riwayat 14 hari…
                                        </div>
                                      ) : episodeHistoryBox.error || !episodeHistoryBox.data ? (
                                        <div style={{ paddingTop: 8, color: 'var(--alert)' }}>
                                          {episodeHistoryBox.error ?? 'Gagal memuat riwayat.'}
                                        </div>
                                      ) : (
                                        <div className="episode-bars">
                                          {(() => {
                                            const last14 =
                                              episodeHistoryBox.data.riwayat_harian.slice(-14);
                                            const maxV = Math.max(
                                              60,
                                              ...last14.map((d) => d.pm25_aktual ?? 0)
                                            );
                                            return last14.map((d) => {
                                              const v = d.pm25_aktual ?? 0;
                                              const st = getKategoriStyle(d.kategori_aktual, v);
                                              return (
                                                <div
                                                  key={d.tanggal}
                                                  className="episode-bar-col"
                                                  title={`${formatTanggalPendek(
                                                    d.tanggal
                                                  )}: ${formatPm25(v)} µg/m³`}
                                                >
                                                  <div
                                                    className="episode-bar"
                                                    style={{
                                                      height: `${Math.max(
                                                        8,
                                                        (v / maxV) * 62
                                                      )}px`,
                                                      background: st?.fill ?? '#9aa7aa',
                                                    }}
                                                  />
                                                  <span className="episode-bar-date">
                                                    {d.tanggal.slice(8)}
                                                  </span>
                                                </div>
                                              );
                                            });
                                          })()}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Korelasi */}
                {analitikBox.data.korelasi.length > 0 && (
                  <section className="dash-card">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Eksplorasi Variabel</div>
                        <h2 className="dash-card__title">Korelasi terhadap PM2.5</h2>
                      </div>
                    </div>
                    <div className="bar-list">
                      {analitikBox.data.korelasi.slice(0, 8).map((k) => {
                        const val = k.korelasi ?? 0;
                        return (
                          <div key={k.variabel} className="bar-row">
                            <div className="bar-row__top">
                              <span className="mono" style={{ fontSize: 12 }}>
                                {k.variabel} ({k.jenis})
                              </span>
                              <span className="mono" style={{ fontWeight: 600 }}>
                                {formatSigned(val, 3)}
                              </span>
                            </div>
                            <div className="bar-track">
                              <div
                                className="bar-fill"
                                style={{
                                  width: `${Math.min(100, Math.abs(val) * 100)}%`,
                                  background: val >= 0 ? 'var(--teal)' : '#c43d1e',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </main>
      )}

      {/* TAB 5: SEMUA WILAYAH */}
      {activeTab === 'wilayah' && (
        <main className="dash-page">
          <div className="container">
            <div className="dash-header">
              <div>
                <div className="eyebrow">DAFTAR LENGKAP · 119 KABUPATEN/KOTA</div>
                <h1 className="dash-header__title">Semua wilayah Pulau Jawa</h1>
                <div className="dash-header__meta">
                  DATA PER {formatTanggalPendek(tanggalObs).toUpperCase()} · H+1{' '}
                  {formatTanggalPendek(tanggalH1).toUpperCase()} · H+2{' '}
                  {formatTanggalPendek(tanggalH2).toUpperCase()}
                </div>
              </div>
            </div>

            <section className="dash-card">
              <div className="table-toolbar">
                <div className="table-toolbar__filters">
                  <input
                    type="search"
                    className="pill-input"
                    placeholder="Cari kabupaten/kota…"
                    aria-label="Cari kabupaten atau kota"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <select
                    className="pill-select"
                    aria-label="Filter provinsi"
                    value={filterProvinsi}
                    onChange={(e) => setFilterProvinsi(e.target.value)}
                  >
                    <option value="">Semua provinsi</option>
                    {(ewsBox.data?.provinsi_list ?? []).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <div className="map-tabs" role="group" aria-label="Urutkan menurut horizon">
                    {(
                      [
                        { id: 'd0', label: 'Aktual' },
                        { id: 'd1', label: 'Besok' },
                        { id: 'd2', label: 'Lusa' },
                      ] as const
                    ).map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        className={`map-tabs__btn${tableSortHorizon === h.id ? ' is-active' : ''}`}
                        onClick={() => setTableSortHorizon(h.id)}
                      >
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {formatInt(filteredWilayah.length)} wilayah
                  </span>
                  <button
                    type="button"
                    className="btn btn--solid btn--sm"
                    disabled={!filteredWilayah.length}
                    onClick={exportCsv}
                  >
                    <DownloadIcon size={14} />
                    Ekspor CSV
                  </button>
                </div>
              </div>

              {ewsBox.loading ? (
                <div className="state-msg">Memuat daftar 119 kabupaten/kota…</div>
              ) : ewsBox.error ? (
                <div className="state-msg state-msg--error">{ewsBox.error}</div>
              ) : filteredWilayah.length === 0 ? (
                <div className="state-msg">Belum ada wilayah yang cocok dengan pencarian.</div>
              ) : (
                <div className="table-scroll">
                  <table className="ews-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Kabupaten/Kota</th>
                        <th>Provinsi</th>
                        <th className="num-col">Hari ini</th>
                        <th className="num-col">H+1</th>
                        <th className="num-col">H+2</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredWilayah.map((r, idx) => (
                        <tr key={r.kode_kabkota}>
                          <td className="mono" style={{ color: 'var(--faint)' }}>
                            {idx + 1}
                          </td>
                          <td style={{ fontWeight: 600 }}>{r.nama_kabkota}</td>
                          <td>{r.provinsi}</td>
                          <td className="num-col">
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                justifyContent: 'flex-end',
                              }}
                            >
                              <span className="mono" style={{ fontWeight: 600 }}>
                                {formatPm25(r.pm25_hari_ini)}
                              </span>
                              <CategoryChip
                                kategori={r.kategori_hari_ini}
                                fallbackValue={r.pm25_hari_ini}
                              />
                            </div>
                          </td>
                          <td className="num-col">
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                justifyContent: 'flex-end',
                              }}
                            >
                              <span className="mono" style={{ fontWeight: 600 }}>
                                {formatPm25(r.pm25_h1)}
                              </span>
                              <CategoryChip
                                kategori={r.kategori_h1}
                                fallbackValue={r.pm25_h1}
                              />
                            </div>
                          </td>
                          <td className="num-col">
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                justifyContent: 'flex-end',
                              }}
                            >
                              <span className="mono" style={{ fontWeight: 600 }}>
                                {formatPm25(r.pm25_h2)}
                              </span>
                              <CategoryChip
                                kategori={r.kategori_h2}
                                fallbackValue={r.pm25_h2}
                              />
                            </div>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => {
                                setSelectedKode(normalizeKode(r.kode_kabkota));
                                setHorizon(tableSortHorizon);
                                switchTab('peta');
                              }}
                            >
                              Peta
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      {CHAT_ENABLED && <ProposedChatDrawer />}
    </div>
  );
};
