// Same rules as firmware/include/thi.h and the proposal (Section 3.2.3, Table 3, Section 3.3.1).

export const THI_CAUTION_MIN = 26; // THI >= 26 -> Caution (zone counts as "hot")
export const THI_EXTREME_ABOVE = 29; // THI > 29  -> Extreme
// 2-sensor small-scale demo: 1 hot zone = Caution, 2 hot zones = Extreme.
export const ORANGE_AT_ZONES = 1;
export const RED_AT_ZONES = 2;
/** A zone with no reading for this long is shown as not reporting. */
export const ZONE_STALE_S = 120;

export type ThiClass = "Optimal" | "Caution" | "Extreme";

/** THI = Tdb - (0.31 - 0.31*RH)(Tdb - 14.4), RH as a fraction. */
export function computeTHI(tempC: number, humidityPct: number): number {
  const rh = humidityPct / 100;
  return tempC - (0.31 - 0.31 * rh) * (tempC - 14.4);
}

export function classifyTHI(thi: number): ThiClass {
  if (thi > THI_EXTREME_ABOVE) return "Extreme";
  if (thi >= THI_CAUTION_MIN) return "Caution";
  return "Optimal";
}

/** Whole-truck status from how many zones are at/above the THI limit. */
export function classifyTruck(hotZones: number): ThiClass {
  if (hotZones >= RED_AT_ZONES) return "Extreme";
  if (hotZones >= ORANGE_AT_ZONES) return "Caution";
  return "Optimal";
}

export const CLASS_STYLE: Record<ThiClass, { text: string; bg: string; border: string; dot: string }> = {
  Optimal: { text: "text-ok", bg: "bg-ok/10", border: "border-ok/40", dot: "bg-ok" },
  Caution: { text: "text-warn", bg: "bg-warn/10", border: "border-warn/40", dot: "bg-warn" },
  Extreme: { text: "text-bad", bg: "bg-bad/10", border: "border-bad/40", dot: "bg-bad" },
};
