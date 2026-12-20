import React from 'react';

interface ProvinceFilterProps {
  provinsiList: string[];
  value: string;
  onChange: (provinsi: string) => void;
}

export const ProvinceFilter: React.FC<ProvinceFilterProps> = ({
  provinsiList,
  value,
  onChange,
}) => (
  <select
    className="map-prov-select"
    aria-label="Filter provinsi di peta"
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    <option value="">Semua provinsi</option>
    {provinsiList.map((prov) => (
      <option key={prov} value={prov}>
        {prov}
      </option>
    ))}
  </select>
);
