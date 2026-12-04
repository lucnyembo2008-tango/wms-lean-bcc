import { checkAuth } from "../auth.js";
import { hasManagerRole, renderSidebar } from "../layout.js";
import { createDataTable, createPageHeading, showMessage } from "../utils.js";

function createSettingsCard(title, description) {
  const card = document.createElement("section");
  card.className = "settings-card";
  const heading = document.createElement("h2");
  heading.className = "panel-title";
  heading.textContent = title;
  const detail = document.createElement("p");
  detail.className = "settings-description";
  detail.textContent = description;
  card.append(heading, detail);
  return card;
}

function renderAdminPage(content) {
  content.append(createPageHeading("Administration Système"));

  const settingsGrid = document.createElement("div");
  settingsGrid.className = "settings-grid";

  const dormancyCard = createSettingsCard(
    "Seuil de dormance (jours)",
    "Définissez après combien de jours sans mouvement un article est considéré comme dormant."
  );
  const dormancyForm = document.createElement("form");
  dormancyForm.className = "dormancy-form";
  const daysLabel = document.createElement("label");
  daysLabel.htmlFor = "dormancy-days";
  daysLabel.textContent = "Nombre de jours";
  const daysInput = document.createElement("input");
  daysInput.id = "dormancy-days";
  daysInput.name = "days";
  daysInput.type = "number";
  daysInput.min = "1";
  daysInput.step = "1";
  daysInput.placeholder = "Saisir un nombre de jours";
  daysInput.required = true;
  const saveButton = document.createElement("button");
  saveButton.className = "button button-primary";
  saveButton.type = "submit";
  saveButton.textContent = "Enregistrer";
  const dormancyMessage = document.createElement("p");
  dormancyMessage.className = "settings-feedback";
  dormancyMessage.setAttribute("role", "status");
  dormancyForm.append(daysLabel, daysInput, saveButton, dormancyMessage);
  dormancyForm.addEventListener("submit", (event) => {
    event.preventDefault();
    dormancyMessage.textContent = "L’enregistrement du paramètre sera disponible prochainement.";
  });
  dormancyCard.append(dormancyForm);

  const backupCard = createSettingsCard(
    "Sauvegarde de la base de données",
    "Téléchargez une sauvegarde lorsque la fonction sera reliée à la base de données."
  );
  const downloadButton = document.createElement("button");
  downloadButton.className = "button button-primary";
  downloadButton.type = "button";
  downloadButton.textContent = "Télécharger les données";
  downloadButton.addEventListener("click", () => {
    window.alert("Le téléchargement des données sera disponible prochainement.");
  });
  backupCard.append(downloadButton);

  const auditCard = createSettingsCard(
    "Journal d'audit",
    "Les événements du système apparaîtront ici lorsqu’ils seront enregistrés."
  );
  auditCard.classList.add("settings-card-wide");
  const auditTable = createDataTable(
    ["Date", "Utilisateur", "Action", "Détails"],
    {
      title: "Journal d'audit",
      emptyMessage: "Aucun événement enregistré pour le moment."
    }
  );
  auditCard.append(auditTable.panel);

  settingsGrid.append(dormancyCard, backupCard, auditCard);
  content.append(settingsGrid);
}

async function initializePage() {
  try {
    const user = await checkAuth();
    if (!user) return;
    if (!hasManagerRole(user)) {
      window.location.replace("./dashboard.html");
      return;
    }
    const content = renderSidebar(user);
    renderAdminPage(content);
  } catch (error) {
    showMessage(error.message);
  }
}

initializePage();
