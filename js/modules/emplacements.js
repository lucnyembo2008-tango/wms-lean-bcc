import { checkAuth } from "../auth.js";
import { renderSidebar } from "../layout.js";
import { supabase } from "../supabase-config.js";
import {
  createActionDialog,
  createDataTable,
  createPageHeading,
  showMessage
} from "../utils.js";

function firstValue(record, fields) {
  for (const field of fields) {
    const value = record[field];
    if (value !== undefined && value !== null && value !== "") return String(value);
  }
  return "—";
}

function appendLocationRows(tableView, locations) {
  tableView.emptyCell.textContent = "Aucune donnée disponible";
  tableView.emptyRow.hidden = locations.length > 0;
  for (const location of locations) {
    const aisle = firstValue(location, ["allee"]);
    const rack = firstValue(location, ["rayon"]);
    const bin = firstValue(location, ["case_num"]);
    const address = firstValue(location, ["adresse_complete"]) !== "—"
      ? firstValue(location, ["adresse_complete"])
      : [aisle, rack, bin].every((part) => part !== "—")
        ? `${aisle}-${rack}-${bin}`
        : "—";
    const row = document.createElement("tr");
    for (const value of [
      aisle,
      rack,
      bin,
      address,
      firstValue(location, ["occupation"])
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    tableView.tbody.append(row);
  }
}

function createCameraDialog(content) {
  const dialog = document.createElement("dialog");
  dialog.className = "app-dialog location-camera-dialog";
  const heading = document.createElement("h2");
  heading.className = "dialog-title";
  heading.textContent = "Scanner un code QR";
  const frame = document.createElement("div");
  frame.className = "qr-camera-frame";
  frame.setAttribute("aria-hidden", "true");
  const scanLine = document.createElement("span");
  scanLine.className = "qr-camera-scan-line";
  frame.append(scanLine);
  const message = document.createElement("p");
  message.className = "location-camera-message";
  message.setAttribute("role", "status");
  message.textContent = "Recherche par QR Code...";
  const closeButton = document.createElement("button");
  closeButton.className = "button button-primary";
  closeButton.type = "button";
  closeButton.textContent = "Fermer";
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.append(heading, frame, message, closeButton);
  content.append(dialog);
  return dialog;
}

async function initializePage() {
  let tableView;
  try {
    const user = await checkAuth();
    if (!user) return;
    const content = renderSidebar(user);
    content.append(createPageHeading("Gestion des Emplacements"));

    const toolbar = document.createElement("div");
    toolbar.className = "page-toolbar location-toolbar";
    const createButton = document.createElement("button");
    createButton.className = "button button-primary page-action";
    createButton.type = "button";
    createButton.textContent = "Nouvel Emplacement";
    const createDialog = createActionDialog(createButton, "Nouvel Emplacement");
    toolbar.append(createButton);

    const scanButton = document.createElement("button");
    scanButton.className = "button button-primary location-scan-button";
    scanButton.type = "button";
    scanButton.textContent = "Scanner un code QR";
    const cameraDialog = createCameraDialog(content);
    scanButton.addEventListener("click", () => cameraDialog.showModal());

    tableView = createDataTable(
      ["Allée", "Rayon", "Case", "Adresse complète (ex: A1-R2-C3)", "Occupation"],
      { title: "Emplacements", emptyMessage: "Aucune donnée disponible" }
    );
    content.append(toolbar, createDialog, scanButton, tableView.panel);

    const { data: locations, error } = await supabase.from("emplacements").select("*");
    if (error) {
      throw new Error(`Chargement des emplacements impossible : ${error.message}`);
    }
    if (!Array.isArray(locations)) {
      throw new Error("La réponse de la table emplacements n’est pas une liste valide.");
    }
    appendLocationRows(tableView, locations);
  } catch (error) {
    if (tableView) {
      tableView.emptyCell.textContent = `Chargement impossible : ${error.message}`;
      tableView.emptyRow.hidden = false;
    }
    showMessage(error.message);
  }
}

initializePage();
