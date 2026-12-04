// ChixMist main controller (ESP32 WROOM-32).
// Collects zone readings from sensor nodes over ESP-NOW, computes THI,
// decides truck status (green/orange/red), runs misting, drives the cab
// LCD/LED, logs everything to the SD card, and serves the Wi-Fi dashboard.

#include <Arduino.h>
#include <math.h>
#include "cloud.h"
#include "config.h"
#include "espnow_rx.h"
#include "events.h"
#include "misting.h"
#include "outputs.h"
#include "settings.h"
#include "storage.h"
#include "timekeeping.h"
#include "ui.h"
#include "zones.h"
#include "web.h"

static TruckStatus lastStatus = TRUCK_GREEN;

// Whenever a pump switches, the LCD shows all of them for a moment:
//   "P1:ON   P2:ON"
// Waits until the outputs have been steady for 1 s, so switching both pumps
// gives one screen, not two.
static void showOutputsOnLcd(uint32_t nowMs) {
  static uint8_t shownMask = 0, lastMask = 0;
  static uint32_t changedAt = 0;
  uint8_t mask = 0;
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++)
    if (outputIsOn(i)) mask |= 1 << i;
  if (mask != lastMask) {
    lastMask = mask;
    changedAt = nowMs;
  }
  if (mask == shownMask || nowMs - changedAt < 1000) return;
  shownMask = mask;

  char cell[4][10], line1[17], line2[17];
  for (uint8_t i = 0; i < 4; i++) {
    cell[i][0] = '\0';
    if (i >= NUM_MIST_OUTPUTS) continue;
    const char* n = MIST_OUTPUTS[i].name;  // "Pump 1" -> "P1"
    snprintf(cell[i], sizeof(cell[i]), "%c%c:%s", n[0], n[strlen(n) - 1],
             (mask & (1 << i)) ? "ON" : "OFF");
  }
  snprintf(line1, sizeof(line1), "%-8s%s", cell[0], cell[1]);
  snprintf(line2, sizeof(line2), "%-8s%s", cell[2], cell[3]);
  uiShowMessage(line1, line2);
}

// Builds the common "time" fields every queued record carries.
static int timeFields(char* out, size_t len) {
  return snprintf(out, len, "\"ts\":%lu,\"boot\":%lu,\"up\":%lu", (unsigned long)timeNowEpoch(),
                  (unsigned long)timeBootId(), (unsigned long)(millis() / 1000));
}

void logEvent(const char* type, const char* body) {
  char t[64], json[256];
  timeFields(t, sizeof(t));
  snprintf(json, sizeof(json), "{\"type\":\"%s\",%s,%s}", type, t, body);
  storageQueue(json);
  Serial.printf("[event] %s\n", json);
}

static void recordReadings() {
  char t[64];
  timeFields(t, sizeof(t));

  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    const ZoneState& z = zone(i);
    if (!z.everSeen) continue;
    bool valid = z.online && !z.sensorError;

    char row[128];
    snprintf(row, sizeof(row), "%lu,%lu,%lu,%u,%.2f,%.2f,%.2f,%s,%d",
             (unsigned long)timeNowEpoch(), (unsigned long)timeBootId(),
             (unsigned long)(millis() / 1000), i + 1, z.temperatureC, z.humidityPct, z.thi,
             valid ? thiClassName(z.thiClass) : (z.online ? "SensorError" : "Offline"),
             z.online ? 1 : 0);
    storageLogCsv(row);

    if (!valid) continue;
    char json[200];
    snprintf(json, sizeof(json),
             "{\"type\":\"reading\",%s,\"zone\":%u,\"t\":%.2f,\"h\":%.2f,\"thi\":%.2f,\"class\":\"%s\"}",
             t, i + 1, z.temperatureC, z.humidityPct, z.thi, thiClassName(z.thiClass));
    storageQueue(json);
  }
}

static void printSummary(TruckStatus status, uint8_t exceeded, bool systemOn) {
  Serial.printf("[status] %s  hot=%u/%u online  mist=%s  system=%s  sd=%s  cloud=%s\n",
                truckStatusName(status), countBits(exceeded), zonesOnlineCount(),
                mistStateName(mistingState()), systemOn ? "ON" : "OFF",
                storageOk() ? "ok" : "MISSING", cloudStatus());
  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    const ZoneState& z = zone(i);
    if (!z.online)
      Serial.printf("  Z%u: offline\n", i + 1);
    else if (z.sensorError)
      Serial.printf("  Z%u: sensor error\n", i + 1);
    else
      Serial.printf("  Z%u: T=%.2fC RH=%.1f%% THI=%.2f (%s) dropped=%lu\n", i + 1,
                    z.temperatureC, z.humidityPct, z.thi, thiClassName(z.thiClass),
                    (unsigned long)z.droppedPackets);
  }
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n=== ChixMist main controller ===");

  timeBegin();
  settingsBegin();
  uiBegin();
  outputsBegin();
  storageBegin();
  if (!espnowBegin()) Serial.println("[espnow] init FAILED");
  webBegin();
  cloudBegin();

  char body[48];
  snprintf(body, sizeof(body), "\"zones\":%u", NUM_ZONES);
  logEvent("boot", body);
}

void loop() {
  uint32_t now = millis();

  SensorPacket pkt;
  while (espnowPoll(pkt)) zonesApplyPacket(pkt, now);

  // Node online/offline changes
  uint8_t changed = zonesRefresh(now);
  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    if (!(changed & (1 << i))) continue;
    char body[48];
    snprintf(body, sizeof(body), "\"zone\":%u,\"state\":\"%s\"", i + 1,
             zone(i).online ? "online" : "offline");
    logEvent("node", body);
    char title[17];
    snprintf(title, sizeof(title), "Zone %u", i + 1);
    uiShowMessage(title, zone(i).online ? "Node online" : "Node OFFLINE");
  }

  uint8_t exceeded = zonesExceededMask();
  TruckStatus status = classifyTruck(countBits(exceeded), ORANGE_AT_ZONES, RED_AT_ZONES);
  bool systemOn = uiSystemOn();
  static bool lastSystemOn = systemOn;
  if (systemOn != lastSystemOn) {
    logEvent("system", systemOn ? "\"state\":\"on\"" : "\"state\":\"off\"");
    uiShowMessage(systemOn ? "System ON" : "System OFF",
                  systemOn ? "Auto misting on" : "Auto misting off");
    lastSystemOn = systemOn;
  }

  // Warning log whenever the truck status changes (feeds the app's Alerts page)
  if (status != lastStatus) {
    static const char* levels[] = {"Optimal", "Caution", "Extreme"};
    char body[64];
    snprintf(body, sizeof(body), "\"level\":\"%s\",\"zones\":%u,\"mask\":%u", levels[status],
             countBits(exceeded), exceeded);
    logEvent("warning", body);
    char title[17], detail[17];
    snprintf(title, sizeof(title), "Status: %s", truckStatusName(status));
    snprintf(detail, sizeof(detail), "%u zone%s hot", countBits(exceeded),
             countBits(exceeded) == 1 ? "" : "s");
    uiShowMessage(title, detail);
    lastStatus = status;
  }

  // Automatic misting: start delay -> misting duration -> cooldown, while the THI is high
  MistEvent ev = mistingUpdate(systemOn, now);
  uint8_t changedOutputs = mistingChangedMask();
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    if (!(changedOutputs & (1 << i))) continue;
    bool on = mistingOutputMask() & (1 << i);
    float thi = mistingOutputThi(i);
    MistSettings s;
    uint8_t follows;
    settingsEffective(i, s, follows);
    char body[176];
    snprintf(body, sizeof(body),
             "\"output\":\"%s\",\"action\":\"%s\",\"trigger\":\"auto\",\"thi\":%.2f,"
             "\"on_thi\":%.1f,\"off_thi\":%.1f,\"zones\":%u,\"custom\":%s",
             MIST_OUTPUTS[i].name, on ? "on" : "off", isnan(thi) ? 0.0f : thi, s.onThi,
             s.offThi, follows, outputSettings(i).custom ? "true" : "false");
    logEvent("auto", body);
  }
  if (ev == MIST_EVT_STARTED) {
    char body[64];
    snprintf(body, sizeof(body), "\"action\":\"start\",\"mask\":%u,\"trigger\":\"auto\"",
             mistingZoneMask());
    logEvent("mist", body);
    uiShowMessage("MISTING STARTED", "Auto (THI)");
  } else if (ev == MIST_EVT_ENDED) {
    char body[80];
    snprintf(body, sizeof(body), "\"action\":\"end\",\"mask\":%u,\"duration_s\":%lu",
             mistingZoneMask(), (unsigned long)(mistingLastDurationMs() / 1000));
    logEvent("mist", body);
    char detail[17];
    snprintf(detail, sizeof(detail), "Ran %lus", (unsigned long)(mistingLastDurationMs() / 1000));
    uiShowMessage("Misting ended", detail);
  }

  // Manual ON has no timer: it ends when the THI comes down to the OFF level
  uint8_t released = outputsReleaseManual(mistingManualReleaseMask());
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    if (!(released & (1 << i))) continue;
    char body[80];
    snprintf(body, sizeof(body), "\"output\":\"%s\",\"action\":\"off\",\"trigger\":\"thi\"",
             MIST_OUTPUTS[i].name);
    logEvent("manual", body);
    char title[17];
    snprintf(title, sizeof(title), "%s OFF", MIST_OUTPUTS[i].name);
    uiShowMessage(title, "THI reached OFF");
  }
  // Manual OFF ends once the hot spell is over: automatic misting takes the pump back
  uint8_t resumed = outputsReleaseForcedOff(mistingForcedOffReleaseMask());
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    if (!(resumed & (1 << i))) continue;
    char body[80];
    snprintf(body, sizeof(body), "\"output\":\"%s\",\"action\":\"auto\",\"trigger\":\"thi\"",
             MIST_OUTPUTS[i].name);
    logEvent("manual", body);
  }
  outputsUpdate(now);
  showOutputsOnLcd(now);

  uiUpdate(systemOn, now);
  webUpdate(status, exceeded, systemOn);
  storageMaintain(now);
  cloudUpdate(now);

  static uint32_t lastRecord = 0;
  if (now - lastRecord >= RECORD_INTERVAL_MS) {
    lastRecord = now;
    recordReadings();
    printSummary(status, exceeded, systemOn);
  }
}
