// SD card wiring test for the main controller (ESP32 WROOM-32).
// Flash with: pio run -e sdtest -t upload   then   pio device monitor -e sdtest
// Re-flash "main" afterwards.

#include <Arduino.h>
#include <SD.h>
#include <SPI.h>

static const int PIN_CS = 5, PIN_SCK = 18, PIN_MISO = 19, PIN_MOSI = 23;
static const uint32_t SPEEDS_HZ[] = {400000, 1000000, 4000000};

// With pull-up then pull-down: a line that follows both is floating (nothing driving it).
static void checkMisoLine() {
  pinMode(PIN_CS, OUTPUT);
  digitalWrite(PIN_CS, HIGH);  // card deselected: its MISO should be high-Z or pulled up
  pinMode(PIN_MISO, INPUT_PULLUP);
  delay(5);
  int up = digitalRead(PIN_MISO);
  pinMode(PIN_MISO, INPUT_PULLDOWN);
  delay(5);
  int down = digitalRead(PIN_MISO);
  Serial.printf("MISO (GPIO19) with pull-up=%d, pull-down=%d -> %s\n", up, down,
                (up == 1 && down == 0) ? "floating (normal for many modules)"
                : (up == 1 && down == 1) ? "held HIGH by the module (module is powered)"
                                         : "held LOW (check MISO wire / short to GND)");
}

static const char* typeName(uint8_t t) {
  switch (t) {
    case CARD_MMC: return "MMC";
    case CARD_SD: return "SDSC";
    case CARD_SDHC: return "SDHC/SDXC";
    default: return "none";
  }
}

static bool tryMount(uint32_t hz) {
  SD.end();
  SPI.end();
  SPI.begin(PIN_SCK, PIN_MISO, PIN_MOSI, PIN_CS);
  Serial.printf("Trying %lu kHz... ", (unsigned long)(hz / 1000));
  if (!SD.begin(PIN_CS, SPI, hz)) {
    Serial.println("FAILED");
    return false;
  }
  Serial.printf("OK! type=%s size=%llu MB\n", typeName(SD.cardType()),
                SD.cardSize() / (1024ULL * 1024ULL));

  File f = SD.open("/sdtest.txt", FILE_WRITE);
  if (f) {
    f.println("ChixMist SD test OK");
    f.close();
    Serial.println("Write test: OK (/sdtest.txt)");
  } else {
    Serial.println("Write test: FAILED (card mounted but read-only or full?)");
  }
  return true;
}

void setup() {
  Serial.begin(115200);
  delay(500);
}

void loop() {
  Serial.println("\n=== ChixMist SD test ===");
  checkMisoLine();

  bool ok = false;
  for (uint32_t hz : SPEEDS_HZ) {
    if (tryMount(hz)) {
      ok = true;
      break;
    }
  }
  if (!ok) Serial.println("Card not responding at any speed -> power / wiring / card problem.");
  delay(5000);
}
