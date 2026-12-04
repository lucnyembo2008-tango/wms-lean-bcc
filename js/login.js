import { supabase } from "./supabase-config.js";

const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const passwordInput = document.querySelector("#login-password");
const passwordToggle = document.querySelector("#toggle-password");
const submitButton = loginForm.querySelector('button[type="submit"]');

passwordToggle.addEventListener("click", () => {
  const showPassword = passwordInput.type === "password";
  passwordInput.type = showPassword ? "text" : "password";
  passwordToggle.setAttribute("aria-pressed", String(showPassword));
  passwordToggle.setAttribute(
    "aria-label",
    showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
  );
  passwordInput.focus();
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.hidden = true;
  submitButton.disabled = true;

  const email = loginForm.elements.email.value.trim();
  const password = loginForm.elements.password.value;

  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw error;
    }
    window.location.replace("./dashboard.html");
  } catch (error) {
    loginMessage.textContent = `Connexion impossible : ${error.message}`;
    loginMessage.hidden = false;
    submitButton.disabled = false;
  }
});
