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
      title: "Expéditions Provinciales",
      actionLabel: "Nouvelle Demande",
      columns: [
        "N° Document",
        "Service / Succursale destinataire",
        "Province",
        "Statut",
        "Actions"
      ]
    });
    const { data, error } = await supabase.from("expeditions").select("*");
    if (error) throw new Error(`Chargement des expéditions impossible : ${error.message}`);
    populateDataTable(tableView, data, [
      { fields: ["numero"] },
      { fields: ["destination"] },
      { fields: ["province"] },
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
