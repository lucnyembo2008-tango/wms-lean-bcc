import { checkAuth } from "../auth.js";
import { renderSidebar } from "../layout.js";
import { supabase } from "../supabase-config.js";
import { renderTablePage, showMessage } from "../utils.js";

function getArticleValue(article, fieldNames) {
  for (const fieldName of fieldNames) {
    if (article[fieldName] !== undefined && article[fieldName] !== null) {
      return article[fieldName];
    }
  }
  return "—";
}

function parseNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatValue(value) {
  if (value === "—") return value;
  if (typeof value === "number") return new Intl.NumberFormat("fr-FR").format(value);
  return String(value);
}

function createArticleActionsDialog(content) {
  const dialog = document.createElement("dialog");
  dialog.className = "app-dialog";
  const title = document.createElement("h2");
  title.className = "dialog-title";
  const message = document.createElement("p");
  message.className = "dialog-message";
  const closeButton = document.createElement("button");
  closeButton.className = "button button-primary";
  closeButton.type = "button";
  closeButton.textContent = "Fermer";
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.append(title, message, closeButton);
  content.append(dialog);
  return {
    open(action, designation) {
      title.textContent = action;
      message.textContent = `${action} sera disponible prochainement pour « ${designation} ».`;
      dialog.showModal();
    }
  };
}

function createQrLabelDialog(content) {
  const dialog = document.createElement("dialog");
  dialog.className = "app-dialog qr-label-dialog";
  const title = document.createElement("h2");
  title.className = "dialog-title";
  title.textContent = "Étiquette QR Code";
  const label = document.createElement("div");
  label.className = "qr-label";
  const codeImage = document.createElement("div");
  codeImage.className = "qr-label-code";
  const codeText = document.createElement("strong");
  codeText.className = "qr-label-article-code";
  const designation = document.createElement("span");
  designation.className = "qr-label-designation";
  label.append(codeImage, codeText, designation);

  const controls = document.createElement("div");
  controls.className = "qr-label-controls";
  const printButton = document.createElement("button");
  printButton.className = "button button-primary";
  printButton.type = "button";
  printButton.textContent = "Imprimer l’étiquette";
  printButton.addEventListener("click", () => window.print());
  const closeButton = document.createElement("button");
  closeButton.className = "button button-secondary";
  closeButton.type = "button";
  closeButton.textContent = "Fermer";
  closeButton.addEventListener("click", () => dialog.close());
  controls.append(printButton, closeButton);

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.append(title, label, controls);
  content.append(dialog);

  return {
    open(code, itemName) {
      if (!code || code === "—") {
        throw new Error("Impossible de générer un QR Code : le code de l’article est manquant.");
      }
      if (typeof window.QRCode !== "function") {
        throw new Error("La librairie QR Code n’est pas disponible. Vérifiez la connexion Internet.");
      }
      codeImage.replaceChildren();
      codeText.textContent = code;
      designation.textContent = itemName === "—" ? "" : itemName;
      new window.QRCode(codeImage, {
        text: code,
        width: 180,
        height: 180,
        colorDark: "#140b24",
        colorLight: "#ffffff",
        correctLevel: window.QRCode.CorrectLevel.M
      });
      dialog.showModal();
    }
  };
}

function appendArticleRow(tbody, article, actionDialog, qrDialog) {
  const row = document.createElement("tr");
  const stock = parseNumber(article.stock_disponible);
  const minimum = parseNumber(article.seuil_min);
  const isOutOfStock = stock === 0;
  const isLowStock = stock !== null && minimum !== null && stock <= minimum;

  if (isOutOfStock) row.classList.add("stock-row-out");
  else if (isLowStock) row.classList.add("stock-row-alert");

  const code = getArticleValue(article, ["code_article", "code", "reference", "sku"]);
  const designation = getArticleValue(article, ["designation", "nom_article", "libelle", "nom"]);
  const family = getArticleValue(article, ["famille", "categorie", "category"]);
  const location = getArticleValue(article, ["emplacement", "localisation", "zone"]);
  const status = isOutOfStock ? "Rupture" : isLowStock ? "Alerte" : "Normal";
  const cells = [
    code,
    designation,
    family,
    stock === null ? "—" : stock,
    minimum === null ? "—" : minimum,
    location,
    status
  ];

  for (const [index, value] of cells.entries()) {
    const cell = document.createElement("td");
    if (index === 6) {
      const badge = document.createElement("span");
      badge.className = `stock-status ${isOutOfStock ? "is-out" : isLowStock ? "is-alert" : "is-normal"}`;
      badge.textContent = status;
      cell.append(badge);
    } else {
      cell.textContent = formatValue(value);
    }
    row.append(cell);
  }

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "table-row-actions";
  const itemName = formatValue(designation);
  const rowActions = [
    { label: "Voir" },
    { label: "Modifier" },
    { label: "QR", isQr: true },
    { label: "Supprimer" }
  ];
  for (const action of rowActions) {
    const button = document.createElement("button");
    button.className = action.isQr
      ? "table-row-action qr-row-action"
      : "table-row-action";
    button.type = "button";
    button.textContent = action.label;
    button.setAttribute(
      "aria-label",
      action.isQr ? `Générer QR Code : ${itemName}` : `${action.label} : ${itemName}`
    );
    if (action.isQr) button.title = "Générer le QR Code de l’article";
    button.addEventListener("click", () => {
      if (action.isQr) {
        try {
          qrDialog.open(formatValue(code), itemName);
        } catch (error) {
          showMessage(error.message);
        }
        return;
      }
      actionDialog.open(action.label, itemName);
    });
    actions.append(button);
  }
  actionsCell.append(actions);
  row.append(actionsCell);
  tbody.append(row);
}

async function initializePage() {
  try {
    const user = await checkAuth();
    if (!user) return;
    const content = renderSidebar(user);
    const tableView = renderTablePage(content, {
      title: "Gestion des Stocks",
      actionLabel: "Nouvel Article",
      searchPlaceholder: "Rechercher un article...",
      columns: [
        "Code",
        "Désignation",
        "Famille",
        "Stock",
        "Seuil",
        "Emplacement",
        "Statut",
        "Actions"
      ]
    });
    const actionDialog = createArticleActionsDialog(content);
    const qrDialog = createQrLabelDialog(content);
    const { data: articles, error } = await supabase.from("articles").select("*");
    if (error) {
      throw new Error(`Chargement des articles impossible : ${error.message}`);
    }
    if (!Array.isArray(articles)) {
      throw new Error("La réponse de la table articles n’est pas une liste valide.");
    }

    tableView.emptyRow.hidden = articles.length > 0;
    for (const article of articles) {
      appendArticleRow(tableView.tbody, article, actionDialog, qrDialog);
    }
  } catch (error) {
    showMessage(error.message);
  }
}

initializePage();
