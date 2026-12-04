const supabaseUrl = "https://enbtchiebpvowapjihvx.supabase.co";
const supabaseKey = "sb_publishable_beoor9g-eese9LHlSLXDGw_BeXPaTF_";

const supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);

export { supabaseClient as supabase };
