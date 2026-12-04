#include <unity.h>
#include "../../include/thi.h"
#include "../../include/thi_formula.h"

void setUp() {}
void tearDown() {}

void test_thi_values() {
  // 32 C, 80 %: 32 - (0.31 - 0.248) * 17.6 = 30.909
  TEST_ASSERT_FLOAT_WITHIN(0.01f, 30.909f, computeTHI(32.0f, 80.0f));
  // 100 % humidity -> THI equals dry-bulb temperature
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 28.0f, computeTHI(28.0f, 100.0f));
  // 25 C, 50 %: 25 - 0.155 * 10.6 = 23.357
  TEST_ASSERT_FLOAT_WITHIN(0.01f, 23.357f, computeTHI(25.0f, 50.0f));
}

void test_thi_classes() {
  TEST_ASSERT_EQUAL(THI_OPTIMAL, classifyTHI(25.9f));
  TEST_ASSERT_EQUAL(THI_CAUTION, classifyTHI(26.0f));
  TEST_ASSERT_EQUAL(THI_CAUTION, classifyTHI(29.0f));
  TEST_ASSERT_EQUAL(THI_EXTREME, classifyTHI(29.1f));
}

void test_truck_status() {
  TEST_ASSERT_EQUAL(TRUCK_GREEN, classifyTruck(0));
  TEST_ASSERT_EQUAL(TRUCK_GREEN, classifyTruck(1));
  TEST_ASSERT_EQUAL(TRUCK_ORANGE, classifyTruck(2));
  TEST_ASSERT_EQUAL(TRUCK_RED, classifyTruck(3));
  TEST_ASSERT_EQUAL(TRUCK_RED, classifyTruck(4));
}

void test_formula_default_matches_thi() {
  const float cases[][2] = {{32, 80}, {28, 100}, {25, 50}, {35.5f, 62.3f}};
  for (auto& c : cases)
    TEST_ASSERT_FLOAT_WITHIN(0.001f, computeTHI(c[0], c[1]),
                             ThiFormulaEval::eval(THI_FORMULA_DEFAULT, c[0], c[1]));
  TEST_ASSERT_NULL(ThiFormulaEval::check(THI_FORMULA_DEFAULT));
}

void test_formula_paper_style() {
  // Written like the proposal: brackets, implicit multiplication, Tdb
  TEST_ASSERT_FLOAT_WITHIN(0.01f, 30.909f,
                           ThiFormulaEval::eval("Tdb - [(0.31 - 0.31RH)(Tdb - 14.4)]", 32, 80));
  // Humidity in percent with H (NRC 1971 style)
  TEST_ASSERT_FLOAT_WITHIN(0.01f, 0.8f * 32 + 80 * (32 - 14.4f) / 100 + 46.4f,
                           ThiFormulaEval::eval("0.8T + H(T - 14.4)/100 + 46.4", 32, 80));
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 9.0f, ThiFormulaEval::eval("-3^2 + 18", 0, 0));
}

void test_formula_rejects_bad() {
  TEST_ASSERT_NOT_NULL(ThiFormulaEval::check(""));
  TEST_ASSERT_NOT_NULL(ThiFormulaEval::check("T - (0.31"));
  TEST_ASSERT_NOT_NULL(ThiFormulaEval::check("T + X"));
  TEST_ASSERT_NOT_NULL(ThiFormulaEval::check("T * 2"));          // no humidity
  TEST_ASSERT_NOT_NULL(ThiFormulaEval::check("RH * 2"));         // no temperature
  TEST_ASSERT_NOT_NULL(ThiFormulaEval::check("T / (RH - RH)"));  // divide by zero
  TEST_ASSERT_NOT_NULL(ThiFormulaEval::check("T + RH;"));
  TEST_ASSERT_TRUE(isnan(ThiFormulaEval::eval("T +", 30, 50)));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_thi_values);
  RUN_TEST(test_thi_classes);
  RUN_TEST(test_truck_status);
  RUN_TEST(test_formula_default_matches_thi);
  RUN_TEST(test_formula_paper_style);
  RUN_TEST(test_formula_rejects_bad);
  return UNITY_END();
}
