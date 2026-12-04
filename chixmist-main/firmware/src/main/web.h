#pragma once
// Wi-Fi dashboard served from the main controller's own access point.
//   GET  /             dashboard page (works offline, no internet needed)
//   GET  /api/state    zones, truck status, misting and outputs as JSON
//   POST /api/output?i=<0..1>&on=<0|1>   manual pump ON / manual OFF (OFF overrides auto)
//   POST /api/alloff   manual OFF for every pump
//   GET  /settings     settings page
//   GET  /api/settings automatic misting settings + the zones it follows
//   POST /api/settings?on=<THI>&off=<THI>   change them (saved to flash; either may be left out)
//   POST /api/settings/cycle?delay=<s>&dur=<s>&cool=<s>&zones=<n>   misting cycle
//   POST /api/settings/output?i=<0..1>&custom=<0|1>&zone=<0..4>&on=<THI>&off=<THI>
//                      individual setting of one pump (zone 0 = hottest)
//   POST /api/settings/formula?fx=<formula>   THI formula
//   POST /api/settings/reset   everything back to the config.h values
// Any other address redirects to the dashboard, so phones open it automatically.

#include <stdint.h>
#include "../../include/thi.h"

void webBegin();  // call after espnowBegin() (the access point must be up)
void webUpdate(TruckStatus status, uint8_t exceededMask, bool systemOn);
