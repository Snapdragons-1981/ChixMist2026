#include "misting.h"
#include <Arduino.h>
#include <math.h>
#include "config.h"
#include "outputs.h"
#include "settings.h"
#include "zones.h"

enum Phase : uint8_t { PH_IDLE, PH_MIST, PH_COOL };

struct Cycle {
  Phase phase;
  uint32_t phaseSinceMs;
  bool triggered;          // trigger condition is true right now
  uint32_t triggerSinceMs; // ...since this time (start delay)
  bool hot;                // start delay passed; ends when it cools to the OFF THI
};

static Cycle cyc[NUM_MIST_OUTPUTS];
static uint8_t onMask = 0;       // outputs switched on by automatic misting
static uint8_t changedMask = 0;
static uint8_t releaseMask = 0;
static uint8_t offReleaseMask = 0;
static uint8_t zoneMask = 0;
static float seenThi[NUM_MIST_OUTPUTS];
static bool manualArmed[NUM_MIST_OUTPUTS];  // manual ON saw the THI above its OFF level
static uint32_t activeSinceMs = 0;
static uint32_t lastDurationMs = 0;
static uint32_t lastNowMs = 0;

static void enter(Cycle& c, Phase p, uint32_t nowMs) {
  c.phase = p;
  c.phaseSinceMs = nowMs;
}

MistEvent mistingUpdate(bool systemOn, uint32_t nowMs) {
  const MistTiming& t = timing();
  const uint32_t delayMs = t.startDelayS * 1000UL;
  const uint32_t mistMs = t.durationS * 1000UL;
  const uint32_t coolMs = t.cooldownS * 1000UL;
  lastNowMs = nowMs;

  uint8_t next = 0, zones = 0;
  releaseMask = 0;
  offReleaseMask = 0;
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    Cycle& c = cyc[i];
    // Main setting, or this output's own setting (own zone / THI levels)
    MistSettings s;
    uint8_t follows;
    settingsEffective(i, s, follows);
    float thi = zonesMaxThi(follows);
    seenThi[i] = thi;

    // A single followed zone can only ever count as one.
    uint8_t need = t.minZones;
    if (need > countBits(follows)) need = countBits(follows);
    if (need < 1) need = 1;

    // Trigger (with start delay) and the hot spell (ends at the OFF THI)
    bool trigger = systemOn && zonesCountAtOrAbove(follows, s.onThi) >= need;
    if (!trigger) c.triggered = false;
    else if (!c.triggered) {
      c.triggered = true;
      c.triggerSinceMs = nowMs;
    }
    if (!systemOn || zonesCountAbove(follows, s.offThi) < need) c.hot = false;
    else if (c.triggered && nowMs - c.triggerSinceMs >= delayMs) c.hot = true;

    // Switched OFF by hand: no misting until the hot spell is over.
    bool forcedOff = outputIsForcedOff(i);

    switch (c.phase) {
      case PH_IDLE:
        if (c.hot && !forcedOff) enter(c, PH_MIST, nowMs);
        break;
      case PH_MIST:
        // Always runs the full duration, unless switched off by hand or the system is off.
        if (!systemOn) enter(c, PH_IDLE, nowMs);
        else if (forcedOff || nowMs - c.phaseSinceMs >= mistMs) enter(c, PH_COOL, nowMs);
        break;
      case PH_COOL:
        // Cooldown is kept even if the THI is still extreme.
        if (nowMs - c.phaseSinceMs >= coolMs) {
          enter(c, PH_IDLE, nowMs);
          if (c.hot && !forcedOff) enter(c, PH_MIST, nowMs);
        }
        break;
    }

    if (c.phase == PH_MIST) {
      next |= 1 << i;
      zones |= follows;
    }

    // Manual OFF hands back to automatic misting once the hot spell is over
    // (or right away if automatic misting wasn't running).
    if (forcedOff && !c.hot) offReleaseMask |= 1 << i;

    // Manual ON has no timer. Once the THI has been above the OFF level, coming
    // down to it switches the manual output off (the THI level was achieved).
    if (!outputIsManual(i)) manualArmed[i] = false;
    else if (!isnan(thi) && thi > s.offThi) manualArmed[i] = true;
    else if (!isnan(thi) && manualArmed[i]) {
      manualArmed[i] = false;
      releaseMask |= 1 << i;
    }
  }

  changedMask = next ^ onMask;
  MistEvent ev = MIST_EVT_NONE;
  if (!onMask && next) {
    activeSinceMs = nowMs;
    ev = MIST_EVT_STARTED;
  } else if (onMask && !next) {
    lastDurationMs = nowMs - activeSinceMs;
    ev = MIST_EVT_ENDED;
  }
  if (next) zoneMask = zones;  // keep the last mask for the "ended" log
  if (changedMask) outputsSetAuto(next);
  onMask = next;
  return ev;
}

uint8_t mistingChangedMask() { return changedMask; }
uint8_t mistingOutputMask() { return onMask; }
float mistingOutputThi(uint8_t i) { return seenThi[i]; }
uint8_t mistingManualReleaseMask() { return releaseMask; }
uint8_t mistingForcedOffReleaseMask() { return offReleaseMask; }

MistState mistingOutputState(uint8_t i) {
  const Cycle& c = cyc[i];
  if (c.phase == PH_MIST) return MIST_ACTIVE;
  if (c.phase == PH_COOL) return MIST_COOLDOWN;
  if (c.triggered && !c.hot && !outputIsForcedOff(i)) return MIST_STARTING;
  return MIST_IDLE;
}

static uint32_t leftS(uint32_t sinceMs, uint32_t totalS) {
  uint32_t gone = lastNowMs - sinceMs, total = totalS * 1000UL;
  return gone >= total ? 0 : (total - gone + 999) / 1000;
}

uint32_t mistingOutputSecondsLeft(uint8_t i) {
  const Cycle& c = cyc[i];
  const MistTiming& t = timing();
  switch (mistingOutputState(i)) {
    case MIST_ACTIVE: return leftS(c.phaseSinceMs, t.durationS);
    case MIST_COOLDOWN: return leftS(c.phaseSinceMs, t.cooldownS);
    case MIST_STARTING: return leftS(c.triggerSinceMs, t.startDelayS);
    default: return 0;
  }
}

// Busiest output first: misting > cooldown > starting > idle
static int8_t busiest() {
  static const uint8_t rank[] = {0, 3, 2, 1};  // by MistState
  int8_t best = -1;
  uint8_t bestRank = 0;
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    uint8_t r = rank[mistingOutputState(i)];
    if (r > bestRank) {
      bestRank = r;
      best = i;
    }
  }
  return best;
}

MistState mistingState() {
  int8_t b = busiest();
  return b < 0 ? MIST_IDLE : mistingOutputState(b);
}
uint32_t mistingSecondsLeft() {
  int8_t b = busiest();
  return b < 0 ? 0 : mistingOutputSecondsLeft(b);
}
uint8_t mistingZoneMask() { return zoneMask; }
uint32_t mistingLastDurationMs() { return lastDurationMs; }

const char* mistStateName(MistState s) {
  switch (s) {
    case MIST_ACTIVE: return "MISTING";
    case MIST_COOLDOWN: return "COOLDOWN";
    case MIST_STARTING: return "STARTING";
    default: return "IDLE";
  }
}
