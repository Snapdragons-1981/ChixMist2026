export function computeTHI(temp, humidity) {
  const RH = humidity / 100;
  return temp * (0.31 - 0.31 * RH) * (temp - 14.4);
}

export function classifyTHI(thi) {
  if (thi < 26) return 'optimal';
  if (thi <= 29) return 'caution';
  return 'extreme';
}

export function getTHIColor(thi) {
  const cls = classifyTHI(thi);
  if (cls === 'optimal') return '#10b981';
  if (cls === 'caution') return '#f59e0b';
  return '#ef4444';
}

export function getTHILabel(thi) {
  const cls = classifyTHI(thi);
  return cls.charAt(0).toUpperCase() + cls.slice(1);
}

export function getTHIBgColor(thi) {
  const cls = classifyTHI(thi);
  if (cls === 'optimal') return '#ecfdf5';
  if (cls === 'caution') return '#fffbeb';
  return '#fef2f2';
}

export function computeZoneStatus(zones) {
  const total = zones.length || 1;
  let exceedCount = 0;
  for (const z of zones) {
    if (z.THI !== undefined && classifyTHI(z.THI) !== 'optimal') {
      exceedCount++;
    }
  }
  const pct = (exceedCount / total) * 100;
  if (pct >= 75) return { level: 'red', misting: true };
  if (pct >= 40) return { level: 'orange', misting: false };
  return { level: 'green', misting: false };
}
