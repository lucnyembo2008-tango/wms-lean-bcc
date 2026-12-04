import { signOut } from "./auth.js";

const menuItems = [
  { label: "Tableau de bord", href: "dashboard.html", icon: "dashboard" },
  { label: "Stocks", href: "stocks.html", icon: "stocks" },
  { label: "Réception", href: "reception.html", icon: "reception" },
  { label: "Emplacements", href: "emplacements.html", icon: "locations" },
  { label: "Inventaire", href: "inventory.html", icon: "inventory" },
  { label: "Expéditions", href: "shipments.html", icon: "shipments" },
  { label: "Déclassement", href: "declassement.html", icon: "archive" },
  { label: "LEAN", href: "lean.html", icon: "lean" },
  { label: "Rapports", href: "reports.html", icon: "reports" },
  { label: "Utilisateurs", href: "users.html", icon: "users", managerOnly: true },
  { label: "Administration", href: "admin.html", icon: "settings", managerOnly: true }
];

const menuIcons = {
  dashboard: "M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z",
  stocks: "M3 7 12 3l9 4-9 4-9-4Zm0 5 9 4 9-4M3 17l9 4 9-4M12 11v10",
  locations: "M4 4h16v16H4zM4 10h16M10 4v16m6-10v6",
  reception: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  inventory: "M8 4h8l2 2h3v15H3V6h3l2-2Zm-1 7h10m-10 4h10",
  shipments: "M3 6h11v11H3zM14 10h4l3 3v4h-7zM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  archive: "M3 4h18v4H3zM5 8v12h14V8m-9 4h4",
  lean: "m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 12 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z",
  reports: "M4 19V9m5 10V5m5 14v-7m5 7V3",
  users: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m2 3a4 4 0 0 1 3 4v2",
  settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v2m0 14v2m9-9h-2M5 12H3m15.4-6.4-1.4 1.4M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6",
  logout: "M10 17l5-5-5-5m5 5H3m9-9h6a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-6"
};

function isManager(role) {
  return String(role || "").toLowerCase() === "manager";
}

export function renderSidebar(user) {
  const root = document.querySelector("#app-layout");
  const shell = document.createElement("div");
  shell.className = "app-shell";

  const sidebar = document.createElement("aside");
  sidebar.className = "sidebar";
  sidebar.id = "sidebar";

  const brand = document.createElement("a");
  brand.className = "brand sidebar-brand";
  brand.href = "dashboard.html";
  brand.innerHTML = '<span class="brand-mark" aria-hidden="true">W</span><span>WMS LEAN BCC</span>';
  sidebar.append(brand);

  const nav = document.createElement("nav");
  nav.className = "main-nav";
  nav.setAttribute("aria-label", "Navigation principale");
  const caption = document.createElement("p");
  caption.className = "nav-caption";
  caption.textContent = "ESPACE DE TRAVAIL";
  nav.append(caption);

  const manager = isManager(user.role);
  for (const item of menuItems) {
    if (item.managerOnly && !manager) continue;
    const link = document.createElement("a");
    link.className = "nav-link";
    link.href = item.href;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.classList.add("nav-icon");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", menuIcons[item.icon]);
    icon.append(path);
    const label = document.createElement("span");
    label.textContent = item.label;
    link.append(icon, label);
    if (window.location.pathname.endsWith(item.href)) {
      link.setAttribute("aria-current", "page");
    }
    nav.append(link);
  }
  sidebar.append(nav);

  const footer = document.createElement("div");
  footer.className = "sidebar-footer";
  const summary = document.createElement("div");
  summary.className = "user-summary";
  const avatar = document.createElement("div");
  avatar.className = "user-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = user.name.trim().charAt(0).toUpperCase() || "U";
  const details = document.createElement("div");
  details.className = "user-details";
  const name = document.createElement("span");
  name.textContent = user.name;
  const role = document.createElement("span");
  role.className = "user-role";
  role.textContent = user.role || "Utilisateur";
  details.append(name, role);
  summary.append(avatar, details);

  const logoutButton = document.createElement("button");
  logoutButton.className = "logout-button";
  logoutButton.type = "button";
  const logoutIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  logoutIcon.classList.add("nav-icon");
  logoutIcon.setAttribute("viewBox", "0 0 24 24");
  logoutIcon.setAttribute("aria-hidden", "true");
  const logoutPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  logoutPath.setAttribute("d", menuIcons.logout);
  logoutIcon.append(logoutPath);
  const logoutLabel = document.createElement("span");
  logoutLabel.textContent = "Se déconnecter";
  logoutButton.append(logoutIcon, logoutLabel);
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
      await signOut();
      window.location.replace("./login.html");
    } catch (error) {
      logoutButton.disabled = false;
      const message = document.createElement("p");
      message.className = "form-message";
      message.setAttribute("role", "alert");
      message.textContent = `Déconnexion impossible : ${error.message}`;
      footer.append(message);
    }
  });
  footer.append(summary, logoutButton);
  sidebar.append(footer);

  const workspace = document.createElement("div");
  workspace.className = "workspace";
  const topbar = document.createElement("header");
  topbar.className = "topbar";
  const menuToggle = document.createElement("button");
  menuToggle.className = "menu-toggle";
  menuToggle.type = "button";
  menuToggle.setAttribute("aria-label", "Ouvrir le menu");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.textContent = "☰";
  const topbarTitle = document.createElement("span");
  topbarTitle.className = "topbar-title";
  topbarTitle.textContent = "Gestion de stock";
  const topbarUser = document.createElement("span");
  topbarUser.className = "topbar-user";
  topbarUser.textContent = user.name;
  topbar.append(menuToggle, topbarTitle, topbarUser);

  const content = document.createElement("main");
  content.id = "app-content";
  content.className = "app-content";
  content.tabIndex = -1;
  workspace.append(topbar, content);
  shell.append(sidebar, workspace);
  root.replaceChildren(shell);

  menuToggle.addEventListener("click", () => {
    const open = sidebar.classList.toggle("is-open");
    menuToggle.setAttribute("aria-expanded", String(open));
  });
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      sidebar.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
    }
  });

  return content;
}

export function hasManagerRole(user) {
  return isManager(user.role);
}
