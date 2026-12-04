#include "storage.h"
#include <SD.h>
#include <SPI.h>
#include <time.h>
#include "config.h"
#include "timekeeping.h"

static const char* QUEUE_PATH = "/queue.jsonl";
static const char* CURSOR_PATH = "/queue.idx";
static const char* CSV_HEADER = "epoch,boot,uptime_s,zone,temp_c,humidity_pct,thi,class,online";
static const int PH_UTC_OFFSET_S = 8 * 3600;  // file names use Philippine local date

static bool sdOk = false;
static uint32_t lastMountTry = 0;

// Upload queue in RAM, used while the card is missing so readings still reach
// the website. Oldest lines are dropped when it's full (~10 min of readings).
static const size_t RAM_QUEUE_MAX = 24 * 1024;
static String ramQueue;
static uint32_t ramBase = 0;       // running byte count of everything removed from ramQueue
static bool lastReadRam = false;   // which queue the last storageQueueRead() used

static void ramQueuePush(const char* json) {
  ramQueue += json;
  ramQueue += '\n';
  while (ramQueue.length() > RAM_QUEUE_MAX) {
    int nl = ramQueue.indexOf('\n');
    size_t cut = nl < 0 ? ramQueue.length() : nl + 1;
    ramQueue.remove(0, cut);
    ramBase += cut;
  }
}

static bool mount() {
  SD.end();
  sdOk = SD.begin(PIN_SD_CS);
  if (sdOk && !SD.exists("/logs")) SD.mkdir("/logs");
  Serial.printf("[sd] %s\n", sdOk ? "mounted" : "not available");
  return sdOk;
}

bool storageBegin() { return mount(); }
bool storageOk() { return sdOk; }

void storageMaintain(uint32_t nowMs) {
  if (sdOk || nowMs - lastMountTry < 10000) return;
  lastMountTry = nowMs;
  mount();
}

// Opens a file for append, marking the card as failed if it can't.
static File openAppend(const char* path) {
  if (!sdOk) return File();
  File f = SD.open(path, FILE_APPEND);
  if (!f) {
    Serial.printf("[sd] cannot open %s, will remount\n", path);
    sdOk = false;
  }
  return f;
}

static void csvPath(char* out, size_t len) {
  if (timeValid()) {
    time_t local = timeNowEpoch() + PH_UTC_OFFSET_S;
    struct tm t;
    gmtime_r(&local, &t);
    strftime(out, len, "/logs/%Y%m%d.csv", &t);
  } else {
    snprintf(out, len, "/logs/boot%04lu.csv", (unsigned long)timeBootId());
  }
}

void storageLogCsv(const char* row) {
  char path[32];
  csvPath(path, sizeof(path));
  bool isNew = sdOk && !SD.exists(path);
  File f = openAppend(path);
  if (!f) return;
  if (isNew) f.println(CSV_HEADER);
  f.println(row);
  f.close();
}

void storageQueue(const char* json) {
  File f = openAppend(QUEUE_PATH);
  if (!f) {
    ramQueuePush(json);  // no card: keep it in RAM for the uploader
    return;
  }
  f.println(json);
  f.close();
}

static uint32_t readCursor() {
  File f = SD.open(CURSOR_PATH, FILE_READ);
  if (!f) return 0;
  uint32_t offset = f.readString().toInt();
  f.close();
  return offset;
}

bool storageQueueRead(String& lines, size_t maxBytes, uint32_t& nextOffset) {
  lines = "";
  // RAM queue first (filled while the card was missing), then the card.
  if (ramQueue.length()) {
    size_t used = 0;
    while (used < ramQueue.length() && used < maxBytes) {
      int nl = ramQueue.indexOf('\n', used);
      if (nl < 0) break;
      used = nl + 1;
    }
    if (used == 0) used = ramQueue.indexOf('\n') + 1;  // one line longer than maxBytes
    lines = ramQueue.substring(0, used);
    nextOffset = ramBase + used;
    lastReadRam = true;
    return lines.length() > 0;
  }
  lastReadRam = false;
  if (!sdOk) return false;
  File f = SD.open(QUEUE_PATH, FILE_READ);
  if (!f) return false;

  uint32_t offset = readCursor();
  f.seek(offset);
  while (f.available() && lines.length() < maxBytes) {
    String line = f.readStringUntil('\n');
    if (!f.available() && !line.endsWith("}")) break;  // partial last line, skip for now
    offset = f.position();
    if (line.length()) {
      lines += line;
      lines += '\n';
    }
  }
  f.close();
  nextOffset = offset;
  return lines.length() > 0;
}

void storageQueueCommit(uint32_t nextOffset) {
  if (lastReadRam) {
    // Lines dropped while the upload was in flight are already gone (ramBase moved).
    if (nextOffset > ramBase) {
      size_t n = nextOffset - ramBase;
      if (n > ramQueue.length()) n = ramQueue.length();
      ramQueue.remove(0, n);
      ramBase += n;
    }
    return;
  }
  if (!sdOk) return;
  File q = SD.open(QUEUE_PATH, FILE_READ);
  uint32_t size = q ? q.size() : 0;
  if (q) q.close();

  if (nextOffset >= size) {
    // Everything uploaded: start a fresh queue so the file doesn't grow forever.
    SD.remove(QUEUE_PATH);
    SD.remove(CURSOR_PATH);
    return;
  }
  File f = SD.open(CURSOR_PATH, FILE_WRITE);
  if (!f) return;
  f.print(nextOffset);
  f.close();
}

uint32_t storageQueuePendingBytes() {
  if (ramQueue.length()) return ramQueue.length();
  if (!sdOk) return 0;
  File q = SD.open(QUEUE_PATH, FILE_READ);
  if (!q) return 0;
  uint32_t size = q.size();
  q.close();
  uint32_t cursor = readCursor();
  return size > cursor ? size - cursor : 0;
}
