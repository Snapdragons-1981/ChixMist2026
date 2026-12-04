#pragma once
// Latest reading and health of each zone, fed by ESP-NOW packets.

#include <stdint.h>
#include "../../include/protocol.h"
#include "../../include/thi.h"

struct ZoneState {
  bool everSeen;
  bool online;        // updated by zonesRefresh()
  uint32_t lastSeenMs;
  float temperatureC;
  float humidityPct;
  float thi;
  ThiClass thiClass;
  bool sensorError;
  bool hasReading;    // at least one good reading received
  uint32_t lastSeq;
  uint32_t droppedPackets;
};

void zonesApplyPacket(const SensorPacket& pkt, uint32_t nowMs);

// Recompute online flags. Returns a bitmask of zones whose online state changed.
uint8_t zonesRefresh(uint32_t nowMs);

const ZoneState& zone(uint8_t index);  // index 0..NUM_ZONES-1

// Online, healthy zones with THI >= THI_LIMIT. Offline zones never count.
uint8_t zonesExceededMask();
// Highest THI among the zones in zoneMask that are online and healthy.
// NAN when no zone qualifies. zoneOut (optional) gets the zone index (0-based, -1 = none).
float zonesMaxThi(uint8_t zoneMask, int8_t* zoneOut = nullptr);
// How many zones in zoneMask (online and healthy) have THI >= level / > level.
uint8_t zonesCountAtOrAbove(uint8_t zoneMask, float level);
uint8_t zonesCountAbove(uint8_t zoneMask, float level);
// Recompute every zone's THI and class with the current formula (after it changes).
void zonesRecomputeThi();
uint8_t zonesOnlineCount();
uint8_t countBits(uint8_t mask);
