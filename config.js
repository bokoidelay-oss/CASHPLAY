/* ===== RÉGLAGES CASHPLAY — le SEUL fichier de configuration du site =====
   Colle ci-dessous l'adresse et la clé PUBLIQUE de ton projet (Project URL + clé « publishable » ou « anon »).
   Ces deux valeurs sont faites pour être publiques. Ne mets JAMAIS la clé « secret » / « service_role » ici.
   Licence, lien APK, maintenance, minimums et frais se règlent ensuite dans l'ADMINISTRATION (Réglages) : pas besoin de modifier ce fichier. */
const CONFIG = {
  SUPABASE_URL: "https://ohvbczqlphdjaiecjwfo.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_BRagFBoWSBiM1gigmZdOwg_2jj74rXk",

  siteUrl: "https://cashplay.pages.dev",   // adresse officielle du site. À changer ICI si tu changes de domaine (l'ancienne adresse github.io redirige vers celle-ci)
  licence: "",                        // valeur de secours : la vraie se règle dans l'administration (Réglages)
  apk: "",                            // valeur de secours : la vraie se règle dans l'administration (Réglages)
  prix: [25, 100, 500, 1000, 2500],   // doit rester identique à la liste dans le SQL
  paliers: [700, 1000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 30000],   // paliers de recharge FIXES (un produit Chariow par palier)
  depotMin: 700,                      // valeurs de secours : les vraies valeurs se règlent dans l'administration (Réglages)
  retraitMin: 700,
  fraisRetrait: 5,
  parrainPct: 0.5,
  sel: "cashplay!"                    // ne pas modifier : complète le code à 4 chiffres pour en faire un mot de passe sûr
};
