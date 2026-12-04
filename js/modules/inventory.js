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
      title: "Inventaires",
      actionLabel: "Lancer un Inventaire",
      columns: [
        "Date",
        "Type",
        "Zone",
        "Écarts constatés",
        "Statut",
        "Actions"
      ]
    });
    const { data, error } = await supabase.from("inventaires").select("*");
    if (error) throw new Error(`Chargement des inventaires impossible : ${error.message}`);
    populateDataTable(tableView, data, [
      { fields: ["created_at"], format: "date" },
      { fields: ["type"] },
      { fields: ["zone"] },
      { fields: ["ecarts"] },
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
