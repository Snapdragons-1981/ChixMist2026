#include "espnow_rx.h"
#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include "config.h"

static QueueHandle_t rxQueue;

#if ESP_ARDUINO_VERSION_MAJOR >= 3
static void onRecv(const esp_now_recv_info_t* info, const uint8_t* data, int len) {
#else
static void onRecv(const uint8_t* mac, const uint8_t* data, int len) {
#endif
  if (len != sizeof(SensorPacket)) return;
  SensorPacket pkt;
  memcpy(&pkt, data, sizeof(pkt));
  if (pkt.magic != CHIXMIST_MAGIC || pkt.version != CHIXMIST_PROTO_VERSION) return;
  if (pkt.zoneId < 1 || pkt.zoneId > NUM_ZONES) return;
  xQueueSend(rxQueue, &pkt, 0);  // drop if full; the next packet arrives in 5 s
}

bool espnowBegin() {
  rxQueue = xQueueCreate(16, sizeof(SensorPacket));

  // Access point for the web dashboard, on the same channel the nodes send on.
  WiFi.mode(WIFI_AP_STA);
  WiFi.disconnect();
  WiFi.setSleep(false);  // power save makes ESP-NOW miss packets
  WiFi.softAP(AP_SSID, AP_PASSWORD, ESPNOW_CHANNEL);
  esp_wifi_set_channel(ESPNOW_CHANNEL, WIFI_SECOND_CHAN_NONE);

  if (esp_now_init() != ESP_OK) return false;
  esp_now_register_recv_cb(onRecv);
  Serial.printf("[espnow] listening on channel %d, MAC %s\n", ESPNOW_CHANNEL,
                WiFi.macAddress().c_str());
  Serial.printf("[wifi] access point \"%s\" up, dashboard at http://%s\n", AP_SSID,
                WiFi.softAPIP().toString().c_str());
  return true;
}

bool espnowPoll(SensorPacket& out) { return xQueueReceive(rxQueue, &out, 0) == pdTRUE; }
