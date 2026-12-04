#pragma once
// Packet sent from each sensor node to the main controller over ESP-NOW.
// Shared by both firmwares - change it in one place only.

#include <stdint.h>

#define CHIXMIST_MAGIC 0xC41C
#define CHIXMIST_PROTO_VERSION 1

// Both sides must use the same Wi-Fi channel for ESP-NOW.
#define ESPNOW_CHANNEL 1

enum NodeFlags : uint8_t {
  NODE_FLAG_SENSOR_ERROR = 0x01,  // SHT30 not responding / bad read
};

#pragma pack(push, 1)
struct SensorPacket {
  uint16_t magic;        // CHIXMIST_MAGIC
  uint8_t version;       // CHIXMIST_PROTO_VERSION
  uint8_t zoneId;        // 1..MAX_ZONES
  uint32_t seq;          // increments every send, detects dropped packets
  float temperatureC;
  float humidityPct;     // 0..100
  uint8_t flags;         // NodeFlags
  uint32_t uptimeS;
};
#pragma pack(pop)
