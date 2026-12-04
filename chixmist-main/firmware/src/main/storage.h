#pragma once
// Micro SD storage.
//   /logs/*.csv   human-readable reading logs (open in Excel)
//   /queue.jsonl  every reading/event as one JSON line, waiting for upload
//   /queue.idx    byte offset of the first line not yet uploaded
// If the card is missing or fails, the system keeps running and retries mounting.

#include <Arduino.h>

bool storageBegin();
bool storageOk();
void storageMaintain(uint32_t nowMs);  // remounts the card if it was reinserted

// One CSV row per zone reading (header added automatically)
void storageLogCsv(const char* row);
// One JSON object (no trailing newline) for the upload queue
void storageQueue(const char* json);

// For the cloud uploader (phase 4): read complete lines starting at the
// upload cursor, then commit the new cursor after a successful upload.
bool storageQueueRead(String& lines, size_t maxBytes, uint32_t& nextOffset);
void storageQueueCommit(uint32_t nextOffset);
uint32_t storageQueuePendingBytes();
