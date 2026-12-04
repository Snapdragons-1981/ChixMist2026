#pragma once
// ChixMist main controller configuration. Most field tuning happens here.

#include <stdint.h>

// ---------- Zones ----------
constexpr uint8_t NUM_ZONES = 4;                 // 4-zone capacity (currently using node IDs 3–4; zones 1–2 may be offline/unreported)
constexpr uint32_t NODE_TIMEOUT_MS = 45000;      // no packet for this long -> OFFLINE

// ---------- THI thresholds (Table 3 / section 3.3.1) ----------
// Build with -DDEBUG_THRESHOLDS to trigger misting on the bench with a warm hand.
#ifdef DEBUG_THRESHOLDS
constexpr float THI_LIMIT = 22.0f;
constexpr float THI_EXTREME_ABOVE = 24.0f;
#else
constexpr float THI_LIMIT = 26.0f;               // zone counts as "exceeded" at >= this
constexpr float THI_EXTREME_ABOVE = 29.0f;       // zone class Extreme above this
#endif
// Truck LED status from the number of exceeded zones (4-zone capacity).
constexpr uint8_t ORANGE_AT_ZONES = 1;
constexpr uint8_t RED_AT_ZONES = 2;

// ---------- Timing ----------
constexpr uint32_t RECORD_INTERVAL_MS = 15000;          // log readings every 15 s

// ---------- Automatic misting (THI based, timed cycles) ----------
// The controller computes each zone's THI (Temperature-Humidity Index) with the THI
// formula (editable on the Settings page), then:
//   1. at least "zones needed" zones have THI >= Mist ON THI   -> trigger
//   2. the trigger holds for the START DELAY  -> pumps mist for the MISTING DURATION
//   3. pumps rest for the COOLDOWN (even if the THI is still extreme)
//   4. still hot? -> mist again. Hot ends when fewer than "zones needed" zones are
//      above the Mist OFF THI.
// Offline zones and sensor errors are not counted.
// These are factory values; change them from the Settings page (saved in flash).
#ifdef DEBUG_THRESHOLDS  // bench test: a warm hand on the sensor is enough
constexpr float DEFAULT_MIST_ON_THI = 24.0f;
constexpr float DEFAULT_MIST_OFF_THI = 23.0f;
#else
constexpr float DEFAULT_MIST_ON_THI = 26.0f;   // Table 3: Caution starts at 26 (misting trigger range)
constexpr float DEFAULT_MIST_OFF_THI = 25.0f;
#endif
// Allowed ranges on the Settings page (wide, so other THI formulas/scales still fit)
constexpr float MIST_THI_MIN = 0.0f, MIST_THI_MAX = 120.0f;
constexpr float MIST_GAP_MIN = 0.2f, MIST_GAP_MAX = 20.0f;  // ON - OFF

// Misting cycle. Factory values, and the ranges allowed on the Settings page.
constexpr uint16_t DEFAULT_START_DELAY_S = 60;    // trigger must hold at least 1 min
constexpr uint16_t DEFAULT_MIST_DURATION_S = 60;  // how long one misting runs
constexpr uint16_t DEFAULT_COOLDOWN_S = 300;      // rest between two mistings
constexpr uint8_t DEFAULT_MIN_ZONES = 2;          // Zones 3–4: mist when both zones are hot
constexpr uint16_t START_DELAY_MIN_S = 0, START_DELAY_MAX_S = 1800;
constexpr uint16_t MIST_DURATION_MIN_S = 5, MIST_DURATION_MAX_S = 3600;
constexpr uint16_t COOLDOWN_MIN_S = 0, COOLDOWN_MAX_S = 7200;

// ---------- Mist outputs (pump MOSFET modules) ----------
// zoneMask bit 0 = zone 1, bit 1 = zone 2, ...  (which zones the pump follows)
// Pumps follow zones 3–4 (bits 2 and 3 => 0x0C). Both must be hot to trigger (DEFAULT_MIN_ZONES=2).
struct MistOutput {
  uint8_t pin;
  uint8_t zoneMask;
  const char* name;
};
constexpr MistOutput MIST_OUTPUTS[] = {
    {25, 0x0C, "Pump 1"},
    {26, 0x0C, "Pump 2"},
};
constexpr uint8_t NUM_MIST_OUTPUTS = sizeof(MIST_OUTPUTS) / sizeof(MIST_OUTPUTS[0]);

// ---------- Manual control (web dashboard / remote) ----------
// Manual ON: no time limit, stays on until switched off, or until the THI of the
//   zone(s) it follows comes down to its Mist OFF THI (then it hands back to auto).
// Manual OFF: turns the pump off even while automatic misting runs. Automatic misting
//   takes it back once the hot spell is over (THI down to the Mist OFF THI).

// ---------- Wi-Fi dashboard ----------
// The main controller is its own access point; open http://192.168.4.1 once connected.
constexpr const char* AP_SSID = "ChixMist";
constexpr const char* AP_PASSWORD = "chixmist123";  // at least 8 characters

// ---------- Pins (ESP32-S / WROOM-32) ----------
constexpr int PIN_SD_CS = 5;     // SPI: SCK 18, MISO 19, MOSI 23
constexpr int PIN_I2C_SDA = 4;   // LCD (found by the lcdtest pin search)
constexpr int PIN_I2C_SCL = 15;
// Status lights: red / yellow / green (traffic-light module or 3 LEDs with 220 ohm resistors)
constexpr int PIN_LIGHT_RED = 12;     // GPIO 12 is a boot pin: must not be pulled HIGH at power-up
constexpr int PIN_LIGHT_YELLOW = 14;
constexpr int PIN_LIGHT_GREEN = 33;
constexpr bool LIGHTS_ACTIVE_LOW = false;  // true if the lights' common pin goes to 3.3V
// System ON/OFF. false = fully automatic: the system is always ON at power-up, no switch
// needed. true = use a toggle switch on PIN_TOGGLE (switch to GND = ON, open = standby).
constexpr bool USE_SYSTEM_SWITCH = false;
constexpr int PIN_TOGGLE = 21;  // GPIO 4 is now the LCD's SDA
// Air780E 4G module on UART2 (cloud upload): ESP32 RX2 16 <- module TX, ESP32 TX2 17 -> module RX
constexpr int PIN_GSM_RX = 16;
constexpr int PIN_GSM_TX = 17;

// ---------- Cloud upload (Air780E 4G -> web dashboard /api/ingest) ----------
// Get both values from the web dashboard: Settings -> your truck -> Device key.
constexpr bool CLOUD_ENABLED = true;
constexpr const char* CLOUD_URL = "https://chixmist.vercel.app/api/ingest";
// Device key lives in secrets.h (git-ignored) so it never gets pushed to GitHub.
#if __has_include("secrets.h")
#include "secrets.h"
#else
constexpr const char* CLOUD_DEVICE_KEY = "PASTE-DEVICE-KEY-HERE";
#endif
constexpr const char* CLOUD_APN = "internet.globe.com.ph";  // Globe SIM. Smart: "internet", "" = automatic
constexpr uint32_t GSM_BAUD = 115200;          // what gsmtest reported
constexpr uint32_t CLOUD_INTERVAL_MS = 15000;  // check in every 15 s: upload + live state + remote commands (~1 GB/month)
constexpr uint32_t CLOUD_RETRY_MS = 30000;     // wait after a failed upload
constexpr size_t CLOUD_MAX_BATCH = 4096;       // bytes of queue per upload

// ---------- LCD ----------
constexpr uint8_t LCD_ADDR = 0x27;  // confirmed by I2C scan (some backpacks use 0x3F)
constexpr uint8_t LCD_COLS = 16;
constexpr uint8_t LCD_ROWS = 2;
constexpr uint32_t LCD_MESSAGE_MS = 3000;  // how long each action message stays up
constexpr uint32_t LCD_FILL_TANK_MS = 4000;   // "Please fill the water tank" screen at power-up
