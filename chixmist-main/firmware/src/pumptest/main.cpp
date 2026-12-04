// Pump MOSFET wiring test for the main controller (ESP32 WROOM-32).
// Type in the serial monitor: 1/2 = toggle pump 1/2, 0 = all off,
// a = full run (both pumps run 10 s, then stop).
// Each pump switches itself off after 10 s so it never runs dry for long.
// Flash with: pio run -e pumptest -t upload   then   pio device monitor -e pumptest
// Re-flash "main" afterwards.

#include <Arduino.h>

// Same as MIST_OUTPUTS in src/main/config.h: pump 1, pump 2
static const int PUMP_PINS[] = {25, 26};
static const char* NAMES[] = {"Pump 1", "Pump 2"};
static const uint8_t NUM_PUMPS = sizeof(PUMP_PINS) / sizeof(PUMP_PINS[0]);
static const uint32_t AUTO_OFF_MS = 10000;

static uint32_t onSinceMs[NUM_PUMPS];
static bool pumpOn[NUM_PUMPS];

static void setPump(uint8_t i, bool on) {
  pumpOn[i] = on;
  onSinceMs[i] = millis();
  digitalWrite(PUMP_PINS[i], on ? HIGH : LOW);
  Serial.printf("%s (GPIO %d): %s\n", NAMES[i], PUMP_PINS[i], on ? "ON" : "OFF");
}

void setup() {
  Serial.begin(115200);
  for (uint8_t i = 0; i < NUM_PUMPS; i++) {
    pinMode(PUMP_PINS[i], OUTPUT);
    digitalWrite(PUMP_PINS[i], LOW);
  }
  delay(500);
  Serial.println("\n=== ChixMist pump test ===");
  Serial.println("Type 1/2 = pump 1/2, a = full run, 0 = all off (auto-off 10 s).");
}

void loop() {
  if (Serial.available()) {
    char c = Serial.read();
    if (c == '0') {
      for (uint8_t i = 0; i < NUM_PUMPS; i++) setPump(i, false);
    } else if (c == 'a' || c == 'A') {
      Serial.println("--- full run: both pumps, 10 s ---");
      for (uint8_t i = 0; i < NUM_PUMPS; i++) setPump(i, true);
      delay(AUTO_OFF_MS);
      for (uint8_t i = 0; i < NUM_PUMPS; i++) setPump(i, false);
      Serial.println("--- full run done ---");
    } else if (c >= '1' && c < '1' + NUM_PUMPS) {
      uint8_t i = c - '1';
      setPump(i, !pumpOn[i]);
    }
  }

  for (uint8_t i = 0; i < NUM_PUMPS; i++) {
    if (pumpOn[i] && millis() - onSinceMs[i] >= AUTO_OFF_MS) {
      Serial.print("(auto-off) ");
      setPump(i, false);
    }
  }
}
