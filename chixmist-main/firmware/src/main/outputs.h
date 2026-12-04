#pragma once
// Pump outputs (MOSFET modules). Each pump is in one of three modes:
//   auto        - follows automatic misting (timed cycles, see misting.h)
//   manual ON   - on until switched off, or until its THI reaches the OFF level
//   manual OFF  - held off even while automatic misting wants it; automatic
//                 misting takes it back once the hot spell is over
// outputsUpdate() turns that into pin states.

#include <stdint.h>

void outputsBegin();

// Automatic misting: bitmask of outputs it wants on (bit i = MIST_OUTPUTS[i])
void outputsSetAuto(uint8_t outputMask);

// Manual control (dashboard / remote). on = manual ON, off = manual OFF.
// Returns nullptr on success, or a short reason it was refused.
const char* outputsSetManual(uint8_t index, bool on);
void outputsAllManualOff();  // every output manual OFF
// Drops the manual ON of the outputs in mask (THI came down to the OFF level).
// Returns the outputs whose manual ON ended.
uint8_t outputsReleaseManual(uint8_t mask);
// Drops the manual OFF of the outputs in mask (back to automatic). Returns those released.
uint8_t outputsReleaseForcedOff(uint8_t mask);

// Call every loop.
void outputsUpdate(uint32_t nowMs);

bool outputIsOn(uint8_t index);         // pin is actually driven
bool outputIsManual(uint8_t index);     // manual ON
bool outputIsForcedOff(uint8_t index);  // manual OFF (overrides automatic misting)
bool outputIsAuto(uint8_t index);       // requested by automatic misting
bool outputsAnyManual();                // any output in manual ON or manual OFF
