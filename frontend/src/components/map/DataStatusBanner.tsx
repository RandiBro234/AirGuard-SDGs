import React, { useEffect, useState } from 'react';
import { formatTanggalPendek, getStaleDaysCount } from '../../hooks/useLandingData';
import { CloseIcon } from '../Marks';

interface DataStatusBannerProps {
  tanggalObservasi: string | null;
  stale: boolean;
}

export const DataStatusBanner: React.FC<DataStatusBannerProps> = ({
  tanggalObservasi,
  stale,
}) => {
  const storageKey = tanggalObservasi
    ? `airguard_stale_dismissed_${tanggalObservasi}`
    : 'airguard_stale_dismissed';

  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setDismissed(window.sessionStorage.getItem(storageKey) === '1');
    } catch {
      setDismissed(false);
    }
  }, [storageKey]);

  if (!stale || dismissed) return null;

  const days = getStaleDaysCount(tanggalObservasi);
  const isSevere = days > 2;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      // ignore storage failure
    }
  };

  return (
    <div
      className={`stale-banner${isSevere ? ' stale-banner--severe' : ' stale-banner--warn'}`}
      role="status"
    >
      <div className="container-wide stale-banner__inner">
        <span>
          Data tertunda <strong className="mono">{days} hari</strong> · observasi terakhir{' '}
          <strong>{formatTanggalPendek(tanggalObservasi)}</strong>
        </span>
        <div className="stale-banner__right">
          <span className="mono" style={{ fontSize: 11 }}>
            Open-Meteo · Pipeline 06:00 WIB
          </span>
          <button
            type="button"
            className="stale-banner__close"
            aria-label="Tutup peringatan data tertunda"
            onClick={handleDismiss}
          >
            <CloseIcon size={11} />
          </button>
        </div>
      </div>
    </div>
  );
};
