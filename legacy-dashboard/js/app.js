// ============================================
// App — ChixMist Dashboard (Entry Point)
// ============================================

import {
  initFirebase, startListeners, state,
  addDriver, addTruck, addTrip, acknowledgeAlert, saveSettings
} from "./data.js";
import {
  renderDashboardKPIs, renderDashboardExceeding, renderPerTruckBreakdown, renderDashboardSensorTable,
  renderTHIMonitoringKPIs, renderTHISensorTable, renderTHIFilterDropdowns,
  renderAlertsKPIs, renderAlertsFeed, renderAlertsAnalytics,
  renderTripsKPIs, renderTripsTable, renderTripFilterDropdowns,
  renderDriversKPIs, renderDriversGrid, renderDriverFilterDropdowns,
  renderSettingsTrucks, renderSettingsForm,
  openModal, closeModal, showToast, populateModalDropdowns
} from "./ui.js";
import { updateMainChart, updateMonitoringChart, updateAlertsChart } from "./charts.js";

// ---- Boot ----
function boot() {
  const ok = initFirebase();
  if (!ok) {
    showToast("Failed to connect to Firebase. Check your configuration.", "error");
    return;
  }

  startListeners();
  showToast("Connected to Firestore", "success");

  window.addEventListener("data-updated", onDataUpdated);
  setupNavigation();
  setupModals();
  setupForms();
  setupChartTabs();
  setupFilters();
  setupSearch();
  setupMisc();

  renderAll();
}

// ---- Data Update ----
let renderPending = false;
function onDataUpdated() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => { renderPending = false; renderAll(); });
}

function renderAll() {
  const page = document.querySelector(".nav-item.active")?.dataset.page || "dashboard";

  renderDashboardKPIs();
  renderDashboardExceeding();
  renderPerTruckBreakdown();
  renderDashboardSensorTable();
  renderTHIMonitoringKPIs();
  renderTHISensorTable();
  renderTHIFilterDropdowns();
  renderAlertsKPIs();
  renderAlertsFeed(getActiveAlertLevel());
  renderAlertsAnalytics();
  renderTripsKPIs();
  renderTripsTable(
    document.getElementById("filter-trip-truck")?.value || "",
    document.getElementById("filter-trip-driver")?.value || "",
    document.getElementById("filter-trip-status")?.value || "",
    document.getElementById("search-trips")?.value || ""
  );
  renderTripFilterDropdowns();
  renderDriversKPIs();
  renderDriversGrid(
    document.getElementById("filter-driver-status")?.value || "",
    document.getElementById("filter-driver-truck")?.value || "",
    "",
    document.getElementById("search-drivers")?.value || ""
  );
  renderDriverFilterDropdowns();
  renderSettingsTrucks();
  renderSettingsForm();
  populateModalDropdowns();

  if (page === "dashboard") updateMainChart(state.events, "thi");
  if (page === "thi-monitoring") updateMonitoringChart(state.events, "thi");
  if (page === "alerts") updateAlertsChart();
}

function getActiveAlertLevel() {
  const active = document.querySelector("#page-alerts .filter-tab.active");
  return active?.dataset?.level || "";
}

// ---- Navigation ----
function setupNavigation() {
  const navItems = document.querySelectorAll(".nav-item[data-page]");
  const pages = document.querySelectorAll(".page");
  const pageTitle = document.getElementById("page-title");

  const titles = {
    "dashboard": "Dashboard",
    "thi-monitoring": "THI Monitoring",
    "alerts": "Alerts",
    "trips": "Trips",
    "drivers": "Drivers",
    "settings": "Settings"
  };

  navItems.forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      const page = item.dataset.page;

      navItems.forEach((n) => n.classList.remove("active"));
      item.classList.add("active");

      pages.forEach((p) => p.classList.remove("active"));
      const target = document.getElementById("page-" + page);
      if (target) target.classList.add("active");

      if (pageTitle) pageTitle.textContent = titles[page] || page;
      renderAll();
    });
  });
}

// ---- Modals ----
function setupModals() {
  document.getElementById("btn-add-trip")?.addEventListener("click", () => {
    populateModalDropdowns();
    openModal("modal-add-trip");
  });

  document.getElementById("btn-add-truck-settings")?.addEventListener("click", () => {
    openModal("modal-add-truck");
  });

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  document.querySelectorAll(".modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.classList.remove("open");
    });
  });
}

// ---- Forms ----
function setupForms() {
  document.getElementById("form-add-trip")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const truckId = document.getElementById("trip-truck")?.value;
    const driverId = document.getElementById("trip-driver")?.value;
    const startTime = document.getElementById("trip-start")?.value;
    const endTime = document.getElementById("trip-end")?.value;
    const chickenCount = parseInt(document.getElementById("trip-chickens")?.value) || 0;
    const departureWeight = parseFloat(document.getElementById("trip-dep-weight")?.value) || 0;
    const arrivalWeight = parseFloat(document.getElementById("trip-arr-weight")?.value) || 0;
    const status = document.getElementById("trip-status")?.value;

    if (!truckId || !driverId || !startTime) {
      showToast("Truck, driver, and start time required.", "error");
      return;
    }
    try {
      await addTrip({ truckId, driverId, startTime, endTime, chickenCount, departureWeight, arrivalWeight, status });
      showToast("Trip added successfully");
      closeModal("modal-add-trip");
      e.target.reset();
    } catch (err) {
      showToast("Failed to add trip: " + err.message, "error");
    }
  });

  document.getElementById("form-add-truck")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const plate = document.getElementById("truck-plate")?.value?.trim();
    const name = document.getElementById("truck-name")?.value?.trim();
    if (!plate) { showToast("Plate number required.", "error"); return; }
    try {
      await addTruck({ plateNumber: plate, name });
      showToast("Truck added successfully");
      closeModal("modal-add-truck");
      e.target.reset();
    } catch (err) {
      showToast("Failed to add truck: " + err.message, "error");
    }
  });

  document.getElementById("form-add-driver")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("driver-name")?.value?.trim();
    const employeeId = document.getElementById("driver-employee-id")?.value?.trim();
    const phone = document.getElementById("driver-phone")?.value?.trim();
    const address = document.getElementById("driver-address")?.value?.trim();
    const age = parseInt(document.getElementById("driver-age")?.value) || 0;
    const contact = document.getElementById("driver-contact")?.value?.trim();
    const idNo = document.getElementById("driver-id-no")?.value?.trim();
    const assignedTruck = document.getElementById("driver-assigned-truck")?.value;

    if (!name || !employeeId) { showToast("Name and Employee ID required.", "error"); return; }
    try {
      await addDriver({ name, employeeId, phone, address, age, contact, idNo, assignedTruck });
      showToast("Driver added successfully");
      e.target.reset();
    } catch (err) {
      showToast("Failed to add driver: " + err.message, "error");
    }
  });

  document.getElementById("alerts-feed")?.addEventListener("click", async (e) => {
    const btn = e.target.closest(".ack-btn");
    if (!btn) return;
    try {
      await acknowledgeAlert(btn.dataset.id);
      showToast("Alert acknowledged");
    } catch (err) {
      showToast("Failed to acknowledge: " + err.message, "error");
    }
  });

  document.getElementById("btn-save-settings")?.addEventListener("click", async () => {
    const thiThreshold = parseFloat(document.getElementById("setting-thi-threshold")?.value) || 75;
    const lowWaterThreshold = parseFloat(document.getElementById("setting-water-level")?.value) || 20;
    const units = document.getElementById("setting-units")?.value || "celsius";
    const language = document.getElementById("setting-language")?.value || "en";
    const notifications = document.getElementById("setting-notifications")?.checked ?? true;

    try {
      await saveSettings({ thiThreshold, lowWaterThreshold, units, language, notifications });
      showToast("Settings saved");
    } catch (err) {
      showToast("Failed to save settings: " + err.message, "error");
    }
  });
}

// ---- Chart Tabs ----
function setupChartTabs() {
  document.querySelectorAll(".chart-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const parent = tab.closest(".chart-tabs");
      parent.querySelectorAll(".chart-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");

      const metric = tab.dataset.chart;
      const page = tab.closest(".page")?.id;
      if (page === "page-dashboard") updateMainChart(state.events, metric);
      else updateMonitoringChart(state.events, metric);
    });
  });
}

// ---- Filters ----
function setupFilters() {
  // THI Monitoring filters
  ["filter-thi-truck", "filter-thi-status", "filter-thi-zone"].forEach(id => {
    document.getElementById(id)?.addEventListener("change", renderAll);
  });

  // Alerts filters
  document.querySelectorAll("#page-alerts .filter-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#page-alerts .filter-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      renderAll();
    });
  });
  document.getElementById("filter-alert-truck")?.addEventListener("change", renderAll);

  // Trips filters
  ["filter-trip-truck", "filter-trip-driver", "filter-trip-status"].forEach(id => {
    document.getElementById(id)?.addEventListener("change", renderAll);
  });

  // Drivers filters
  ["filter-driver-status", "filter-driver-truck", "filter-driver-operator"].forEach(id => {
    document.getElementById(id)?.addEventListener("change", renderAll);
  });
}

// ---- Search ----
function setupSearch() {
  document.getElementById("search-thi")?.addEventListener("input", renderAll);
  document.getElementById("search-trips")?.addEventListener("input", renderAll);
  document.getElementById("search-drivers")?.addEventListener("input", renderAll);
}

// ---- Misc ----
function setupMisc() {
  document.getElementById("btn-mark-all-read")?.addEventListener("click", () => {
    for (const a of state.alerts) state.acknowledgedAlerts.add(a.id);
    for (const a of state.events) state.acknowledgedAlerts.add(a.id);
    showToast("All alerts marked as read");
    renderAll();
  });

  document.getElementById("btn-export")?.addEventListener("click", () => {
    showToast("Export functionality coming soon", "warning");
  });

  document.getElementById("btn-export-alerts")?.addEventListener("click", () => {
    showToast("Export functionality coming soon", "warning");
  });

  document.getElementById("btn-export-trips")?.addEventListener("click", () => {
    showToast("Export functionality coming soon", "warning");
  });

  document.getElementById("btn-view-all-trucks")?.addEventListener("click", () => {
    document.querySelector('[data-page="thi-monitoring"]')?.click();
  });

  document.getElementById("btn-view-all-trucks-2")?.addEventListener("click", () => {
    document.querySelector('[data-page="thi-monitoring"]')?.click();
  });

  document.getElementById("btn-view-all-trucks-3")?.addEventListener("click", () => {
    document.querySelector('[data-page="thi-monitoring"]')?.click();
  });

  document.getElementById("btn-view-all-thi")?.addEventListener("click", () => {
    // Already on THI Monitoring page
  });

  document.getElementById("btn-logout")?.addEventListener("click", (e) => {
    e.preventDefault();
    showToast("Logged out (demo)", "warning");
  });

  document.getElementById("btn-logout-settings")?.addEventListener("click", (e) => {
    e.preventDefault();
    showToast("Logged out (demo)", "warning");
  });
}

document.addEventListener("DOMContentLoaded", boot);
