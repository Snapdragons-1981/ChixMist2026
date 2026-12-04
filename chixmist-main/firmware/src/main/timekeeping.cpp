#include "timekeeping.h"
#include <Arduino.h>
#include <Preferences.h>

static uint32_t bootId = 0;
static uint32_t epochAtSync = 0;
static uint32_t millisAtSync = 0;

void timeBegin() {
  Preferences prefs;
  prefs.begin("chixmist", false);
  bootId = prefs.getUInt("boot", 0) + 1;
  prefs.putUInt("boot", bootId);
  prefs.end();
}

uint32_t timeBootId() { return bootId; }

bool timeValid() { return epochAtSync != 0; }

void timeSetEpoch(uint32_t epochUtc) {
  epochAtSync = epochUtc;
  millisAtSync = millis();
}

uint32_t timeNowEpoch() {
  if (!timeValid()) return 0;
  return epochAtSync + (millis() - millisAtSync) / 1000;
}
