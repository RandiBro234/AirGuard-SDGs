import React from 'react';
import { PROFILES, ProfileKey } from '../../hooks/useHeroState';

interface ProfileChipsProps {
  active: ProfileKey;
  onChange: (p: ProfileKey) => void;
}

export const ProfileChips: React.FC<ProfileChipsProps> = ({ active, onChange }) => {
  const current = PROFILES.find((p) => p.key === active) ?? PROFILES[0];
  return (
    <div className="hero-profiles">
      <div className="hero-profiles__row" role="group" aria-label="Pilih profil sensitif">
        <span className="hero-profiles__label">Profil:</span>
        {PROFILES.map((p) => (
          <button
            key={p.key}
            type="button"
            className={`hero-profile-chip${p.key === active ? ' is-active' : ''}`}
            aria-pressed={p.key === active}
            onClick={() => onChange(p.key)}
            title={`Panduan umum untuk ${p.label}, bukan saran medis.`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="hero-profiles__advice" role="status">
        <span className="hero-profiles__advice-text">{current.advice}</span>
        <span className="hero-profiles__note" title="Panduan umum, bukan saran medis.">
          Panduan umum, bukan saran medis. Ambang sorotan: ≥ {current.threshold} µg/m³.
        </span>
      </div>
    </div>
  );
};
