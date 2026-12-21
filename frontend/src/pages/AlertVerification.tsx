import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AirGuardLogoMark, CloseIcon } from '../components/Marks';
import {
  EwsSummaryOut,
  fetchApi,
  formatTanggalPendek,
  formatTanggalPanjang,
} from '../hooks/useLandingData';

interface TelegramLog {
  notif_id: number;
  tanggal: string;
  tipe_pesan: 'ringkasan' | 'alert' | string;
  jumlah_wilayah_alert: number;
  daftar_wilayah_json: string[] | null;
  status_kirim: 'sukses' | 'gagal' | string;
  error_msg: string | null;
  sent_at: string;
}

interface TelegramLogsOut {
  active_subscribers: number;
  logs: TelegramLog[];
}

const STORED_NAMES_LIMIT = 25;

function formatWibDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    const date = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
    const time = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return `${date} · ${time} WIB`;
  } catch {
    return d.toISOString();
  }
}

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const AlertVerification: React.FC = () => {
  const [data, setData] = useState<TelegramLogsOut | null>(null);
  const [ews, setEws] = useState<EwsSummaryOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'semua' | 'sukses' | 'gagal'>('semua');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const detailRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      fetchApi<TelegramLogsOut>('/api/telegram/logs?limit=50'),
      fetchApi<EwsSummaryOut>('/api/ews?horizon=1').catch(() => null),
    ])
      .then(([logs, ewsData]) => {
        setData(logs);
        setEws(ewsData);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : 'Gagal memuat log notifikasi.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const logs = useMemo(() => data?.logs ?? [], [data]);

  const filteredLogs = useMemo(
    () => logs.filter((l) => statusFilter === 'semua' || l.status_kirim === statusFilter),
    [logs, statusFilter]
  );

  const stats = useMemo(() => {
    const sukses = logs.filter((l) => l.status_kirim === 'sukses').length;
    const gagal = logs.length - sukses;
    return {
      sukses,
      gagal,
      total: logs.length,
      terakhir: logs[0] ?? null,
    };
  }, [logs]);

  const selected = useMemo(
    () => logs.find((l) => l.notif_id === selectedId) ?? null,
    [logs, selectedId]
  );

  const nameToKode = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of ews?.items ?? []) map.set(r.nama_kabkota, r.kode_kabkota);
    return map;
  }, [ews]);

  /* Backend menghitung wilayah yang hari ini ATAU H+1 ATAU H+2 > 55,4. */
  const expectedAlertCount = useMemo(() => {
    if (!ews?.items?.length) return null;
    return ews.items.filter(
      (r) =>
        (r.pm25_hari_ini ?? 0) > 55.4 ||
        (r.pm25_h1 ?? 0) > 55.4 ||
        (r.pm25_h2 ?? 0) > 55.4
    ).length;
  }, [ews]);

  const crossCheck = useMemo(() => {
    if (!selected || expectedAlertCount === null || !ews) return null;
    if (selected.tanggal !== ews.tanggal_observasi) return null;
    const diff = selected.jumlah_wilayah_alert - expectedAlertCount;
    return { expected: expectedAlertCount, diff, obsDate: ews.tanggal_observasi };
  }, [selected, expectedAlertCount, ews]);

  const selectLog = (id: number) => {
    setSelectedId((prev) => (prev === id ? null : id));
    setCopied(false);
    window.setTimeout(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 0);
  };

  const copyJson = async () => {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(selected, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const downloadCsv = () => {
    const header = [
      'notif_id',
      'sent_at',
      'tanggal_data',
      'tipe_pesan',
      'jumlah_wilayah_alert',
      'status_kirim',
      'error_msg',
      'daftar_wilayah',
    ];
    const rows = filteredLogs.map((l) =>
      [
        l.notif_id,
        l.sent_at,
        l.tanggal,
        l.tipe_pesan,
        l.jumlah_wilayah_alert,
        l.status_kirim,
        l.error_msg ?? '',
        (l.daftar_wilayah_json ?? []).join('; '),
      ]
        .map(csvEscape)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `airguard_verifikasi_alert_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="dash-shell alert-shell">
      <header className="dash-topbar">
        <div className="container-wide dash-topbar__inner">
          <a href="/" className="brand">
            <span className="brand__mark">
              <AirGuardLogoMark size={18} />
            </span>
            <span className="brand__text">
              <span>AirGuard SDGs</span>
              <span className="brand__sub">Verifikasi Alert</span>
            </span>
          </a>
          <div className="dash-topbar__right">
            <a href="/dashboard" className="btn btn--ghost btn--sm">
              Dashboard
            </a>
            <button type="button" className="btn btn--solid btn--sm" onClick={load} disabled={loading}>
              Muat ulang
            </button>
          </div>
        </div>
      </header>

      <main className="dash-page">
        <div className="container-wide">
          <div className="dash-header">
            <div>
              <div className="eyebrow">Verifikasi Alert · Pulau Jawa</div>
              <h1 className="alert-title">Bukti pengiriman peringatan dini Telegram</h1>
              <p className="alert-lead">
                Setiap broadcast harian dicatat di PostgreSQL: tanggal data, jumlah wilayah yang
                melampaui ambang 55,4 µg/m³, status kirim, dan pesan galat bila gagal.
              </p>
            </div>
          </div>

          {loading && !data ? (
            <div className="state-msg">Memuat log notifikasi Telegram…</div>
          ) : error ? (
            <div className="state-msg state-msg--error">
              Gagal memuat log: {error}. Pastikan backend berjalan di :8000.
            </div>
          ) : (
            <>
              <div className="alert-kpis">
                <div className="dash-card alert-kpi">
                  <div className="alert-kpi__k">Subscriber aktif</div>
                  <div className="alert-kpi__v mono">{data?.active_subscribers ?? 0}</div>
                  <div className="alert-kpi__sub">GPS terdaftar di bot Telegram</div>
                </div>
                <div className="dash-card alert-kpi">
                  <div className="alert-kpi__k">Total broadcast</div>
                  <div className="alert-kpi__v mono">{stats.total}</div>
                  <div className="alert-kpi__sub">
                    {stats.terakhir
                      ? `Terakhir ${formatTanggalPendek(stats.terakhir.tanggal)}`
                      : 'Belum ada log'}
                  </div>
                </div>
                <div className="dash-card alert-kpi">
                  <div className="alert-kpi__k">Sukses</div>
                  <div className="alert-kpi__v mono alert-kpi__v--ok">{stats.sukses}</div>
                  <div className="alert-kpi__sub">Minimal satu penerima terkirim</div>
                </div>
                <div className="dash-card alert-kpi">
                  <div className="alert-kpi__k">Gagal</div>
                  <div className="alert-kpi__v mono alert-kpi__v--fail">{stats.gagal}</div>
                  <div className="alert-kpi__sub">Lihat pesan galat di detail</div>
                </div>
              </div>

              <div className="alert-layout">
                <section className="dash-card alert-table-card">
                  <div className="dash-card__head">
                    <div>
                      <div className="eyebrow">Riwayat Notifikasi</div>
                      <h2 className="dash-card__title">Log broadcast Telegram</h2>
                    </div>
                    <div className="alert-toolbar">
                      <div className="alert-filter" role="group" aria-label="Filter status kirim">
                        {(['semua', 'sukses', 'gagal'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            className={`alert-filter__btn${statusFilter === f ? ' is-active' : ''}`}
                            aria-pressed={statusFilter === f}
                            onClick={() => setStatusFilter(f)}
                          >
                            {f === 'semua' ? 'Semua' : f === 'sukses' ? 'Sukses' : 'Gagal'}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={downloadCsv}
                        disabled={!filteredLogs.length}
                      >
                        Unduh CSV
                      </button>
                    </div>
                  </div>

                  {!filteredLogs.length ? (
                    <div className="state-msg">
                      {logs.length
                        ? 'Tidak ada log untuk filter ini.'
                        : 'Belum ada notifikasi Telegram yang tercatat.'}
                    </div>
                  ) : (
                    <div className="table-scroll">
                      <table className="ews-table alert-table">
                        <thead>
                          <tr>
                            <th>Waktu kirim (WIB)</th>
                            <th>Tanggal data</th>
                            <th>Tipe</th>
                            <th className="num-col">Wilayah alert</th>
                            <th>Status</th>
                            <th>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredLogs.map((l) => {
                            const ok = l.status_kirim === 'sukses';
                            const isSel = selectedId === l.notif_id;
                            return (
                              <tr
                                key={l.notif_id}
                                className={isSel ? 'is-selected' : undefined}
                                onClick={() => selectLog(l.notif_id)}
                              >
                                <td className="mono">{formatWibDateTime(l.sent_at)}</td>
                                <td>{formatTanggalPanjang(l.tanggal)}</td>
                                <td>
                                  <span
                                    className={`tag${
                                      l.tipe_pesan === 'alert' ? ' tag--alert' : ''
                                    }`}
                                  >
                                    {l.tipe_pesan === 'alert' ? 'ALERT' : 'RINGKASAN'}
                                  </span>
                                </td>
                                <td className="num-col mono">{l.jumlah_wilayah_alert}</td>
                                <td>
                                  <span
                                    className={`alert-status${
                                      ok ? ' alert-status--ok' : ' alert-status--fail'
                                    }`}
                                  >
                                    <span className="alert-status__dot" aria-hidden="true" />
                                    {ok ? 'Sukses' : 'Gagal'}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="alert-linkbtn"
                                    aria-expanded={isSel}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      selectLog(l.notif_id);
                                    }}
                                  >
                                    {isSel ? 'Tutup' : 'Lihat'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {selected && (
                  <section className="dash-card alert-detail" ref={detailRef} aria-live="polite">
                    <div className="dash-card__head">
                      <div>
                        <div className="eyebrow">Detail Notifikasi #{selected.notif_id}</div>
                        <h2 className="dash-card__title">
                          {formatTanggalPanjang(selected.tanggal)}
                        </h2>
                        <div className="alert-detail__meta mono">
                          {formatWibDateTime(selected.sent_at)}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="map-detail__close"
                        onClick={() => setSelectedId(null)}
                        aria-label="Tutup detail notifikasi"
                      >
                        <CloseIcon size={14} />
                      </button>
                    </div>

                    <div className="alert-detail__badges">
                      <span
                        className={`tag${
                          selected.tipe_pesan === 'alert' ? ' tag--alert' : ''
                        }`}
                      >
                        {selected.tipe_pesan === 'alert' ? 'ALERT' : 'RINGKASAN'}
                      </span>
                      <span
                        className={`alert-status${
                          selected.status_kirim === 'sukses'
                            ? ' alert-status--ok'
                            : ' alert-status--fail'
                        }`}
                      >
                        <span className="alert-status__dot" aria-hidden="true" />
                        {selected.status_kirim === 'sukses' ? 'Sukses' : 'Gagal'}
                      </span>
                      <span className="alert-detail__count mono">
                        {selected.jumlah_wilayah_alert} wilayah &gt; 55,4 µg/m³
                      </span>
                    </div>

                    {selected.status_kirim !== 'sukses' && (
                      <div className="alert-errorbox" role="alert">
                        <strong>Galat:</strong> {selected.error_msg || 'Tidak ada pesan galat.'}
                      </div>
                    )}

                    {selected.status_kirim === 'sukses' && selected.error_msg && (
                      <div className="alert-errorbox alert-errorbox--warn" role="status">
                        <strong>Peringatan sebagian:</strong> {selected.error_msg}
                      </div>
                    )}

                    {crossCheck && (
                      <div
                        className={`alert-cross${
                          crossCheck.diff === 0 ? ' alert-cross--ok' : ' alert-cross--warn'
                        }`}
                      >
                        <div className="alert-cross__title">
                          {crossCheck.diff === 0 ? 'Verifikasi silang cocok' : 'Ada selisih hitungan'}
                        </div>
                        <div className="alert-cross__body">
                          Log mencatat <strong className="mono">{selected.jumlah_wilayah_alert}</strong>{' '}
                          wilayah; hitung ulang dari <code>/api/ews</code> (hari ini / H+1 / H+2 &gt;
                          55,4) = <strong className="mono">{crossCheck.expected}</strong>
                          {crossCheck.diff !== 0 && (
                            <>
                              {' '}
                              · selisih <strong className="mono">{crossCheck.diff}</strong>
                            </>
                          )}
                          .
                        </div>
                      </div>
                    )}

                    <div className="alert-detail__section">
                      <div className="alert-detail__label">
                        Daftar wilayah alert
                        {selected.daftar_wilayah_json &&
                          selected.daftar_wilayah_json.length < selected.jumlah_wilayah_alert && (
                            <span className="alert-detail__note">
                              {' '}
                              (hanya {Math.min(selected.daftar_wilayah_json.length, STORED_NAMES_LIMIT)}{' '}
                              dari {selected.jumlah_wilayah_alert} nama tersimpan di DB)
                            </span>
                          )}
                      </div>
                      {selected.daftar_wilayah_json?.length ? (
                        <div className="alert-wilayah-list">
                          {selected.daftar_wilayah_json.map((nama) => {
                            const kode = nameToKode.get(nama);
                            const href = kode
                              ? `/dashboard?kode=${encodeURIComponent(kode)}&horizon=1`
                              : null;
                            return href ? (
                              <a key={nama} href={href} className="alert-wilayah-chip">
                                {nama}
                                <span aria-hidden="true">→</span>
                              </a>
                            ) : (
                              <span key={nama} className="alert-wilayah-chip is-static">
                                {nama}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="state-msg">Daftar wilayah tidak tersimpan pada log ini.</div>
                      )}
                    </div>

                    <div className="alert-detail__actions">
                      <button type="button" className="btn btn--ghost btn--sm" onClick={copyJson}>
                        {copied ? 'Tersalin' : 'Salin JSON'}
                      </button>
                    </div>

                    <p className="alert-detail__footnote">
                      Catatan: log bersifat per broadcast, bukan per subscriber. Status sukses berarti
                      minimal satu penerima terkirim. Isi pesan Telegram tidak disimpan di DB, hanya
                      jumlah dan daftar wilayah.
                    </p>
                  </section>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
