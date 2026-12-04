import { checkAuth } from "../auth.js";
import { renderSidebar } from "../layout.js";
import { supabase } from "../supabase-config.js";
import {
  createActionDialog,
  createPageHeading,
  populateDataTable,
  renderTablePage,
  showMessage
} from "../utils.js";

const leanSections = [
  {
    id: "vsm",
    label: "VSM",
    actionLabel: "Créer une VSM"
  },
  {
    id: "audit-5s",
    label: "Audit 5S",
    table: "audits_5s",
    actionLabel: "Nouvel Audit 5S",
    columns: ["Zone", "Score", "Date"],
    dataColumns: [
      { fields: ["zone", "emplacement"] },
      { fields: ["score", "score_5s", "note"] },
      { fields: ["date_audit", "date", "created_at"], format: "date" }
    ]
  },
  {
    id: "standardisation",
    label: "Standardisation",
    table: "standards",
    actionLabel: "Nouveau Standard",
    columns: ["Titre", "Catégorie", "Statut"],
    dataColumns: [
      { fields: ["titre", "title", "nom_standard"] },
      { fields: ["categorie", "category"] },
      { fields: ["statut", "status"], badge: true }
    ]
  },
  {
    id: "kaizen",
    label: "Kaizen",
    table: "kaizen",
    actionLabel: "Nouvelle Action Kaizen",
    columns: ["Problème", "Statut"],
    dataColumns: [
      { fields: ["probleme", "probleme_identifie", "probleme_description", "titre", "description"] },
      { fields: ["statut", "status"], badge: true }
    ]
  },
  {
    id: "learning",
    label: "Espace d’apprentissage"
  }
];

const learningTutorials = [
  {
    title: "Guide du Magasinier : Comment scanner un QR code",
    description: "Ouvrez Emplacements, choisissez « Scanner / Rechercher un article », puis scannez son étiquette QR. Si le scan n’est pas disponible, recherchez l’article par code, désignation ou numéro de série."
  },
  {
    title: "Guide du Manager : Comment valider un inventaire",
    description: "Vérifiez les quantités comptées et les écarts constatés, comparez-les au stock attendu, puis confirmez la validation selon la procédure de votre équipe."
  },
  {
    title: "Comprendre le Lean Management : les 5S",
    description: "Les 5S consistent à trier, ranger, nettoyer, standardiser et maintenir les bonnes pratiques. L’objectif est de rendre le poste de travail plus sûr, clair et efficace."
  },
  {
    title: "Comprendre le Kaizen",
    description: "Le Kaizen est une démarche d’amélioration continue : identifier un problème, proposer une petite amélioration, la tester, mesurer son résultat et partager ce qui fonctionne."
  }
];

function renderLearningPanel(panel) {
  panel.append(createPageHeading("Espace d’apprentissage", "", 2));
  const grid = document.createElement("div");
  grid.className = "lean-learning-grid";
  grid.setAttribute("aria-label", "Tutoriels et guides");

  const dialog = document.createElement("dialog");
  dialog.className = "app-dialog";
  const title = document.createElement("h2");
  title.className = "dialog-title";
  const description = document.createElement("p");
  description.className = "dialog-message";
  const closeButton = document.createElement("button");
  closeButton.className = "button button-primary";
  closeButton.type = "button";
  closeButton.textContent = "Fermer";
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.append(title, description, closeButton);

  for (const tutorial of learningTutorials) {
    const card = document.createElement("button");
    card.className = "report-card learning-card";
    card.type = "button";
    const cardTitle = document.createElement("span");
    cardTitle.className = "report-card-title";
    cardTitle.textContent = tutorial.title;
    const cardDescription = document.createElement("span");
    cardDescription.className = "report-card-description";
    cardDescription.textContent = "Ouvrir le tutoriel";
    card.append(cardTitle, cardDescription);
    card.addEventListener("click", () => {
      title.textContent = tutorial.title;
      description.textContent = tutorial.description;
      dialog.showModal();
    });
    grid.append(card);
  }

  panel.append(grid, dialog);
}

function renderLeanPage(content) {
  content.append(createPageHeading("Noyau Lean Management"));

  const tabs = document.createElement("div");
  tabs.className = "lean-tabs";
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Outils Lean");

  const panels = [];
  const tableViews = {};
  leanSections.forEach((section, index) => {
    const tabId = `lean-tab-${section.id}`;
    const panelId = `lean-panel-${section.id}`;
    const tab = document.createElement("button");
    tab.className = "lean-tab";
    tab.type = "button";
    tab.id = tabId;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panelId);
    tab.setAttribute("aria-selected", String(index === 0));
    tab.tabIndex = index === 0 ? 0 : -1;
    tab.textContent = section.label;
    tabs.append(tab);

    const panel = document.createElement("section");
    panel.className = "lean-tab-panel";
    panel.id = panelId;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tabId);
    panel.tabIndex = 0;
    panel.hidden = index !== 0;
    if (section.id === "vsm") {
      panel.append(createPageHeading("Suivi VSM", "", 2));
      const card = document.createElement("section");
      card.className = "settings-card lean-vsm-card";
      const description = document.createElement("p");
      description.className = "settings-description";
      description.textContent = "Aucune table VSM n’est configurée. La cartographie pourra être ajoutée ici.";
      card.append(description);
      const actionButton = document.createElement("button");
      actionButton.className = "button button-primary page-action";
      actionButton.type = "button";
      actionButton.textContent = section.actionLabel;
      const dialog = createActionDialog(actionButton, section.actionLabel);
      card.append(actionButton, dialog);
      panel.append(card);
    } else if (section.id === "learning") {
      renderLearningPanel(panel);
    } else {
      const tableView = renderTablePage(panel, {
        title: `Suivi ${section.label}`,
        headingLevel: 2,
        actionLabel: section.actionLabel,
        columns: section.columns
      });
      tableView.emptyCell.textContent = "Aucune donnée disponible";
      tableViews[section.id] = tableView;
    }
    panels.push({ tab, panel });

    tab.addEventListener("click", () => selectTab(index));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      const nextIndex = (index + direction + panels.length) % panels.length;
      selectTab(nextIndex);
      panels[nextIndex].tab.focus();
    });
  });

  function selectTab(selectedIndex) {
    panels.forEach(({ tab, panel }, index) => {
      const selected = index === selectedIndex;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panel.hidden = !selected;
    });
  }

  content.append(tabs, ...panels.map(({ panel }) => panel));
  return tableViews;
}

async function initializePage() {
  try {
    const user = await checkAuth();
    if (!user) return;
    const content = renderSidebar(user);
    const tableViews = renderLeanPage(content);
    const sections = leanSections.filter((section) => section.table);
    const errors = await Promise.all(sections.map(async (section) => {
      const tableView = tableViews[section.id];
      try {
        const { data, error } = await supabase.from(section.table).select("*");
        if (error) throw new Error(error.message);
        populateDataTable(tableView, data, section.dataColumns, {
          emptyMessage: "Aucune donnée disponible"
        });
        return null;
      } catch (error) {
        tableView.emptyCell.textContent = `Chargement impossible : ${error.message}`;
        tableView.emptyRow.hidden = false;
        return `${section.label} : ${error.message}`;
      }
    }));
    const failedTables = errors.filter(Boolean);
    if (failedTables.length) showMessage(failedTables.join(" | "));
  } catch (error) {
    showMessage(error.message);
  }
}

initializePage();
