import React from 'react';
import { ArrowDownIcon, ArrowUpIcon } from '../Marks';

interface InsightLineProps {
  alertCount: number;
  total: number;
  delta: number;
}

export const InsightLine: React.FC<InsightLineProps> = ({ alertCount, total, delta }) => {
  const up = delta > 0;
  const down = delta < 0;
  const abs = Math.abs(delta).toLocaleString('id-ID');
  const direction = up ? 'naik' : down ? 'turun' : 'sama';
  return (
    <div className="hero-insight" role="status">
      <span className="hero-insight__icon" aria-hidden="true">
        {up ? <ArrowUpIcon size={13} /> : down ? <ArrowDownIcon size={13} /> : '='}
      </span>
      <span>
        <strong>{alertCount}</strong> dari {total} wilayah diprediksi Tidak Sehat besok,{' '}
        {up || down ? (
          <>
            <strong>{direction}</strong> <strong>{abs}</strong> dari hari ini.
          </>
        ) : (
          'sama dibanding hari ini.'
        )}
      </span>
    </div>
  );
};
