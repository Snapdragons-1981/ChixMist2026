#pragma once
// Receives SensorPackets from the nodes over ESP-NOW, and brings up the
// dashboard Wi-Fi access point on the same channel.
// The radio callback only queues packets; they are handled in loop().

#include "../../include/protocol.h"

bool espnowBegin();
bool espnowPoll(SensorPacket& out);  // true if a packet was dequeued
