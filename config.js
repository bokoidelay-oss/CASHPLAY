/* ===== RÉGLAGES CASHPLAY — le SEUL fichier que tu modifies =====
   Colle ci-dessous l'adresse et la clé PUBLIQUE de ton projet (Project URL + clé « publishable » ou « anon »).
   Ces deux valeurs sont faites pour être publiques. Ne mets JAMAIS la clé « secret » / « service_role » ici. */
const CONFIG = {
  SUPABASE_URL: "https://ohvbczqlphdjaiecjwfo.supabase.co",         // ex : https://abcdefghijklmnopqrst.supabase.co
  SUPABASE_ANON_KEY: "sb_publishable_BRagFBoWSBiM1gigmZdOwg_2jj74rXk",        // ex : sb_publishable_xxxxx  (ou la clé « anon » qui commence par eyJ)

  siteUrl: "",                        // laisser vide : l'adresse du site (GitHub Pages ou autre) est détectée automatiquement
  licence: "",                        // ← ton numéro de licence (affiché sur l'écran de connexion)
  apk: "",                            // ← quand ton APK est prêt : "telecharger/cashplay.apk"
  prix: [25, 100, 500, 1000, 2500],   // doit rester identique à la liste dans le SQL
  depotMin: 300,                      // valeurs de secours : les vraies valeurs se règlent dans l'administration (Réglages)
  retraitMin: 700,
  fraisRetrait: 5,
  sel: "cashplay!"                    // ne pas modifier : complète le code à 6 chiffres pour en faire un mot de passe sûr
};