import { checkAuth } from "../auth.js";
import { renderSidebar } from "../layout.js";
import { supabase } from "../supabase-config.js";
import { createDataTable, createPageHeading, showMessage } from "../utils.js";

function firstValue(record, fields) {
  for (const field of fields) {
    const value = record[field];
    if (value !== undefined && value !== null && value !== "") return String(value);
  }
  return "—";
}

function createTextCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value;
  return cell;
}

function articleCode(article) {
  return firstValue(article, ["code_article", "code", "reference", "sku"]);
}

function articleDesignation(article) {
  return firstValue(article, ["designation", "nom_article", "libelle", "nom"]);
}

function articleSerial(article) {
  return firstValue(article, ["numero_serie", "serial_number", "serial", "no_serie"]);
}

function articleLocation(article) {
  return firstValue(article, ["emplacement", "localisation", "zone"]);
}

function createArticleSearchDialog(root, articles) {
  const dialog = document.createElement("dialog");
  dialog.className = "app-dialog location-search-dialog";
  const heading = document.createElement("h2");
  heading.className = "dialog-title";
  heading.textContent = "Scanner / Rechercher un article";

  const description = document.createElement("p");
  description.className = "dialog-message";
  description.textContent = "Recherchez par code, désignation ou numéro de série.";

  const search = document.createElement("input");
  search.className = "location-search-input";
  search.type = "search";
  search.placeholder = "Code, désignation ou N° de série";
  search.setAttribute("aria-label", "Rechercher par code, désignation ou numéro de série");

  const cameraButton = document.createElement("button");
  cameraButton.className = "button button-secondary location-camera-button";
  cameraButton.type = "button";
  cameraButton.textContent = "Scanner le QR Code";

  const cameraStatus = document.createElement("p");
  cameraStatus.className = "location-camera-status";
  cameraStatus.setAttribute("role", "status");

  const results = document.createElement("div");
  results.className = "location-search-results";
  results.setAttribute("aria-live", "polite");

  const closeButton = document.createElement("button");
  closeButton.className = "button button-primary";
  closeButton.type = "button";
  closeButton.textContent = "Fermer";
  closeButton.addEventListener("click", () => dialog.close());
  cameraButton.addEventListener("click", () => {
    cameraStatus.textContent = "Simulation : la caméra s’ouvrirait ici.";
  });

  function renderResults() {
    results.replaceChildren();
    const query = search.value.trim().toLocaleLowerCase("fr");
    if (!query) {
      results.textContent = "Les résultats de recherche apparaîtront ici.";
      return;
    }

    const matches = articles.filter((article) => [
      articleCode(article),
      articleDesignation(article),
      articleSerial(article)
    ].some((value) => value.toLocaleLowerCase("fr").includes(query)));

    if (!matches.length) {
      results.textContent = "Aucun article correspondant.";
      return;
    }

    const list = document.createElement("ul");
    list.className = "location-result-list";
    for (const article of matches) {
      const item = document.createElement("li");
      item.className = "location-result-item";
      const name = document.createElement("strong");
      name.textContent = articleDesignation(article);
      const details = document.createElement("span");
      details.textContent = `Code : ${articleCode(article)} · Série : ${articleSerial(article)} · Emplacement : ${articleLocation(article)}`;
      item.append(name, details);
      list.append(item);
    }
    results.append(list);
  }

  search.addEventListener("input", renderResults);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    search.value = "";
    cameraStatus.textContent = "";
    renderResults();
  });
  renderResults();
  dialog.append(heading, description, search, cameraButton, cameraStatus, results, closeButton);
  root.append(dialog);
  return dialog;
}

function renderLocations(tableView, locations) {
  tableView.emptyCell.textContent = "Aucune donnée disponible";
  tableView.emptyRow.hidden = locations.length > 0;
  for (const location of locations) {
    const row = document.createElement("tr");
    row.append(
      createTextCell(firstValue(location, ["allee", "allée", "alley"])),
      createTextCell(firstValue(location, ["rayon", "rack"])),
      createTextCell(firstValue(location, ["case", "slot", "bac"])),
      createTextCell(firstValue(location, ["capacite", "capacité", "capacity"])),
      createTextCell(firstValue(location, ["occupation", "occupe", "occupancy"]))
    );
    tableView.tbody.append(row);
  }
}

async function initializePage() {
  let tableView;
  try {
    const user = await checkAuth();
    if (!user) return;
    const content = renderSidebar(user);
    content.append(createPageHeading("Emplacements et QR Codes"));

    const toolbar = document.createElement("div");
    toolbar.className = "page-toolbar location-toolbar";
    const searchButton = document.createElement("button");
    searchButton.className = "button button-primary page-action";
    searchButton.type = "button";
    searchButton.textContent = "Scanner / Rechercher un article";
    toolbar.append(searchButton);

    tableView = createDataTable(
      ["Allée", "Rayon", "Case", "Capacité", "Occupation"],
      { title: "Emplacements", emptyMessage: "Aucune donnée disponible" }
    );
    content.append(toolbar, tableView.panel);

    const [locationsResult, articlesResult] = await Promise.all([
      supabase.from("emplacements").select("*"),
      supabase.from("articles").select("*")
    ]);

    if (locationsResult.error) {
      throw new Error(`Chargement des emplacements impossible : ${locationsResult.error.message}`);
    }
    if (articlesResult.error) {
      throw new Error(`Chargement des articles impossible : ${articlesResult.error.message}`);
    }
    if (!Array.isArray(locationsResult.data) || !Array.isArray(articlesResult.data)) {
      throw new Error("Les données reçues depuis Supabase ne sont pas au format attendu.");
    }

    renderLocations(tableView, locationsResult.data);
    const dialog = createArticleSearchDialog(content, articlesResult.data);
    searchButton.addEventListener("click", () => dialog.showModal());
  } catch (error) {
    if (tableView) {
      tableView.emptyCell.textContent = `Chargement impossible : ${error.message}`;
      tableView.emptyRow.hidden = false;
    }
    showMessage(error.message);
  }
}

initializePage();
