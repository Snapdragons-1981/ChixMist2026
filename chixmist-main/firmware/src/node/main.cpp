// ChixMist sensor node: ESP32-C3 Super Mini + SHT30.
// Reads temperature/humidity and broadcasts a SensorPacket over ESP-NOW.
// Flash each node with its own ZONE_ID (see platformio.ini, env:node).

#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <Adafruit_SHT31.h>

#include "../../include/protocol.h"

#ifndef ZONE_ID
#define ZONE_ID 1
#endif

static const int PIN_SDA = 6;
static const int PIN_SCL = 7;
static const int PIN_LED = 8;            // onboard blue LED, active LOW
static const uint8_t SHT30_ADDR = 0x44;  // 0x45 if the ADDR pin is pulled high
static const uint32_t SEND_INTERVAL_MS = 5000;

// Broadcast, so nodes don't need to know the main controller's MAC address.
static const uint8_t BROADCAST_MAC[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

Adafruit_SHT31 sht;
bool shtOk = false;
uint32_t seq = 0;

void setupEspNow() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  // Many ESP32-C3 Super Mini boards have a badly placed antenna: at full power the
  // signal is distorted and packets never arrive, even though esp_now_send() says OK.
  // A lower TX power fixes it and still reaches across a truck.
  WiFi.setTxPower(WIFI_POWER_8_5dBm);
  esp_wifi_set_channel(ESPNOW_CHANNEL, WIFI_SECOND_CHAN_NONE);

  if (esp_now_init() != ESP_OK) {
    Serial.println("[node] ESP-NOW init failed, restarting");
    delay(1000);
    ESP.restart();
  }

  esp_now_peer_info_t peer = {};
  memcpy(peer.peer_addr, BROADCAST_MAC, 6);
  peer.channel = ESPNOW_CHANNEL;
  peer.encrypt = false;
  esp_now_add_peer(&peer);
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_LED, OUTPUT);
  digitalWrite(PIN_LED, HIGH);

  Wire.begin(PIN_SDA, PIN_SCL);
  shtOk = sht.begin(SHT30_ADDR);
  Serial.printf("[node] zone %d, SHT30 %s, MAC %s\n", ZONE_ID, shtOk ? "OK" : "NOT FOUND",
                WiFi.macAddress().c_str());

  setupEspNow();
}

void loop() {
  static uint32_t lastSend = 0;
  if (millis() - lastSend < SEND_INTERVAL_MS) return;
  lastSend = millis();

  SensorPacket pkt = {};
  pkt.magic = CHIXMIST_MAGIC;
  pkt.version = CHIXMIST_PROTO_VERSION;
  pkt.zoneId = ZONE_ID;
  pkt.seq = seq++;
  pkt.uptimeS = millis() / 1000;

  if (!shtOk) shtOk = sht.begin(SHT30_ADDR);  // retry if the sensor was reconnected

  float t = shtOk ? sht.readTemperature() : NAN;
  float h = shtOk ? sht.readHumidity() : NAN;
  if (isnan(t) || isnan(h)) {
    pkt.flags |= NODE_FLAG_SENSOR_ERROR;
    shtOk = false;
  }
  pkt.temperatureC = t;
  pkt.humidityPct = h;

  esp_err_t res = esp_now_send(BROADCAST_MAC, (const uint8_t*)&pkt, sizeof(pkt));

  // Short blink = sent OK, long blink = sensor or send problem
  bool good = (res == ESP_OK) && !(pkt.flags & NODE_FLAG_SENSOR_ERROR);
  digitalWrite(PIN_LED, LOW);
  delay(good ? 30 : 300);
  digitalWrite(PIN_LED, HIGH);

  Serial.printf("[node] zone %d #%lu T=%.2fC RH=%.2f%% %s\n", ZONE_ID, (unsigned long)pkt.seq, t, h,
                good ? "sent" : "ERROR");
}
