#pragma once
// Temperature-Humidity Index and status classification (proposal 3.2.3).
// Plain C++ with no Arduino dependency, so it can be unit-tested on a PC.

#include <stdint.h>

// THI = Tdb - (0.31 - 0.31*RH) * (Tdb - 14.4), with RH as a fraction (0..1).
// Note: the proposal prints "Tdb [(...)]" - the minus sign is missing there.
inline float computeTHI(float tempC, float humidityPct) {
  float rh = humidityPct / 100.0f;
  return tempC - (0.31f - 0.31f * rh) * (tempC - 14.4f);
}

// Per-zone THI class (Table 3)
enum ThiClass : uint8_t { THI_OPTIMAL = 0, THI_CAUTION = 1, THI_EXTREME = 2 };

inline ThiClass classifyTHI(float thi, float cautionMin = 26.0f, float extremeAbove = 29.0f) {
  if (thi > extremeAbove) return THI_EXTREME;
  if (thi >= cautionMin) return THI_CAUTION;
  return THI_OPTIMAL;
}

// Whole-truck status from the number of zones exceeding the THI limit (3.3.1)
enum TruckStatus : uint8_t { TRUCK_GREEN = 0, TRUCK_ORANGE = 1, TRUCK_RED = 2 };

inline TruckStatus classifyTruck(uint8_t zonesExceeded, uint8_t orangeAt = 2, uint8_t redAt = 3) {
  if (zonesExceeded >= redAt) return TRUCK_RED;
  if (zonesExceeded >= orangeAt) return TRUCK_ORANGE;
  return TRUCK_GREEN;
}

inline const char* thiClassName(ThiClass c) {
  switch (c) {
    case THI_EXTREME: return "Extreme";
    case THI_CAUTION: return "Caution";
    default: return "Optimal";
  }
}

inline const char* truckStatusName(TruckStatus s) {
  switch (s) {
    case TRUCK_RED: return "RED";
    case TRUCK_ORANGE: return "ORANGE";
    default: return "GREEN";
  }
}
