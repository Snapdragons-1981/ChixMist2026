#include "web.h"
#include <Arduino.h>
#include <math.h>
#include <DNSServer.h>
#include <WebServer.h>
#include <WiFi.h>
#include "config.h"
#include "events.h"
#include "misting.h"
#include "outputs.h"
#include "settings.h"
#include "storage.h"
#include "ui.h"
#include "web_page.h"
#include "settings_page.h"
#include "zones.h"

static WebServer server(80);
static DNSServer dns;

static TruckStatus curStatus = TRUCK_GREEN;
static uint8_t curExceeded = 0;
static bool curSystemOn = false;

static const char* b(bool v) { return v ? "true" : "false"; }

static void numOrNull(char* out, size_t len, float v, int decimals) {
  if (isnan(v)) snprintf(out, len, "null");
  else snprintf(out, len, "%.*f", decimals, v);
}

// The formula only holds [A-Za-z0-9 .+-*/^()[]] (checked when saved), so it is safe in JSON as is.
static void addFormula(String& json, const char* key) {
  json += "\"";
  json += key;
  json += "\":\"";
  json += thiFormula();
  json += "\",";
}

static void sendState() {
  uint32_t now = millis();
  const MistSettings& s = settings();
  String json;
  json.reserve(2000);
  char buf[320];

  int8_t maxZone = -1;
  float maxThi = zonesMaxThi(0xFF, &maxZone);
  char maxTxt[12];
  numOrNull(maxTxt, sizeof(maxTxt), maxThi, 2);

  snprintf(buf, sizeof(buf),
           "{\"status\":\"%s\",\"hot\":%u,\"online\":%u,\"system\":%s,\"sd\":%s,\"uptime\":%lu,"
           "\"thiLimit\":%.1f,\"thiExtreme\":%.1f,\"thiOn\":%.1f,\"thiOff\":%.1f,"
           "\"maxThi\":%s,\"maxZone\":%d,",
           truckStatusName(curStatus), countBits(curExceeded), zonesOnlineCount(),
           b(curSystemOn), b(storageOk()), (unsigned long)(now / 1000), THI_LIMIT,
           THI_EXTREME_ABOVE, s.onThi, s.offThi, maxTxt, maxZone + 1);
  json += buf;
  addFormula(json, "formula");

  const MistTiming& t = timing();
  snprintf(buf, sizeof(buf),
           "\"mist\":{\"state\":\"%s\",\"left\":%lu,\"delay\":%u,\"dur\":%u,\"cool\":%u,"
           "\"zones\":%u},\"zones\":[",
           mistStateName(mistingState()), (unsigned long)mistingSecondsLeft(), t.startDelayS,
           t.durationS, t.cooldownS, t.minZones);
  json += buf;

  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    const ZoneState& z = zone(i);
    long ago = z.everSeen ? (long)((now - z.lastSeenMs) / 1000) : -1;
    if (z.hasReading) {
      snprintf(buf, sizeof(buf),
               "%s{\"id\":%u,\"online\":%s,\"error\":%s,\"ago\":%ld,\"t\":%.2f,\"h\":%.1f,"
               "\"thi\":%.2f,\"cls\":\"%s\",\"hot\":%s}",
               i ? "," : "", i + 1, b(z.online), b(z.sensorError), ago, z.temperatureC,
               z.humidityPct, z.thi, thiClassName(z.thiClass), b(curExceeded & (1 << i)));
    } else {
      snprintf(buf, sizeof(buf),
               "%s{\"id\":%u,\"online\":%s,\"error\":%s,\"ago\":%ld,\"t\":null,\"h\":null,"
               "\"thi\":null,\"cls\":null,\"hot\":false}",
               i ? "," : "", i + 1, b(z.online), b(z.sensorError), ago);
    }
    json += buf;
  }

  json += "],\"outputs\":[";
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    MistSettings r;
    uint8_t follows;
    settingsEffective(i, r, follows);
    char thi[12];
    numOrNull(thi, sizeof(thi), mistingOutputThi(i), 2);
    snprintf(buf, sizeof(buf),
             "%s{\"name\":\"%s\",\"on\":%s,\"manual\":%s,\"forcedOff\":%s,\"auto\":%s,"
             "\"thi\":%s,\"onThi\":%.1f,\"offThi\":%.1f,\"state\":\"%s\",\"left\":%lu}",
             i ? "," : "", MIST_OUTPUTS[i].name, b(outputIsOn(i)), b(outputIsManual(i)),
             b(outputIsForcedOff(i)), b(outputIsAuto(i)), thi, r.onThi, r.offThi,
             mistStateName(mistingOutputState(i)), (unsigned long)mistingOutputSecondsLeft(i));
    json += buf;
  }
  json += "]}";

  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json", json);
}

static void sendError(int code, const char* message) {
  char buf[128];
  snprintf(buf, sizeof(buf), "{\"ok\":false,\"error\":\"%s\"}", message);
  server.send(code, "application/json", buf);
}

static void handleOutput() {
  if (!server.hasArg("i") || !server.hasArg("on")) return sendError(400, "Missing i or on");
  int i = server.arg("i").toInt();
  bool on = server.arg("on") == "1";
  if (i < 0 || i >= NUM_MIST_OUTPUTS) return sendError(400, "Unknown output");

  const char* err = outputsSetManual(i, on);
  if (err) return sendError(409, err);

  char body[80];
  snprintf(body, sizeof(body), "\"output\":\"%s\",\"action\":\"%s\",\"trigger\":\"manual\"",
           MIST_OUTPUTS[i].name, on ? "on" : "off");
  logEvent("manual", body);
  char title[17];
  snprintf(title, sizeof(title), "%s %s", MIST_OUTPUTS[i].name, on ? "ON" : "OFF");
  uiShowMessage(title, "Manual (Wi-Fi)");
  sendState();
}

static void handleAllOff() {
  outputsAllManualOff();
  logEvent("manual", "\"output\":\"all\",\"action\":\"off\",\"trigger\":\"manual\"");
  uiShowMessage("All outputs OFF", "Manual (Wi-Fi)");
  sendState();
}

// THI misting settings + formula, plus the zones misting is following
static void sendSettings() {
  const MistSettings& s = settings();
  char buf[320];

  int8_t highest = -1;
  zonesMaxThi(0xFF, &highest);

  String json;
  json.reserve(2000);
  snprintf(buf, sizeof(buf),
           "{\"ok\":true,\"system\":%s,\"misting\":%s,\"on\":%.1f,\"off\":%.1f,"
           "\"thiLimit\":%.1f,\"thiExtreme\":%.1f,"
           "\"limits\":{\"min\":%.1f,\"max\":%.1f,\"gapMin\":%.1f,\"gapMax\":%.1f},"
           "\"def\":{\"on\":%.1f,\"off\":%.1f,\"fx\":\"%s\"},\"highest\":%d,",
           b(curSystemOn), b(mistingState() == MIST_ACTIVE), s.onThi, s.offThi, THI_LIMIT,
           THI_EXTREME_ABOVE, MIST_THI_MIN, MIST_THI_MAX, MIST_GAP_MIN, MIST_GAP_MAX,
           DEFAULT_MIST_ON_THI, DEFAULT_MIST_OFF_THI, THI_FORMULA_DEFAULT, highest + 1);
  json += buf;
  addFormula(json, "fx");
  const MistTiming& t = timing();
  snprintf(buf, sizeof(buf),
           "\"cycle\":{\"delay\":%u,\"dur\":%u,\"cool\":%u,\"zones\":%u,\"state\":\"%s\",\"left\":%lu},"
           "\"cycleDef\":{\"delay\":%u,\"dur\":%u,\"cool\":%u,\"zones\":%u},"
           "\"cycleLim\":{\"delay\":[%u,%u],\"dur\":[%u,%u],\"cool\":[%u,%u],\"zones\":[1,%u]},",
           t.startDelayS, t.durationS, t.cooldownS, t.minZones, mistStateName(mistingState()),
           (unsigned long)mistingSecondsLeft(), DEFAULT_START_DELAY_S, DEFAULT_MIST_DURATION_S,
           DEFAULT_COOLDOWN_S, DEFAULT_MIN_ZONES, START_DELAY_MIN_S, START_DELAY_MAX_S,
           MIST_DURATION_MIN_S, MIST_DURATION_MAX_S, COOLDOWN_MIN_S, COOLDOWN_MAX_S, NUM_ZONES);
  json += buf;
  json += "\"zones\":[";
  for (uint8_t i = 0; i < NUM_ZONES; i++) {
    const ZoneState& z = zone(i);
    bool counted = z.online && !z.sensorError && z.hasReading;
    if (z.hasReading)
      snprintf(buf, sizeof(buf),
               "%s{\"id\":%u,\"online\":%s,\"error\":%s,\"t\":%.2f,\"h\":%.1f,\"thi\":%.2f,"
               "\"counted\":%s}",
               i ? "," : "", i + 1, b(z.online), b(z.sensorError), z.temperatureC, z.humidityPct,
               z.thi, b(counted));
    else
      snprintf(buf, sizeof(buf),
               "%s{\"id\":%u,\"online\":%s,\"error\":%s,\"t\":null,\"h\":null,\"thi\":null,"
               "\"counted\":false}",
               i ? "," : "", i + 1, b(z.online), b(z.sensorError));
    json += buf;
  }
  json += "],\"outputs\":[";
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    const OutputSettings& o = outputSettings(i);
    char thi[12];
    numOrNull(thi, sizeof(thi), mistingOutputThi(i), 2);
    snprintf(buf, sizeof(buf),
             "%s{\"i\":%u,\"name\":\"%s\",\"custom\":%s,\"zone\":%u,\"on\":%.1f,"
             "\"off\":%.1f,\"thi\":%s,\"auto\":%s,\"manual\":%s,\"running\":%s}",
             i ? "," : "", i, MIST_OUTPUTS[i].name, b(o.custom),
             o.zone, o.rule.onThi, o.rule.offThi, thi, b(outputIsAuto(i)), b(outputIsManual(i)),
             b(outputIsOn(i)));
    json += buf;
  }
  json += "]}";
  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json", json);
}

// POST /api/settings?on=<THI>&off=<THI>  - either may be left out
static void handleSettings() {
  MistSettings s = settings();
  if (server.hasArg("on")) s.onThi = server.arg("on").toFloat();
  if (server.hasArg("off")) s.offThi = server.arg("off").toFloat();
  const char* err = settingsSave(s);
  if (err) return sendError(400, err);

  const MistSettings& st = settings();
  char body[64];
  snprintf(body, sizeof(body), "\"on_thi\":%.1f,\"off_thi\":%.1f", st.onThi, st.offThi);
  logEvent("settings", body);
  char detail[17];
  snprintf(detail, sizeof(detail), "ON %.1f OFF %.1f", st.onThi, st.offThi);
  uiShowMessage("THI levels saved", detail);
  sendSettings();
}

// POST /api/settings/cycle?delay=<s>&dur=<s>&cool=<s>&zones=<n>  - any may be left out
static void handleCycle() {
  MistTiming t = timing();
  if (server.hasArg("delay")) t.startDelayS = constrain(server.arg("delay").toInt(), 0, 65535);
  if (server.hasArg("dur")) t.durationS = constrain(server.arg("dur").toInt(), 0, 65535);
  if (server.hasArg("cool")) t.cooldownS = constrain(server.arg("cool").toInt(), 0, 65535);
  if (server.hasArg("zones")) t.minZones = constrain(server.arg("zones").toInt(), 0, 255);
  const char* err = settingsSaveTiming(t);
  if (err) return sendError(400, err);

  const MistTiming& st = timing();
  char body[112];
  snprintf(body, sizeof(body),
           "\"start_delay_s\":%u,\"duration_s\":%u,\"cooldown_s\":%u,\"zones_needed\":%u",
           st.startDelayS, st.durationS, st.cooldownS, st.minZones);
  logEvent("settings", body);
  char detail[17];
  snprintf(detail, sizeof(detail), "Mist %us Rest %us", st.durationS, st.cooldownS);
  uiShowMessage("Cycle saved", detail);
  sendSettings();
}

// POST /api/settings/formula?fx=<formula>   (empty or "default" -> the proposal's formula)
static void handleFormula() {
  if (!server.hasArg("fx")) return sendError(400, "Missing fx");
  String fx = server.arg("fx");
  if (fx.length() == 0 || fx == "default") fx = THI_FORMULA_DEFAULT;
  const char* err = settingsSaveFormula(fx.c_str());
  if (err) return sendError(400, err);
  zonesRecomputeThi();  // every zone's THI and class follow the new formula right away

  String body = String("\"formula\":\"") + thiFormula() + "\"";
  logEvent("settings", body.c_str());
  uiShowMessage("THI formula", "saved");
  sendSettings();
}

// POST /api/settings/output?i=<n>&custom=<0|1>&zone=<0..4>&on=<THI>&off=<THI>
//   custom=0 -> this output uses the main setting; zone 0 = highest THI of all zones
static void handleOutputSettings() {
  if (!server.hasArg("i")) return sendError(400, "Missing i");
  int i = server.arg("i").toInt();
  if (i < 0 || i >= NUM_MIST_OUTPUTS) return sendError(400, "Unknown output");

  OutputSettings o = outputSettings(i);
  if (server.hasArg("custom")) o.custom = server.arg("custom") == "1";
  if (server.hasArg("zone")) {
    long z = server.arg("zone").toInt();
    o.zone = (z >= 0 && z <= NUM_ZONES) ? z : 255;  // 255 -> refused as "Unknown zone"
  }
  if (server.hasArg("on")) o.rule.onThi = server.arg("on").toFloat();
  if (server.hasArg("off")) o.rule.offThi = server.arg("off").toFloat();
  const char* err = settingsSaveOutput(i, o);
  if (err) return sendError(400, err);

  const OutputSettings& st = outputSettings(i);
  char body[160];
  snprintf(body, sizeof(body),
           "\"output\":\"%s\",\"custom\":%s,\"zone\":%u,\"on_thi\":%.1f,\"off_thi\":%.1f",
           MIST_OUTPUTS[i].name, b(st.custom), st.zone, st.rule.onThi, st.rule.offThi);
  logEvent("settings", body);
  char detail[17];
  if (!st.custom)
    snprintf(detail, sizeof(detail), "Main setting");
  else if (st.zone)
    snprintf(detail, sizeof(detail), "Z%u THI ON %.1f", st.zone, st.rule.onThi);
  else
    snprintf(detail, sizeof(detail), "THI ON %.1f", st.rule.onThi);
  uiShowMessage(MIST_OUTPUTS[i].name, detail);
  sendSettings();
}

static void handleSettingsReset() {
  settingsReset();
  zonesRecomputeThi();
  logEvent("settings", "\"action\":\"reset\"");
  uiShowMessage("Settings reset", "Factory values");
  sendSettings();
}

static void handleSettingsPage() {
  server.sendHeader("Cache-Control", "no-store");
  server.send_P(200, "text/html", SETTINGS_HTML);
}

static void handlePage() {
  server.sendHeader("Cache-Control", "no-store");
  server.send_P(200, "text/html", INDEX_HTML);
}

// Phones probe random addresses to detect a sign-in page; send them to the dashboard.
static void handleOther() {
  server.sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/");
  server.send(302, "text/plain", "");
}

void webBegin() {
  server.on("/", HTTP_GET, handlePage);
  server.on("/settings", HTTP_GET, handleSettingsPage);
  server.on("/api/state", HTTP_GET, sendState);
  server.on("/api/output", HTTP_POST, handleOutput);
  server.on("/api/alloff", HTTP_POST, handleAllOff);
  server.on("/api/settings", HTTP_GET, sendSettings);
  server.on("/api/settings", HTTP_POST, handleSettings);
  server.on("/api/settings/reset", HTTP_POST, handleSettingsReset);
  server.on("/api/settings/output", HTTP_POST, handleOutputSettings);
  server.on("/api/settings/formula", HTTP_POST, handleFormula);
  server.on("/api/settings/cycle", HTTP_POST, handleCycle);
  server.onNotFound(handleOther);
  server.begin();
  dns.start(53, "*", WiFi.softAPIP());
}

void webUpdate(TruckStatus status, uint8_t exceededMask, bool systemOn) {
  curStatus = status;
  curExceeded = exceededMask;
  curSystemOn = systemOn;
  dns.processNextRequest();
  server.handleClient();
}
