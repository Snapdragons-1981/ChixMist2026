#pragma once
// Cloud upload over the Air780E 4G module (phase 4).
// A background task owns the modem (AT commands can take tens of seconds), so
// misting, ESP-NOW and the Wi-Fi dashboard never wait on the network.
// The SD queue is only touched from loop(): cloudUpdate() reads a batch from
// /queue.jsonl, hands it to the task, and advances the cursor only after HTTP 200.

#include <Arduino.h>

void cloudBegin();
void cloudUpdate(uint32_t nowMs);
const char* cloudStatus();  // short text for the serial summary
