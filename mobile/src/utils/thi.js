export const THI_CAUTION_MIN = 26;
export const THI_EXTREME_ABOVE = 29;
// 2-sensor small-scale demo: 1 hot zone = Caution, 2 hot zones = Extreme.
export const ORANGE_AT_ZONES = 1;
export const RED_AT_ZONES = 2;

export function computeTHI(temp, humidity) {
  const RH = humidity / 100;
  return temp - (0.31 - 0.31 * RH) * (temp - 14.4);
}

export function classifyTHI(thi) {
  if (thi > THI_EXTREME_ABOVE) return 'extreme';
  if (thi >= THI_CAUTION_MIN) return 'caution';
  return 'optimal';
}

export function classifyTruck(hotZones) {
  if (hotZones >= RED_AT_ZONES) return 'extreme';
  if (hotZones >= ORANGE_AT_ZONES) return 'caution';
  return 'optimal';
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
  const hotZones = (zones || []).filter(
    (z) => z.THI !== undefined && z.THI >= THI_CAUTION_MIN
  ).length;
  const cls = classifyTruck(hotZones);
  if (cls === 'extreme') return { level: 'red', misting: true, hotZones };
  if (cls === 'caution') return { level: 'orange', misting: false, hotZones };
  return { level: 'green', misting: false, hotZones };
}
