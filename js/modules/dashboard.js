import { checkAuth } from "../auth.js";
import { renderSidebar } from "../layout.js";
import { supabase } from "../supabase-config.js";
import { createPageHeading, showMessage } from "../utils.js";

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createPanel(title, className = "") {
  const panel = createElement("section", `dashboard-panel ${className}`.trim());
  panel.setAttribute("aria-label", title);
  panel.append(createElement("h2", "panel-title", title));
  return panel;
}

function createDoughnut(value, color, label, sizeClass = "", total = 100, displayValue = `${value}%`) {
  const wrap = createElement("div", `doughnut-wrap ${sizeClass}`.trim());
  const canvas = createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `${label} : ${displayValue}`);
  const center = createElement("span", "doughnut-value", displayValue);
  wrap.append(canvas, center);
  return { wrap, canvas, value, total, color };
}

function addProgressItem(container, label, value, color, displayValue = `${value}%`) {
  const item = createElement("div", "progress-item");
  const row = createElement("div", "progress-label-row");
  row.append(
    createElement("span", "", label),
    createElement("span", "progress-value", displayValue)
  );
  const track = createElement("div", "progress-track");
  const fill = createElement("span", "progress-fill");
  const boundedValue = Math.min(100, Math.max(0, value));
  fill.style.width = `${boundedValue}%`;
  fill.style.setProperty("--progress-color", color);
  fill.setAttribute("role", "progressbar");
  fill.setAttribute("aria-label", label);
  fill.setAttribute("aria-valuemin", "0");
  fill.setAttribute("aria-valuemax", "100");
  fill.setAttribute("aria-valuenow", String(boundedValue));
  track.append(fill);
  item.append(row, track);
  container.append(item);
}

function makeChart(canvas, type, data, options) {
  return new window.Chart(canvas, { type, data, options });
}

function getArticleStockMetrics(articles) {
  const stockFor = (article) => {
    if (article.stock_disponible === null || article.stock_disponible === undefined ||
        article.stock_disponible === "") return null;
    const stock = Number(article.stock_disponible);
    return Number.isFinite(stock) ? stock : null;
  };
  const minimumFor = (article) => {
    if (article.seuil_min === null || article.seuil_min === undefined ||
        article.seuil_min === "") return null;
    const minimum = Number(article.seuil_min);
    return Number.isFinite(minimum) ? minimum : null;
  };
  const ruptures = articles.filter((article) => stockFor(article) === 0).length;
  const alerts = articles.filter((article) => {
    const stock = stockFor(article);
    const minimum = minimumFor(article);
    return stock !== null && minimum !== null && stock <= minimum;
  }).length;
  return { total: articles.length, alerts, ruptures };
}

function findField(row, candidates) {
  return candidates.find((candidate) =>
    Object.prototype.hasOwnProperty.call(row, candidate)
  );
}

function normalizeText(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function movementDirection(value) {
  const type = normalizeText(value);
  if (type === "in" || type === "entree" || type.includes("entree") ||
      type.includes("reception") || type.includes("inbound")) return "entries";
  if (type === "out" || type === "sortie" || type.includes("sortie") ||
      type.includes("expedition") || type.includes("outbound")) return "exits";
  return null;
}

function createMovementSeries(movements) {
  const now = new Date();
  const months = [];
  const monthIndexes = new Map();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const month = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${month.getFullYear()}-${month.getMonth()}`;
    monthIndexes.set(key, months.length);
    months.push({
      label: new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(month),
      entries: 0,
      exits: 0
    });
  }

  if (!movements.length) {
    return {
      labels: months.map((month) => month.label),
      entries: months.map((month) => month.entries),
      exits: months.map((month) => month.exits)
    };
  }

  const sample = movements[0];
  const typeField = findField(sample, [
    "type_mouvement", "mouvement_type", "type", "nature", "operation"
  ]);
  const dateField = findField(sample, [
    "date_mouvement", "mouvement_date", "date", "created_at", "createdAt", "timestamp"
  ]);
  if (!typeField || !dateField) {
    return {
      labels: months.map((month) => month.label),
      entries: [],
      exits: [],
      warning: "Colonnes mouvements non reconnues : une colonne de type et une colonne de date sont nécessaires."
    };
  }

  const unknownTypes = new Set();
  let invalidDates = 0;
  for (const movement of movements) {
    const direction = movementDirection(movement[typeField]);
    if (!direction) {
      unknownTypes.add(String(movement[typeField] ?? "vide"));
      continue;
    }
    const movementDate = new Date(movement[dateField]);
    if (!Number.isFinite(movementDate.getTime())) {
      invalidDates += 1;
      continue;
    }
    const key = `${movementDate.getFullYear()}-${movementDate.getMonth()}`;
    const index = monthIndexes.get(key);
    if (index !== undefined) months[index][direction] += 1;
  }

  const warnings = [];
  if (unknownTypes.size) {
    warnings.push(`types ignorés : ${[...unknownTypes].join(", ")}`);
  }
  if (invalidDates) warnings.push(`${invalidDates} date(s) illisible(s)`);
  return {
    labels: months.map((month) => month.label),
    entries: months.map((month) => month.entries),
    exits: months.map((month) => month.exits),
    warning: warnings.length
      ? `Certains mouvements ne sont pas représentés (${warnings.join("; ")}).`
      : ""
  };
}

function createCalendar() {
  const panel = createPanel("Planning des Inventaires", "calendar-panel");
  const now = new Date();
  const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" })
    .format(now);
  panel.append(createElement("p", "calendar-month", monthName));

  const calendar = createElement("div", "calendar-grid");
  calendar.setAttribute("role", "grid");
  for (const day of ["L", "M", "M", "J", "V", "S", "D"]) {
    const heading = createElement("span", "calendar-weekday", day);
    heading.setAttribute("role", "columnheader");
    calendar.append(heading);
  }

  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const inventoryDays = new Set([5, 14, 22]);

  for (let blank = 0; blank < firstDayOffset; blank += 1) {
    calendar.append(createElement("span", "calendar-day is-empty"));
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const classes = ["calendar-day"];
    if (day === now.getDate()) classes.push("is-today");
    if (inventoryDays.has(day)) classes.push("has-inventory");
    const cell = createElement("span", classes.join(" "), String(day));
    cell.setAttribute("role", "gridcell");
    if (day === now.getDate()) cell.setAttribute("aria-current", "date");
    calendar.append(cell);
  }

  panel.append(calendar);
  return panel;
}

function renderDashboard(content, user, articles, movements) {
  content.classList.add("dashboard-content");
  const stockMetrics = getArticleStockMetrics(articles);
  const chartDenominator = Math.max(stockMetrics.total, 1);
  const metricValues = [
    {
      label: "Articles référencés",
      value: stockMetrics.total,
      total: chartDenominator,
      displayValue: String(stockMetrics.total),
      color: "#18e6ff"
    },
    {
      label: "Articles en alerte",
      value: stockMetrics.alerts,
      total: chartDenominator,
      displayValue: String(stockMetrics.alerts),
      color: "#f34bdb"
    },
    {
      label: "Articles en rupture",
      value: stockMetrics.ruptures,
      total: chartDenominator,
      displayValue: String(stockMetrics.ruptures),
      color: "#9b6bff"
    }
  ];
  const movementSeries = createMovementSeries(movements);

  const heading = createPageHeading(
    "Tableau de bord",
    `Bienvenue, ${user.name}`
  );
  heading.classList.add("dashboard-heading");

  const topGrid = createElement("div", "dashboard-top-grid");
  const chartJobs = [];

  for (const metric of metricValues) {
    const card = createPanel(metric.label, "metric-card");
    const chart = createDoughnut(
      metric.value,
      metric.color,
      metric.label,
      "",
      metric.total,
      metric.displayValue
    );
    card.append(chart.wrap);
    topGrid.append(card);
    chartJobs.push(chart);
  }

  const alertCard = createPanel("Alertes Stock", "progress-card");
  const alertPercent = stockMetrics.total
    ? stockMetrics.alerts / stockMetrics.total * 100
    : 0;
  const rupturePercent = stockMetrics.total
    ? stockMetrics.ruptures / stockMetrics.total * 100
    : 0;
  addProgressItem(
    alertCard,
    "Articles sous le seuil",
    alertPercent,
    "#ff4f91",
    `${stockMetrics.alerts} / ${stockMetrics.total}`
  );
  addProgressItem(
    alertCard,
    "Ruptures",
    rupturePercent,
    "#ff7b6b",
    `${stockMetrics.ruptures} / ${stockMetrics.total}`
  );
  topGrid.append(alertCard);

  const leanCard = createPanel("Actions Lean", "progress-card");
  addProgressItem(leanCard, "Kaizen en cours", 62, "#9d70ff");
  addProgressItem(leanCard, "Audits 5S", 78, "#24d9ed");
  topGrid.append(leanCard);

  const middleGrid = createElement("div", "dashboard-middle-grid");
  const movementPanel = createPanel(
    "Mouvements du stock (Entrées / Sorties)",
    "movement-panel"
  );
  const movementCanvas = createElement("canvas", "movement-chart");
  movementCanvas.setAttribute("role", "img");
  movementCanvas.setAttribute(
    "aria-label",
    "Graphique des entrées et sorties de stock sur les six derniers mois"
  );
  movementPanel.append(movementCanvas);

  const shipmentPanel = createPanel(
    "Statut des Expéditions Provinciales",
    "shipment-panel"
  );
  const shipmentCanvas = createElement("canvas", "shipment-chart");
  shipmentCanvas.setAttribute("role", "img");
  shipmentCanvas.setAttribute(
    "aria-label",
    "Expéditions prêtes, expédiées et reçues"
  );
  shipmentPanel.append(shipmentCanvas);
  middleGrid.append(movementPanel, shipmentPanel);

  const bottomGrid = createElement("div", "dashboard-bottom-grid");
  const activityPanel = createPanel("Dernières Activités", "activity-panel");
  const activities = [
    { title: "Réception de fournitures enregistrée", detail: "Aujourd’hui · 09:42", color: "cyan" },
    { title: "Mise à jour de l’inventaire", detail: "Aujourd’hui · 08:15", color: "violet" },
    { title: "Expédition provinciale préparée", detail: "Hier · 16:30", color: "pink" },
    { title: "Audit 5S terminé", detail: "Hier · 14:05", color: "green" }
  ];
  const activityList = createElement("ul", "activity-list");
  for (const activity of activities) {
    const row = createElement("li", "activity-item");
    const dot = createElement("span", `activity-dot ${activity.color}`);
    dot.setAttribute("aria-hidden", "true");
    const text = createElement("div", "activity-copy");
    text.append(
      createElement("span", "activity-name", activity.title),
      createElement("span", "activity-time", activity.detail)
    );
    row.append(dot, text);
    activityList.append(row);
  }
  activityPanel.append(activityList);

  const calendarPanel = createCalendar();
  const provincePanel = createPanel(
    "Répartition des sorties par Province",
    "province-panel"
  );
  const provinces = [
    { name: "Kinshasa", value: 40, color: "#18e6ff" },
    { name: "Katanga", value: 75, color: "#f34bdb" },
    { name: "Kongo Central", value: 55, color: "#9b6bff" }
  ];
  const provinceGrid = createElement("div", "province-grid");
  for (const province of provinces) {
    const item = createElement("div", "province-item");
    const ring = createDoughnut(
      province.value,
      province.color,
      province.name,
      "province-doughnut"
    );
    item.append(ring.wrap, createElement("span", "province-name", province.name));
    provinceGrid.append(item);
    chartJobs.push(ring);
  }
  provincePanel.append(provinceGrid);
  bottomGrid.append(activityPanel, calendarPanel, provincePanel);

  content.append(heading, topGrid, middleGrid, bottomGrid);

  if (typeof window.Chart !== "function") {
    showMessage("Impossible de charger les graphiques : Chart.js est indisponible.");
    return;
  }

  for (const chart of chartJobs) {
    makeChart(chart.canvas, "doughnut", {
      datasets: [{
        data: [chart.value, Math.max(chart.total - chart.value, 0)],
        backgroundColor: [chart.color, "rgba(255, 255, 255, 0.08)"],
        borderWidth: 0,
        hoverOffset: 3
      }]
    }, {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "78%",
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false }
      }
    });
  }

  const movementContext = movementCanvas.getContext("2d");
  const entriesGradient = movementContext.createLinearGradient(0, 0, 0, 270);
  entriesGradient.addColorStop(0, "rgba(24, 230, 255, 0.32)");
  entriesGradient.addColorStop(1, "rgba(24, 230, 255, 0)");
  const exitsGradient = movementContext.createLinearGradient(0, 0, 0, 270);
  exitsGradient.addColorStop(0, "rgba(243, 75, 219, 0.22)");
  exitsGradient.addColorStop(1, "rgba(243, 75, 219, 0)");

  makeChart(movementCanvas, "line", {
    labels: movementSeries.labels,
    datasets: [
      {
        label: "Entrées",
        data: movementSeries.entries,
        borderColor: "#18e6ff",
        backgroundColor: entriesGradient,
        fill: true,
        tension: 0.42,
        borderWidth: 2,
        pointRadius: 2,
        pointHoverRadius: 5
      },
      {
        label: "Sorties",
        data: movementSeries.exits,
        borderColor: "#f34bdb",
        backgroundColor: exitsGradient,
        fill: true,
        tension: 0.42,
        borderWidth: 2,
        pointRadius: 2,
        pointHoverRadius: 5
      }
    ]
  }, {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { color: "#d8cde9", usePointStyle: true, boxWidth: 8, padding: 18 }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: "#9d91b1" },
        border: { display: false }
      },
      y: {
        beginAtZero: true,
        grid: { color: "rgba(190, 160, 220, 0.08)" },
        ticks: { color: "#9d91b1" },
        border: { display: false }
      }
    }
  });

  makeChart(shipmentCanvas, "bar", {
    labels: ["Prêtes", "Expédiées", "Reçues"],
    datasets: [{
      data: [18, 12, 24],
      backgroundColor: ["#18e6ff", "#9b6bff", "#f34bdb"],
      borderRadius: 6,
      barThickness: 18
    }]
  }, {
    indexAxis: "y",
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#211331",
        titleColor: "#fff",
        bodyColor: "#e5d9f4"
      }
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: "rgba(190, 160, 220, 0.08)" },
        ticks: { color: "#9d91b1", precision: 0 },
        border: { display: false }
      },
      y: {
        grid: { display: false },
        ticks: { color: "#d8cde9" },
        border: { display: false }
      }
    }
  });
  if (movementSeries.warning) showMessage(movementSeries.warning);
}

async function initializePage() {
  try {
    const user = await checkAuth();
    if (!user) return;
    const content = renderSidebar(user);
    const [articlesResult, movementsResult] = await Promise.all([
      supabase.from("articles").select("*"),
      supabase.from("mouvements").select("*")
    ]);
    if (articlesResult.error) {
      throw new Error(`Chargement des articles impossible : ${articlesResult.error.message}`);
    }
    if (movementsResult.error) {
      throw new Error(`Chargement des mouvements impossible : ${movementsResult.error.message}`);
    }
    if (!Array.isArray(articlesResult.data) || !Array.isArray(movementsResult.data)) {
      throw new Error("Les données reçues depuis Supabase ne sont pas au format attendu.");
    }
    renderDashboard(content, user, articlesResult.data, movementsResult.data);
  } catch (error) {
    showMessage(error.message);
  }
}

initializePage();
