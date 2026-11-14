// ============================================
// UI Rendering — ChixMist Dashboard (Light Theme)
// ============================================

import { state, classifyTHI, computeZoneStatus } from "./data.js";

function formatDate(ts) {
  if (!ts) return "—";
  if (ts.seconds) return new Date(ts.seconds * 1000).toLocaleString();
  if (ts instanceof Date) return ts.toLocaleString();
  return new Date(ts).toLocaleString();
}

function formatTime(ts) {
  if (!ts) return "—";
  const d = ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function escHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function badgeClass(status) {
  const map = {
    active: "badge-active", inactive: "badge-inactive",
    in_progress: "badge-in_progress", completed: "badge-completed",
    cancelled: "badge-cancelled",
    high: "badge-high", moderate: "badge-moderate", normal: "badge-normal",
    optimal: "badge-optimal", caution: "badge-caution", extreme: "badge-extreme",
    critical: "badge-critical", warning: "badge-warning", info: "badge-info"
  };
  return map[status] || "badge-normal";
}

function getDriverName(driverId) {
  const d = state.drivers.find((d) => d.id === driverId);
  return d ? d.name : driverId || "—";
}

function getTruckPlate(truckId) {
  const t = state.trucks.find((t) => t.id === truckId);
  return t ? (t.plate_number || t.name || t.id) : truckId || "—";
}

// ========================
// Dashboard Page
// ========================

export function renderDashboardKPIs() {
  const zones = [];
  for (const truckId of Object.keys(state.sensors)) {
    for (const key of ["zone1", "zone2", "zone3", "zone4"]) {
      const z = state.sensors[truckId][key];
      if (z && z.THI !== undefined) zones.push({ ...z, truckId, zone: key });
    }
  }

  if (zones.length === 0) {
    setText("kpi-thi", "—");
    setText("kpi-thi-status", "No data");
    setText("kpi-temp", "—");
    setText("kpi-humidity", "—");
    setText("kpi-threshold-val", state.settings.thiThreshold || 75);
    return;
  }

  const avgTHI = zones.reduce((s, z) => s + z.THI, 0) / zones.length;
  const avgTemp = zones.reduce((s, z) => s + z.temperature, 0) / zones.length;
  const avgHum = zones.reduce((s, z) => s + z.humidity, 0) / zones.length;

  setText("kpi-thi", Math.round(avgTHI));
  setText("kpi-thi-status", getTHIStatusLabel(avgTHI));
  setText("kpi-temp", avgTemp.toFixed(1) + " °C");
  setText("kpi-humidity", Math.round(avgHum) + " %");
  setText("kpi-threshold-val", state.settings.thiThreshold || 75);
}

function getTHIStatusLabel(thi) {
  if (thi < 60) return "Normal";
  if (thi < 80) return "Moderate Stress";
  if (thi < 90) return "High Stress";
  return "Severe Stress";
}

export function renderDashboardExceeding() {
  const threshold = state.settings.thiThreshold || 75;
  let exceedCount = 0;
  const totalTrucks = state.trucks.length;

  for (const truck of state.trucks) {
    const zones = state.sensors[truck.id] || {};
    for (const key of ["zone1", "zone2", "zone3", "zone4"]) {
      const z = zones[key];
      if (z && z.THI !== undefined && z.THI >= threshold) {
        exceedCount++;
        break;
      }
    }
  }

  setText("exceeding-count", exceedCount);
  setText("total-trucks-count", totalTrucks);
}

export function renderPerTruckBreakdown() {
  const container = document.getElementById("per-truck-breakdown");
  if (!container) return;
  container.innerHTML = "";

  if (state.trucks.length === 0) {
    container.innerHTML = '<div class="empty-state-small">No data</div>';
    return;
  }

  for (const truck of state.trucks.slice(0, 5)) {
    const zones = state.sensors[truck.id] || {};
    let maxTHI = 0, totalTemp = 0, totalHum = 0, count = 0;

    for (const key of ["zone1", "zone2", "zone3", "zone4"]) {
      const z = zones[key];
      if (z && z.THI !== undefined) {
        maxTHI = Math.max(maxTHI, z.THI);
        totalTemp += z.temperature;
        totalHum += z.humidity;
        count++;
      }
    }

    const avgTemp = count > 0 ? (totalTemp / count).toFixed(1) : "—";
    const avgHum = count > 0 ? Math.round(totalHum / count) : "—";
    const pct = Math.min((maxTHI / 100) * 100, 100);
    const barClass = maxTHI >= 90 ? "severe" : maxTHI >= 80 ? "high" : maxTHI >= 60 ? "mid" : "low";
    const statusLabel = getTHIStatusLabel(maxTHI);
    const statusClass = maxTHI >= 90 ? "badge-high" : maxTHI >= 80 ? "badge-high" : maxTHI >= 60 ? "badge-moderate" : "badge-normal";

    const item = document.createElement("div");
    item.className = "breakdown-item";
    item.innerHTML = `
      <div class="breakdown-header">
        <span class="breakdown-truck-id">${escHtml(truck.plate_number || truck.id)}</span>
        <span class="breakdown-thi-value">${count > 0 ? maxTHI : "—"}</span>
      </div>
      <div class="breakdown-bar"><div class="breakdown-bar-fill ${barClass}" style="width:${pct}%"></div></div>
      <div class="breakdown-details">
        Temp: ${avgTemp}°C &nbsp; Humidity: ${avgHum}%
        <span class="breakdown-status badge ${statusClass}" style="float:right">${statusLabel}</span>
      </div>`;
    container.appendChild(item);
  }
}

export function renderDashboardSensorTable() {
  const tbody = document.getElementById("tbody-dashboard-sensors");
  const empty = document.getElementById("empty-dashboard-sensors");
  if (!tbody) return;
  tbody.innerHTML = "";

  const rows = buildSensorRows();
  if (rows.length === 0) { empty.style.display = "block"; return; }
  empty.style.display = "none";

  for (const row of rows) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escHtml(row.truckId)}</strong></td>
      <td>${escHtml(row.driver)}</td>
      <td>${escHtml(row.zone)}</td>
      <td>${row.thi}</td>
      <td>${row.temp}</td>
      <td>${row.humidity}</td>
      <td><span class="badge ${badgeClass(row.status)}">${escHtml(row.status)}</span></td>
      <td>${formatTime(row.timestamp)}</td>
      <td><button class="btn btn-outline btn-sm">View</button></td>`;
    tbody.appendChild(tr);
  }
}

function buildSensorRows() {
  const rows = [];
  for (const truck of state.trucks) {
    const zones = state.sensors[truck.id] || {};
    const driver = getDriverName(truck.current_trip_id ? state.trips.find(t => t.id === truck.current_trip_id)?.driver_id : "");

    for (const key of ["zone1", "zone2", "zone3", "zone4"]) {
      const z = zones[key];
      if (!z || z.THI === undefined) continue;
      const status = getTHIStatus(z.THI);
      rows.push({
        truckId: truck.plate_number || truck.id,
        driver,
        zone: key.replace("zone", "Zone "),
        thi: z.THI.toFixed(1),
        temp: z.temperature.toFixed(1),
        humidity: Math.round(z.humidity),
        status,
        timestamp: z.timestamp
      });
    }
  }
  return rows;
}

function getTHIStatus(thi) {
  const threshold = state.settings.thiThreshold || 75;
  if (thi >= threshold + 10) return "high";
  if (thi >= threshold) return "moderate";
  return "normal";
}

// ========================
// THI Monitoring Page
// ========================

export function renderTHIMonitoringKPIs() {
  const zones = [];
  for (const truckId of Object.keys(state.sensors)) {
    for (const key of ["zone1", "zone2", "zone3", "zone4"]) {
      const z = state.sensors[truckId][key];
      if (z && z.THI !== undefined) zones.push({ ...z, truckId });
    }
  }

  if (zones.length === 0) {
    setText("kpi-fleet-avg-thi", "—");
    setText("kpi-fleet-avg-status", "No data");
    setText("kpi-highest-thi", "—");
    setText("kpi-highest-thi-truck", "No data");
    setText("kpi-thi-exceeding", "—");
    return;
  }

  const avgTHI = zones.reduce((s, z) => s + z.THI, 0) / zones.length;
  const highest = zones.reduce((a, b) => a.THI > b.THI ? a : b);
  const threshold = state.settings.thiThreshold || 75;
  const exceeding = state.trucks.filter(t => {
    const sz = state.sensors[t.id] || {};
    return Object.values(sz).some(z => z && z.THI !== undefined && z.THI >= threshold);
  }).length;

  setText("kpi-fleet-avg-thi", Math.round(avgTHI));
  setText("kpi-fleet-avg-status", getTHIStatusLabel(avgTHI));
  setText("kpi-highest-thi", highest.THI.toFixed(1));
  setText("kpi-highest-thi-truck", `Truck: ${getTruckPlate(highest.truckId)} · Zone ${highest.zone?.replace("zone", "")}`);
  setText("kpi-thi-exceeding", exceeding);
  setText("kpi-thi-threshold", threshold);
}

export function renderTHISensorTable() {
  const tbody = document.getElementById("tbody-thi-sensors");
  const empty = document.getElementById("empty-thi-sensors");
  if (!tbody) return;
  tbody.innerHTML = "";

  const rows = buildSensorRows();
  if (rows.length === 0) { empty.style.display = "block"; return; }
  empty.style.display = "none";

  for (const row of rows) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escHtml(row.truckId)}</strong></td>
      <td>${escHtml(row.driver)}</td>
      <td>${escHtml(row.zone)}</td>
      <td>${row.thi}</td>
      <td>${row.temp}</td>
      <td>${row.humidity}</td>
      <td><span class="badge ${badgeClass(row.status)}">${escHtml(row.status)}</span></td>
      <td>${formatTime(row.timestamp)}</td>
      <td><button class="btn btn-outline btn-sm">View</button></td>`;
    tbody.appendChild(tr);
  }
}

export function renderTHIFilterDropdowns() {
  populateSelect("filter-thi-truck", state.trucks.map(t => ({ value: t.id, text: t.plate_number || t.id })), "All Trucks");
}

// ========================
// Alerts Page
// ========================

export function renderAlertsKPIs() {
  let critical = 0, warning = 0, info = 0;
  for (const a of state.alerts) {
    if (a.level === "critical" || a.level === "extreme") critical++;
    else if (a.level === "warning" || a.level === "caution") warning++;
    else info++;
  }
  setText("kpi-critical-count", critical);
  setText("kpi-warning-count", warning);
  setText("kpi-info-count", info);
}

export function renderAlertsFeed(filterLevel = "") {
  const feed = document.getElementById("alerts-feed");
  if (!feed) return;
  feed.innerHTML = "";

  let alerts = [...state.alerts, ...state.events];
  if (filterLevel) alerts = alerts.filter(a => a.level === filterLevel);

  alerts.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));

  setText("alerts-summary-text", `Showing ${alerts.length} alerts`);

  if (alerts.length === 0) {
    feed.innerHTML = '<div class="empty-state-small">No alerts</div>';
    return;
  }

  for (const alert of alerts) {
    const level = alert.level || "info";
    const icon = level === "critical" || level === "extreme" ? "🔴" : level === "warning" || level === "caution" ? "🟡" : "🔵";
    const isAck = state.acknowledgedAlerts.has(alert.id) || alert.acknowledged;

    const item = document.createElement("div");
    item.className = "alert-feed-item" + (isAck ? " acknowledged" : "");
    item.style.opacity = isAck ? "0.5" : "1";
    item.innerHTML = `
      <div class="alert-feed-icon">${icon}</div>
      <div class="alert-feed-body">
        <div class="alert-feed-title">${escHtml(alert.type || "Alert")}</div>
        <div class="alert-feed-desc">${escHtml(alert.description || `Level: ${level} — Zones: ${alert.zones_affected || "—"}`)}</div>
        <div class="alert-feed-meta">
          <span class="badge ${badgeClass(level)}">${escHtml(level)}</span>
          <span>${escHtml(alert.truck_id || "—")}</span>
          <span>${formatTime(alert.timestamp || alert.created_at)}</span>
        </div>
        <div class="alert-feed-actions">
          ${!isAck ? `<button class="btn btn-outline btn-sm ack-btn" data-id="${alert.id}">Acknowledge</button>` : ""}
          <button class="btn btn-outline btn-sm">View Truck</button>
        </div>
      </div>`;
    feed.appendChild(item);
  }
}

export function renderAlertsAnalytics() {
  const topTrucks = document.getElementById("top-alerting-trucks");
  if (!topTrucks) return;
  topTrucks.innerHTML = "<h4>Top Alerting Trucks</h4>";

  const truckAlerts = {};
  for (const a of [...state.alerts, ...state.events]) {
    const tid = a.truck_id || "unknown";
    truckAlerts[tid] = (truckAlerts[tid] || 0) + 1;
  }

  const sorted = Object.entries(truckAlerts).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (sorted.length === 0) {
    topTrucks.innerHTML += '<div class="empty-state-small">No data</div>';
    return;
  }

  const ol = document.createElement("ol");
  for (const [tid, count] of sorted) {
    const li = document.createElement("li");
    li.textContent = `${getTruckPlate(tid)} (${count} alerts)`;
    ol.appendChild(li);
  }
  topTrucks.appendChild(ol);
}

// ========================
// Trips Page
// ========================

export function renderTripsKPIs() {
  const today = new Date().toDateString();
  const todayTrips = state.trips.filter(t => {
    if (!t.start_time) return false;
    const d = t.start_time.seconds ? new Date(t.start_time.seconds * 1000) : new Date(t.start_time);
    return d.toDateString() === today;
  });

  setText("kpi-total-trips", todayTrips.length);
  setText("kpi-in-progress-trips", todayTrips.filter(t => t.status === "in_progress").length);
  setText("kpi-completed-trips", todayTrips.filter(t => t.status === "completed").length);
  setText("kpi-cancelled-trips", todayTrips.filter(t => t.status === "cancelled").length);
}

export function renderTripsTable(filterTruck = "", filterDriver = "", filterStatus = "", search = "") {
  const tbody = document.getElementById("tbody-trips");
  const empty = document.getElementById("empty-trips");
  if (!tbody) return;
  tbody.innerHTML = "";

  let trips = [...state.trips];
  if (filterTruck) trips = trips.filter(t => t.truck_id === filterTruck);
  if (filterDriver) trips = trips.filter(t => t.driver_id === filterDriver);
  if (filterStatus) trips = trips.filter(t => t.status === filterStatus);
  if (search) {
    const q = search.toLowerCase();
    trips = trips.filter(t =>
      getTruckPlate(t.truck_id).toLowerCase().includes(q) ||
      getDriverName(t.driver_id).toLowerCase().includes(q)
    );
  }

  if (trips.length === 0) { empty.style.display = "block"; return; }
  empty.style.display = "none";

  for (const trip of trips) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escHtml(getTruckPlate(trip.truck_id))}</strong></td>
      <td>${escHtml(getDriverName(trip.driver_id))}</td>
      <td>${escHtml(trip.from || "—")}</td>
      <td>${escHtml(trip.to || "—")}</td>
      <td>${formatDate(trip.start_time)}</td>
      <td>${formatDate(trip.end_time)}</td>
      <td>${trip.avg_temp || "—"}</td>
      <td>${trip.avg_humidity || "—"}</td>
      <td><span class="badge ${badgeClass(trip.status)}">${escHtml(trip.status || "—")}</span></td>
      <td><button class="btn btn-outline btn-sm">View Details</button></td>`;
    tbody.appendChild(tr);
  }
}

export function renderTripFilterDropdowns() {
  populateSelect("filter-trip-truck", state.trucks.map(t => ({ value: t.id, text: t.plate_number || t.id })), "All Trucks");
  populateSelect("filter-trip-driver", state.drivers.map(d => ({ value: d.id, text: d.name })), "All Drivers");
}

// ========================
// Drivers Page
// ========================

export function renderDriversKPIs() {
  const total = state.drivers.length;
  const active = state.drivers.filter(d => d.assigned_truck).length;
  const unassigned = total - active;

  setText("kpi-total-drivers", total);
  setText("kpi-active-drivers", active);
  setText("kpi-unassigned-drivers", unassigned);
}

export function renderDriversGrid(filterStatus = "", filterTruck = "", filterOperator = "", search = "") {
  const grid = document.getElementById("drivers-grid");
  const empty = document.getElementById("empty-drivers");
  if (!grid) return;
  grid.innerHTML = "";

  let drivers = [...state.drivers];
  if (filterStatus === "active") drivers = drivers.filter(d => d.assigned_truck);
  if (filterStatus === "inactive") drivers = drivers.filter(d => !d.assigned_truck);
  if (filterTruck) drivers = drivers.filter(d => d.assigned_truck === filterTruck);
  if (search) {
    const q = search.toLowerCase();
    drivers = drivers.filter(d => (d.name || "").toLowerCase().includes(q));
  }

  if (drivers.length === 0) { empty.style.display = "block"; return; }
  empty.style.display = "none";

  for (const driver of drivers) {
    const truck = state.trucks.find(t => t.id === driver.assigned_truck);
    const initials = (driver.name || "?").split(" ").map(w => w[0]).join("").substring(0, 2).toUpperCase();
    const card = document.createElement("div");
    card.className = "driver-card";
    card.innerHTML = `
      <div class="driver-card-header">
        <div class="driver-avatar">${escHtml(initials)}</div>
        <div>
          <div class="driver-name">${escHtml(driver.name || "—")}</div>
          <div class="driver-emp-id">${escHtml(driver.employee_id || driver.id)}</div>
        </div>
      </div>
      <div class="driver-info">📍 ${escHtml(driver.address || "—")}</div>
      <div class="driver-info">📞 ${escHtml(driver.phone || driver.contact || "—")}</div>
      <div class="driver-info">🚚 ${truck ? escHtml(truck.plate_number) : "Unassigned"}</div>
      <div class="driver-actions">
        <button class="btn btn-outline btn-sm">View Profile</button>
        <button class="btn btn-outline btn-sm">Message</button>
      </div>`;
    grid.appendChild(card);
  }
}

export function renderDriverFilterDropdowns() {
  populateSelect("filter-driver-truck", state.trucks.map(t => ({ value: t.id, text: t.plate_number || t.id })), "All Trucks");
}

// ========================
// Settings Page
// ========================

export function renderSettingsTrucks() {
  const tbody = document.getElementById("tbody-settings-trucks");
  const empty = document.getElementById("empty-settings-trucks");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (state.trucks.length === 0) { empty.style.display = "block"; return; }
  empty.style.display = "none";

  for (const truck of state.trucks) {
    const driver = state.drivers.find(d => d.assigned_truck === truck.id);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escHtml(truck.id.substring(0, 8))}…</strong></td>
      <td>${escHtml(truck.name || "—")}</td>
      <td>${driver ? escHtml(driver.name) : "—"}</td>
      <td>${formatDate(truck.last_trip)}</td>
      <td><span class="badge badge-active">Active</span></td>`;
    tbody.appendChild(tr);
  }
}

export function renderSettingsForm() {
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ""; };
  setVal("setting-thi-threshold", state.settings.thiThreshold || 75);
  setVal("setting-water-level", state.settings.lowWaterThreshold || 20);
}

// ========================
// Modals
// ========================

export function openModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.add("open");
}

export function closeModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.remove("open");
}

// ========================
// Toast
// ========================

export function showToast(msg, type = "success") {
  const c = document.getElementById("toast-container");
  if (!c) return;
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity 0.3s"; setTimeout(() => t.remove(), 300); }, 3000);
}

// ========================
// Helpers
// ========================

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function populateSelect(id, items, defaultText) {
  const select = document.getElementById(id);
  if (!select) return;
  const current = select.value;
  select.innerHTML = `<option value="">${defaultText}</option>`;
  for (const item of items) {
    const opt = document.createElement("option");
    opt.value = item.value;
    opt.textContent = item.text;
    select.appendChild(opt);
  }
  select.value = current;
}

export function populateModalDropdowns() {
  populateSelect("trip-truck", state.trucks.map(t => ({ value: t.id, text: t.plate_number || t.id })), "Select truck");
  populateSelect("trip-driver", state.drivers.map(d => ({ value: d.id, text: d.name })), "Select driver");
  populateSelect("driver-assigned-truck", state.trucks.map(t => ({ value: t.id, text: t.plate_number || t.id })), "None");
}
