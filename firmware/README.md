# ChixMist ESP32 Firmware

Reads up to 8 SHT30/SHT31 temperature-humidity sensors through a TCA9548A
I2C multiplexer and writes readings to Firestore `sensor_readings`. The web
dashboard and the mobile app read that collection in real time.

Full walkthrough: [`../docs/CHIXMIST_IOT_CONNECTION_GUIDE_v1.0.txt`](../docs/CHIXMIST_IOT_CONNECTION_GUIDE_v1.0.txt).

## Hardware

- ESP32 DevKit (or ESP32-S3 / C3)
- TCA9548A 8-channel I2C multiplexer (address `0x70`)
- 1–8 SHT30 / SHT31 sensor breakouts (address `0x44`, some `0x45`)

## Wiring

```
ESP32 3V3  -> TCA9548A VIN
ESP32 GND  -> TCA9548A GND
ESP32 21   -> TCA9548A SDA
ESP32 22   -> TCA9548A SCL

TCA9548A ch0..ch7 -> one SHT30/SHT31 each (VCC, GND, SDA, SCL)
```

## Arduino setup

1. Add the ESP32 board URL in Arduino IDE preferences and install
   "esp32 by Espressif Systems".
2. Install libraries: **Adafruit TCA9548A**, **Adafruit SHT31 Library**,
   **ArduinoJson v6**.
3. Copy `secrets.example.h` to `secrets.h` and fill in WiFi, Firebase API key,
   and `TRUCK_ID`.
4. Open `chixmist_esp32.ino`, select your board/port, upload.
5. Serial Monitor at `115200` baud.

## Expected output

```
[S0] zone 1 ch 0 = 27.40 C, 64.20 % RH, THI 28.80
[FIRE] commit HTTP 200
```

## Configuration

- `READ_INTERVAL_MS` — how often readings are sent (default 15000 ms).
- `SENSORS[]` — one row per physical sensor: `{ channel, address, zone }`.
- Sensor document ids are derived as `<TRUCK_ID>-S<zone>`.

## Firebase requirements

- **Anonymous** sign-in must be enabled in Firebase Authentication.
- `firestore.rules` must allow authenticated users to create `sensor_readings`.
- The device's `TRUCK_ID` must match a document in `trucks/{id}` that the
  dashboard monitors or that the driver is assigned to.

## Security

- `secrets.h` is gitignored. Never commit WiFi credentials.
- The Firebase web API key is a public client key; protection comes from
  `firestore.rules` (and optionally App Check). Restrict the key in Google
  Cloud Console to the intended APIs/platforms.
- `secureClient.setInsecure()` is for development only. Use a CA bundle in
  production.
