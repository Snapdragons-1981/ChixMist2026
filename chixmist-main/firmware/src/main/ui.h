#pragma once
// Driver interface in the cab: LCD, RGB status LED, system toggle switch.
// Power-up: "Please fill the / water tank" for LCD_FILL_TANK_MS (4 s) (action messages skipped).
// Then: line 1 = highest zone THI + status ("THI 27.9 CAUTION"),
//       line 2 = "MISTING ON" / "MISTING STANDBY".
// Every action pops up as a short message first (see uiShowMessage).
// Lights: green < 26 (Optimal), yellow/orange 26-29 (Caution), red > 29 (Extreme).
//         Green also while starting up and when there is no sensor reading (standby).

#include <stdint.h>
#include "../../include/thi.h"

void uiBegin();
bool uiSystemOn();  // toggle switch state
void uiUpdate(bool systemOn, uint32_t nowMs);

// Queue a two-line message (16 characters each) shown for LCD_MESSAGE_MS.
void uiShowMessage(const char* line1, const char* line2);
