import { checkAuth } from "../auth.js";
import { renderSidebar } from "../layout.js";
import { supabase } from "../supabase-config.js";
import { populateDataTable, renderTablePage, showMessage } from "../utils.js";

async function initializePage() {
  let tableView;
  try {
    const user = await checkAuth();
    if (!user) return;
    const content = renderSidebar(user);
    tableView = renderTablePage(content, {
      title: "Réception d'Articles",
      actionLabel: "Nouvelle Réception",
      columns: [
        "Date",
        "Service demandeur",
        "N° Bon de livraison",
        "Statut",
        "Actions"
      ]
    });
    const { data, error } = await supabase.from("receptions").select("*");
    if (error) throw new Error(`Chargement des réceptions impossible : ${error.message}`);
    populateDataTable(tableView, data, [
      { fields: ["date"], format: "date" },
      { fields: ["service_demandeur"] },
      { fields: ["numero_bon"] },
      { fields: ["statut"], badge: true },
      { action: true }
    ]);
  } catch (error) {
    if (tableView) {
      tableView.emptyCell.textContent = `Chargement impossible : ${error.message}`;
      tableView.emptyRow.hidden = false;
    }
    showMessage(error.message);
  }
}

initializePage();
