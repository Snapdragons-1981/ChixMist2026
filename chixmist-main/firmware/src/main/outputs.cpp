#include "outputs.h"
#include <Arduino.h>
#include "config.h"

enum ManualMode : uint8_t { MAN_NONE, MAN_ON, MAN_OFF };

static uint8_t autoMask = 0;
static ManualMode mode[NUM_MIST_OUTPUTS];
static bool pinOn[NUM_MIST_OUTPUTS];

static bool wanted(uint8_t i) {
  if (mode[i] == MAN_ON) return true;
  if (mode[i] == MAN_OFF) return false;  // manual OFF beats automatic misting
  return outputIsAuto(i);
}

static void setPin(uint8_t i, bool on) {
  if (pinOn[i] == on) return;
  pinOn[i] = on;
  digitalWrite(MIST_OUTPUTS[i].pin, on ? HIGH : LOW);
}

void outputsBegin() {
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    pinMode(MIST_OUTPUTS[i].pin, OUTPUT);
    digitalWrite(MIST_OUTPUTS[i].pin, LOW);
  }
}

void outputsSetAuto(uint8_t outputMask) { autoMask = outputMask; }

const char* outputsSetManual(uint8_t i, bool on) {
  if (i >= NUM_MIST_OUTPUTS) return "Unknown output";
  // OFF is always manual OFF; misting hands it straight back to auto if it wasn't misting.
  mode[i] = on ? MAN_ON : MAN_OFF;
  return nullptr;
}

void outputsAllManualOff() {
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) mode[i] = MAN_OFF;
}

static uint8_t release(uint8_t mask, ManualMode which) {
  uint8_t released = 0;
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    if (!(mask & (1 << i)) || mode[i] != which) continue;
    mode[i] = MAN_NONE;
    released |= 1 << i;
  }
  return released;
}

uint8_t outputsReleaseManual(uint8_t mask) { return release(mask, MAN_ON); }
uint8_t outputsReleaseForcedOff(uint8_t mask) { return release(mask, MAN_OFF); }

void outputsUpdate(uint32_t) {
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) setPin(i, wanted(i));
}

bool outputIsOn(uint8_t i) { return pinOn[i]; }
bool outputIsManual(uint8_t i) { return mode[i] == MAN_ON; }
bool outputIsForcedOff(uint8_t i) { return mode[i] == MAN_OFF; }
bool outputIsAuto(uint8_t i) { return (autoMask & (1 << i)) != 0; }

bool outputsAnyManual() {
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++)
    if (mode[i] != MAN_NONE) return true;
  return false;
}
