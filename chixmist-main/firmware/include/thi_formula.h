#pragma once
// Editable THI formula (Settings page). Plain C++, no Arduino, so it is unit-tested on a PC.
//
// The formula is a normal math expression using:
//   T  or Tdb   dry-bulb temperature in °C
//   RH          relative humidity as a fraction (0..1)   <- as in the proposal
//   H           relative humidity in percent (0..100)
//   numbers, + - * / ^, ( ) and [ ]
// Multiplication can be written without "*", like on paper: 0.31RH, (a)(b), 2T.
//
// Default (proposal 3.2.3): THI = Tdb - [(0.31 - 0.31RH)(Tdb - 14.4)]

#include <ctype.h>
#include <math.h>
#include <stddef.h>
#include <string.h>

constexpr size_t THI_FORMULA_MAX = 80;  // characters
#define THI_FORMULA_DEFAULT "T - (0.31 - 0.31*RH) * (T - 14.4)"

class ThiFormulaEval {
 public:
  // Evaluates `f`. Returns NAN if the formula is not valid.
  static float eval(const char* f, float tempC, float humidityPct) {
    ThiFormulaEval e(f, tempC, humidityPct);
    float v = e.expr();
    e.skip();
    if (!e.ok || *e.p) return NAN;
    return v;
  }

  // nullptr if `f` is usable, otherwise a short reason for the Settings page.
  static const char* check(const char* f) {
    if (!f || !*f) return "Formula is empty";
    if (strlen(f) > THI_FORMULA_MAX) return "Formula is too long";
    for (const char* c = f; *c; c++)
      if (!isalnum((unsigned char)*c) && !strchr(" .+-*/^()[]", *c)) return "Formula has a character it can't use";
    ThiFormulaEval e(f, 30.0f, 70.0f);
    float v = e.expr();
    e.skip();
    if (!e.ok || *e.p) return e.err ? e.err : "Formula can't be read";
    if (!e.usedT) return "Formula must use T (temperature)";
    if (!e.usedRh) return "Formula must use RH or H (humidity)";
    if (!isfinite(v)) return "Formula gives no number (divide by zero?)";
    return nullptr;
  }

 private:
  const char* p;
  float t, rh;
  bool ok = true, usedT = false, usedRh = false;
  const char* err = nullptr;
  int depth = 0;

  ThiFormulaEval(const char* f, float tempC, float humidityPct)
      : p(f), t(tempC), rh(humidityPct / 100.0f) {}

  float fail(const char* why) {
    if (ok) err = why;
    ok = false;
    return NAN;
  }
  void skip() {
    while (*p == ' ') p++;
  }
  bool startsFactor() {
    skip();
    return isdigit((unsigned char)*p) || *p == '.' || isalpha((unsigned char)*p) || *p == '(' || *p == '[';
  }

  float expr() {
    float v = term();
    for (;;) {
      skip();
      if (*p == '+') { p++; v += term(); }
      else if (*p == '-') { p++; v -= term(); }
      else return v;
    }
  }
  float term() {
    float v = unary();
    for (;;) {
      skip();
      if (*p == '*') { p++; v *= unary(); }
      else if (*p == '/') { p++; v /= unary(); }
      else if (ok && startsFactor()) v *= power();  // implicit: 0.31RH, (a)(b)
      else return v;
    }
  }
  float unary() {
    skip();
    if (*p == '-') { p++; return -unary(); }
    if (*p == '+') { p++; return unary(); }
    return power();
  }
  float power() {
    float b = primary();
    skip();
    if (*p == '^') {
      p++;
      return powf(b, unary());
    }
    return b;
  }
  float primary() {
    skip();
    if (!ok) return NAN;
    if (*p == '(' || *p == '[') {
      char close = *p == '(' ? ')' : ']';
      if (++depth > 20) return fail("Too many brackets");
      p++;
      float v = expr();
      skip();
      if (*p != close) return fail(close == ')' ? "Missing )" : "Missing ]");
      p++;
      depth--;
      return v;
    }
    if (isdigit((unsigned char)*p) || *p == '.') {
      float v = 0, scale = 1;
      bool digits = false, dot = false;
      for (;; p++) {
        if (isdigit((unsigned char)*p)) {
          digits = true;
          if (dot) v += (*p - '0') * (scale /= 10);
          else v = v * 10 + (*p - '0');
        } else if (*p == '.' && !dot) {
          dot = true;
        } else {
          break;
        }
      }
      return digits ? v : fail("Bad number");
    }
    if (isalpha((unsigned char)*p)) {
      // Longest name first so "0.31RH" reads RH and "Tdb" reads Tdb
      if (name("Tdb")) { usedT = true; return t; }
      if (name("RH")) { usedRh = true; return rh; }
      if (name("T")) { usedT = true; return t; }
      if (name("H")) { usedRh = true; return rh * 100.0f; }
      return fail("Unknown name (use T, RH or H)");
    }
    if (!*p) return fail("Formula ends too early");
    return fail("Formula can't be read");
  }
  // Matches a variable name (case-insensitive) not followed by another letter.
  bool name(const char* n) {
    size_t len = strlen(n);
    for (size_t i = 0; i < len; i++)
      if (tolower((unsigned char)p[i]) != tolower((unsigned char)n[i])) return false;
    if (isalpha((unsigned char)p[len])) return false;
    p += len;
    return true;
  }
};
