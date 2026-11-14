/*
 =========================================================================
  ChixMist IoT Gateway - ESP32
  Reads up to 8 SHT30/SHT31 sensors through a TCA9548A I2C multiplexer
  and writes the readings to Firestore "sensor_readings" for the ChixMist
  web dashboard and driver mobile app.

  REQUIRES:
    - "Anonymous" sign-in ENABLED in Firebase Auth console
    - Libraries: Adafruit TCA9548A, Adafruit SHT31 Library, ArduinoJson v6
    - A local "secrets.h" (copy secrets.example.h) with your WiFi +
      Firebase settings. secrets.h is gitignored and must never be committed.
 =========================================================================
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <time.h>
#include <Adafruit_TCA9548A.h>
#include <Adafruit_SHT31.h>
#include <ArduinoJson.h>

#include "secrets.h"

#ifndef FIREBASE_PROJECT_ID
#define FIREBASE_PROJECT_ID "chixmist"
#endif

#ifndef TRUCK_ID
#define TRUCK_ID "TRK-0587"
#endif

unsigned long READ_INTERVAL_MS = 15000UL;  // milliseconds between reads (15s)

/* =============== SENSOR MAP ==========================================
   Each row = one physical sensor: { TCA9548A channel, SHT30 address, zone }
   Remove a line to drop a sensor; append to add one (max 8 on one mux).
   The sensor document id is derived as "<TRUCK_ID>-S<zone>".
 ===================================================================== */
struct ZoneSensor {
  uint8_t channel;
  uint8_t addr;
  uint8_t zone;
};
static const ZoneSensor SENSORS[] = {
  {0, 0x44, 1},
  {1, 0x44, 2},
  {2, 0x44, 3},
  {3, 0x44, 4},
  {4, 0x44, 5},
  {5, 0x44, 6},
  {6, 0x44, 7},
  {7, 0x44, 8},
};
const int SENSOR_COUNT = sizeof(SENSORS) / sizeof(SENSORS[0]);
/* ===================================================================== */

Adafruit_TCA9548A mux;
Adafruit_SHT31 sht = Adafruit_SHT31();
WiFiClientSecure secureClient;
HTTPClient http;

String idToken = "";
unsigned long lastAuthAt = 0;

struct Reading {
  uint8_t zone;
  float temp;
  float hum;
};

/* ---------- small helpers ---------- */
String epochToIso8601(time_t epoch) {
  struct tm* t = gmtime(&epoch);
  char buf[32];
  snprintf(buf, sizeof(buf), "%04d-%02d-%02dT%02d:%02d:%02dZ",
           t->tm_year + 1900, t->tm_mon + 1, t->tm_mday,
           t->tm_hour, t->tm_min, t->tm_sec);
  return String(buf);
}

float computeTHI(float temp, float hum) {
  // THI = (1.8*T + 32) - ((0.55 - 0.0055*RH) * (1.8*T - 26.8))
  return (1.8f * temp + 32.0f) - ((0.55f - 0.0055f * hum) * (1.8f * temp - 26.8f));
}

String randomDocId() {
  String s;
  for (int i = 0; i < 12; i++) s += String((uint8_t)(esp_random() & 0x0F), HEX);
  return s;
}

String sensorIdFor(uint8_t zone) {
  return String(TRUCK_ID) + "-S" + String(zone);
}

/* ---------- Firebase: anonymous sign-in ---------- */
bool anonAuth() {
  String url = String("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=")
               + FIREBASE_API_KEY;
  http.begin(secureClient, url);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST("{\"returnSecureToken\":true}");
  String resp = http.getString();
  http.end();

  if (code != 200) {
    Serial.printf("[AUTH] HTTP %d -> %s\n", code, resp.c_str());
    return false;
  }
  StaticJsonDocument<768> j;
  if (deserializeJson(j, resp)) { Serial.println("[AUTH] bad JSON"); return false; }
  idToken = j["idToken"] | "";
  return idToken.length() > 0;
}

/* ---------- Firebase: upload one batch of readings ---------- */
bool sendReadings(Reading readings[], int n) {
  if (n == 0) return true;

  String url = String("https://firestore.googleapis.com/v1/projects/")
               + FIREBASE_PROJECT_ID + "/databases/(default)/documents:commit";

  DynamicJsonDocument doc(16384);
  JsonArray writes = doc.createNestedArray("writes");
  String ts = epochToIso8601(time(nullptr));

  for (int i = 0; i < n; i++) {
    JsonObject w = writes.createNestedObject();
    JsonObject upd = w.createNestedObject("update");
    upd["name"] = String("projects/") + FIREBASE_PROJECT_ID
                  + "/databases/(default)/documents/sensor_readings/"
                  + randomDocId();
    JsonObject f = upd.createNestedObject("fields");
    f["truck_id"]["stringValue"]      = TRUCK_ID;
    f["sensor_id"]["stringValue"]     = sensorIdFor(readings[i].zone);
    f["zone"]["integerValue"]         = String(readings[i].zone);
    f["temp"]["doubleValue"]          = readings[i].temp;
    f["humidity"]["doubleValue"]      = readings[i].hum;
    f["timestamp"]["timestampValue"]  = ts;
  }

  String body;
  serializeJson(doc, body);

  http.begin(secureClient, url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + idToken);
  int code = http.POST(body);
  String resp = http.getString();
  http.end();

  Serial.printf("[FIRE] commit HTTP %d\n", code);
  if (code == 401) idToken = "";
  if (code != 200) Serial.println(resp);
  return code == 200;
}

/* ---------- setup ---------- */
void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("\n=== ChixMist IoT Gateway ===");

  if (!mux.begin()) {
    Serial.println("TCA9548A mux NOT found. Check 3V3/GND/SDA(21)/SCL(22).");
    while (1) delay(1000);
  }
  Serial.printf("Mux ready. %d sensor(s) configured.\n", SENSOR_COUNT);

  Serial.print("Connecting to Wi-Fi: ");
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.print("\nWi-Fi connected. IP: ");
  Serial.println(WiFi.localIP());

  secureClient.setInsecure();  // dev-only TLS; use a CA bundle in production

  configTime(0, 0, "pool.ntp.org", "time.google.com");
  Serial.println("Waiting for NTP time sync...");
  while (time(nullptr) < 100000) delay(500);
  Serial.print("Time synced: ");
  Serial.println(epochToIso8601(time(nullptr)));

  if (anonAuth()) Serial.println("Anonymous Firebase auth OK.");
  else {
    Serial.println("Anonymous auth FAILED.");
    Serial.println("-> Is Anonymous enabled in Authentication > Sign-in method?");
  }
}

/* ---------- loop ---------- */
void loop() {
  if (idToken.length() == 0 || millis() - lastAuthAt > 55UL * 60UL * 1000UL) {
    if (!anonAuth()) { delay(10 * 1000); return; }
    lastAuthAt = millis();
  }

  Reading readings[SENSOR_COUNT];
  int n = 0;

  for (int i = 0; i < SENSOR_COUNT; i++) {
    mux.selectChannel(SENSORS[i].channel);
    delay(25);

    if (!sht.begin(SENSORS[i].addr)) {
      Serial.printf("[S%d] channel %d addr 0x%02X NOT FOUND\n",
                    i, SENSORS[i].channel, SENSORS[i].addr);
      continue;
    }
    float t = sht.readTemperature();
    float h = sht.readHumidity();
    if (isnan(t) || isnan(h)) {
      Serial.printf("[S%d] bad reading (NaN)\n", i);
      continue;
    }
    readings[n++] = { SENSORS[i].zone, t, h };
    Serial.printf("[S%d] zone %d ch %d = %.2f C, %.2f %% RH, THI %.2f\n",
                  i, SENSORS[i].zone, SENSORS[i].channel, t, h, computeTHI(t, h));
    delay(10);
  }

  if (n > 0) {
    if (!sendReadings(readings, n))
      Serial.println("Upload failed. Check: Anonymous enabled, rules deployed.");
  }

  Serial.printf("Sleeping %lu ms...\n", READ_INTERVAL_MS);
  delay(READ_INTERVAL_MS);
}
