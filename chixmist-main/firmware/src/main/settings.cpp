#include "settings.h"
#include <Preferences.h>
#include <math.h>
#include <stdio.h>
#include <string.h>
#include "config.h"

static const MistSettings FACTORY = {DEFAULT_MIST_ON_THI, DEFAULT_MIST_OFF_THI};
static const OutputSettings FACTORY_OUT = {false, 0, FACTORY};
static const MistTiming FACTORY_TIMING = {DEFAULT_START_DELAY_S, DEFAULT_MIST_DURATION_S,
                                          DEFAULT_COOLDOWN_S, DEFAULT_MIN_ZONES};
static MistTiming tim = FACTORY_TIMING;
static MistSettings cur = FACTORY;
static OutputSettings outs[NUM_MIST_OUTPUTS];
static char formula[THI_FORMULA_MAX + 1] = THI_FORMULA_DEFAULT;
static Preferences prefs;

static const char* validate(const MistSettings& s) {
  if (isnan(s.onThi) || s.onThi < MIST_THI_MIN || s.onThi > MIST_THI_MAX) return "ON THI out of range";
  if (isnan(s.offThi) || s.offThi < MIST_THI_MIN || s.offThi > MIST_THI_MAX) return "OFF THI out of range";
  float gap = s.onThi - s.offThi;
  if (gap < MIST_GAP_MIN - 0.01f) return "OFF THI must be below the ON THI";
  if (gap > MIST_GAP_MAX + 0.01f) return "OFF THI is too far below the ON THI";
  return nullptr;
}

static const char* validateTiming(const MistTiming& t) {
  if (t.startDelayS < START_DELAY_MIN_S || t.startDelayS > START_DELAY_MAX_S) return "Start delay out of range";
  if (t.durationS < MIST_DURATION_MIN_S || t.durationS > MIST_DURATION_MAX_S) return "Misting duration out of range";
  if (t.cooldownS < COOLDOWN_MIN_S || t.cooldownS > COOLDOWN_MAX_S) return "Cooldown out of range";
  if (t.minZones < 1 || t.minZones > NUM_ZONES) return "Zones needed out of range";
  return nullptr;
}

static const char* validateOut(const OutputSettings& s) {
  if (s.zone > NUM_ZONES) return "Unknown zone";
  return validate(s.rule);
}

static MistSettings rounded(MistSettings s) {
  s.onThi = roundf(s.onThi * 10) / 10;
  s.offThi = roundf(s.offThi * 10) / 10;
  return s;
}

// NVS keys (THI based; the old temperature keys are ignored):
//   main: thiOn, thiOff, fx (formula)
//   cycle: tDel start delay, tDur duration, tCool cooldown, minZ zones needed (seconds / count)
//   per output: o<i>c custom, o<i>z zone, o<i>a ON THI, o<i>b OFF THI
static const char* key(uint8_t i, char field) {
  static char k[8];
  snprintf(k, sizeof(k), "o%u%c", i, field);
  return k;
}

void settingsBegin() {
  prefs.begin("chixmist", false);
  MistSettings s;
  s.onThi = prefs.getFloat("thiOn", FACTORY.onThi);
  s.offThi = prefs.getFloat("thiOff", FACTORY.offThi);
  cur = validate(s) ? FACTORY : s;  // anything odd in flash -> factory values

  MistTiming t;
  t.startDelayS = prefs.getUShort("tDel", FACTORY_TIMING.startDelayS);
  t.durationS = prefs.getUShort("tDur", FACTORY_TIMING.durationS);
  t.cooldownS = prefs.getUShort("tCool", FACTORY_TIMING.cooldownS);
  t.minZones = prefs.getUChar("minZ", FACTORY_TIMING.minZones);
  tim = validateTiming(t) ? FACTORY_TIMING : t;

  String f = prefs.getString("fx", THI_FORMULA_DEFAULT);
  if (!ThiFormulaEval::check(f.c_str())) snprintf(formula, sizeof(formula), "%s", f.c_str());

  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) {
    OutputSettings o;
    o.custom = prefs.getBool(key(i, 'c'), false);
    o.zone = prefs.getUChar(key(i, 'z'), 0);
    o.rule.onThi = prefs.getFloat(key(i, 'a'), cur.onThi);
    o.rule.offThi = prefs.getFloat(key(i, 'b'), cur.offThi);
    outs[i] = validateOut(o) ? FACTORY_OUT : o;
  }
}

const MistSettings& settings() { return cur; }
const OutputSettings& outputSettings(uint8_t i) { return outs[i]; }
const char* thiFormula() { return formula; }
const MistTiming& timing() { return tim; }

float settingsComputeThi(float tempC, float humidityPct) {
  return ThiFormulaEval::eval(formula, tempC, humidityPct);
}

const char* settingsSave(const MistSettings& in) {
  MistSettings s = rounded(in);
  const char* err = validate(s);
  if (err) return err;
  cur = s;
  prefs.putFloat("thiOn", s.onThi);
  prefs.putFloat("thiOff", s.offThi);
  return nullptr;
}

const char* settingsSaveOutput(uint8_t i, const OutputSettings& in) {
  if (i >= NUM_MIST_OUTPUTS) return "Unknown output";
  OutputSettings o = in;
  o.rule = rounded(o.rule);
  const char* err = validateOut(o);
  if (err) return err;
  outs[i] = o;
  prefs.putBool(key(i, 'c'), o.custom);
  prefs.putUChar(key(i, 'z'), o.zone);
  prefs.putFloat(key(i, 'a'), o.rule.onThi);
  prefs.putFloat(key(i, 'b'), o.rule.offThi);
  return nullptr;
}

const char* settingsSaveFormula(const char* f) {
  // Trim spaces at both ends
  while (*f == ' ') f++;
  if (strlen(f) > 2 * THI_FORMULA_MAX) return "Formula is too long";
  char buf[2 * THI_FORMULA_MAX + 1];
  snprintf(buf, sizeof(buf), "%s", f);
  size_t n = strlen(buf);
  while (n && buf[n - 1] == ' ') buf[--n] = '\0';

  const char* err = ThiFormulaEval::check(buf);
  if (err) return err;
  snprintf(formula, sizeof(formula), "%s", buf);
  prefs.putString("fx", formula);
  return nullptr;
}

const char* settingsSaveTiming(const MistTiming& t) {
  const char* err = validateTiming(t);
  if (err) return err;
  tim = t;
  prefs.putUShort("tDel", t.startDelayS);
  prefs.putUShort("tDur", t.durationS);
  prefs.putUShort("tCool", t.cooldownS);
  prefs.putUChar("minZ", t.minZones);
  return nullptr;
}

void settingsEffective(uint8_t i, MistSettings& rule, uint8_t& zoneMask) {
  const OutputSettings& o = outs[i];
  if (!o.custom) {
    rule = cur;
    zoneMask = MIST_OUTPUTS[i].zoneMask;
    return;
  }
  rule = o.rule;
  zoneMask = o.zone ? (1 << (o.zone - 1)) : MIST_OUTPUTS[i].zoneMask;
}

void settingsReset() {
  prefs.clear();
  cur = FACTORY;
  tim = FACTORY_TIMING;
  snprintf(formula, sizeof(formula), "%s", THI_FORMULA_DEFAULT);
  for (uint8_t i = 0; i < NUM_MIST_OUTPUTS; i++) outs[i] = FACTORY_OUT;
}
