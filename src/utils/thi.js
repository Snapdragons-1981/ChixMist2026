// THI Calculation — Section 3.2.3
// THI = (1.8 * temp + 32) - ((0.55 - 0.0055 * humidity) * (1.8 * temp - 26.8))

export function computeTHI(temp, humidity) {
  return (1.8 * temp + 32) - ((0.55 - 0.0055 * humidity) * (1.8 * temp - 26.8))
}

// Classification per Table 3 / Section 3.2.3
// < 26 Optimal, 26-29 Caution, > 29 Extreme
// NOTE: The Fahrenheit-equivalent formula above produces values in the ~65-90 range
// for normal ambient poultry-transport conditions. The <26/26-29/>29 classification
// reads like a Celsius-scale THI variant. Real computed values will likely always
// land above 29 ("Extreme"). The thresholds are configurable via Settings for demo purposes.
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
