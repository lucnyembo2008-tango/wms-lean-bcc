import { checkAuth } from "../auth.js";
import { hasManagerRole, renderSidebar } from "../layout.js";
import { renderTablePage, showMessage } from "../utils.js";

async function initializePage() {
  try {
    const user = await checkAuth();
    if (!user) return;
    if (!hasManagerRole(user)) {
      window.location.replace("./dashboard.html");
      return;
    }
    const content = renderSidebar(user);
    renderTablePage(content, {
      title: "Gestion des Utilisateurs",
      actionLabel: "Créer un utilisateur",
      notice: "Seul le Manager peut modifier les rôles.",
      columns: [
        "Nom",
        "Email",
        "Rôle",
        "Statut",
        "Actions"
      ]
    });
  } catch (error) {
    showMessage(error.message);
  }
}

initializePage();
