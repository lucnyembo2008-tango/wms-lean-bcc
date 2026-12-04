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
      title: "Déclassement d'articles",
      actionLabel: "Proposer un article",
      columns: [
        "Article",
        "Motif",
        "Statut",
        "Actions"
      ]
    });
    const { data, error } = await supabase.from("declassements").select("*");
    if (error) throw new Error(`Chargement des déclassements impossible : ${error.message}`);
    populateDataTable(tableView, data, [
      { fields: ["article_code"] },
      { fields: ["motif"] },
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
