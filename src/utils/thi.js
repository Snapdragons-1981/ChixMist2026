// THI Calculation
// THI = Tdb × [(0.31 − 0.31 × RH)(Tdb − 14.4)]
// Tdb = dry-bulb temperature (°C)
// RH  = relative humidity (fraction, 0–1)

export function computeTHI(temp, humidity) {
  const RH = humidity / 100
  return temp * (0.31 - 0.31 * RH) * (temp - 14.4)
}

// Classification per Table 3 / Section 3.2.3
// < 26 Optimal, 26-29 Caution, > 29 Extreme
export function classifyTHI(thi) {
  if (thi < 26) return 'optimal'
  if (thi <= 29) return 'caution'
  return 'extreme'
}

// Compute zone-level status (Section 3.3.1 / 3.6)
// Green: <25% zones exceed threshold
// Orange: ~50% zones exceed threshold
// Red: ≥75% zones exceed threshold
// Misting only auto-activates on Red.
export function computeZoneStatus(zones) {
  const zoneKeys = ['zone1', 'zone2', 'zone3', 'zone4']
  let exceedCount = 0
  const total = zoneKeys.length

  for (const key of zoneKeys) {
    const z = zones[key]
    if (z && z.THI !== undefined && classifyTHI(z.THI) !== 'optimal') {
      exceedCount++
    }
  }

  const pct = (exceedCount / total) * 100
  if (pct >= 75) return { level: 'red', misting: true }
  if (pct >= 40) return { level: 'orange', misting: false }
  return { level: 'green', misting: false }
}

export function getTHIColor(thi) {
  const cls = classifyTHI(thi)
  if (cls === 'optimal') return 'text-emerald-600 bg-emerald-50'
  if (cls === 'caution') return 'text-amber-600 bg-amber-50'
  return 'text-red-600 bg-red-50'
}

export function getTHILabel(thi) {
  const cls = classifyTHI(thi)
  return cls.charAt(0).toUpperCase() + cls.slice(1)
}
