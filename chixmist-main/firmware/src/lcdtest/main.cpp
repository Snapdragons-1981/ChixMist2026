// I2C LCD test for the main controller (ESP32 WROOM-32).
// Finds the LCD by itself: tries the likely SDA/SCL pin pairs (both ways round)
// and addresses 0x27 / 0x3F, prints in the serial monitor where it was found,
// then writes text on the LCD using those pins.
// Flash with: pio run -e lcdtest -t upload   then   pio device monitor -e lcdtest
// Re-flash "main" afterwards (PIN_I2C_SDA / PIN_I2C_SCL / LCD_ADDR in
// src/main/config.h must match what this test found).

#include <Arduino.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// Pins the LCD may be wired to: 4/15 (free pair), 21/22 (ESP32 default), 32/33.
static const int CANDIDATES[] = {4, 15, 21, 22, 32, 33};
static const uint8_t ADDRS[] = {0x27, 0x3F};

static int foundSda = -1, foundScl = -1;
static uint8_t foundAddr = 0;
static LiquidCrystal_I2C* lcd = nullptr;

static bool probe(int sda, int scl, uint8_t addr) {
  Wire.end();
  Wire.begin(sda, scl, 100000);
  Wire.beginTransmission(addr);
  return Wire.endTransmission() == 0;
}

static bool findLcd() {
  Serial.println("Searching for the LCD on GPIO 4, 15, 21, 22, 32, 33...");
  for (int sda : CANDIDATES) {
    for (int scl : CANDIDATES) {
      if (sda == scl) continue;
      for (uint8_t addr : ADDRS) {
        if (probe(sda, scl, addr)) {
          foundSda = sda;
          foundScl = scl;
          foundAddr = addr;
          return true;
        }
      }
    }
  }
  return false;
}

void setup() {
  Serial.begin(115200);
  delay(500);
}

void loop() {
  Serial.println("\n=== ChixMist LCD test (auto pin search) ===");

  // Search until found; afterwards just check it is still answering.
  if (foundSda < 0 || !probe(foundSda, foundScl, foundAddr)) {
    foundSda = -1;
    if (!findLcd()) {
      Serial.println("  LCD NOT found -> check VCC (5V) and GND, and that SDA/SCL go to two of:");
      Serial.println("  GPIO 4, 15, 21, 22, 32, 33");
      delay(3000);
      return;
    }
    Serial.printf("  FOUND: SDA = GPIO %d, SCL = GPIO %d, address 0x%02X\n", foundSda, foundScl, foundAddr);
    Serial.println("  Tell Claude these pins so src/main/config.h can be updated.");
    delete lcd;
    lcd = new LiquidCrystal_I2C(foundAddr, 16, 2);
  } else {
    Serial.printf("  LCD still OK: SDA = GPIO %d, SCL = GPIO %d, address 0x%02X\n", foundSda, foundScl, foundAddr);
  }

  lcd->init();  // re-init each pass in case the LCD was replugged
  lcd->backlight();
  lcd->setCursor(0, 0);
  lcd->printf("SDA%-2d SCL%-2d 0x%02X", foundSda, foundScl, foundAddr);
  lcd->setCursor(0, 1);
  lcd->printf("LCD OK  %5lus", (unsigned long)(millis() / 1000));
  delay(3000);
}
