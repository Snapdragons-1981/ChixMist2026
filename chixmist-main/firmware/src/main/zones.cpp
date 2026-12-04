#include "zones.h"
#include <math.h>
#include "config.h"
#include "settings.h"

static ZoneState zones[NUM_ZONES];

// THI with the formula from the Settings page (default: the proposal's formula)
static void updateThi(ZoneState& z) {
  z.thi = settingsComputeThi(z.temperatureC, z.humidityPct);
  if (isnan(z.thi)) z.thi = computeTHI(z.temperatureC, z.humidityPct);  // never leave it blank
  z.thiClass = classifyTHI(z.thi, THI_LIMIT, THI_EXTREME_ABOVE);
}

void zonesApplyPacket(const SensorPacket& pkt, uint32_t nowMs) {
  ZoneState& z = zones[pkt.zoneId - 1];

  if (z.everSeen && pkt.seq > z.lastSeq + 1) z.droppedPackets += pkt.seq - z.lastSeq - 1;
  z.lastSeq = pkt.seq;
  z.everSeen = true;
  z.lastSeenMs = nowMs;

  z.sensorError = (pkt.flags & NODE_FLAG_SENSOR_ERROR) || isnan(pkt.temperatureC) ||
                  isnan(pkt.humidityPct);
  if (!z.sensorError) {
    z.hasReading = true;
    z.temperatureC = pkt.temperatureC;
    z.humidityPct = pkt.humidityPct;
    updateThi(z);
  }
}

void zonesRecomputeThi() {
  for (uint8_t i = 0; i < NUM_ZONES; i++)
    if (zones[i].hasReading) updateThi(zones[i]);
}

uint8_t zonesRefresh(uint32_t nowMs) {
  uint8_t changed = 0;
  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    ZoneState& z = zones[i];
    bool online = z.everSeen && (nowMs - z.lastSeenMs) < NODE_TIMEOUT_MS;
    if (online != z.online) changed |= (1 << i);
    z.online = online;
  }
  return changed;
}

const ZoneState& zone(uint8_t index) { return zones[index]; }

uint8_t zonesExceededMask() {
  uint8_t mask = 0;
  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    const ZoneState& z = zones[i];
    if (z.online && !z.sensorError && z.hasReading && z.thi >= THI_LIMIT) mask |= (1 << i);
  }
  return mask;
}

float zonesMaxThi(uint8_t zoneMask, int8_t* zoneOut) {
  float highest = NAN;
  int8_t which = -1;
  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    const ZoneState& z = zones[i];
    if (!(zoneMask & (1 << i)) || !z.online || z.sensorError || !z.hasReading) continue;
    if (isnan(highest) || z.thi > highest) {
      highest = z.thi;
      which = i;
    }
  }
  if (zoneOut) *zoneOut = which;
  return highest;
}

uint8_t zonesOnlineCount() {
  uint8_t n = 0;
  for (uint8_t i = 0; i < NUM_ZONES; i++)
    if (zones[i].online) n++;
  return n;
}

uint8_t countBits(uint8_t mask) {
  uint8_t n = 0;
  for (; mask; mask >>= 1) n += mask & 1;
  return n;
}

// Zones in zoneMask that are online, healthy and pass test(thi, level).
static uint8_t countZones(uint8_t zoneMask, float level, bool orEqual) {
  uint8_t n = 0;
  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    const ZoneState& z = zones[i];
    if (!(zoneMask & (1 << i)) || !z.online || z.sensorError || !z.hasReading) continue;
    if (orEqual ? z.thi >= level : z.thi > level) n++;
  }
  return n;
}

uint8_t zonesCountAtOrAbove(uint8_t zoneMask, float level) { return countZones(zoneMask, level, true); }
uint8_t zonesCountAbove(uint8_t zoneMask, float level) { return countZones(zoneMask, level, false); }
