# ChixMist Firmware

There are two firmwares in one PlatformIO project:

| Env | Board | Job |
|---|---|---|
| `main` | ESP32 WROOM-32 / ESP32-S (on the Goouu expansion board) | Receives zone readings, computes THI, runs misting, LCD/status lights, SD logging |
| `node` | ESP32-C3 Super Mini + SHT30 | Reads temperature/humidity and broadcasts it over ESP-NOW every 5 s |

## Setup
1. Install VS Code and the **PlatformIO IDE** extension.
2. Open the `firmware/` folder in VS Code.
3. Unit tests (no hardware needed): `pio test -e native`

## Flashing the sensor nodes
Each node needs its own zone number. In `platformio.ini` under `[env:node]`, set `-DZONE_ID=1`, then flash:
```
pio run -e node -t upload
pio device monitor -e node
```
Repeat with `ZONE_ID=2` and `ZONE_ID=3` for the other nodes, and `4` once you get the 4th node.
If a C3 won't upload, hold **BOOT**, tap **RESET**, release BOOT, and try again.

## Flashing the main controller
```
pio run -e main -t upload
pio device monitor -e main
```
To test on the bench with lower thresholds (misting ON at THI 24 / OFF at THI 23), add `build_flags = -DDEBUG_THRESHOLDS` to `[env:main]`.

## Wiring

### Sensor node (ESP32-C3 Super Mini)
| SHT30 | C3 |
|---|---|
| VIN | 3V3 |
| GND | GND |
| SDA | GPIO 6 |
| SCL | GPIO 7 |

### Main controller (ESP32-S)
| Part | Pin(s) | Notes |
|---|---|---|
| Micro SD adapter | CS 5, SCK 18, MISO 19, MOSI 23, VCC 5V, GND | Card must be FAT32 |
| LCD I2C backpack | SDA 4, SCL 15, VCC 5V, GND | Address 0x27 (try 0x3F if blank) |
| MOSFET module 1 (pump 1) | SIG 25 | |
| MOSFET module 2 (pump 2) | SIG 26 | |
| Status lights (red / yellow / green) | Red 12, Yellow 14, Green 33, GND | Traffic-light module, or 3 LEDs with a 220 Ω resistor each. If the common pin goes to 3.3 V, set `LIGHTS_ACTIVE_LOW = true` |
| Toggle switch (optional) | GPIO 21 ↔ GND | Only used when `USE_SYSTEM_SWITCH = true` in `config.h`: closed = ON, open = standby. By default the system is always ON (fully automatic). |
| Air780E 4G module | ESP32 RX2 16 ← module TX, ESP32 TX2 17 → module RX, GND | Own 5 V 2 A+ supply (not the ESP32), LTE antenna fitted. Check UART level is 3.3 V. Test with `pio run -e gsmtest -t upload` |

The pumps run from **12 V** through the MOSFET modules, never from the ESP32. Connect the 12 V ground to the ESP32 ground. Fit a flyback diode (1N5822 or 1N4001) across each pump: the stripe goes to +12 V.

## How it behaves
- **THI** = T − (0.31 − 0.31·RH/100)·(T − 14.4). A zone counts as "hot" at THI ≥ 26.
- **Status lights:**
  - Green: 0–1 hot zones (current demo thresholds in `config.h`)
  - Yellow: 2 hot zones (proposal "orange" mapping in code)
  - Red: 3+ hot zones
  - Blinking red: misting
  - Off: system switch OFF
- **Misting (automatic, THI based, timed cycles):** the controller computes every zone's **THI** with the THI formula. When at least **Zones needed** zones (default in code; currently set for demo behavior — review if using zones 3–4 only) reach the **Mist ON THI** and stay there for the **Start delay**, pumps mist for the **Misting duration**, then rest for the **Cooldown**, repeating while hot. Hot ends when fewer than **Zones needed** zones are above the **Mist OFF THI**. Values are editable on the Settings page (saved in flash). **Note:** pump-to-zone mapping (`MIST_OUTPUTS` masks) may still be set to zones 1–2 until updated; verify before relying on misting when using zones 3–4.
- A node that sends nothing for 45 s shows **OFFLINE** and does not count as hot.
- **LCD:** shows zone THI/status info (up to `NUM_ZONES` configured zones). The second line shows the cycle: `MISTING 45s`, `COOLDOWN 240s`, `MIST IN 30s`. Every action pops up briefly.
- **SD card:**
  - `/logs/*.csv` holds readings every 15 s.
  - `/queue.jsonl` holds readings and events waiting for upload (phase 4).
  - If the card is pulled, the system keeps running and remounts it when it's reinserted.

## Cloud upload (4G)
The main controller sends `/queue.jsonl` to the web dashboard over the Air780E, in the background.
1. In the web dashboard, open **Settings → your truck → Device key**.
2. Paste the upload URL and key into `CLOUD_URL` and `CLOUD_DEVICE_KEY` in `config.h`, then flash `main`.
3. The serial summary shows `cloud=online` / `uploading` / `no SIM` / `bad device key` etc.

- It checks in every 15 s (`CLOUD_INTERVAL_MS`): uploads new records, sends the pump states (the dashboard shows **Online**), and picks up **remote commands** from the dashboard's *Pumps* panel. About 6 KB per check-in (~1 GB/month); raise the interval to use less data, but remote commands then take longer.
- Remote commands follow the same rules as the Wi-Fi page (manual OFF overrides automatic misting), and they're logged as `manual` events with `"trigger":"remote"`. Commands older than 2 min are never run.
- With no signal the records wait on the SD card and are sent when signal returns. **An SD card is required for uploads.**
- The server's reply sets the controller's clock, so CSV logs get real dates once online.

## Wi-Fi dashboard
The main controller creates its own Wi-Fi network (no internet or router needed):
- **Network:** `ChixMist`, **password:** `chixmist123` (change both in `config.h`)
- Most phones open the dashboard automatically. If yours doesn't, browse to **http://192.168.4.1**
- It shows truck status, the highest THI, and each zone's temperature, humidity and THI (tap "Show THI computation" for the worked formula), updated every second
- Pumps can be switched by hand. A manual ON has no timer: it stays on until switched off or until its THI falls to the Mist OFF THI. **Manual OFF works even while automatic misting runs**: the pump stays off until the THI falls to the Mist OFF THI, then automatic misting takes over again. **Turn everything off** switches every pump off the same way
- Every manual action is logged as a `manual` event

All tuning values (zone count, thresholds, timings, pins, which MOSFET drives what) are in `src/main/config.h`.
