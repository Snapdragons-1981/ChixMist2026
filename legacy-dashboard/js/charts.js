// ============================================
// Charts — ChixMist Dashboard (Light Theme)
// ============================================

const CHART_COLORS = {
  zone1: "#111827",
  zone2: "#6B7280",
  zone3: "#9CA3AF",
  zone4: "#D1D5DB"
};

const GRID_COLOR = "#E5E7EB";
const TICK_COLOR = "#8A8A8A";
const LABEL_COLOR = "#6B7280";

let mainChart = null;
let monitoringChart = null;
let alertsChart = null;

function buildDatasets(history, field) {
  const zoneKeys = ["zone1", "zone2", "zone3", "zone4"];
  return zoneKeys.map((key, i) => {
    const points = history
      .filter((r) => r.zone === key)
      .map((r) => ({
        x: r.timestamp?.toDate?.() ? r.timestamp.toDate() : new Date(r.timestamp),
        y: r[field]
      }))
      .sort((a, b) => a.x - b.x);
    return {
      label: key.replace("zone", "Zone "),
      data: points,
      borderColor: Object.values(CHART_COLORS)[i],
      backgroundColor: "transparent",
      borderWidth: 2,
      pointRadius: 2,
      pointHoverRadius: 4,
      tension: 0.3
    };
  });
}

const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: true,
      position: "bottom",
      labels: { color: LABEL_COLOR, font: { size: 11, family: "Inter" }, usePointStyle: true, pointStyle: "circle", padding: 16 }
    }
  },
  scales: {
    x: {
      type: "time",
      time: { unit: "minute" },
      ticks: { color: TICK_COLOR, font: { size: 10, family: "Inter" } },
      grid: { color: GRID_COLOR, drawBorder: false }
    },
    y: {
      ticks: { color: TICK_COLOR, font: { size: 10, family: "Inter" } },
      grid: { color: GRID_COLOR, drawBorder: false }
    }
  }
};

function getOrCreate(canvasId, field, unit) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  const existing = Chart.getChart(canvas);
  if (existing) return existing;
  const opts = JSON.parse(JSON.stringify(baseOptions));
  if (unit) opts.scales.y.title = { display: true, text: unit, color: LABEL_COLOR };
  return new Chart(canvas.getContext("2d"), {
    type: "line",
    data: { datasets: [] },
    options: opts
  });
}

export function updateMainChart(historyData, metric = "thi") {
  const chart = getOrCreate("chart-thi-main", metric);
  if (!chart) return;
  const unit = metric === "temperature" ? "°C" : metric === "humidity" ? "%" : "THI";
  chart.options.scales.y.title = { display: true, text: unit, color: LABEL_COLOR };
  chart.data.datasets = buildDatasets(historyData, metric);
  chart.update();
}

export function updateMonitoringChart(historyData, metric = "thi") {
  const chart = getOrCreate("chart-thi-monitoring", metric);
  if (!chart) return;
  const unit = metric === "temperature" ? "°C" : metric === "humidity" ? "%" : "THI";
  chart.options.scales.y.title = { display: true, text: unit, color: LABEL_COLOR };
  chart.data.datasets = buildDatasets(historyData, metric);
  chart.update();
}

export function updateAlertsChart() {
  const canvas = document.getElementById("chart-alerts");
  if (!canvas) return;
  if (alertsChart) alertsChart.destroy();

  const hours = [];
  for (let i = 0; i < 24; i += 3) hours.push(`${i}:00`);
  const data = hours.map(() => Math.floor(Math.random() * 8));

  alertsChart = new Chart(canvas.getContext("2d"), {
    type: "bar",
    data: {
      labels: hours,
      datasets: [{
        label: "Alerts",
        data,
        backgroundColor: "#D1D5DB",
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: TICK_COLOR, font: { size: 10 } }, grid: { display: false } },
        y: { ticks: { color: TICK_COLOR, font: { size: 10 } }, grid: { color: GRID_COLOR, drawBorder: false } }
      }
    }
  });
}

export function destroyCharts() {
  if (mainChart) { mainChart.destroy(); mainChart = null; }
  if (monitoringChart) { monitoringChart.destroy(); monitoringChart = null; }
  if (alertsChart) { alertsChart.destroy(); alertsChart = null; }
}
