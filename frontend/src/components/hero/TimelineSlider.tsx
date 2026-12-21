import React from 'react';
import { HorizonKey, formatTanggalPendek } from '../../hooks/useLandingData';
import { PauseIcon, PlayIcon } from '../Marks';

interface TimelineSliderProps {
  horizon: HorizonKey;
  dates: Record<HorizonKey, string>;
  onChange: (h: HorizonKey) => void;
  playing: boolean;
  onTogglePlay: () => void;
  reducedMotion: boolean;
}

const STEPS: { key: HorizonKey; label: string }[] = [
  { key: 'd0', label: 'Aktual' },
  { key: 'd1', label: 'H+1' },
  { key: 'd2', label: 'H+2' },
];

export const TimelineSlider: React.FC<TimelineSliderProps> = ({
  horizon,
  dates,
  onChange,
  playing,
  onTogglePlay,
  reducedMotion,
}) => {
  const index = horizon === 'd0' ? 0 : horizon === 'd1' ? 1 : 2;

  return (
    <div className="hero-timeline" role="group" aria-label="Pilih horizon waktu prediksi">
      <div className="hero-timeline__head">
        <span className="hero-timeline__title">Waktu</span>
        <button
          type="button"
          className="hero-timeline__play"
          onClick={onTogglePlay}
          disabled={reducedMotion}
          aria-label={playing ? 'Jeda putar otomatis' : 'Putar otomatis tiap 2 detik'}
          title={
            reducedMotion
              ? 'Autoplay nonaktif karena preferensi gerak berkurang'
              : playing
              ? 'Jeda'
              : 'Putar otomatis'
          }
        >
          {playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
        </button>
      </div>

      <div className="hero-timeline__track">
        <div className="hero-timeline__rail" aria-hidden="true" />
        <div
          className="hero-timeline__rail-fill"
          aria-hidden="true"
          style={{ width: `${(index / 2) * 100}%` }}
        />
        <input
          type="range"
          min={0}
          max={2}
          step={1}
          value={index}
          aria-label="Pilih titik waktu: Aktual, H+1, atau H+2"
          aria-valuetext={`${STEPS[index].label} ${formatTanggalPendek(dates[horizon])}`}
          onChange={(e) => {
            const next = STEPS[Number(e.target.value)]?.key ?? 'd1';
            onChange(next);
          }}
          className="hero-timeline__range"
        />
        <div className="hero-timeline__ticks">
          {STEPS.map((s, i) => (
            <button
              key={s.key}
              type="button"
              className={`hero-timeline__tick${i === index ? ' is-active' : ''}`}
              aria-pressed={i === index}
              onClick={() => onChange(s.key)}
            >
              <span className="hero-timeline__dot" aria-hidden="true" />
              <span>{s.label}</span>
              <span className="hero-timeline__date mono">{formatTanggalPendek(dates[s.key])}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
