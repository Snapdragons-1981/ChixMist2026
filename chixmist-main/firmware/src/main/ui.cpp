#include "ui.h"
#include <Arduino.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <math.h>
#include "config.h"
#include "misting.h"
#include "outputs.h"
#include "zones.h"

static LiquidCrystal_I2C lcd(LCD_ADDR, LCD_COLS, LCD_ROWS);

static void setLights(bool red, bool yellow, bool green) {
  digitalWrite(PIN_LIGHT_RED, red != LIGHTS_ACTIVE_LOW);
  digitalWrite(PIN_LIGHT_YELLOW, yellow != LIGHTS_ACTIVE_LOW);
  digitalWrite(PIN_LIGHT_GREEN, green != LIGHTS_ACTIVE_LOW);
}

// Writes a full LCD row, padded with spaces so old text never lingers.
// Skips the write when the row already shows that text (less I2C traffic, no flicker).
static char shown[LCD_ROWS][LCD_COLS + 1];

static void printRow(uint8_t row, const char* text) {
  char buf[LCD_COLS + 1];
  snprintf(buf, sizeof(buf), "%-*s", LCD_COLS, text);
  if (strcmp(buf, shown[row]) == 0) return;
  strcpy(shown[row], buf);
  lcd.setCursor(0, row);
  lcd.print(buf);
}

// Start-up screen "Please fill the water tank" stays up for LCD_FILL_TANK_MS.
static uint32_t bootMs = 0;
static bool fillTankShowing(uint32_t nowMs) { return nowMs - bootMs < LCD_FILL_TANK_MS; }

// Action messages wait in a small queue; each one shows for LCD_MESSAGE_MS.
struct LcdMessage {
  char line1[LCD_COLS + 1];
  char line2[LCD_COLS + 1];
};
static const uint8_t MSG_QUEUE_LEN = 6;
static LcdMessage msgQueue[MSG_QUEUE_LEN];
static uint8_t msgHead = 0, msgCount = 0;
static bool msgShowing = false;
static uint32_t msgSinceMs = 0;

void uiShowMessage(const char* line1, const char* line2) {
  if (fillTankShowing(millis())) return;  // nothing interrupts the fill-tank screen
  if (msgCount == MSG_QUEUE_LEN) {  // full: drop the oldest
    msgHead = (msgHead + 1) % MSG_QUEUE_LEN;
    msgCount--;
  }
  LcdMessage& m = msgQueue[(msgHead + msgCount) % MSG_QUEUE_LEN];
  snprintf(m.line1, sizeof(m.line1), "%s", line1);
  snprintf(m.line2, sizeof(m.line2), "%s", line2);
  msgCount++;
}

void uiBegin() {
  if (USE_SYSTEM_SWITCH) pinMode(PIN_TOGGLE, INPUT_PULLUP);

  pinMode(PIN_LIGHT_RED, OUTPUT);
  pinMode(PIN_LIGHT_YELLOW, OUTPUT);
  pinMode(PIN_LIGHT_GREEN, OUTPUT);
  setLights(false, false, true);  // green standby while starting up

  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  lcd.init();
  lcd.backlight();
  bootMs = millis();
  printRow(0, "Please fill the");
  printRow(1, "water tank");
}

bool uiSystemOn() { return !USE_SYSTEM_SWITCH || digitalRead(PIN_TOGGLE) == LOW; }

static bool anyOutputOn() {
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++)
    if (outputIsOn(i)) return true;
  return false;
}

// Main screen, from the highest THI of the online zones:
//   "THI 27.9 CAUTION"
//   "MISTING 45s" / "COOLDOWN 240s" / "MIST IN 30s" / "MISTING STANDBY"
// Lights follow the same THI range (Table 3):
//   < 26 Optimal = green, 26-29 Caution = orange (yellow light), > 29 Extreme = red.
void uiUpdate(bool systemOn, uint32_t nowMs) {
  float thi = zonesMaxThi(0xFF);
  bool haveThi = !isnan(thi);
  ThiClass cls = haveThi ? classifyTHI(thi, THI_LIMIT, THI_EXTREME_ABOVE) : THI_OPTIMAL;

  // 0 = green (standby: no sensor data yet), 1 = green, 2 = yellow (caution), 3 = red
  uint8_t light = !haveThi ? 0 : cls == THI_EXTREME ? 3 : cls == THI_CAUTION ? 2 : 1;
  setLights(light == 3, light == 2, light == 0 || light == 1);
  static uint8_t lastLight = 0xFF;
  if (light != lastLight) {
    lastLight = light;
    static const char* names[] = {"GREEN (standby, no data)", "GREEN", "YELLOW", "RED"};
    Serial.printf("[light] %s  (highest THI %.1f, pins R%d Y%d G%d)\n", names[light], thi,
                  PIN_LIGHT_RED, PIN_LIGHT_YELLOW, PIN_LIGHT_GREEN);
  }

  if (fillTankShowing(nowMs)) {
    printRow(0, "Please fill the");
    printRow(1, "water tank");
    return;
  }

  // Queued action messages (pump switched, settings saved...) pop up first
  if (msgShowing && nowMs - msgSinceMs < LCD_MESSAGE_MS) return;
  msgShowing = false;
  if (msgCount) {
    const LcdMessage& m = msgQueue[msgHead];
    printRow(0, m.line1);
    printRow(1, m.line2);
    msgHead = (msgHead + 1) % MSG_QUEUE_LEN;
    msgCount--;
    msgShowing = true;
    msgSinceMs = nowMs;
    return;
  }

  static uint32_t lastDraw = 0;
  if (nowMs - lastDraw < 500) return;
  lastDraw = nowMs;

  char line[LCD_COLS + 8];
  if (haveThi) {
    const char* name = cls == THI_EXTREME ? "EXTREME" : cls == THI_CAUTION ? "CAUTION" : "OPTIMAL";
    snprintf(line, sizeof(line), "THI %.1f %s", thi, name);
  } else {
    snprintf(line, sizeof(line), "THI --.- NO DATA");
  }
  printRow(0, line);
  // Second row: what the misting cycle is doing, with its countdown
  unsigned long left = mistingSecondsLeft();
  MistState ms = systemOn ? mistingState() : MIST_IDLE;
  if (anyOutputOn() && ms != MIST_ACTIVE) snprintf(line, sizeof(line), "MISTING (MANUAL)");
  else if (ms == MIST_ACTIVE) snprintf(line, sizeof(line), "MISTING %lus", left);
  else if (ms == MIST_COOLDOWN) snprintf(line, sizeof(line), "COOLDOWN %lus", left);
  else if (ms == MIST_STARTING) snprintf(line, sizeof(line), "MIST IN %lus", left);
  else snprintf(line, sizeof(line), "MISTING STANDBY");
  printRow(1, line);
}
