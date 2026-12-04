#pragma once
// Automatic misting: THI based, run in timed cycles (one cycle per pump):
//
//   1. TRIGGER   at least "Zones needed" zones have THI at/above the ON THI
//   2. START     the trigger must hold for the start delay (default 1 min)
//                -> the pump mists for the misting duration
//   3. COOLDOWN  then it rests for the cooldown, even if the THI is still extreme
//   4. REPEAT    while it stays hot, a new misting starts after the cooldown.
//                "Hot" ends when fewer than "Zones needed" zones are above the OFF THI.
//
// The duration, cooldown, start delay and zones needed are set on the Settings page.
// Offline zones and sensor errors are not counted.
// Each pump uses the main setting (all zones) or its own individual setting
// (one chosen zone + own ON/OFF THI; a single zone counts as "zones needed" = 1).

#include <stdint.h>
#include "../../include/thi.h"

// MIST_STARTING = trigger seen, waiting out the start delay.
enum MistState : uint8_t { MIST_IDLE, MIST_ACTIVE, MIST_COOLDOWN, MIST_STARTING };
enum MistEvent : uint8_t { MIST_EVT_NONE, MIST_EVT_STARTED, MIST_EVT_ENDED };

// Call every loop. Returns STARTED when the first output turns on and ENDED when
// the last one turns off. mistingChangedMask() tells which outputs changed.
MistEvent mistingUpdate(bool systemOn, uint32_t nowMs);

uint8_t mistingChangedMask();          // outputs that switched on/off in the last update
uint8_t mistingOutputMask();           // outputs currently on (automatic)
float mistingOutputThi(uint8_t i);     // highest valid THI output i saw (NAN if none)
// Manual ON outputs whose THI has come down to their OFF level in the last update:
// they hand back to automatic control (no timer on manual ON).
uint8_t mistingManualReleaseMask();
// Manual OFF outputs whose hot spell is over: automatic misting takes them back.
uint8_t mistingForcedOffReleaseMask();

MistState mistingOutputState(uint8_t i);
uint32_t mistingOutputSecondsLeft(uint8_t i);  // left in the current phase (0 when idle)

// Whole system: the "busiest" output (misting > cooldown > starting > idle).
MistState mistingState();
uint32_t mistingSecondsLeft();
uint8_t mistingZoneMask();             // zones served by the outputs that are on
uint32_t mistingLastDurationMs();      // duration of the misting that just ended (for the log)
const char* mistStateName(MistState s);
