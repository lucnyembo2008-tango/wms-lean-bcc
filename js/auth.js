import { supabase } from "./supabase-config.js";

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(`Déconnexion impossible : ${error.message}`);
  }
}

export async function checkAuth() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new Error(`Vérification de la session impossible : ${sessionError.message}`);
  }

  const user = sessionData.session?.user;
  if (!user) {
    window.location.replace("./login.html");
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError) {
    throw new Error(`Récupération du profil impossible : ${profileError.message}`);
  }

  if (profile.active === false) {
    await signOut();
    window.location.replace("./login.html");
    return null;
  }

  return {
    ...profile,
    id: user.id,
    uid: user.id,
    email: user.email,
    name: profile.name || user.user_metadata?.full_name || user.email || "Utilisateur"
  };
}
