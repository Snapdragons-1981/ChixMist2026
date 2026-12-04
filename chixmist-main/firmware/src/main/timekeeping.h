#pragma once
// Boot counter + wall-clock time.
// Until a time source exists (GSM network time, phase 4), records are stamped
// with bootId + uptime so they can still be ordered and fixed up later.

#include <stdint.h>

void timeBegin();
uint32_t timeBootId();
bool timeValid();
void timeSetEpoch(uint32_t epochUtc);  // called by the cloud module once synced
uint32_t timeNowEpoch();               // 0 while time is not valid
