// Air780E 4G module test for the main controller (ESP32 WROOM-32).
// Runs a checklist (module alive, SIM, signal, network, data), then becomes a
// passthrough so you can type AT commands yourself in the serial monitor.
// Flash with: pio run -e gsmtest -t upload   then   pio device monitor -e gsmtest
// Type "check" + Enter to run the checklist again. Re-flash "main" afterwards.

#include <Arduino.h>

static const int PIN_GSM_RX = 16;  // ESP32 RX2 <- Air780E TX
static const int PIN_GSM_TX = 17;  // ESP32 TX2 -> Air780E RX
static const uint32_t BAUDS[] = {115200, 9600, 57600, 38400, 19200, 230400, 460800, 921600};

static HardwareSerial& gsm = Serial2;
static int rxPin = PIN_GSM_RX, txPin = PIN_GSM_TX;
static uint32_t baud = 115200;

// A UART TX line idles HIGH. With a pull-down, a pin that still reads HIGH is
// being driven by the module's TX at a 3.3 V level.
static void checkLines() {
  gsm.end();
  Serial.println("Line check (module TX idles HIGH when powered):");
  for (int pin : {PIN_GSM_RX, PIN_GSM_TX}) {
    pinMode(pin, INPUT_PULLDOWN);
    delay(5);
    int high = 0;
    for (int i = 0; i < 200; i++) {
      high += digitalRead(pin);
      delayMicroseconds(500);
    }
    Serial.printf("  GPIO %d: %s\n", pin,
                  high > 190  ? "HIGH -> a powered TX is connected here"
                  : high > 10 ? "toggling -> data or noise on this line"
                              : "LOW -> nothing driving it (no TX here, module off, or 1.8 V logic)");
  }
}

// Tries both wire directions at each baud rate until the module answers AT.
static bool findModule() {
  const int dirs[2][2] = {{PIN_GSM_RX, PIN_GSM_TX}, {PIN_GSM_TX, PIN_GSM_RX}};
  for (auto& d : dirs) {
    for (uint32_t b : BAUDS) {
      gsm.end();
      gsm.begin(b, SERIAL_8N1, d[0], d[1]);
      delay(50);
      for (int i = 0; i < 2; i++) {
        while (gsm.available()) gsm.read();
        gsm.print("AT\r\n");
        uint32_t start = millis();
        String resp;
        while (millis() - start < 300) {
          while (gsm.available()) resp += (char)gsm.read();
          if (resp.indexOf("OK") >= 0) {
            rxPin = d[0];
            txPin = d[1];
            baud = b;
            return true;
          }
        }
      }
      Serial.printf("  no answer: RX %d / TX %d @ %lu\n", d[0], d[1], (unsigned long)b);
    }
  }
  return false;
}

// Sends a command and returns everything the module answers until OK/ERROR or timeout.
static String sendAT(const char* cmd, uint32_t timeoutMs = 2000) {
  while (gsm.available()) gsm.read();
  gsm.print(cmd);
  gsm.print("\r\n");

  String resp;
  uint32_t start = millis();
  while (millis() - start < timeoutMs) {
    while (gsm.available()) resp += (char)gsm.read();
    if (resp.indexOf("\r\nOK\r\n") >= 0 || resp.indexOf("ERROR") >= 0) break;
  }
  resp.trim();
  Serial.printf("> %s\n%s\n", cmd, resp.length() ? resp.c_str() : "(no reply)");
  return resp;
}

// Returns the integer right after "<tag>" in resp, or -1.
static int numberAfter(const String& resp, const char* tag) {
  int at = resp.indexOf(tag);
  if (at < 0) return -1;
  return resp.substring(at + strlen(tag)).toInt();
}

static void result(const char* step, bool ok, const String& detail) {
  Serial.printf("    [%s] %s %s\n\n", ok ? " OK " : "FAIL", step, detail.c_str());
}

// Waits for `tag` in the module output (for URCs that arrive after OK).
static bool waitTag(String& resp, const char* tag, uint32_t timeoutMs) {
  uint32_t start = millis();
  while (millis() - start < timeoutMs) {
    while (gsm.available()) resp += (char)gsm.read();
    int at = resp.indexOf(tag);
    if (at >= 0 && resp.indexOf("\r\n", at) >= 0) return true;
  }
  return false;
}

// Opens the data bearer (needed by the HTTP commands).
// SAPBR status: 0 connecting, 1 connected, 2 closing, 3 closed.
static const char* APN = "internet.globe.com.ph";  // Globe (seen in AT+CGDCONT?)

static bool openBearer() {
  sendAT("AT+CGPADDR=1");  // IP the network gave the SIM (diagnostic)
  sendAT("AT+SAPBR=3,1,\"CONTYPE\",\"GPRS\"");
  sendAT((String("AT+SAPBR=3,1,\"APN\",\"") + APN + "\"").c_str());
  if (sendAT("AT+SAPBR=2,1").indexOf("+SAPBR: 1,1") >= 0) return true;

  sendAT("AT+SAPBR=1,1", 60000);
  for (int i = 0; i < 15; i++) {  // it can stay "connecting" for a while
    String r = sendAT("AT+SAPBR=2,1");
    if (r.indexOf("+SAPBR: 1,1") >= 0) return true;
    if (r.indexOf("+SAPBR: 1,3") >= 0 && i > 2) break;  // closed again: gave up
    delay(2000);
  }
  return false;
}

// Downloads a page; returns the HTTP status (0 = no answer, 6xx = modem error).
// ssl: -1 = don't send AT+HTTPSSL, 0/1 = send AT+HTTPSSL=<ssl>.
static int httpGet(const char* url, int ssl = -1) {
  sendAT("AT+HTTPTERM", 1000);  // "ERROR" here is normal (no session open)
  sendAT("AT+HTTPINIT");
  sendAT("AT+HTTPPARA=\"CID\",1");
  sendAT((String("AT+HTTPPARA=\"URL\",\"") + url + "\"").c_str());
  if (ssl >= 0) sendAT((String("AT+HTTPSSL=") + ssl).c_str());

  while (gsm.available()) gsm.read();
  gsm.print("AT+HTTPACTION=0\r\n");
  Serial.printf("> AT+HTTPACTION=0   (GET %s, up to 60 s...)\n", url);
  uint32_t start = millis();
  String resp;
  int code = 0, len = 0, method = 0;
  if (waitTag(resp, "+HTTPACTION:", 60000)) {
    sscanf(resp.c_str() + resp.indexOf("+HTTPACTION:"), "+HTTPACTION: %d,%d,%d", &method, &code, &len);
    Serial.printf("  status %d, %d bytes, %lu ms\n", code, len, (unsigned long)(millis() - start));
    if (len > 0) sendAT("AT+HTTPREAD", 5000);  // shows the page / where a redirect points
  } else {
    resp.trim();
    Serial.printf("  no answer after 60 s %s\n", resp.c_str());
  }
  sendAT("AT+HTTPTERM", 1000);
  return code;
}

static bool okCode(int c) { return c >= 200 && c < 400; }

static void runInternetTest() {
  Serial.println("\n=== Internet test ===\n");
  bool bearer = openBearer();
  result("Data connection (IP address)", bearer, bearer ? "" : "-> SIM load/data promo? try setting the APN");
  if (!bearer) return;

  int http = httpGet("http://example.com/");
  result("HTTP  download", okCode(http), "(status " + String(http) + ")");

  // HTTPS: try a few ways, the Air780E firmwares differ
  struct { const char* url; int ssl; const char* label; } tries[] = {
      {"https://example.com/", -1, "HTTPS, auto (no HTTPSSL)"},
      {"https://example.com/", 1, "HTTPS, HTTPSSL=1"},
      {"https://www.google.com/generate_204", -1, "HTTPS google, auto"},
      {"https://www.google.com/generate_204", 1, "HTTPS google, HTTPSSL=1"},
      {"https://vercel.com/", -1, "HTTPS vercel, auto"},
      {"https://vercel.com/", 1, "HTTPS vercel, HTTPSSL=1"},
  };
  bool anyHttps = false;
  for (auto& t : tries) {
    int c = httpGet(t.url, t.ssl);
    result(t.label, okCode(c), "(status " + String(c) + ")");
    anyHttps |= okCode(c);
  }

  Serial.println(okCode(http) && anyHttps ? "=== INTERNET OK (send me which HTTPS lines are OK) ==="
                                          : "=== HTTPS NOT working yet: send me this whole output ===");
  Serial.println("Type \"net\" to run the internet test again, \"check\" for the full checklist.\n");
}

static void runChecklist() {
  Serial.println("\n=== ChixMist Air780E check ===\n");

  checkLines();
  Serial.println("Searching for the module (both wire directions, common baud rates)...");
  bool alive = findModule();
  if (alive) {
    String how = "RX " + String(rxPin) + " / TX " + String(txPin) + " @ " + String(baud);
    if (rxPin != PIN_GSM_RX) how += "  ** TX/RX wires are swapped: swap them at the module **";
    if (baud != 115200) how += "  (main firmware will need this baud)";
    Serial.println();
    result("Module answers", true, how);
  } else {
    Serial.println();
    result("Module answers", false,
           "-> module powered ON (PWRKEY / LED)? common GND? right UART pins (MAIN, not DBG)?");
    return;
  }

  sendAT("ATE1");  // echo on, so typed commands show up in the passthrough
  sendAT("ATI");

  String sim = sendAT("AT+CPIN?");
  bool simOk = sim.indexOf("READY") >= 0;
  result("SIM card", simOk, simOk ? "" : "-> SIM inserted the right way? SIM PIN disabled?");

  int csq = numberAfter(sendAT("AT+CSQ"), "+CSQ: ");
  bool sigOk = csq > 0 && csq != 99;
  String sigText = sigOk ? String(csq) + "/31 (" +
                               (csq >= 20 ? "excellent" : csq >= 15 ? "good" : csq >= 10 ? "ok" : "weak") +
                               ")"
                         : "none -> antenna connected? LTE coverage here?";
  result("Signal", sigOk, sigText);

  // +CEREG: <n>,<stat>   stat 1 = home, 5 = roaming
  String reg = sendAT("AT+CEREG?");
  int comma = reg.indexOf(',');
  int stat = comma >= 0 ? reg.substring(comma + 1).toInt() : -1;
  bool regOk = stat == 1 || stat == 5;
  result("Registered on 4G", regOk,
         regOk ? "" : "(stat " + String(stat) + ") -> wait 30-60 s after power-up and run check again");

  sendAT("AT+COPS?");

  bool attached = sendAT("AT+CGATT?").indexOf("+CGATT: 1") >= 0;
  result("Mobile data attached", attached, attached ? "" : "-> SIM has load/data promo?");

  sendAT("AT+CGDCONT?");
  sendAT("AT+CCLK?");  // network time, used later to timestamp records

  if (simOk && sigOk && regOk && attached) {
    runInternetTest();
  } else {
    Serial.println("=== Not ready yet: fix the FAIL lines above ===");
  }
  Serial.println("Type AT commands below, \"check\" to run this again, or \"net\" for the internet test.\n");
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\nWaiting 8 s for the Air780E to boot...");
  delay(8000);
  runChecklist();
}

void loop() {
  static String typed;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r' || c == '\n') {
      if (typed.equalsIgnoreCase("check")) {
        runChecklist();
      } else if (typed.equalsIgnoreCase("net")) {
        runInternetTest();
      } else if (typed.length()) {
        gsm.print(typed);
        gsm.print("\r\n");
      }
      typed = "";
    } else {
      typed += c;
    }
  }
  while (gsm.available()) Serial.write(gsm.read());
}
