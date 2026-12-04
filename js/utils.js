export function createPageHeading(title, description = "", level = 1) {
  const header = document.createElement("header");
  const heading = document.createElement(`h${level}`);
  heading.className = "page-heading";
  heading.textContent = title;
  header.append(heading);

  if (description) {
    const paragraph = document.createElement("p");
    paragraph.className = "page-intro";
    paragraph.textContent = description;
    header.append(paragraph);
  }

  return header;
}

export function createDataTable(columns, {
  title = "",
  emptyMessage = "Aucune donnée enregistrée pour le moment."
} = {}) {
  const panel = document.createElement("section");
  panel.className = "table-panel";
  if (title) panel.setAttribute("aria-label", title);
  const tableWrapper = document.createElement("div");
  tableWrapper.className = "table-responsive";
  const table = document.createElement("table");
  table.className = "data-table";
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  for (const column of columns) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = column;
    headerRow.append(cell);
  }

  thead.append(headerRow);
  const tbody = document.createElement("tbody");
  const emptyRow = document.createElement("tr");
  emptyRow.className = "table-empty-row";
  const emptyCell = document.createElement("td");
  emptyCell.colSpan = columns.length;
  emptyCell.textContent = emptyMessage;
  emptyRow.append(emptyCell);
  tbody.append(emptyRow);
  table.append(thead, tbody);
  tableWrapper.append(table);
  panel.append(tableWrapper);
  return { panel, table, tbody, emptyRow, emptyCell };
}

export function createActionDialog(button, actionLabel) {
  const dialog = document.createElement("dialog");
  dialog.className = "app-dialog";
  const dialogHeading = document.createElement("h2");
  dialogHeading.className = "dialog-title";
  dialogHeading.textContent = actionLabel;
  const dialogMessage = document.createElement("p");
  dialogMessage.className = "dialog-message";
  dialogMessage.textContent = "Le formulaire sera disponible prochainement.";
  const closeButton = document.createElement("button");
  closeButton.className = "button button-primary";
  closeButton.type = "button";
  closeButton.textContent = "Fermer";
  closeButton.addEventListener("click", () => dialog.close());
  dialog.append(dialogHeading, dialogMessage, closeButton);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  button.addEventListener("click", () => dialog.showModal());
  return dialog;
}

function getRecordValue(record, fields) {
  let fieldExists = false;
  for (const field of fields) {
    let value = record;
    let exists = true;
    for (const key of field.split(".")) {
      if (!value || typeof value !== "object" ||
          !Object.prototype.hasOwnProperty.call(value, key)) {
        exists = false;
        break;
      }
      value = value[key];
    }
    if (exists) {
      fieldExists = true;
      if (value !== undefined && value !== null && value !== "") {
        return { found: true, value };
      }
    }
  }
  return fieldExists ? { found: true, value: "—" } : { found: false };
}

function formatRecordValue(value, format) {
  if (value === "—") return value;
  if (format === "date") {
    const dateValue = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00`
      : value;
    const date = new Date(dateValue);
    return Number.isNaN(date.getTime())
      ? String(value)
      : new Intl.DateTimeFormat("fr-FR").format(date);
  }
  if (typeof value === "object") {
    const label = value.code_article ?? value.code ?? value.designation ??
      value.nom ?? value.id;
    return label === undefined ? JSON.stringify(value) : String(label);
  }
  return String(value);
}

function statusClass(value) {
  const status = String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/^(anomalie|rejet|refus|rupture|suspendu)/.test(status)) return "is-danger";
  if (/^(valid|recu|approuv|termine|actif|cloture)/.test(status)) return "is-success";
  if (/^(attente|en cours|demande|prepare|propos)/.test(status)) return "is-warning";
  return "is-neutral";
}

function createRowActionDialog(panel) {
  const dialog = document.createElement("dialog");
  dialog.className = "app-dialog";
  const title = document.createElement("h2");
  title.className = "dialog-title";
  title.textContent = "Détails";
  const message = document.createElement("p");
  message.className = "dialog-message";
  message.textContent = "La consultation des détails sera disponible prochainement.";
  const closeButton = document.createElement("button");
  closeButton.className = "button button-primary";
  closeButton.type = "button";
  closeButton.textContent = "Fermer";
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.append(title, message, closeButton);
  panel.append(dialog);
  return dialog;
}

export function populateDataTable(tableView, records, columns, {
  emptyMessage = "Aucune donnée disponible"
} = {}) {
  if (!Array.isArray(records)) {
    throw new Error("Les données reçues depuis Supabase ne sont pas une liste valide.");
  }

  tableView.emptyCell.textContent = emptyMessage;
  tableView.emptyRow.hidden = records.length > 0;
  let actionDialog = null;

  records.forEach((record, rowIndex) => {
    if (!record || typeof record !== "object") {
      throw new Error(`L’enregistrement ${rowIndex + 1} n’est pas valide.`);
    }

    const row = document.createElement("tr");
    for (const column of columns) {
      const cell = document.createElement("td");
      if (column.action) {
        const button = document.createElement("button");
        button.className = "table-row-action";
        button.type = "button";
        button.textContent = "Voir";
        button.setAttribute("aria-label", `Voir l’enregistrement ${rowIndex + 1}`);
        actionDialog ??= createRowActionDialog(tableView.panel);
        button.addEventListener("click", () => actionDialog.showModal());
        cell.append(button);
      } else {
        const result = getRecordValue(record, column.fields);
        if (!result.found) {
          throw new Error(
            `Champ introuvable dans les données Supabase (attendus : ${column.fields.join(", ")}).`
          );
        }
        const value = formatRecordValue(result.value, column.format);
        if (column.badge) {
          const badge = document.createElement("span");
          badge.className = `data-status-badge ${statusClass(value)}`;
          badge.textContent = value;
          cell.append(badge);
        } else {
          cell.textContent = value;
        }
      }
      row.append(cell);
    }
    tableView.tbody.append(row);
  });
}

export function renderTablePage(content, {
  title,
  actionLabel,
  columns,
  searchPlaceholder,
  notice,
  headingLevel = 1
}) {
  const heading = createPageHeading(title, "", headingLevel);
  const toolbar = document.createElement("div");
  toolbar.className = "page-toolbar";

  if (searchPlaceholder) {
    const search = document.createElement("input");
    search.className = "table-search";
    search.type = "search";
    search.placeholder = searchPlaceholder;
    search.setAttribute("aria-label", searchPlaceholder);
    toolbar.append(search);
  }

  const actionButton = document.createElement("button");
  actionButton.className = "button button-primary page-action";
  actionButton.type = "button";
  actionButton.textContent = actionLabel;
  toolbar.append(actionButton);

  const tableView = createDataTable(columns, { title });
  const pageNotice = notice ? document.createElement("p") : null;
  if (pageNotice) {
    pageNotice.className = "page-notice";
    pageNotice.textContent = notice;
    pageNotice.setAttribute("role", "note");
  }
  const dialog = createActionDialog(actionButton, actionLabel);
  content.append(heading);
  if (pageNotice) content.append(pageNotice);
  content.append(toolbar, tableView.panel, dialog);

  if (searchPlaceholder) {
    const search = toolbar.querySelector(".table-search");
    search.addEventListener("input", () => {
      const query = search.value.trim().toLocaleLowerCase("fr");
      const rows = [...tableView.tbody.querySelectorAll("tr:not(.table-empty-row)")];
      let visibleRows = 0;
      for (const row of rows) {
        const matches = row.textContent.toLocaleLowerCase("fr").includes(query);
        row.hidden = !matches;
        if (matches) visibleRows += 1;
      }
      tableView.emptyCell.textContent = query && rows.length && !visibleRows
        ? "Aucun résultat pour cette recherche."
        : "Aucune donnée enregistrée pour le moment.";
      tableView.emptyRow.hidden = Boolean(rows.length && visibleRows);
    });
  }

  return { ...tableView, actionButton, toolbar };
}

export function showMessage(message) {
  let alert = document.querySelector("#global-message");
  if (!alert) {
    alert = document.createElement("p");
    alert.id = "global-message";
    alert.className = "global-message";
    alert.setAttribute("role", "alert");
    document.body.append(alert);
  }
  alert.textContent = message;
  alert.hidden = false;
}
