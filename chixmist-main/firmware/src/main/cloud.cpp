#include "cloud.h"
#include <atomic>
#include <time.h>
#include "mbedtls/ctr_drbg.h"
#include "mbedtls/entropy.h"
#include "mbedtls/error.h"
#include "mbedtls/net_sockets.h"
#include "mbedtls/ssl.h"
#include "mbedtls/x509_crt.h"
#include "tls_roots.h"
#include "config.h"
#include "events.h"
#include "misting.h"
#include "outputs.h"
#include "storage.h"
#include "timekeeping.h"
#include "ui.h"

static HardwareSerial& gsm = Serial2;

// Job hand-off between loop() and the modem task.
enum JobState { JOB_IDLE, JOB_PENDING, JOB_DONE };
static std::atomic<int> jobState{JOB_IDLE};
static String jobUrl, jobBody;  // written by loop() before PENDING, read by the task
static int jobCode = 0;         // written by the task before DONE
static uint32_t jobServerTime = 0;
static String jobCmds;          // "id:output:on;..." remote commands from the reply
static std::atomic<int> signalCsq{-1};

static std::atomic<bool> modemReady{false};
static std::atomic<const char*> statusText{"starting"};

static bool configured() {
  return CLOUD_ENABLED && strstr(CLOUD_URL, "YOUR-SITE") == nullptr &&
         strstr(CLOUD_DEVICE_KEY, "PASTE") == nullptr;
}

const char* cloudStatus() {
  if (!CLOUD_ENABLED) return "disabled";
  if (!configured() && modemReady) return "4G online, no URL/key set";
  return statusText.load();
}

// ---------- AT helpers (modem task only) ----------

static void drain() {
  while (gsm.available()) gsm.read();
}

// Collects modem output until `ok` (true) or `fail` / timeout (false).
static bool waitFor(String& resp, const char* ok, uint32_t timeoutMs, const char* fail = "ERROR") {
  uint32_t start = millis();
  while (millis() - start < timeoutMs) {
    while (gsm.available()) resp += (char)gsm.read();
    if (resp.indexOf(ok) >= 0) return true;
    if (fail && resp.indexOf(fail) >= 0) return false;
    vTaskDelay(pdMS_TO_TICKS(10));
  }
  return false;
}

static bool at(const String& cmd, uint32_t timeoutMs = 2000, String* out = nullptr,
               bool quiet = false) {
  drain();
  gsm.print(cmd);
  gsm.print("\r\n");
  String resp;
  bool ok = waitFor(resp, "OK\r\n", timeoutMs);
  if (out) *out = resp;
  if (!ok && !quiet) {
    resp.trim();
    Serial.printf("[cloud] %s -> %s\n", cmd.c_str(), resp.length() ? resp.c_str() : "(no reply)");
  }
  return ok;
}

// ---------- Raw TCP through the Air780E ----------
// The modem only carries bytes (SIM800-style CIP commands, one connection);
// TLS runs on the ESP32 so the handshake includes SNI. Incoming data arrives
// as "+IPD,<len>:<bytes>" mixed with the modem's text replies, so every read
// during a connection goes through pump(), which splits the two apart.

static bool tcpReady = false;     // CIP stack is up (set in modemInit)
static uint8_t rxBuf[8192];       // received TCP bytes not yet read by mbedTLS
static size_t rxRd = 0, rxWr = 0, rxCount = 0;
static String modemText;          // modem text outside +IPD frames
enum PumpState { P_TEXT, P_LEN, P_DATA };
static PumpState pState = P_TEXT;
static size_t pLeft = 0;          // bytes still due in the current +IPD frame
static bool peerClosed = false;

static void pumpReset() {
  rxRd = rxWr = rxCount = 0;
  modemText = "";
  pState = P_TEXT;
  pLeft = 0;
  peerClosed = false;
}

// Moves what the UART has into rxBuf (data) or modemText (everything else).
static void pump() {
  while (gsm.available()) {
    if (pState == P_DATA) {
      if (rxCount >= sizeof(rxBuf)) return;  // full: let mbedTLS catch up first
      rxBuf[rxWr] = (uint8_t)gsm.read();
      rxWr = (rxWr + 1) % sizeof(rxBuf);
      rxCount++;
      if (--pLeft == 0) pState = P_TEXT;
      continue;
    }
    char c = (char)gsm.read();
    if (pState == P_LEN) {
      if (c >= '0' && c <= '9') {
        pLeft = pLeft * 10 + (c - '0');
      } else {
        pState = (c == ':' && pLeft > 0) ? P_DATA : P_TEXT;
      }
      continue;
    }
    modemText += c;
    if (modemText.length() > 600) modemText.remove(0, 300);
    if (modemText.endsWith("+IPD,")) {
      modemText.remove(modemText.length() - 5);
      pState = P_LEN;
      pLeft = 0;
    } else if (modemText.endsWith("CLOSED\r\n")) {
      peerClosed = true;
    }
  }
}

// Waits for `ok` in the modem's text. false on a fail word or timeout.
static bool pumpWait(const char* ok, uint32_t ms, const char* fail1 = "ERROR",
                     const char* fail2 = nullptr) {
  uint32_t start = millis();
  while (millis() - start < ms) {
    pump();
    int i = modemText.indexOf(ok);
    if (i >= 0) {
      modemText.remove(0, i + strlen(ok));
      return true;
    }
    if ((fail1 && modemText.indexOf(fail1) >= 0) || (fail2 && modemText.indexOf(fail2) >= 0))
      return false;
    vTaskDelay(pdMS_TO_TICKS(5));
  }
  return false;
}

static String oneLine(String s) {
  s.replace("\r", "");
  s.replace("\n", " | ");
  s.trim();
  return s.length() ? s : String("(no reply)");
}

// Brings up the modem's TCP/IP stack. Logs each step on failure.
static bool tcpNetUp() {
  String r;
  at("AT+CIPSHUT", 10000, nullptr, true);  // "SHUT OK"
  at("AT+CIPMUX=0", 2000, nullptr, true);
  at("AT+CIPHEAD=1", 2000, nullptr, true);   // data as "+IPD,<len>:"
  at("AT+CIPQSEND=0", 2000, nullptr, true);  // "SEND OK" after each send
  if (strlen(CLOUD_APN)) at(String("AT+CSTT=\"") + CLOUD_APN + "\"", 2000, nullptr, true);
  at("AT+CIICR", 30000, nullptr, true);  // ERROR here is fine if it's already up
  drain();
  gsm.print("AT+CIFSR\r\n");  // replies with the bare IP address, no OK
  r = "";
  waitFor(r, "\r\n\r\n", 2000);  // collect whatever comes
  waitFor(r, "#", 300);
  int dots = 0;
  for (char c : r) dots += c == '.';
  bool ok = dots >= 3 && r.indexOf("ERROR") < 0;
  Serial.printf("[cloud] TCP/IP stack %s (AT+CIFSR -> %s)\n", ok ? "up" : "NOT up", oneLine(r).c_str());
  return ok;
}

static bool tcpOpen(const String& host, int port) {
  at("AT+CIPCLOSE=1", 3000, nullptr, true);  // leftover connection, if any
  drain();
  pumpReset();
  gsm.printf("AT+CIPSTART=\"TCP\",\"%s\",%d\r\n", host.c_str(), port);
  if (pumpWait("CONNECT OK", 40000, "CONNECT FAIL", "ERROR")) return true;
  if (modemText.indexOf("ALREADY CONNECT") >= 0) return true;
  Serial.printf("[cloud] TCP connect to %s:%d failed: %s\n", host.c_str(), port, oneLine(modemText).c_str());
  return false;
}

static int tcpSend(const uint8_t* buf, size_t len) {
  size_t sent = 0;
  while (sent < len) {
    size_t n = len - sent > 1024 ? 1024 : len - sent;
    modemText = "";
    gsm.printf("AT+CIPSEND=%u\r\n", (unsigned)n);
    if (!pumpWait(">", 5000)) {
      Serial.printf("[cloud] CIPSEND refused: %s\n", oneLine(modemText).c_str());
      return -1;
    }
    gsm.write(buf + sent, n);
    if (!pumpWait("SEND OK", 20000, "SEND FAIL", "ERROR")) {
      Serial.printf("[cloud] send failed: %s\n", oneLine(modemText).c_str());
      return -1;
    }
    sent += n;
  }
  return (int)len;
}

static void tcpClose() {
  modemText = "";
  gsm.print("AT+CIPCLOSE=1\r\n");
  pumpWait("CLOSE", 5000);
  drain();
}

// ---------- Modem bring-up ----------

static bool modemInit() {
  // The Air780E auto-detects baud, and TX/RX are easy to swap: try both wire
  // directions at the usual rates, configured baud first.
  static const uint32_t bauds[] = {GSM_BAUD, 115200, 38400, 9600, 57600, 19200, 230400, 460800};
  const int dirs[2][2] = {{PIN_GSM_RX, PIN_GSM_TX}, {PIN_GSM_TX, PIN_GSM_RX}};
  bool alive = false;
  for (int attempt = 0; attempt < 3 && !alive; attempt++) {
    for (auto& d : dirs) {
      for (uint32_t b : bauds) {
        gsm.end();
        gsm.setRxBufferSize(4096);  // TLS records arrive in bursts
        gsm.begin(b, SERIAL_8N1, d[0], d[1]);
        vTaskDelay(pdMS_TO_TICKS(50));
        if (at("AT", 300, nullptr, true) || at("AT", 300, nullptr, true)) {
          alive = true;
          Serial.printf("[cloud] Air780E found: RX %d / TX %d @ %lu%s\n", d[0], d[1],
                        (unsigned long)b, d[0] != PIN_GSM_RX ? "  (TX/RX wires swapped)" : "");
          break;
        }
      }
      if (alive) break;
    }
  }
  if (!alive) {
    statusText = "modem not answering";
    Serial.println("[cloud] Air780E not answering (power? TX/RX? baud?)");
    return false;
  }
  at("ATE0", 1000, nullptr, true);  // no echo: cleaner replies

  String r;
  if (!at("AT+CPIN?", 2000, &r) || r.indexOf("READY") < 0) {
    statusText = "no SIM";
    Serial.println("[cloud] SIM not ready");
    return false;
  }

  statusText = "waiting for network";
  bool attached = false;
  for (int i = 0; i < 30 && !attached; i++) {  // up to ~60 s after power-up
    attached = at("AT+CGATT?", 2000, &r, true) && r.indexOf("+CGATT: 1") >= 0;
    if (!attached) vTaskDelay(pdMS_TO_TICKS(2000));
  }
  if (!attached) {
    statusText = "no mobile data";
    Serial.println("[cloud] not attached to mobile data (signal? load/promo?)");
    return false;
  }

  // Data bearer for the HTTP stack
  at("AT+SAPBR=3,1,\"CONTYPE\",\"GPRS\"", 2000, nullptr, true);
  if (strlen(CLOUD_APN)) at(String("AT+SAPBR=3,1,\"APN\",\"") + CLOUD_APN + "\"", 2000);
  if (!(at("AT+SAPBR=2,1", 3000, &r, true) && r.indexOf("+SAPBR: 1,1") >= 0)) {
    at("AT+SAPBR=1,1", 60000);
    bool up = false;
    for (int i = 0; i < 15 && !up; i++) {  // may stay "connecting" for a while
      up = at("AT+SAPBR=2,1", 3000, &r, true) && r.indexOf("+SAPBR: 1,1") >= 0;
      if (!up) vTaskDelay(pdMS_TO_TICKS(2000));
    }
    if (!up) {
      statusText = "bearer failed";
      Serial.println("[cloud] data connection (SAPBR) did not open");
      return false;
    }
  }

  tcpReady = tcpNetUp();

  at("AT+CSQ", 1000, &r, true);
  int csq = r.indexOf("+CSQ: ") >= 0 ? r.substring(r.indexOf("+CSQ: ") + 6).toInt() : -1;
  Serial.printf("[cloud] 4G online, signal %d/31\n", csq);
  statusText = "online";
  return true;
}

// ---------- Server reply ----------

// Picks "time" and "cmds" out of the JSON reply; logs the body on errors.
static void parseReply(int code, String r, uint32_t& serverTime, String& cmds) {
  int t = r.indexOf("\"time\":");
  if (code == 200 && t >= 0) serverTime = r.substring(t + 7).toInt();
  int c = r.indexOf("\"cmds\":\"");
  if (code == 200 && c >= 0) {
    c += 8;
    int end = r.indexOf('"', c);
    if (end > c) cmds = r.substring(c, end);
  }
  if (code != 200) {
    r.trim();
    if (r.length() > 300) r = r.substring(0, 300);
    Serial.printf("[cloud] server said: %s\n", r.c_str());
  }
}

// ---------- HTTP POST (modem's own HTTP stack) ----------
// Only used for plain http:// URLs: this modem's HTTPS can't send SNI, and
// Vercel answers "421 Misdirected Request" without it. HTTPS goes through
// httpsPost() below instead.

// Returns the HTTP status (0 = no answer, 6xx = modem network error).
static int httpPost(const String& url, const String& body, uint32_t& serverTime, String& cmds) {
  serverTime = 0;
  cmds = "";
  at("AT+HTTPTERM", 1000, nullptr, true);  // clear a session left over from a failure
  if (!at("AT+HTTPINIT", 3000)) return 0;

  int code = 0;
  String r;
  do {
    if (!at("AT+HTTPPARA=\"CID\",1")) break;
    if (!at("AT+HTTPPARA=\"URL\",\"" + url + "\"")) break;
    if (!at("AT+HTTPPARA=\"CONTENT\",\"text/plain\"")) break;
    if (!at(String("AT+HTTPPARA=\"USER_DEFINED\",\"Authorization: Bearer ") + CLOUD_DEVICE_KEY + "\""))
      break;
    if (url.startsWith("https")) at("AT+HTTPSSL=1", 2000, nullptr, true);  // some firmware: automatic

    drain();
    gsm.printf("AT+HTTPDATA=%u,20000\r\n", body.length());
    r = "";
    if (!waitFor(r, "DOWNLOAD", 5000)) {
      Serial.println("[cloud] HTTPDATA refused");
      break;
    }
    gsm.print(body);
    r = "";
    if (!waitFor(r, "OK", 20000)) break;

    drain();
    gsm.print("AT+HTTPACTION=1\r\n");
    r = "";
    if (!waitFor(r, "+HTTPACTION:", 90000)) {
      Serial.println("[cloud] no HTTP answer (timeout)");
      break;
    }
    waitFor(r, "\r\n", 500, nullptr);  // rest of the line
    int method = 0, len = 0;
    sscanf(r.c_str() + r.indexOf("+HTTPACTION:"), "+HTTPACTION: %d,%d,%d", &method, &code, &len);

    if (len > 0 && at("AT+HTTPREAD", 5000, &r)) parseReply(code, r, serverTime, cmds);
  } while (false);

  at("AT+HTTPTERM", 2000, nullptr, true);
  return code;
}

// ---------- HTTPS POST (TLS on the ESP32 over raw TCP) ----------

static mbedtls_entropy_context tlsEntropy;
static mbedtls_ctr_drbg_context tlsDrbg;
static mbedtls_x509_crt tlsRoots;
static mbedtls_ssl_session tlsSession;  // reused to skip the full handshake next time
static bool tlsHaveSession = false;

static bool tlsInit() {
  static int state = 0;  // 0 = not tried, 1 = ok, -1 = failed
  if (state) return state > 0;
  mbedtls_entropy_init(&tlsEntropy);
  mbedtls_ctr_drbg_init(&tlsDrbg);
  mbedtls_x509_crt_init(&tlsRoots);
  mbedtls_ssl_session_init(&tlsSession);
  const char* pers = "chixmist";
  int ret = mbedtls_ctr_drbg_seed(&tlsDrbg, mbedtls_entropy_func, &tlsEntropy,
                                  (const unsigned char*)pers, strlen(pers));
  if (ret == 0)
    ret = mbedtls_x509_crt_parse(&tlsRoots, (const unsigned char*)TLS_ROOTS_PEM, sizeof(TLS_ROOTS_PEM));
  if (ret != 0) Serial.printf("[cloud] TLS setup failed: -0x%04x\n", -ret);
  state = ret == 0 ? 1 : -1;
  return state > 0;
}

// Until the clock is set (the server sends the time), skip the certificate
// date check; the chain and the host name are still verified.
static int tlsVerify(void*, mbedtls_x509_crt*, int, uint32_t* flags) {
  if (time(nullptr) < 1704067200)  // before 2024: clock not set yet
    *flags &= ~(MBEDTLS_X509_BADCERT_EXPIRED | MBEDTLS_X509_BADCERT_FUTURE);
  return 0;
}

static int bioSend(void*, const unsigned char* buf, size_t len) {
  int n = tcpSend(buf, len);
  return n < 0 ? MBEDTLS_ERR_NET_SEND_FAILED : n;
}

static int bioRecv(void*, unsigned char* buf, size_t len, uint32_t timeoutMs) {
  uint32_t start = millis();
  if (!timeoutMs) timeoutMs = 30000;
  while (rxCount == 0) {
    pump();
    if (rxCount) break;
    if (peerClosed) return 0;  // end of stream
    if (millis() - start > timeoutMs) return MBEDTLS_ERR_SSL_TIMEOUT;
    vTaskDelay(pdMS_TO_TICKS(5));
  }
  size_t n = 0;
  while (n < len && rxCount) {
    buf[n++] = rxBuf[rxRd];
    rxRd = (rxRd + 1) % sizeof(rxBuf);
    rxCount--;
  }
  return (int)n;
}

// True once the whole HTTP response is in `resp`.
static bool responseComplete(const String& resp) {
  int hdrEnd = resp.indexOf("\r\n\r\n");
  if (hdrEnd < 0) return false;
  String head = resp.substring(0, hdrEnd);
  head.toLowerCase();
  int cl = head.indexOf("content-length:");
  if (cl >= 0) return (int)resp.length() - (hdrEnd + 4) >= head.substring(cl + 15).toInt();
  if (head.indexOf("chunked") >= 0) return resp.endsWith("0\r\n\r\n");
  return false;  // read until the server closes
}

// Returns the HTTP status (0 = no answer, 6xx = network/TLS error).
static int httpsPost(const String& url, const String& body, uint32_t& serverTime, String& cmds) {
  serverTime = 0;
  cmds = "";
  if (!tlsInit()) return 0;
  int hs = url.indexOf("://") + 3;
  int pe = url.indexOf('/', hs);
  String host = url.substring(hs, pe < 0 ? url.length() : pe);
  String path = pe < 0 ? String("/") : url.substring(pe);
  if (!tcpOpen(host, 443)) return 601;

  mbedtls_ssl_context ssl;
  mbedtls_ssl_config conf;
  mbedtls_ssl_init(&ssl);
  mbedtls_ssl_config_init(&conf);
  int code = 0, ret = 0;
  char err[100];
  String resp;
  do {
    if ((ret = mbedtls_ssl_config_defaults(&conf, MBEDTLS_SSL_IS_CLIENT, MBEDTLS_SSL_TRANSPORT_STREAM,
                                           MBEDTLS_SSL_PRESET_DEFAULT)) != 0)
      break;
    mbedtls_ssl_conf_authmode(&conf, MBEDTLS_SSL_VERIFY_REQUIRED);
    mbedtls_ssl_conf_ca_chain(&conf, &tlsRoots, nullptr);
    mbedtls_ssl_conf_verify(&conf, tlsVerify, nullptr);
    mbedtls_ssl_conf_rng(&conf, mbedtls_ctr_drbg_random, &tlsDrbg);
    mbedtls_ssl_conf_read_timeout(&conf, 30000);
    if ((ret = mbedtls_ssl_setup(&ssl, &conf)) != 0) break;
    if ((ret = mbedtls_ssl_set_hostname(&ssl, host.c_str())) != 0) break;  // SNI + name check
    mbedtls_ssl_set_bio(&ssl, nullptr, bioSend, nullptr, bioRecv);
    if (tlsHaveSession) mbedtls_ssl_set_session(&ssl, &tlsSession);

    uint32_t t0 = millis();
    while ((ret = mbedtls_ssl_handshake(&ssl)) != 0) {
      if (ret == MBEDTLS_ERR_SSL_WANT_READ || ret == MBEDTLS_ERR_SSL_WANT_WRITE) continue;
      mbedtls_strerror(ret, err, sizeof(err));
      Serial.printf("[cloud] TLS handshake failed: -0x%04x %s\n", -ret, err);
      uint32_t flags = mbedtls_ssl_get_verify_result(&ssl);
      if (flags && flags != (uint32_t)-1) {
        char vb[200];
        mbedtls_x509_crt_verify_info(vb, sizeof(vb), "", flags);
        Serial.printf("[cloud] certificate problem: %s\n", vb);
      }
      tlsHaveSession = false;  // a stale session can cause this; start fresh next time
      code = 602;
      break;
    }
    if (ret != 0) break;
    static int okLogs = 0;
    if (okLogs < 3) {
      okLogs++;
      Serial.printf("[cloud] TLS connected (%s) in %lu ms\n", mbedtls_ssl_get_ciphersuite(&ssl),
                    (unsigned long)(millis() - t0));
    }
    mbedtls_ssl_session_free(&tlsSession);
    mbedtls_ssl_session_init(&tlsSession);
    tlsHaveSession = mbedtls_ssl_get_session(&ssl, &tlsSession) == 0;

    String req = "POST " + path + " HTTP/1.1\r\nHost: " + host +
                 "\r\nAuthorization: Bearer " + CLOUD_DEVICE_KEY +
                 "\r\nContent-Type: text/plain\r\nContent-Length: " + String(body.length()) +
                 "\r\nUser-Agent: ChixMist/1\r\nConnection: close\r\n\r\n" + body;
    const unsigned char* p = (const unsigned char*)req.c_str();
    size_t left = req.length();
    while (left) {
      ret = mbedtls_ssl_write(&ssl, p, left);
      if (ret > 0) {
        p += ret;
        left -= ret;
      } else if (ret != MBEDTLS_ERR_SSL_WANT_READ && ret != MBEDTLS_ERR_SSL_WANT_WRITE) {
        break;
      }
    }
    if (left) {
      code = 603;
      break;
    }

    unsigned char buf[512];
    uint32_t start = millis();
    while (resp.length() < 4096 && millis() - start < 30000) {
      ret = mbedtls_ssl_read(&ssl, buf, sizeof(buf));
      if (ret > 0) {
        resp.concat((const char*)buf, ret);
        if (responseComplete(resp)) break;
      } else if (ret != MBEDTLS_ERR_SSL_WANT_READ && ret != MBEDTLS_ERR_SSL_WANT_WRITE) {
        break;  // closed, close_notify or timeout
      }
    }
  } while (false);

  if (ret != 0 && code == 0 && resp.length() == 0) {
    mbedtls_strerror(ret, err, sizeof(err));
    Serial.printf("[cloud] TLS error: -0x%04x %s\n", -ret, err);
    code = 602;
  }
  mbedtls_ssl_free(&ssl);
  mbedtls_ssl_config_free(&conf);
  tcpClose();

  if (resp.startsWith("HTTP/1.")) {
    code = resp.substring(9, 12).toInt();
    int b = resp.indexOf("\r\n\r\n");
    parseReply(code, b >= 0 ? resp.substring(b + 4) : resp, serverTime, cmds);
  } else if (resp.length() && code == 0) {
    code = 604;  // answer that isn't HTTP
  }
  return code;
}

static void modemTask(void*) {
  vTaskDelay(pdMS_TO_TICKS(8000));  // let the Air780E boot
  int failures = 0;
  for (;;) {
    if (!modemReady) {
      modemReady = modemInit();
      if (!modemReady) {
        vTaskDelay(pdMS_TO_TICKS(20000));
        continue;
      }
    }
    if (jobState == JOB_PENDING) {
      statusText = "uploading";
      String r;
      if (at("AT+CSQ", 1000, &r, true) && r.indexOf("+CSQ: ") >= 0)
        signalCsq = r.substring(r.indexOf("+CSQ: ") + 6).toInt();
      // The request goes out with the signal measured above, so add it to the URL here.
      String url = jobUrl + "&csq=" + (int)signalCsq;
      uint32_t t = 0;
      String cmds;
      // HTTPS: TLS on the ESP32 (sends SNI). The modem's own HTTPS can't, see httpPost().
      int code = url.startsWith("https") && tcpReady ? httpsPost(url, jobBody, t, cmds)
                                                     : httpPost(url, jobBody, t, cmds);
      jobCode = code;
      jobServerTime = t;
      jobCmds = cmds;
      if (code == 200) {
        failures = 0;
        statusText = "online";
      } else {
        statusText = code == 401 ? "bad device key" : "upload failed";
        Serial.printf("[cloud] upload failed, HTTP %d\n", code);
        // Network-type failures: re-check the modem after a few in a row
        if ((code == 0 || code >= 600) && ++failures >= 3) {
          failures = 0;
          modemReady = false;
        }
      }
      jobState = JOB_DONE;
    }
    vTaskDelay(pdMS_TO_TICKS(100));
  }
}

// ---------- loop() side ----------

void cloudBegin() {
  if (!CLOUD_ENABLED) return;
  if (!configured())
    Serial.println("[cloud] 4G will connect, but uploads wait for CLOUD_URL + CLOUD_DEVICE_KEY in config.h");
  // TLS handshakes (certificate checks) need a much bigger stack than AT commands.
  xTaskCreatePinnedToCore(modemTask, "cloud", 16384, nullptr, 1, nullptr, 0);
}

// ---------- Remote commands (run on loop(), where the outputs live) ----------

static String ackList, nakList;          // results waiting to be reported
static String sentAck, sentNak;          // results riding on the request in flight
static uint32_t recentIds[8];            // already carried out (a lost reply makes the server resend)
static uint8_t recentPos = 0;

static bool seenBefore(uint32_t id) {
  for (uint32_t r : recentIds)
    if (r == id) return true;
  recentIds[recentPos++ % 8] = id;
  return false;
}

static void addResult(String& list, const String& item) {
  if (list.length() > 200) return;  // never let the URL grow without bound
  if (list.length()) list += ',';
  list += item;
}

// One command: "id:output:on", output -1 = all outputs. Returns true if it was carried out.
static bool runCommand(const String& cmd) {
  int a = cmd.indexOf(':'), b = cmd.indexOf(':', a + 1);
  if (a < 0 || b < 0) return false;
  uint32_t id = cmd.substring(0, a).toInt();
  int output = cmd.substring(a + 1, b).toInt();
  bool on = cmd.substring(b + 1).toInt() == 1;
  if (!id) return false;

  if (seenBefore(id)) {
    addResult(ackList, String(id));
    return false;
  }

  if (output < 0) {
    outputsAllManualOff();
    logEvent("manual", "\"output\":\"all\",\"action\":\"off\",\"trigger\":\"remote\"");
    uiShowMessage("All outputs OFF", "Remote (4G)");
    addResult(ackList, String(id));
    Serial.printf("[cloud] remote command %lu: all OFF\n", (unsigned long)id);
    return true;
  }

  const char* err = output < NUM_MIST_OUTPUTS ? outputsSetManual(output, on) : "Unknown output";
  if (err) {
    // Reason codes understood by the server (see NAK_REASON in /api/ingest)
    addResult(nakList, String(id) + ":2");
    Serial.printf("[cloud] remote command %lu refused: %s\n", (unsigned long)id, err);
    return false;
  }
  char body[96];
  snprintf(body, sizeof(body), "\"output\":\"%s\",\"action\":\"%s\",\"trigger\":\"remote\"",
           MIST_OUTPUTS[output].name, on ? "on" : "off");
  logEvent("manual", body);
  char title[17];
  snprintf(title, sizeof(title), "%s %s", MIST_OUTPUTS[output].name, on ? "ON" : "OFF");
  uiShowMessage(title, "Remote (4G)");
  addResult(ackList, String(id));
  Serial.printf("[cloud] remote command %lu: %s %s\n", (unsigned long)id, MIST_OUTPUTS[output].name,
                on ? "ON" : "OFF");
  return true;
}

static uint8_t outputMask(bool (*test)(uint8_t)) {
  uint8_t m = 0;
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++)
    if (test(i)) m |= 1 << i;
  return m;
}

void cloudUpdate(uint32_t nowMs) {
  if (!configured()) return;
  static uint32_t nextOffset = 0;
  static bool hasQueue = false;
  static uint32_t nextTry = 0;

  if (jobState == JOB_DONE) {
    if (jobCode == 200) {
      if (hasQueue) storageQueueCommit(nextOffset);
      if (jobServerTime > 1700000000UL) timeSetEpoch(jobServerTime);
      sentAck = sentNak = "";

      bool ranAny = false;
      int start = 0;
      while (start < (int)jobCmds.length()) {
        int end = jobCmds.indexOf(';', start);
        if (end < 0) end = jobCmds.length();
        runCommand(jobCmds.substring(start, end));
        ranAny = true;
        start = end + 1;
      }
      // Report results right away so the dashboard updates fast; otherwise
      // keep sending a backlog quickly, else wait for the normal check-in.
      uint32_t pending = storageQueuePendingBytes();
      nextTry = nowMs + (ranAny || pending ? 1500 : CLOUD_INTERVAL_MS);
      if (hasQueue) Serial.printf("[cloud] uploaded, %lu bytes still queued\n", (unsigned long)pending);
    } else {
      // Not delivered: report these results again on the next try
      if (sentAck.length()) addResult(ackList, sentAck);
      if (sentNak.length()) addResult(nakList, sentNak);
      sentAck = sentNak = "";
      nextTry = nowMs + CLOUD_RETRY_MS;
    }
    jobBody = "";
    jobCmds = "";
    jobState = JOB_IDLE;
  }

  if (jobState != JOB_IDLE || !modemReady || (int32_t)(nowMs - nextTry) < 0) return;

  // Check in every time, even with nothing queued: it keeps the dashboard
  // "Online", sends the pump states and picks up remote commands.
  String lines;
  hasQueue = storageQueueRead(lines, CLOUD_MAX_BATCH, nextOffset);
  String url = String(CLOUD_URL) + "?boot=" + timeBootId() + "&up=" + (millis() / 1000);
  url += "&out=" + String(outputMask(outputIsOn));
  url += "&man=" + String(outputMask(outputIsManual));
  url += String("&sys=") + (uiSystemOn() ? "1" : "0");
  url += String("&mist=") + (mistingState() == MIST_ACTIVE ? "1" : "0");
  sentAck = ackList;
  sentNak = nakList;
  ackList = nakList = "";
  if (sentAck.length()) url += "&ack=" + sentAck;
  if (sentNak.length()) url += "&nak=" + sentNak;

  jobUrl = url;
  jobBody = hasQueue ? lines : String("\n");
  jobState = JOB_PENDING;
}
