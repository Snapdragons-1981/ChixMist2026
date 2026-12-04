// Status light test for the main controller (ESP32 WROOM-32).
// Cycles red -> yellow -> green, one second each, until you type a key:
//   r / y / g = toggle red / yellow / green,  b = blink red (misting),
//   a = all on,  0 = all off,  c = back to cycling.
// Flash with: pio run -e lighttest -t upload   then   pio device monitor -e lighttest
// Re-flash "main" afterwards.

#include <Arduino.h>

// Same as PIN_LIGHT_* in src/main/config.h (expansion board labels P12 / P14 / P33)
static const int PIN_RED = 12, PIN_YELLOW = 14, PIN_GREEN = 33;
static const bool ACTIVE_LOW = false;  // match LIGHTS_ACTIVE_LOW in config.h

enum Mode { CYCLE, MANUAL, BLINK };
static Mode mode = CYCLE;
static bool red, yellow, green;

static void apply() {
  digitalWrite(PIN_RED, red != ACTIVE_LOW);
  digitalWrite(PIN_YELLOW, yellow != ACTIVE_LOW);
  digitalWrite(PIN_GREEN, green != ACTIVE_LOW);
}

static void set(bool r, bool y, bool g) {
  red = r;
  yellow = y;
  green = g;
  apply();
}

static void report() {
  Serial.printf("Red (P12): %s   Yellow (P14): %s   Green (P33): %s\n", red ? "ON " : "off",
                yellow ? "ON " : "off", green ? "ON " : "off");
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RED, OUTPUT);
  pinMode(PIN_YELLOW, OUTPUT);
  pinMode(PIN_GREEN, OUTPUT);
  set(false, false, false);
  delay(500);
  Serial.println("\n=== ChixMist status light test ===");
  Serial.println("Cycling red -> yellow -> green. Keys: r/y/g toggle, b blink red, a all on, 0 all off, c cycle.");
}

void loop() {
  if (Serial.available()) {
    char c = tolower(Serial.read());
    if (c == 'c') {
      mode = CYCLE;
      Serial.println("Cycling...");
    } else if (strchr("rygab0", c)) {
      mode = c == 'b' ? BLINK : MANUAL;
      if (c == 'r') set(!red, yellow, green);
      if (c == 'y') set(red, !yellow, green);
      if (c == 'g') set(red, yellow, !green);
      if (c == 'a') set(true, true, true);
      if (c == '0') set(false, false, false);
      if (c == 'b') Serial.println("Blinking red (what misting looks like)");
      else report();
    }
  }

  static uint32_t lastStep = 0;
  static uint8_t step = 0;
  if (mode == CYCLE && millis() - lastStep >= 1000) {
    lastStep = millis();
    set(step == 0, step == 1, step == 2);
    report();
    step = (step + 1) % 3;
  } else if (mode == BLINK) {
    bool on = (millis() / 500) % 2;
    if (on != red) set(on, false, false);
  }
}
