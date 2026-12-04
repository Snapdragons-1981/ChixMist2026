#pragma once
// Automatic misting settings - all based on THI (Temperature-Humidity Index).
//   Main setting: used by every pump that is not set to "custom".
//     It follows the zone with the highest THI; all those outputs switch together.
//   Misting cycle: start delay, misting duration, cooldown, zones needed.
//   Individual settings: a pump set to "custom" uses its own zone
//     (highest THI of all, or one specific zone) and its own ON/OFF THI levels.
//   THI formula: how THI is computed from temperature and humidity (see thi_formula.h).
// Factory values are in config.h; changes from the Settings page are saved in
// flash (NVS) and survive a reboot or power cut.

#include <stdint.h>
#include "../../include/thi_formula.h"

struct MistSettings {
  float onThi;   // followed zone's THI at/above this -> ON
  float offThi;  // followed zone(s) THI at/below this -> OFF
};

// Misting cycle, shared by every pump (see misting.h)
struct MistTiming {
  uint16_t startDelayS;  // trigger must hold this long before misting starts
  uint16_t durationS;    // one misting runs this long
  uint16_t cooldownS;    // rest after each misting, even if the THI is still extreme
  uint8_t minZones;      // zones that must reach the ON THI (1..NUM_ZONES)
};

struct OutputSettings {
  bool custom;        // false = use the main setting
  uint8_t zone;       // 0 = highest THI of all zones, 1..NUM_ZONES = that zone only
  MistSettings rule;  // own ON / OFF THI (used when custom)
};

void settingsBegin();
const MistSettings& settings();                       // main setting
const OutputSettings& outputSettings(uint8_t index);  // individual setting
const char* thiFormula();                             // current THI formula text
const MistTiming& timing();                           // misting cycle

// Validate and save. Return nullptr on success, or a short reason it was refused.
const char* settingsSave(const MistSettings& s);
const char* settingsSaveOutput(uint8_t index, const OutputSettings& s);
const char* settingsSaveFormula(const char* formula);
const char* settingsSaveTiming(const MistTiming& t);

// THI of a reading with the current formula (NAN if it can't be computed).
float settingsComputeThi(float tempC, float humidityPct);

// What output i actually follows right now (main or its own setting).
// zoneMask: which zones it reads (bit 0 = zone 1).
void settingsEffective(uint8_t index, MistSettings& rule, uint8_t& zoneMask);

// Everything back to the config.h values (and the proposal's THI formula).
void settingsReset();
