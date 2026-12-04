import { checkAuth } from "../auth.js";
import { renderSidebar } from "../layout.js";
import { supabase } from "../supabase-config.js";
import { createDataTable, createPageHeading, showMessage } from "../utils.js";

const reportDefinitions = [
  {
    id: "consommation",
    title: "Consommation annuelle",
    description: "Sorties par article, famille et mois.",
    columns: ["Article", "Désignation", "Famille", "Mois", "Quantité sortie"]
  },
  {
    id: "dormants",
    title: "Articles dormants et déclassement",
    description: "Articles sans mouvement depuis 90 jours et leur statut de déclassement.",
    columns: ["Code", "Désignation", "Famille", "Dernier mouvement", "Jours sans mouvement", "Déclassement"]
  },
  {
    id: "mouvements",
    title: "Mouvements de stock",
    description: "Historique complet des entrées et sorties.",
    columns: ["Date", "Article", "Désignation", "Type", "Quantité", "Utilisateur"]
  },
  {
    id: "lean",
    title: "Indicateurs Lean",
    description: "Score moyen des audits 5S et état des actions Kaizen.",
    columns: ["Indicateur", "Valeur", "Détail"]
  }
];

const datasetTables = {
  articles: "articles",
  movements: "mouvements",
  declassements: "declassements",
  audits: "audits_5s",
  kaizen: "kaizen"
};

function valueOf(record, fields, fallback = "") {
  for (const field of fields) {
    const value = field.split(".").reduce((current, key) =>
      current && typeof current === "object" ? current[key] : undefined, record);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return fallback;
}

function asText(value, fallback = "—") {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "object") {
    return String(value.code_article ?? value.code ?? value.designation ?? value.nom ?? value.id ?? fallback);
  }
  return String(value);
}

function dateValue(record) {
  return valueOf(record, [
    "date_mouvement", "date", "created_at", "timestamp", "mouvement_date"
  ]);
}

function parseDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(value) {
  const parsed = parseDate(value);
  return parsed ? new Intl.DateTimeFormat("fr-FR").format(parsed) : "—";
}

function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function movementDirection(movement) {
  const type = normalize(valueOf(movement, [
    "type_mouvement", "mouvement_type", "type", "nature", "operation"
  ]));
  if (type === "in" || type.includes("entree") || type.includes("reception") || type.includes("inbound")) {
    return "entries";
  }
  if (type === "out" || type.includes("sortie") || type.includes("expedition") || type.includes("outbound")) {
    return "exits";
  }
  return null;
}

function movementQuantity(movement) {
  const quantity = Number(valueOf(movement, [
    "quantite", "quantity", "qte", "nombre", "volume"
  ], NaN));
  return Number.isFinite(quantity) ? Math.abs(quantity) : 1;
}

function articleCode(record) {
  return asText(valueOf(record, [
    "code_article", "article_code", "code", "reference", "sku",
    "article.code_article", "article.code"
  ]));
}

function articleName(record) {
  return asText(valueOf(record, [
    "designation", "nom_article", "libelle", "nom", "article.designation"
  ]));
}

function articleFamily(record) {
  return asText(valueOf(record, [
    "famille", "categorie", "category", "article.famille"
  ]));
}

function getFilters() {
  const start = document.querySelector("#report-start-date").value;
  const end = document.querySelector("#report-end-date").value;
  const family = document.querySelector("#report-family").value;
  return {
    start: start ? new Date(`${start}T00:00:00`) : null,
    end: end ? new Date(`${end}T23:59:59.999`) : null,
    family
  };
}

function dateMatches(date, filters) {
  const parsed = parseDate(date);
  if (!parsed) return !filters.start && !filters.end;
  return (!filters.start || parsed >= filters.start) &&
    (!filters.end || parsed <= filters.end);
}

function familyMatches(family, filters) {
  return !filters.family || family === filters.family;
}

function articleLookup(articles) {
  const byCode = new Map();
  const byId = new Map();
  for (const article of articles) {
    const code = articleCode(article);
    const id = asText(valueOf(article, ["id"]));
    if (code !== "—") byCode.set(code, article);
    if (id !== "—") byId.set(id, article);
  }
  return { byCode, byId };
}

function resolveMovementArticle(movement, lookup) {
  const nestedArticle = valueOf(movement, ["article"], null);
  if (nestedArticle && typeof nestedArticle === "object") return nestedArticle;
  const code = articleCode(movement);
  if (lookup.byCode.has(code)) return lookup.byCode.get(code);
  const id = asText(valueOf(movement, ["article_id", "id_article"]));
  return lookup.byId.get(id) ?? null;
}

function getLatestMovementByArticle(movements, lookup) {
  const latest = new Map();
  for (const movement of movements) {
    const article = resolveMovementArticle(movement, lookup);
    const code = article ? articleCode(article) : articleCode(movement);
    const date = parseDate(dateValue(movement));
    if (code === "—" || !date) continue;
    if (!latest.has(code) || date > latest.get(code)) latest.set(code, date);
  }
  return latest;
}

function filterMovements(movements, articles, filters) {
  const lookup = articleLookup(articles);
  return movements.filter((movement) => {
    const article = resolveMovementArticle(movement, lookup);
    const family = article ? articleFamily(article) : articleFamily(movement);
    return dateMatches(dateValue(movement), filters) && familyMatches(family, filters);
  });
}

function annualConsumption(data, filters) {
  const lookup = articleLookup(data.articles);
  const currentYear = new Date().getFullYear();
  const start = filters.start ?? new Date(currentYear, 0, 1);
  const end = filters.end ?? new Date();
  const groups = new Map();
  for (const movement of data.movements) {
    if (movementDirection(movement) !== "exits") continue;
    const date = parseDate(dateValue(movement));
    if (!date || date < start || date > end) continue;
    const article = resolveMovementArticle(movement, lookup);
    const code = article ? articleCode(article) : articleCode(movement);
    const designation = article ? articleName(article) : articleName(movement);
    const family = article ? articleFamily(article) : articleFamily(movement);
    if (!familyMatches(family, filters)) continue;
    const month = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(date);
    const key = `${code}\u0000${month}`;
    const group = groups.get(key) ?? { code, designation, family, month, quantity: 0 };
    group.quantity += movementQuantity(movement);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => [
    group.code, group.designation, group.family, group.month, group.quantity
  ]);
}

function dormantArticles(data, filters) {
  const lookup = articleLookup(data.articles);
  const latest = getLatestMovementByArticle(data.movements, lookup);
  const declassementByCode = new Map(
    data.declassements.map((entry) => [asText(valueOf(entry, ["article_code", "code_article"])),
      asText(valueOf(entry, ["statut", "status"]), "—")])
  );
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 90);
  return data.articles
    .filter((article) => familyMatches(articleFamily(article), filters))
    .map((article) => {
      const code = articleCode(article);
      const lastMovement = latest.get(code);
      return { article, code, lastMovement };
    })
    .filter(({ lastMovement }) => !lastMovement || lastMovement <= cutoff)
    .map(({ article, code, lastMovement }) => {
      const daysInactive = lastMovement
        ? Math.floor((Date.now() - lastMovement.getTime()) / 86400000)
        : "Aucun mouvement";
      return [
        code,
        articleName(article),
        articleFamily(article),
        lastMovement ? formatDate(lastMovement) : "—",
        daysInactive,
        declassementByCode.get(code) ?? "À évaluer"
      ];
    });
}

function movementHistory(data, filters) {
  const lookup = articleLookup(data.articles);
  return filterMovements(data.movements, data.articles, filters)
    .map((movement) => {
      const article = resolveMovementArticle(movement, lookup);
      return [
        formatDate(dateValue(movement)),
        article ? articleCode(article) : articleCode(movement),
        article ? articleName(article) : articleName(movement),
        asText(valueOf(movement, ["type_mouvement", "mouvement_type", "type", "nature", "operation"])),
        movementQuantity(movement),
        asText(valueOf(movement, ["utilisateur", "user_name", "created_by", "user.email"]))
      ];
    });
}

function leanIndicators(data) {
  const scores = data.audits
    .map((audit) => Number(valueOf(audit, ["score", "score_5s", "note"], NaN)))
    .filter(Number.isFinite);
  const average = scores.length
    ? (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1)
    : "—";
  const kaizenByStatus = new Map();
  for (const action of data.kaizen) {
    const status = asText(valueOf(action, ["statut", "status"]), "Non précisé");
    kaizenByStatus.set(status, (kaizenByStatus.get(status) ?? 0) + 1);
  }
  const details = [...kaizenByStatus.entries()]
    .map(([status, count]) => `${status} : ${count}`)
    .join(" · ") || "Aucune action Kaizen";
  return [
    ["Score 5S moyen", average, `${scores.length} audit(s) avec un score numérique`],
    ["Actions Kaizen", data.kaizen.length, details]
  ];
}

function reportRows(report, data, filters) {
  if (report.id === "consommation") return annualConsumption(data, filters);
  if (report.id === "dormants") return dormantArticles(data, filters);
  if (report.id === "mouvements") return movementHistory(data, filters);
  return leanIndicators(data);
}

function appendReportRows(tableView, rows, emptyMessage) {
  tableView.tbody.replaceChildren();
  if (!rows.length) {
    const emptyRow = document.createElement("tr");
    emptyRow.className = "table-empty-row";
    const emptyCell = document.createElement("td");
    emptyCell.colSpan = tableView.table.tHead.rows[0].cells.length;
    emptyCell.textContent = emptyMessage;
    emptyRow.append(emptyCell);
    tableView.tbody.append(emptyRow);
    return;
  }
  for (const values of rows) {
    const row = document.createElement("tr");
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = asText(value);
      row.append(cell);
    }
    tableView.tbody.append(row);
  }
}

function createReportCard(report) {
  const card = document.createElement("button");
  card.className = "report-card";
  card.type = "button";
  card.setAttribute("aria-pressed", "false");
  card.dataset.reportId = report.id;
  const title = document.createElement("span");
  title.className = "report-card-title";
  title.textContent = report.title;
  const description = document.createElement("span");
  description.className = "report-card-description";
  description.textContent = report.description;
  card.append(title, description);
  return card;
}

function createFilterField(labelText, control) {
  const label = document.createElement("label");
  label.className = "report-filter-field";
  label.append(document.createTextNode(labelText), control);
  return label;
}

function loadCharts(movements) {
  if (typeof window.Chart !== "function") {
    throw new Error("Impossible de charger l’analyse graphique : Chart.js est indisponible.");
  }

  const now = new Date();
  const months = [];
  const monthIndex = new Map();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    monthIndex.set(key, months.length);
    months.push({
      label: new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(date),
      entries: 0,
      exits: 0
    });
  }

  let quantityAvailable = false;
  for (const movement of movements) {
    const date = parseDate(dateValue(movement));
    const direction = movementDirection(movement);
    if (!date || !direction) continue;
    const index = monthIndex.get(`${date.getFullYear()}-${date.getMonth()}`);
    if (index === undefined) continue;
    if (["quantite", "quantity", "qte", "nombre", "volume"]
      .some((key) => movement[key] !== undefined && movement[key] !== null)) {
      quantityAvailable = true;
    }
    months[index][direction] += movementQuantity(movement);
  }

  const labels = months.map((month) => month.label);
  const entries = months.map((month) => month.entries);
  const exits = months.map((month) => month.exits);
  const net = months.map((month, index) =>
    months.slice(0, index + 1).reduce((sum, current) => sum + current.entries - current.exits, 0)
  );
  const unitLabel = quantityAvailable ? "Quantité" : "Nombre de mouvements";

  const evolutionCanvas = document.querySelector("#stock-evolution-chart");
  const evolutionContext = evolutionCanvas.getContext("2d");
  const gradient = evolutionContext.createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, "rgba(155, 107, 255, .32)");
  gradient.addColorStop(1, "rgba(155, 107, 255, 0)");
  new window.Chart(evolutionCanvas, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: `Variation nette cumulée (${unitLabel.toLowerCase()})`,
        data: net,
        borderColor: "#b184ff",
        backgroundColor: gradient,
        fill: true,
        tension: .35,
        borderWidth: 3,
        pointRadius: 3
      }]
    },
    options: chartOptions()
  });

  const movementCanvas = document.querySelector("#movement-volume-chart");
  new window.Chart(movementCanvas, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Entrées", data: entries, backgroundColor: "#18e6ff", borderRadius: 5 },
        { label: "Sorties", data: exits, backgroundColor: "#f34bdb", borderRadius: 5 }
      ]
    },
    options: {
      ...chartOptions(),
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: "#b9a9cb" },
          border: { display: false }
        },
        y: {
          beginAtZero: true,
          grid: { color: "rgba(190, 160, 220, .08)" },
          ticks: { color: "#b9a9cb", precision: 0 },
          border: { display: false }
        }
      }
    }
  });

  return { unitLabel };
}

function chartOptions() {
  return {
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
        ticks: { color: "#b9a9cb" },
        border: { display: false }
      },
      y: {
        grid: { color: "rgba(190, 160, 220, .08)" },
        ticks: { color: "#b9a9cb" },
        border: { display: false }
      }
    }
  };
}

function renderReportsPage(content, data, datasetErrors) {
  content.classList.add("reports-page-content");
  content.append(createPageHeading("Rapports et Analyses"));

  const reportsSection = document.createElement("section");
  reportsSection.className = "reports-section";
  const reportsHeading = document.createElement("h2");
  reportsHeading.className = "report-section-heading";
  reportsHeading.textContent = "Rapports";
  const reportGrid = document.createElement("div");
  reportGrid.className = "report-grid";
  reportGrid.setAttribute("aria-label", "Types de rapports");
  reportsSection.append(reportsHeading, reportGrid);

  const filters = document.createElement("form");
  filters.className = "report-filters";
  filters.setAttribute("aria-label", "Filtres des rapports");
  const startDate = document.createElement("input");
  startDate.type = "date";
  startDate.id = "report-start-date";
  const endDate = document.createElement("input");
  endDate.type = "date";
  endDate.id = "report-end-date";
  const family = document.createElement("select");
  family.id = "report-family";
  const allFamilies = document.createElement("option");
  allFamilies.value = "";
  allFamilies.textContent = "Toutes les familles";
  family.append(allFamilies);
  for (const familyName of [...new Set(data.articles.map(articleFamily).filter((value) => value !== "—"))]) {
    const option = document.createElement("option");
    option.value = familyName;
    option.textContent = familyName;
    family.append(option);
  }

  const generateButton = document.createElement("button");
  generateButton.className = "button button-primary";
  generateButton.type = "submit";
  generateButton.textContent = "Générer";
  const filterActions = document.createElement("div");
  filterActions.className = "report-filter-actions";
  filterActions.append(generateButton);
  filters.append(
    createFilterField("Date de début", startDate),
    createFilterField("Date de fin", endDate),
    createFilterField("Famille", family),
    filterActions
  );

  const resultPanel = document.createElement("section");
  resultPanel.className = "report-results";
  resultPanel.setAttribute("aria-label", "Résultats du rapport");
  const resultHeader = document.createElement("header");
  resultHeader.className = "report-results-header";
  const resultTitle = document.createElement("h2");
  resultTitle.className = "panel-title";
  const exportActions = document.createElement("div");
  exportActions.className = "report-export-actions";
  const pdfButton = document.createElement("button");
  pdfButton.className = "button button-primary";
  pdfButton.type = "button";
  pdfButton.textContent = "Exporter en PDF";
  const excelButton = document.createElement("button");
  excelButton.className = "button button-secondary";
  excelButton.type = "button";
  excelButton.textContent = "Exporter en Excel";
  exportActions.append(pdfButton, excelButton);
  resultHeader.append(resultTitle, exportActions);
  const resultMessage = document.createElement("p");
  resultMessage.className = "report-result-message";
  resultMessage.setAttribute("role", "status");
  const tableContainer = document.createElement("div");
  tableContainer.className = "report-result-table";
  resultPanel.append(resultHeader, resultMessage, tableContainer);

  let selectedReport = reportDefinitions[0];
  let currentTable = null;
  let currentRows = [];

  function selectReport(report) {
    selectedReport = report;
    for (const card of reportGrid.querySelectorAll(".report-card")) {
      card.setAttribute("aria-pressed", String(card.dataset.reportId === report.id));
    }
    resultTitle.textContent = report.title;
    currentTable = createDataTable(report.columns, {
      title: report.title,
      emptyMessage: "Aucune donnée disponible"
    });
    tableContainer.replaceChildren(currentTable.panel);
    generateSelectedReport();
  }

  function generateSelectedReport() {
    if (startDate.value && endDate.value && startDate.value > endDate.value) {
      resultMessage.textContent = "La date de début doit précéder la date de fin.";
      resultMessage.classList.add("is-error");
      return;
    }

    const requiredDatasets = {
      consommation: ["articles", "movements"],
      dormants: ["articles", "movements", "declassements"],
      mouvements: ["articles", "movements"],
      lean: ["audits", "kaizen"]
    }[selectedReport.id];
    const failed = requiredDatasets.filter((key) => datasetErrors[key]);
    if (failed.length) {
      resultMessage.textContent = `Chargement impossible : ${failed.map((key) => `${datasetTables[key]} — ${datasetErrors[key]}`).join(" ; ")}`;
      resultMessage.classList.add("is-error");
      currentRows = [];
      appendReportRows(currentTable, [], "Aucune donnée disponible");
      return;
    }

    currentRows = reportRows(selectedReport, data, getFilters());
    appendReportRows(currentTable, currentRows, "Aucune donnée disponible");
    resultMessage.textContent = selectedReport.description;
    resultMessage.classList.remove("is-error");
  }

  for (const report of reportDefinitions) {
    const card = createReportCard(report);
    card.addEventListener("click", () => selectReport(report));
    reportGrid.append(card);
  }
  filters.addEventListener("submit", (event) => {
    event.preventDefault();
    generateSelectedReport();
  });
  pdfButton.addEventListener("click", () => {
    document.body.classList.add("printing-report");
    window.addEventListener("afterprint", () => {
      document.body.classList.remove("printing-report");
    }, { once: true });
    window.print();
  });
  excelButton.addEventListener("click", () => {
    if (!window.XLSX) {
      showMessage("L’export Excel est indisponible : la bibliothèque XLSX n’a pas été chargée.");
      return;
    }
    const workbook = window.XLSX.utils.book_new();
    const worksheet = window.XLSX.utils.aoa_to_sheet([
      selectedReport.columns,
      ...currentRows
    ]);
    window.XLSX.utils.book_append_sheet(workbook, worksheet, selectedReport.title.slice(0, 31));
    window.XLSX.writeFile(workbook, `${selectedReport.id}.xlsx`);
  });

  const analysisSection = document.createElement("section");
  analysisSection.className = "reports-analysis-section";
  const analysisHeading = document.createElement("h2");
  analysisHeading.className = "report-section-heading";
  analysisHeading.textContent = "Analyse Graphique";
  const sourceNotice = document.createElement("p");
  sourceNotice.className = "report-source-notice";
  sourceNotice.textContent = "Données des graphiques issues de la table « mouvements ».";
  const chartsGrid = document.createElement("div");
  chartsGrid.className = "reports-charts-grid";
  const evolutionPanel = document.createElement("section");
  evolutionPanel.className = "report-chart-panel report-chart-panel-wide";
  const evolutionTitle = document.createElement("h3");
  evolutionTitle.textContent = "Évolution du stock — variation cumulée sur 6 mois";
  const evolutionWrap = document.createElement("div");
  evolutionWrap.className = "report-chart-wrap report-chart-wrap-large";
  const evolutionCanvas = document.createElement("canvas");
  evolutionCanvas.id = "stock-evolution-chart";
  evolutionCanvas.setAttribute("role", "img");
  evolutionCanvas.setAttribute("aria-label", "Courbe de variation nette du stock sur six mois");
  evolutionWrap.append(evolutionCanvas);
  evolutionPanel.append(evolutionTitle, evolutionWrap);
  const movementPanel = document.createElement("section");
  movementPanel.className = "report-chart-panel report-chart-panel-wide";
  const movementTitle = document.createElement("h3");
  movementTitle.textContent = "Entrées / Sorties — 6 derniers mois";
  const movementWrap = document.createElement("div");
  movementWrap.className = "report-chart-wrap";
  const movementCanvas = document.createElement("canvas");
  movementCanvas.id = "movement-volume-chart";
  movementCanvas.setAttribute("role", "img");
  movementCanvas.setAttribute("aria-label", "Histogramme des entrées et sorties par mois");
  movementWrap.append(movementCanvas);
  movementPanel.append(movementTitle, movementWrap);
  chartsGrid.append(evolutionPanel, movementPanel);
  analysisSection.append(analysisHeading, sourceNotice, chartsGrid);

  content.append(reportsSection, filters, resultPanel, analysisSection);
  selectReport(selectedReport);

  if (datasetErrors.movements) {
    sourceNotice.textContent = `Impossible de charger « mouvements » : ${datasetErrors.movements}`;
    sourceNotice.classList.add("is-error");
    showMessage(`Chargement des graphiques impossible : ${datasetErrors.movements}`);
  } else {
    try {
      const { unitLabel } = loadCharts(data.movements);
      evolutionTitle.textContent = `Évolution du stock — variation cumulée (${unitLabel}) sur 6 mois`;
    } catch (error) {
      sourceNotice.textContent = error.message;
      sourceNotice.classList.add("is-error");
      showMessage(error.message);
    }
  }
}

async function loadDataset(table) {
  const { data, error } = await supabase.from(table).select("*");
  if (error) return { data: [], error: error.message };
  if (!Array.isArray(data)) return { data: [], error: "la réponse n’est pas une liste." };
  return { data, error: "" };
}

async function initializePage() {
  try {
    const user = await checkAuth();
    if (!user) return;
    const content = renderSidebar(user);
    const results = await Promise.all(
      Object.entries(datasetTables).map(async ([key, table]) => [key, await loadDataset(table)])
    );
    const data = {};
    const datasetErrors = {};
    for (const [key, result] of results) {
      data[key] = result.data;
      if (result.error) datasetErrors[key] = result.error;
    }
    renderReportsPage(content, data, datasetErrors);
  } catch (error) {
    showMessage(error.message);
  }
}

initializePage();
