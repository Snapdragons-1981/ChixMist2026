#pragma once
// Queues an event record ({"type":..., time fields, body}) for upload and prints it.
// body is the inner JSON fields without braces, e.g. "\"zone\":1".

void logEvent(const char* type, const char* body);
