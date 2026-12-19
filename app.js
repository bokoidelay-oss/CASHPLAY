/* CASHPLAY — logique de l'application. Aucun texte ici : tout est dans index.html */
const $ = id => document.getElementById(id);
const $$ = s => document.querySelectorAll(s);
const T = (k, v = {}) => { const e = document.querySelector(`#textes [data-k="${k}"]`); let s = e ? e.textContent.trim() : k; for (const x in v) s = s.split('{' + x + '}').join(v[x]); return s };
const TPL = (id, v = {}) => { let s = $(id).innerHTML; for (const x in v) s = s.split('{{' + x + '}}').join(v[x]); return s };
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const F = n => Number(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ') + ' ' + T('devise');
const fmtTel = v => String(v || '').replace(/\D/g, '').replace(/^226/, '').slice(0, 8).replace(/(\d{2})(?=\d)/g, '$1 ');
const tel = s => String(s || '').replace(/\D/g, '').replace(/^226/, '');
const emailDe = t => `226${t}@cashplay.app`;
const mdpDe = code => code + CONFIG.sel;                       // code à 4 chiffres → mot de passe de 13 caractères
const vib = p => { try { navigator.vibrate && navigator.vibrate(p) } catch (e) {} };
const ECRANS = ['s-accueil', 's-tickets', 's-portefeuille', 's-profil'];
const SITE = (CONFIG.siteUrl || (location.origin + location.pathname.replace(/[^/]*$/, ''))).replace(/\/$/, '');   // détection automatique (fonctionne sur GitHub Pages, même dans un sous-dossier)
if (window.top !== window.self) { try { void window.top.location.hostname } catch (e) { window.top.location = window.self.location } }   // anti-« clickjacking » (cadre venant d'un autre site)
const alea = (a, b) => a + Math.random() * (b - a);

/* Ancienne adresse (github.io) : on renvoie vers l'adresse officielle définie dans config.js (siteUrl) */
if (CONFIG.siteUrl && /\.github\.io$/.test(location.hostname)) location.replace(CONFIG.siteUrl.replace(/\/$/, '') + '/' + location.search + location.hash);
let sb = null, P = null, tickets = [], acts = [], notifs = [], panier = {}, courant = null, occupe = false, affiche = 0, evInstall = null, pile = [], tUser = null, nonLus = 0, STOR = null, minOr = null;
let cacher = localStorage.getItem('cp_cache') === '1';
let FILT = {}; try { FILT = JSON.parse(localStorage.getItem('cp_filtres') || '{}') || {} } catch (e) { FILT = {} }     // informations à masquer : tout est coché tant que le joueur n'a rien décoché
const mk = k => cacher && FILT[k] !== false;                                                                           // true = cette information est masquée
let palierSel = null, sancVu = false, sigRendu = '', selNotifs = false, actMenuId = null;
let fil = { total: 0, valides: 0, tickets_gratuits: 0, bonus_total: 0 };
let R = { ticket_or_actif: false, whatsapp_actif: false, whatsapp_lien: null, whatsapp_version: '0', frais_retrait_pct: CONFIG.fraisRetrait, retrait_min: CONFIG.retraitMin, depot_min: CONFIG.depotMin,
  parrain_pct: CONFIG.parrainPct, retrait_plafond_jour: 25000, retraits_ouverts: false, bienvenue_actif: true, maintenance_actif: false, maintenance_msg: '', licence: '', apk: '', tickets_off: [], paliers_off: [], or_filleuls: 30, or_recharges: 3000, bienvenue_nb: 2 };
const maj = (id, html) => { const el = $(id); if (!el || el._h === html) return; const sl = el.scrollLeft; el.innerHTML = html; el._h = html; el.scrollLeft = sl };   // ne reconstruit que ce qui change (plus fluide, garde la position du défilement)
const motifTxt = m => { const t = T('motif_' + m); return t === 'motif_' + m ? m : t };                                                                        // motif prédéfini, ou texte libre écrit par l'équipe
const suspendu = () => !!P && (P.statut_compte === 'banni' || (P.statut_compte === 'suspendu' && (!P.sanction_fin || new Date(P.sanction_fin) > new Date())));
const refuseSiSuspendu = () => suspendu() ? (toast(T(P.statut_compte === 'banni' ? 'e_COMPTE_BANNI' : 'e_COMPTE_SUSPENDU')), true) : false;
const nf = n => Number(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ');
const lier = t => esc(t).replace(/https?:\/\/(?:(?!&(?:quot|#39|lt|gt);)[^\s<])+/g, m => { const f = m.match(/[.,;:!?)\]]+$/), fin = f ? f[0] : '', u = fin ? m.slice(0, -fin.length) : m; return `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>${fin}` });   // liens http(s) cliquables
const fraisDe = m => Math.floor((m * R.frais_retrait_pct + 99) / 100);                        // même arrondi que le serveur
const maxRetrait = r => { let m = Math.floor(r / (1 + R.frais_retrait_pct / 100)); while (m > 0 && m + fraisDe(m) > r) m--; return Math.max(0, m) };

/* ---------- Connexion au serveur (adresse + clé publique lues dans config.js) ---------- */
let codeCfg = '';   // C1 = config.js non rempli, C2 = bibliothèque non chargée, C3 = adresse/clé mal écrites, C4 = autre
const cfgOk = () => /^https:\/\/[^\s/]+\.[^\s/]+\/?$/.test((CONFIG.SUPABASE_URL || '').trim()) && (CONFIG.SUPABASE_ANON_KEY || '').trim().length > 30;
try {
  const u = (CONFIG.SUPABASE_URL || '').trim(), k = (CONFIG.SUPABASE_ANON_KEY || '').trim();
  if (!u || !k || /COLLE_ICI/i.test(u + k)) codeCfg = 'C1';
  else if (typeof supabase === 'undefined') codeCfg = 'C2';
  else if (!cfgOk()) codeCfg = 'C3';
  else sb = supabase.createClient(u.replace(/\/$/, ''), k);
} catch (e) { sb = null; codeCfg = 'C4' }
const errCfg = () => T('err_config') + (codeCfg ? ' [' + codeCfg + ']' : '');
appliquerReglages();
/* Réglages publics (lus dans la base) : maintenance, licence, minimums, paliers… — utilisables même avant la connexion */
async function chargerReglages() { try { const rg = await sb.rpc('reglages_publics'); if (rg.data) R = { ...R, ...rg.data } } catch (e) {} appliquerReglages() }
function appliquerReglages() {
  const lic = R.licence || CONFIG.licence; $('t-licence').textContent = lic ? T('licence_avec', { n: lic }) : T('licence_sans');
  $('maintenance').classList.toggle('vu', !!R.maintenance_actif); $('maint-msg').textContent = R.maintenance_msg || T('maint_defaut');
  $$('.js-pct').forEach(e => e.textContent = String(R.parrain_pct).replace('.', ',')); $$('.js-depot-min').forEach(e => e.textContent = nf(R.depot_min)); $$('.js-plafond').forEach(e => e.textContent = nf(R.retrait_plafond_jour));
  const b = $('opp-bienv-off'); if (b) b.style.display = R.bienvenue_actif ? 'none' : 'inline-block';
  $$('.js-or-fil').forEach(e => e.textContent = R.or_filleuls); $$('.js-or-rec').forEach(e => e.textContent = nf(R.or_recharges)); $$('.js-bienv-nb').forEach(e => e.textContent = R.bienvenue_nb);
  $$('.js-frais').forEach(e => e.textContent = R.frais_retrait_pct); $$('.js-retrait-min').forEach(e => e.textContent = nf(R.retrait_min))
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const fin = () => $('chargement').classList.add('fini');
setTimeout(() => { fin(); if (!P) $('auth').classList.add('actif') }, 15000);       // sécurité réseau très lent : le chargement n'est jamais levé avant que la session soit connue
window.addEventListener('error', () => fin());

/* ---------- Noël : seul le bonnet sur la carte Solde, du 1er décembre au 1er janvier ---------- */
function initNoel() { const d = new Date(), m = d.getMonth(), j = d.getDate(); if (m === 11 || (m === 0 && j === 1)) document.body.classList.add('noel') }

/* ---------- Interface ---------- */
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('vu'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('vu'), 3200) }
function ouvrir(id) { $(id).classList.add('ouvert') }
function fermer(id) { $(id).classList.remove('ouvert') }
document.addEventListener('click', e => {                      // toucher à côté d'une fenêtre = la fermer
  const m = e.target; if (m.classList && m.classList.contains('modal') && m.id !== 'm-username') { if (m.id === 'm-gratter') fermerGratter(); else if (m.id === 'm-wa-invite') plusTardWA(); else fermer(m.id) }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') $$('.modal.ouvert').forEach(m => { if (m.id === 'm-wa-invite') plusTardWA(); else if (m.id !== 'm-username') fermer(m.id) }) });
function basculer(ins) { $('f-connexion').style.display = ins ? 'none' : 'block'; $('f-inscription').style.display = ins ? 'block' : 'none'; $('seg-c').classList.toggle('on', !ins); $('seg-i').classList.toggle('on', ins) }
function go(id, memoriser = true) {
  const cur = document.querySelector('.ecran.actif');
  if (memoriser && cur && cur.id !== id && cur.id !== 'auth') pile.push(cur.id);
  $$('.ecran').forEach(e => e.classList.remove('actif')); $(id).classList.add('actif');
  const tab = (id === 's-parametres' || id === 's-chat') ? 's-profil' : id;
  $$('.nav button').forEach(b => b.classList.toggle('on', b.dataset.s === tab));
  $('nav').style.setProperty('--i', Math.max(0, ECRANS.indexOf(tab)));
  rendre(); scrollTo({ top: 0, behavior: 'instant' })
}
function navTo(id) { pile = id === 's-accueil' ? [] : ['s-accueil']; go(id, false) }
function retour() { go(pile.pop() || 's-accueil', false) }
function theme(t) { document.body.classList.toggle('sombre', t === 'sombre'); localStorage.setItem('cp_theme', t); $('p-theme').value = t }
theme(localStorage.getItem('cp_theme') || 'clair');
const ilya = d => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? T('ilya_now') : m < 60 ? T('ilya_min', { n: m }) : m < 1440 ? T('ilya_h', { n: Math.round(m / 60) }) : T('ilya_j', { n: Math.round(m / 1440) }) };
function msgErreur(e) {
  const m = ((e && e.message) || '').trim();
  if (/registered|already/i.test(m)) return T('err_existe');
  if (/database error/i.test(m)) return T('err_inscription');
  if (/fetch|network|load failed/i.test(m)) return T('err_reseau');
  const mp = m.match(/^PLAFOND_JOUR\|(\d+)\|(\d+)/); if (mp) return T('e_plafond', { max: F(mp[1]), reste: F(mp[2]) });
  if (document.querySelector(`#textes [data-k="e_${m}"]`)) return T('e_' + m);
  console.error('CASHPLAY erreur :', e); return T('e_INCONNUE')
}
const age = d => { const n = new Date(), b = new Date(d); let a = n.getFullYear() - b.getFullYear(); const m = n.getMonth() - b.getMonth(); if (m < 0 || (m === 0 && n.getDate() < b.getDate())) a--; return a };
function compter(vers) {
  const el = $$('.js-solde'), de = affiche, t0 = performance.now();
  if (mk('solde')) { el.forEach(e => e.textContent = T('solde_cache')); affiche = vers; return }
  const pas = t => { const k = Math.min(1, (t - t0) / 800), v = Math.round(de + (vers - de) * (1 - Math.pow(1 - k, 3))); if (mk('solde')) return; el.forEach(e => e.textContent = F(v)); if (k < 1) requestAnimationFrame(pas) };
  affiche = vers; requestAnimationFrame(pas)
}
/* Bouton « en cours » : voile blanc + trois points qui rebondissent, et protection contre les doubles clics */
async function avec(btn, fn) {
  if (!btn) return fn(); if (btn.disabled) return;
  btn.disabled = true; btn.classList.add('charge'); btn.insertAdjacentHTML('beforeend', '<span class="pts"><i></i><i></i><i></i></span>');
  try { return await fn() } finally { btn.disabled = false; btn.classList.remove('charge'); const p = btn.querySelector('.pts'); if (p) p.remove() }
}
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.btn,.rap,.act,.gratter,.panier button,.pas button,.store,.wa-btn'); if (!el || el.disabled) return;
  const r = el.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2, o = document.createElement('span');
  o.className = 'onde'; o.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  el.appendChild(o); setTimeout(() => o.remove(), 700); vib(8)
});
document.addEventListener('input', e => { if (e.target.tagName === 'INPUT' && e.target.closest('.tel')) e.target.value = fmtTel(e.target.value) });
/* ---------- Installation de l'application ---------- */
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (standalone) $$('.js-install-btn').forEach(e => e.style.display = 'none');
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); evInstall = e });
window.addEventListener('appinstalled', () => { evInstall = null; $$('.js-install-btn').forEach(e => e.style.display = 'none') });
function ouvrirIntro() { $('intro').classList.remove('vu'); void $('intro').offsetWidth; $('intro').classList.add('vu') }
function fermerIntro() { localStorage.setItem('cp_intro', '1'); $('intro').classList.remove('vu') }
async function installerAndroid() {
  if (R.apk || CONFIG.apk) { location.href = R.apk || CONFIG.apk; return }
  if (evInstall) { evInstall.prompt(); await evInstall.userChoice; evInstall = null; return }
  ouvrir('m-install')
}
function installerIOS() { ouvrir('m-ios') }

/* ---------- Test technique (visible seulement avec ?diag=1) ---------- */
async function diagnostic() {
  const d = $('diag'), u = (CONFIG.SUPABASE_URL || '').trim(), k = (CONFIG.SUPABASE_ANON_KEY || '').trim(), l = [];
  d.textContent = '…'; l.push(T('diag_source') + ' config.js'); l.push(T('diag_url') + ' ' + (u || '—'));
  l.push(T('diag_cle') + ' ' + (k ? k.slice(0, 14) + '… (' + k.length + ')' : '—'));
  try { const r = await fetch(u.replace(/\/+$/, '') + '/auth/v1/health', { headers: { apikey: k } }); l.push(T('diag_rep') + ' ' + r.status) } catch (e) { l.push(T('diag_echec') + ' ' + e.message) }
  d.textContent = l.join('\n')
}

/* ---------- Nom d'utilisateur ---------- */
function nettoyer(el) { el.value = el.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20); return el.value }
function verifier(champ, etat) {
  const v = nettoyer($(champ)), s = $(etat); clearTimeout(tUser);
  if (v.length < 3) { s.textContent = T('user_court'); s.className = 'etat-user'; return }
  s.textContent = '…'; s.className = 'etat-user';
  tUser = setTimeout(async () => {
    if (!sb) return; const { data } = await sb.rpc('nom_utilisateur_libre', { p: v });
    if ($(champ).value !== v) return; s.textContent = data ? T('user_libre') : T('user_pris'); s.className = 'etat-user ' + (data ? 'ok' : 'ko')
  }, 400)
}
const verifUser = () => verifier('i-user', 'i-user-etat');
const verifUser2 = () => verifier('u-user', 'u-user-etat');
async function validerUsername(b) {
  await avec(b, async () => {
    const { error } = await sb.rpc('definir_username', { p_username: $('u-user').value });
    if (error) return toast(msgErreur(error));
    fermer('m-username'); await charger(); toast(T('user_libre'))
  })
}

/* ---------- Compte : numéro → code secret (clavier numérique) ---------- */
const codeFaible = c => /^(\d)\1{3}$/.test(c) || /^(\d\d)\1$/.test(c) || '0123456789'.includes(c) || '9876543210'.includes(c);
const connecter = (t, code) => sb.auth.signInWithPassword({ email: emailDe(t), password: mdpDe(code) });
async function connexion(e) {
  e.preventDefault(); const err = $('c-err'); err.textContent = '';
  return avec(e.submitter || document.querySelector('#f-connexion .btn'), async () => {
    if (!sb) return err.textContent = errCfg(), false;
    const t = tel($('c-tel').value); if (t.length !== 8) return err.textContent = T('err_tel'), false;
    const mig = await sb.rpc('pin_a_migrer', { p_tel: t }); if (mig.error) return err.textContent = msgErreur(mig.error), false;
    if (mig.data === true) return etapeAncienCode(t), false;                                    // ancien compte (code à 6 chiffres) : migration obligatoire
    PIN.ouvrir({ titre: T('pin_entrez'), bouton: T('pin_connecter'), longueur: 4, onRetour: () => PIN.fermer(),
      onValider: async code => {
        const { error } = await connecter(t, code);
        if (error) return { erreur: /fetch|network/i.test(error.message) ? msgErreur(error) : T('err_login') };
        await demarrer()
      } });
    return false
  })
}
/* Migration : ancien code (6 chiffres) → nouveau code (4 chiffres) créé et confirmé, avant toute entrée dans l'application */
function etapeAncienCode(t) {
  PIN.ouvrir({ titre: T('pin_ancien'), sous: T('pin_ancien_sous'), bouton: T('pin_continuer'), longueur: 6, onRetour: () => PIN.fermer(),
    onValider: async code => {
      const { error } = await connecter(t, code);
      if (error) return { erreur: /fetch|network/i.test(error.message) ? msgErreur(error) : T('err_login') };
      etapeNouveauCode()
    } })
}
function etapeNouveauCode() {
  const abandon = async () => { await sb.auth.signOut(); PIN.fermer() };
  PIN.ouvrir({ titre: T('pin_nouveau'), sous: T('pin_creer_sous'), bouton: T('pin_continuer'), longueur: 4, onRetour: abandon,
    onValider: premier => {
      if (codeFaible(premier)) return { erreur: T('pin_faible') };
      PIN.ouvrir({ titre: T('pin_confirmer'), bouton: T('pin_valider'), longueur: 4, onRetour: etapeNouveauCode,
        onValider: async second => {
          if (second !== premier) return { erreur: T('pin_diff') };
          const r = await sb.auth.updateUser({ password: mdpDe(second) }); if (r.error) return { erreur: msgErreur(r.error) };
          const m = await sb.rpc('marquer_pin4'); if (m.error) return { erreur: msgErreur(m.error) };
          await demarrer()
        } })
    } })
}
function changerCode() {                                                                       // Paramètres : code actuel → nouveau code → confirmation
  PIN.ouvrir({ titre: T('pin_actuel'), bouton: T('pin_continuer'), longueur: 4, onRetour: () => PIN.fermer(),
    onValider: async actuel => { const v = await connecter(P.telephone, actuel); if (v.error) return { erreur: T('pin_incorrect') }; codeNeuf(actuel) } })
}
function codeNeuf(actuel) {
  PIN.ouvrir({ titre: T('pin_nouveau'), sous: T('pin_creer_sous'), bouton: T('pin_continuer'), longueur: 4, onRetour: changerCode,
    onValider: premier => {
      if (codeFaible(premier)) return { erreur: T('pin_faible') };
      if (premier === actuel) return { erreur: T('pin_identique') };
      PIN.ouvrir({ titre: T('pin_confirmer'), bouton: T('pin_valider'), longueur: 4, onRetour: () => codeNeuf(actuel),
        onValider: async second => {
          if (second !== premier) return { erreur: T('pin_diff') };
          const r = await sb.auth.updateUser({ password: mdpDe(second) }); if (r.error) return { erreur: msgErreur(r.error) };
          toast(T('pin_change_ok'))
        } })
    } })
}
async function inscription(e) {
  e.preventDefault(); const err = $('i-err'); err.textContent = '';
  return avec(e.submitter || document.querySelector('#f-inscription .btn'), async () => {
    if (!sb) return err.textContent = errCfg(), false;
    const t = tel($('i-tel').value), u = nettoyer($('i-user'));
    if (u.length < 3) return err.textContent = T('user_court'), false;
    if (age($('i-naiss').value) < 18) return err.textContent = T('err_age'), false;
    if (t.length !== 8) return err.textContent = T('err_tel'), false;
    if (!$('i-cgu').checked) return err.textContent = T('err_cgu'), false;
    const libre = await sb.rpc('nom_utilisateur_libre', { p: u });
    if (libre.error) return err.textContent = msgErreur(libre.error), false;
    if (!libre.data) return err.textContent = T('e_USERNAME_PRIS'), false;
    const infos = { nom: $('i-nom').value.trim(), prenom: $('i-prenom').value.trim(), naissance: $('i-naiss').value, telephone: t, username: u, parrain: localStorage.getItem('cp_ref') || '' };
    etapeCreerCode(infos); return false
  })
}
function etapeCreerCode(infos) {
  PIN.ouvrir({ titre: T('pin_creer'), sous: T('pin_creer_sous'), bouton: T('pin_continuer'), longueur: 4, onRetour: () => PIN.fermer(),
    onValider: premier => {
      if (codeFaible(premier)) return { erreur: T('pin_faible') };
      PIN.ouvrir({ titre: T('pin_confirmer'), bouton: T('pin_creer_compte'), longueur: 4, onRetour: () => etapeCreerCode(infos),
        onValider: async second => {
          if (second !== premier) return { erreur: T('pin_diff') };
          const { error } = await sb.auth.signUp({ email: emailDe(infos.telephone), password: mdpDe(second), options: { data: infos } });
          if (error) return { erreur: msgErreur(error) };
          localStorage.removeItem('cp_ref'); await demarrer()
        } })
    } })
}
async function deconnexion(b) { await avec(b, async () => { await sb.auth.signOut(); location.reload() }) }
async function demarrer() {
  await charger();
  if (P && P.pin4 === false) {                                                                  // ancien code : on repasse par la connexion pour créer le code à 4 chiffres
    await sb.auth.signOut(); P = null; $('nav').style.display = 'none'; $('auth').classList.add('actif'); fin(); toast(T('pin_migration')); return false
  }
  $('auth').classList.remove('actif'); $('nav').style.display = 'flex'; pile = []; go('s-accueil', false); fin();
  if (P && !P.username) ouvrir('m-username');
  PIN.fermer(); verifierSanction(); verifierInviteWA()
}
async function changerTel(b) {
  await avec(b, async () => {
    const t = tel($('p-newtel').value); if (t.length !== 8) return toast(T('tel_invalide'));
    const a = await sb.auth.updateUser({ email: emailDe(t) }); if (a.error) return toast(msgErreur(a.error));
    const r = await sb.rpc('maj_telephone', { p_tel: t }); if (r.error) return toast(msgErreur(r.error));
    $('p-newtel').value = ''; await charger(); toast(T('tel_ok'))
  })
}
/* ---------- Parrainage ---------- */
const lien = () => SITE + '/?ref=' + (P ? (P.username || P.code_parrain) : '');
async function partager() {
  const texte = T('partage_msg', { lien: lien() });
  if (navigator.share) { try { await navigator.share({ text: texte }); return } catch (e) { if (e.name === 'AbortError') return } }
  window.open('https://wa.me/?text=' + encodeURIComponent(texte), '_blank', 'noopener')
}
async function copierLien() { try { await navigator.clipboard.writeText(lien()); toast(T('copie_ok')) } catch (e) {} }
async function ouvrirParrainage() {
  ouvrir('m-parrainage'); const { data } = await sb.rpc('mes_filleuls_anonymes'), l = data || [];
  $('liste-fil').innerHTML = l.map((f, k) => TPL('tpl-filleul', { n: k + 1, quand: T('fil_inscrit', { d: new Date(f.quand).toLocaleDateString('fr-FR') }), classe: f.actif ? 'on' : 'off', etat: f.actif ? T('fil_actif') : T('fil_attente') })).join('');   // jamais d'identité : seulement la date et l'état
  $('fil-vide').style.display = l.length ? 'none' : 'block'
}

/* ---------- Données ---------- */
async function charger() {
  if (occupe) return; occupe = true;
  try {
    let p = await sb.from('profiles').select('*').maybeSingle();
    if (!p.data) { await sb.rpc('assurer_profil'); p = await sb.from('profiles').select('*').maybeSingle() }
    if (p.data) P = p.data; else { toast(T('e_INCONNUE')); return }
    sb.rpc('ping');                                                           // présence (joueurs en ligne / actifs par jour)
    await chargerReglages();
    if (R.ticket_or_actif) { const so = await sb.rpc('statut_or'); if (so.data) STOR = so.data } else STOR = null
    const q = [
      sb.from('tickets').select('id,prix,gratuit,promo').eq('statut', 'disponible').order('achete_le'),
      sb.from('activites').select('*').eq('masque_joueur', false).order('cree_le', { ascending: false }).limit(200),
      sb.from('notifications').select('*').eq('masque_joueur', false).order('cree_le', { ascending: false }).limit(100),
      sb.rpc('mes_filleuls'),
      sb.from('messages').select('id', { count: 'exact', head: true }).eq('de_admin', true).eq('lu', false)];
    let [t, a, n, f, m] = await Promise.all(q);
    if (a.error) a = await sb.from('activites').select('*').order('cree_le', { ascending: false }).limit(50);              // base pas encore mise à jour : ancienne lecture
    if (n.error) n = await sb.from('notifications').select('*').order('cree_le', { ascending: false }).limit(50);
    tickets = t.data || []; acts = a.data || []; notifs = n.data || []; nonLus = m.count || 0;
    if (f.data && f.data[0]) fil = f.data[0];
    const sig = JSON.stringify([P, tickets, acts, notifs, nonLus, STOR, R, fil]); if (sig !== sigRendu) { sigRendu = sig; rendre() }
    verifierInviteWA(); verifierRechargeEnAttente()
  } finally { occupe = false }
}
/* Si le joueur revient dans l'application sans passer par la page de retour (il a fermé Chariow lui-même), on vérifie sa dernière recharge. */
async function verifierRechargeEnAttente() {
  let e = null; try { e = JSON.parse(localStorage.getItem('cp_tx_attente') || 'null') } catch (x) {}
  if (!e || !e.tx) return; if (Date.now() - e.t > 86400000) return localStorage.removeItem('cp_tx_attente');
  const { data } = await sb.rpc('statut_depot', { p_id: e.tx }); if (!data) return;
  if (data.statut === 'paye') { localStorage.removeItem('cp_tx_attente'); const { data: p } = await sb.from('profiles').select('*').maybeSingle(); if (p) P = p; rendre(); $('ok-titre').textContent = T('recharge_ok_titre'); $('ok-texte').textContent = T('recharge_ok_txt', { m: F(data.montant) }); palette(1, 1); ouvrir('m-recharge-ok') }
  else if (data.statut !== 'en_attente') localStorage.removeItem('cp_tx_attente')
}
function texteNotif(n) {
  const v = { ...(n.params || {}) }; ['m', 'prix'].forEach(k => { if (typeof v[k] === 'number') v[k] = F(v[k]) });
  if (n.code === 'retrait_refuse') v.motif = motifTxt(v.motif || 'AUTRE');
  Object.keys(v).forEach(k => v[k] = String(v[k]));
  return T('notif_' + n.code, v)
}
function rendreNotifs() {
  $('liste-notifs').innerHTML = notifs.map(n => TPL('tpl-notif', { id: n.id, texte: lier(texteNotif(n)), quand: new Date(n.cree_le).toLocaleString('fr-FR'), attr: n.code === 'message' ? `onclick="if(!selNotifs){fermer('m-notifs');ouvrirChat()}" style="cursor:pointer"` : '' })).join('');
  $('notif-vide').style.display = notifs.length ? 'none' : 'block'; $('btn-notif-sel').style.display = notifs.length && !selNotifs ? '' : 'none'; majSelectionNotifs()
}
async function ouvrirNotifs() {
  selNotifs = false; $('liste-notifs').classList.remove('selection'); $('barre-sel').style.display = 'none'; rendreNotifs(); ouvrir('m-notifs');
  if (notifs.some(n => !n.lu)) { await sb.from('notifications').update({ lu: true }).eq('lu', false); charger() }
}
function modeSelectionNotifs(on) { selNotifs = on; $('liste-notifs').classList.toggle('selection', on); $('barre-sel').style.display = on ? 'flex' : 'none'; $('btn-notif-sel').style.display = on ? 'none' : ''; $('notif-tout').checked = false; majSelectionNotifs() }
function majSelectionNotifs() {
  const n = $$('#liste-notifs .coche:checked').length, tot = $$('#liste-notifs .coche').length;
  $('btn-notif-supp').textContent = T('supprimer_n', { n }); $('btn-notif-supp').disabled = !n; $('notif-tout').checked = tot > 0 && n === tot
}
function toutSelectionnerNotifs(v) { $$('#liste-notifs .coche').forEach(c => c.checked = v); majSelectionNotifs() }
async function supprimerNotifs() {
  const ids = $$('#liste-notifs .coche:checked').map(c => c.dataset.id); if (!ids.length) return;
  const { error } = await sb.rpc('masquer_notifications', { p_ids: ids, p_tout: false }); if (error) return toast(msgErreur(error) + ' [' + String(error.message || error.code || '').slice(0, 90) + ']');
  notifs = notifs.filter(n => !ids.includes(n.id)); selNotifs = false; $('liste-notifs').classList.remove('selection'); $('barre-sel').style.display = 'none'; rendreNotifs(); rendre(); toast(T('notifs_supprimees'))
}

/* ---------- Affichage (l'œil masque toutes les informations personnelles) ---------- */
const TIER = p => Math.max(0, CONFIG.prix.indexOf(p));
const montrer = (id, ok, d = 'block') => $(id).style.display = ok ? d : 'none';
function rendre() {
  if (!P) return;
  const M = T('masque'), h = new Date().getHours();
  const ini = ((mk('prenom') ? '•' : (P.prenom || '?')[0]) + (mk('nom') ? '•' : (P.nom || '?')[0])).toUpperCase();
  $$('.js-nom').forEach(e => e.innerHTML = (mk('nom') ? M : esc(P.nom)) + '<br>' + (mk('prenom') ? M : esc(P.prenom)));
  $$('.js-ini').forEach(e => e.textContent = ini); $$('.js-prenom').forEach(e => e.textContent = mk('prenom') ? M : P.prenom);
  $$('.js-nomcomplet').forEach(e => e.textContent = (mk('prenom') ? M : P.prenom) + ' ' + (mk('nom') ? M : P.nom));
  $('a-salut').textContent = h >= 18 || h < 4 ? T('salut_soir') : T('salut_jour');
  $('pf-user').textContent = mk('user') ? M : (P.username ? '@' + P.username : '—');
  $('pf-tel').textContent = mk('tel') ? M : '+226 ' + fmtTel(P.telephone);
  $('pf-naiss').textContent = mk('naiss') ? M : new Date(P.naissance).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  $$('[data-f]').forEach(c => c.checked = FILT[c.dataset.f] !== false);
  $$('.js-oeil use').forEach(u => u.setAttribute('href', cacher ? '#i-oeil-off' : '#i-oeil'));
  $$('.js-lien').forEach(e => e.textContent = mk('user') ? SITE.replace(/^https?:\/\//, '') + '/?ref=••••' : lien().replace(/^https?:\/\//, ''));   // masqué à l'écran ; « Copier » copie toujours le vrai lien
  $$('.js-oeil-txt').forEach(e => e.textContent = T(cacher ? 'txt_voir_solde' : 'txt_masquer_solde'));
  $$('.js-bonus').forEach(e => e.textContent = mk('bonus') ? T('solde_cache') : F(P.bonus));
  $$('.js-frais').forEach(e => e.textContent = R.frais_retrait_pct); $$('.js-retrait-min').forEach(e => e.textContent = R.retrait_min);
  $$('.js-f-total').forEach(e => e.textContent = fil.total); $$('.js-f-actifs').forEach(e => e.textContent = fil.valides);
  $$('.js-f-bonus').forEach(e => e.textContent = mk('bonus') ? T('solde_cache') : F(fil.bonus_total || 0)); $$('.js-f-bonus-n').forEach(e => e.textContent = mk('bonus') ? M : nf(fil.bonus_total || 0));
  compter(P.solde);
  const nn = notifs.filter(n => !n.lu).length; $$('.nb-notif').forEach(e => { e.textContent = nn > 9 ? '9+' : nn; e.style.display = nn ? 'flex' : 'none' });
  $('chat-point').style.display = nonLus ? 'block' : 'none';
  const bout = CONFIG.prix.map(p => TPL('tpl-boutique', { t: TIER(p), label: T('tk_label'), prix: F(p), nom: T('tk_nom_' + TIER(p)), p, qte: panier[p] || 0, mcl: panier[p] ? '' : 'off' })).join('');
  maj('boutique', bout); maj('boutique-accueil', bout);
  const poss = tickets.map(t => t.promo === 'or'
    ? TPL('tpl-possede', { t: 4, classe: 'or', label: T('tk_or'), prix: T('tk_or_sous'), nom: '', id: t.id, bouton: T('tk_gratter') })
    : TPL('tpl-possede', { t: TIER(t.prix), classe: '', label: t.gratuit ? T('tk_gratuit') : T('tk_label'), prix: F(t.prix), nom: T('tk_nom_' + TIER(t.prix)), id: t.id, bouton: T('tk_gratter') })).join('');
  maj('possedes', poss); maj('possedes2', poss);
  $('nb-poss').textContent = $('nb-poss2').textContent = tickets.length;
  montrer('sec-possedes', tickets.length); montrer('sec-possedes2', tickets.length);
  const bd = $('badge-tk'); bd.textContent = tickets.length; bd.style.display = tickets.length ? 'flex' : 'none';
  const lignes = a => TPL('tpl-activite', { icone: (a.type === 'retrait' || a.type === 'demande' || (a.type === 'ajustement' && a.montant < 0)) ? 'sortant' : 'entrant', libelle: T('lib_' + a.type), quand: ilya(a.cree_le), id: a.id, detail: a.motif ? `<div class="petit">${esc(motifTxt(a.motif))}</div>` : '', montant: F(a.montant), classe: a.etat === 'attente' ? 'orange' : a.etat === 'refuse' ? 'refus' : 'vert', etat: T('etat_' + a.etat) });
  maj('activites', acts.slice(0, 5).map(lignes).join('')); maj('activites-tout', acts.map(lignes).join('')); montrer('sec-act-w', acts.length);
  $('btn-tout-hist').style.display = acts.length > 5 ? '' : 'none'; $('hist-vide').style.display = acts.length ? 'none' : 'block'
  rendreOr(); rendreWA(); majPanier(); if ($('m-chariot').classList.contains('ouvert')) rendreChariot()
}
function menuActivite(id, btn, ev) {
  ev.stopPropagation(); actMenuId = id; const m = $('menu-act'), r = btn.getBoundingClientRect();
  m.style.top = Math.min(r.bottom + 4, innerHeight - 64) + 'px'; m.style.left = Math.max(8, r.right - 130) + 'px'; m.classList.add('vu')
}
document.addEventListener('click', () => $('menu-act').classList.remove('vu'));
async function supprimerActivite() {
  const id = actMenuId; $('menu-act').classList.remove('vu'); if (!id) return;
  const { error } = await sb.rpc('masquer_activites', { p_ids: [id], p_tout: false }); if (error) return toast(msgErreur(error));
  acts = acts.filter(a => a.id !== id); rendre(); toast(T('act_supprimee'))
}
async function supprimerToutesActivites() {
  if (!confirm(T('confirm_toutes_act'))) return;
  const { error } = await sb.rpc('masquer_activites', { p_ids: [], p_tout: true }); if (error) return toast(msgErreur(error));
  acts = []; rendre(); toast(T('hist_ok'))
}
function majFiltre(c) { FILT[c.dataset.f] = c.checked; localStorage.setItem('cp_filtres', JSON.stringify(FILT)); rendre() }
function masquer() { cacher = !cacher; localStorage.setItem('cp_cache', cacher ? '1' : '0'); rendre() }

/* ---------- TICKET OR (verrouillable depuis l'administration, sans mise à jour du site) ---------- */
function marquer(id, ok) { const e = $(id); if (e) e.classList.toggle('ok', !!ok) }
function rendreOr() {
  const box = $('bloc-or'), s = STOR, actif = R.ticket_or_actif;
  box.classList.toggle('verrouille', !actif); $('opp-or-bientot').style.display = actif ? 'none' : 'inline-block';
  $('or-code').disabled = !actif; clearInterval(minOr);
  if (!actif || !s) return;
  const deb = s.debloque, perdu = s.perdu, sanc = s.sanction, chance = s.derniere_chance;
  montrer('or-conditions', !deb); montrer('or-ok', deb && !sanc && !perdu && !chance); montrer('or-chance', chance);
  montrer('or-sanction', sanc); montrer('or-perdu', perdu); montrer('or-form', !perdu, 'flex');
  [['cd-fil-v', 'cm-fil-v'], ['cd-dep-v', 'cm-dep-v']].forEach(([a, b], k) => { const txt = k === 0 ? `${s.filleuls}/${s.filleuls_requis}` : `${F(s.recharges)} / ${F(s.recharges_requis)}`; $(a).textContent = txt; $(b).textContent = txt });
  const okF = s.filleuls >= s.filleuls_requis, okD = s.recharges >= s.recharges_requis;
  ['cd-fil', 'cm-fil'].forEach(i => marquer(i, okF)); ['cd-dep', 'cm-dep'].forEach(i => marquer(i, okD)); ['cd-sem', 'cm-sem'].forEach(i => marquer(i, deb && !sanc));
  if (sanc && s.fin) {
    const fin = new Date(s.fin).getTime(), total = 14 * 86400000;
    const tic = () => { const r = Math.max(0, fin - Date.now()), j = Math.floor(r / 86400000), hh = Math.floor(r % 86400000 / 3600000), mm = Math.floor(r % 3600000 / 60000), ss = Math.floor(r % 60000 / 1000);
      $('or-cpt').textContent = `${j} j ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`; $('or-barre').style.width = (r / total * 100) + '%'; if (r <= 0) { clearInterval(minOr); charger() } };
    tic(); minOr = setInterval(tic, 1000)
  }
}
async function validerOr(e) {
  e.preventDefault();
  return avec(e.submitter || document.querySelector('#or-form .btn'), async () => {
    if (!R.ticket_or_actif) return toast(T('e_OR_INDISPONIBLE')), false;
    const code = $('or-code').value.trim(); if (!code) return false;
    const { data, error } = await sb.rpc('reclamer_or', { p_code: code });
    if (error) return toast(msgErreur(error)), false;
    if (data.ok) { $('or-code').value = ''; toast(T('or_ajoute')); palette(); vib([40, 30, 40]); await charger(); return false }
    if (data.raison === 'CONDITIONS') { await charger(); ouvrir('m-or-conditions') }
    else { const k = { SANCTION: 'or_sanction', PERDU: 'or_perdu', DEJA: 'or_deja' }[data.raison] || 'or_perdu'; $('or-info-titre').textContent = T(k + '_titre'); $('or-info-texte').textContent = T(k + '_txt'); ouvrir('m-or-info') }
    return false
  })
}

/* ---------- Chaîne WhatsApp (verrouillable depuis l'administration) ---------- */
function rendreWA() { $('wa').classList.toggle('verrouille', !R.whatsapp_actif); $('wa-btn').disabled = !R.whatsapp_actif }
function verifierInviteWA() {                                                                   // la chaîne vient d'être activée : fenêtre d'invitation, une fois par activation
  if (!P || !R.whatsapp_actif || !R.whatsapp_lien || R.maintenance_actif) return;
  if (localStorage.getItem('cp_wa_vu') === String(R.whatsapp_version) || document.querySelector('.modal.ouvert')) return;
  const a = $('wa-invite-lien'); a.href = R.whatsapp_lien; a.textContent = R.whatsapp_lien; ouvrir('m-wa-invite')
}
function plusTardWA() { localStorage.setItem('cp_wa_vu', String(R.whatsapp_version)); fermer('m-wa-invite') }
function rejoindreInviteWA(e) { localStorage.setItem('cp_wa_vu', String(R.whatsapp_version)); fermer('m-wa-invite'); if (e) return; window.open(R.whatsapp_lien, '_blank', 'noopener') }
function verifierSanction() {
  if (!P || sancVu) return; const susp = P.statut_compte === 'suspendu' && (!P.sanction_fin || new Date(P.sanction_fin) > new Date());
  if (P.statut_compte !== 'banni' && !susp) return; sancVu = true;
  $('sanc-titre').textContent = T(susp ? 'sanc_susp_titre' : 'sanc_ban_titre');
  $('sanc-txt').textContent = (P.motif_sanction ? T('sanc_motif', { motif: P.motif_sanction }) + ' ' : '') + (susp && P.sanction_fin ? T('sanc_fin', { date: new Date(P.sanction_fin).toLocaleDateString('fr-FR') }) : '');
  ouvrir('m-sanction')
}
function rejoindreWA() { if (R.whatsapp_actif && R.whatsapp_lien) window.open(R.whatsapp_lien, '_blank', 'noopener'); else toast(T('wa_indispo')) }

/* ---------- Chariot ---------- */
const total = () => Object.entries(panier).reduce((s, [p, n]) => s + p * n, 0);
const nbTk = () => Object.values(panier).reduce((s, n) => s + n, 0);
function ajouter(p) { if (refuseSiSuspendu()) return; if ((R.tickets_off || []).includes(p)) return toast(T('tk_indispo')); panier[p] = (panier[p] || 0) + 1; rendre() }
function moins(p) { if (panier[p]) { panier[p]--; if (!panier[p]) delete panier[p] } rendre() }
function retirerLigne(p) { delete panier[p]; rendre() }
function viderChariot() { panier = {}; rendre() }
function majPanier() {
  const t = total(), n = nbTk(); $('pan-txt').innerHTML = T('panier_txt', { n, m: '<b>' + F(t) + '</b>' });
  $('panier').classList.toggle('vu', t > 0 && ($('s-tickets').classList.contains('actif') || $('s-accueil').classList.contains('actif')));
  const b = $('badge-c'); if (b) { b.textContent = n; b.style.display = n ? 'flex' : 'none' }
}
function ouvrirChariot() { rendreChariot(); ouvrir('m-chariot') }
function rendreChariot() {
  const t = total(), l = Object.keys(panier).map(Number).sort((a, b) => a - b);
  $('lignes-chariot').innerHTML = l.length ? l.map(p => TPL('tpl-ligne-chariot', { prix: F(p), qte: panier[p], sous: F(p * panier[p]), p })).join('') : `<p class="vide">${T('cart_vide')}</p>`;
  $('btn-vider').style.display = l.length ? 'inline-flex' : 'none'; $('pay-total').textContent = l.length ? F(t) : '';
  const manque = t - (P ? P.solde : 0), ok = t > 0 && manque <= 0;
  $('pay-solde').style.display = !t || manque > 0 ? 'none' : 'block'; $('pay-recharger').style.display = manque > 0 ? 'block' : 'none';
  $('pay-info').textContent = manque > 0 ? T('cart_manque', { m: F(manque) }) : ''; $('pay-solde').disabled = !ok
}
async function payerAvecSolde(b) {
  if (refuseSiSuspendu()) return;
  await avec(b, async () => {
    if (Object.keys(panier).some(p => (R.tickets_off || []).includes(+p))) return toast(T('tk_indispo'));
    const { error } = await sb.rpc('acheter_tickets', { p_panier: panier });
    if (error) return toast(msgErreur(error));
    fermer('m-chariot'); panier = {}; await charger(); vib([20, 30, 20]); toast(T('achat_ok'))
  })
}
function rechargerManque() { const manque = total() - P.solde, ok = CONFIG.paliers.filter(palierDispo); palierSel = ok.find(m => m >= manque) || ok[ok.length - 1] || null; rendrePaliers(); fermer('m-chariot'); ouvrir('m-depot') }

/* ---------- Recharge Chariow : fenêtre bleue (cadre intégré ou fenêtre surgissante) → webhook → synchronisation ---------- */
let TX = null, URL_PAIEMENT = null, popup = null, tAide = null, tPoll = null;
const palierDispo = m => m >= R.depot_min && !(R.paliers_off || []).includes(m);
function rendrePaliers() { $('btn-depot').disabled = !palierSel; $('paliers').innerHTML = CONFIG.paliers.map(m => `<button type="button" class="palier${palierSel === m ? ' on' : ''}" onclick="choisirPalier(${m})">${nf(m)}<small>${T('devise')}</small></button>`).join('') }
function choisirPalier(m) { if (!palierDispo(m)) return toast(T('palier_indispo')); palierSel = m; rendrePaliers() }       // un palier désactivé reste affiché : un message prévient le joueur
function ouvrirDepot() { if (refuseSiSuspendu()) return; palierSel = null; rendrePaliers(); ouvrir('m-depot') }
function etape(n) { [1, 2, 3].forEach(i => { const e = $('pe-' + i); e.classList.toggle('fait', i < n); e.classList.toggle('actif', i === n) }) }
async function deposer(b) {
  await avec(b, async () => {
    const m = palierSel; if (!m) return toast(T('palier_choisir')); if (!palierDispo(m)) return toast(T('palier_indispo'));
    const { data } = await sb.auth.getSession();
    try {
      const r = await fetch(CONFIG.SUPABASE_URL.trim().replace(/\/$/, '') + '/functions/v1/chariow-checkout', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token, apikey: CONFIG.SUPABASE_ANON_KEY.trim() }, body: JSON.stringify({ montant: m, site: SITE }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 503 || r.status === 404 || j.erreur === 'PAIEMENT_INDISPONIBLE') return toast(T('paiement_indispo'));
      if (r.status === 429) return toast(T('e_TROP_DE_DEMANDES'));
      if (j.erreur === 'PALIER_INDISPONIBLE') return toast(T('palier_indispo'));
      if (['MAINTENANCE', 'COMPTE_SUSPENDU', 'COMPTE_BANNI'].includes(j.erreur)) return toast(T('e_' + j.erreur));
      if (!r.ok || !j.checkout_url) return toast(T('e_PAIEMENT') + (j.detail ? ' [' + j.detail + ']' : ' [HTTP ' + r.status + ']'));
      try { localStorage.setItem('cp_tx_attente', JSON.stringify({ tx: j.transaction_id, t: Date.now() })) } catch (e) {}
      toast(T('pay_redirection')); location.href = j.checkout_url          // redirection directe vers la page de paiement Chariow (elle refuse d'être affichée dans un cadre) ; au retour, recharge-retour.html ramène ici
    } catch (e) { toast(T('paiement_indispo')) }
  })
}
function ouvrirPaiement(url, tx, m) {
  TX = tx; URL_PAIEMENT = url; $('pay-montant').textContent = T('pay_montant', { m: F(m) }); etape(2);
  $('pay-cadre').innerHTML = '<div class="pay-attente"><div class="pts-bleus"><i></i><i></i><i></i></div><span>Chargement du paiement…</span></div>';
  const f = document.createElement('iframe'); f.src = url; f.allow = 'payment *; clipboard-write'; f.title = 'Paiement'; $('pay-cadre').appendChild(f);
  $('pay-aide').style.display = 'none'; $('pay-popup').style.display = 'none'; clearTimeout(tAide);
  tAide = setTimeout(() => { $('pay-aide').style.display = 'block'; $('pay-popup').style.display = 'block' }, 6000);   // cadre bloqué ? on propose la fenêtre surgissante
  ouvrir('m-paiement')
}
function ouvrirPopupPaiement() {
  const w = 460, h = 720, l = Math.max(0, (screen.width - w) / 2), t = Math.max(0, (screen.height - h) / 2);
  popup = window.open(URL_PAIEMENT, 'cashplay_paiement', `width=${w},height=${h},left=${l},top=${t}`);
  if (!popup) { location.href = URL_PAIEMENT; return }                                                                    // fenêtre bloquée : on bascule sur la page entière
  $('pay-cadre').innerHTML = '<div class="pay-attente"><div class="pts-bleus"><i></i><i></i><i></i></div><span>Paiement en cours dans la fenêtre ouverte…</span></div>'
}
function annulerPaiement() { clearTimeout(tAide); fermer('m-paiement'); $('pay-cadre').innerHTML = ''; if (popup && !popup.closed) popup.close() }
async function retourPaiement(tx) {                                                    // le paiement est terminé : fermer la fenêtre bleue, synchroniser, confirmer
  tx = tx || TX; if (!tx) return; try { localStorage.removeItem('cp_tx_attente') } catch (e) {} clearTimeout(tAide); etape(3);
  fermer('m-paiement'); $('pay-cadre').innerHTML = ''; if (popup && !popup.closed) popup.close();
  $('sync').classList.add('vu'); $('sync-titre').textContent = T('sync_titre'); $('sync-sous').textContent = T('sync_sous');
  let statut = 'en_attente', montantRecu = 0;
  for (let i = 0; i < 22 && statut === 'en_attente'; i++) {                              // le webhook peut arriver quelques secondes après
    const { data } = await sb.rpc('statut_depot', { p_id: tx }); if (data) { statut = data.statut; montantRecu = data.montant }
    if (statut === 'en_attente') await new Promise(r => setTimeout(r, 2000))
  }
  await charger(); $('sync').classList.remove('vu'); TX = null;
  if (statut === 'paye') { $('ok-titre').textContent = T('recharge_ok_titre'); $('ok-texte').textContent = T('recharge_ok_txt', { m: F(montantRecu) }); palette(); vib([40, 30, 40]) }
  else { $('ok-titre').textContent = T('recharge_attente_titre'); $('ok-texte').textContent = T('recharge_attente_txt') }
  ouvrir('m-recharge-ok')
}
window.addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.type === 'cashplay-paiement') retourPaiement(e.data.tx) });   // page de retour dans le cadre / la fenêtre
try { new BroadcastChannel('cashplay').onmessage = e => { if (e.data && e.data.type === 'cashplay-paiement') retourPaiement(e.data.tx) } } catch (e) {}
window.addEventListener('storage', e => { if (e.key === 'cp_retour_paiement' && e.newValue) { try { retourPaiement(JSON.parse(e.newValue).tx) } catch (x) {} } });

/* ---------- Retrait (Orange Money) : seuls les gains sont retirables ; les frais ne sont montrés qu'ici ---------- */
const dispo = () => (P ? P.retirable + P.bonus : 0);
['r-mt', 'r-tel', 'r-nom', 'r-pre'].forEach(i => $(i).addEventListener('input', () => { $('r-err').textContent = '' }));
function ouvrirRetrait() { if (refuseSiSuspendu()) return; if (!R.retraits_ouverts) return toast(T('retraits_fermes')); $('r-dispo').textContent = T('ret_dispo', { m: F(dispo()) }); $('r-err').textContent = ''; resumeRetrait(); ouvrir('m-retrait') }
function resumeRetrait() { const m = parseInt($('r-mt').value, 10); $('r-resume').textContent = m >= R.retrait_min ? T('ret_resume', { f: F(fraisDe(m)), t: F(m + fraisDe(m)) }) : '' }
async function retirer(b) {
  await avec(b, async () => {
    const m = parseInt($('r-mt').value, 10), t = tel($('r-tel').value), n = $('r-nom').value.trim(), p = $('r-pre').value.trim(), er = $('r-err');
    if (t.length !== 8) return er.textContent = T('ret_tel');
    if (!n || !p) return er.textContent = T('ret_nom');
    if (!(m >= R.retrait_min)) return er.textContent = T('ret_min', { m: F(R.retrait_min) });
    if (dispo() < m) return er.textContent = T('ret_gains', { m: F(dispo()) });
    if (dispo() < m + fraisDe(m)) return er.textContent = T('ret_frais', { m: F(maxRetrait(dispo())), pct: R.frais_retrait_pct });
    const { error } = await sb.rpc('demander_retrait', { p_montant: m, p_tel: t, p_nom: n, p_prenom: p });
    if (error) return er.textContent = msgErreur(error);
    er.textContent = ''; fermer('m-retrait'); await charger(); toast(T('ret_ok'))
  })
}

/* ---------- Chat avec l'équipe ---------- */
function ouvrirChat() { go('s-chat'); chargerMessages() }
async function chargerMessages() {
  const { data } = await sb.from('messages').select('*').order('cree_le'), l = data || [];
  $('chat-fil').innerHTML = l.length ? l.map(m => TPL('tpl-bulle', { cote: m.de_admin ? 'eux' : 'moi', texte: m.de_admin ? lier(m.texte) : esc(m.texte), quand: new Date(m.cree_le).toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) })).join('') : `<p class="vide">${T('chat_vide')}</p>`;
  $('chat-fil').scrollTop = $('chat-fil').scrollHeight;
  if (l.some(m => m.de_admin && !m.lu)) { await sb.rpc('marquer_messages_lus'); nonLus = 0; rendre() }
}
async function envoyerMessage(e) {
  e.preventDefault(); const t = $('chat-txt').value.trim(); if (!t) return false;
  $('chat-txt').value = ''; const { error } = await sb.rpc('envoyer_message', { p_texte: t });
  if (error) toast(msgErreur(error)); await chargerMessages(); return false
}

/* ---------- Grattage : le tirage est fait par le serveur ; aucun ticket à zéro ---------- */
const gomme = () => { const v = +$('g-taille').value; return { v, px: 30 + (v - 20) / 80 * 140, max: v >= 98 } };
async function gratter(id) {
  if (refuseSiSuspendu()) return; const t = tickets.find(x => x.id === id); if (!t) return;
  const { data: gain, error } = await sb.rpc('gratter_ticket', { p_ticket: id });
  if (error) { toast(msgErreur(error)); return charger() }
  tickets = tickets.filter(x => x.id !== id); sigRendu = '';                           // le ticket est retiré tout de suite de la liste : « Ticket suivant » apparaît sans attendre
  const or = t.promo === 'or', g0 = Number(gain);
  courant = { prix: t.prix, gain: g0, fini: false, victoire: or || (t.prix > 0 && g0 >= t.prix) };
  $('g-titre').textContent = or ? T('tk_or') : T('grat_titre', { m: F(t.prix) });
  $('g-res').innerHTML = courant.victoire ? TPL('tpl-gain', { montant: F(g0) }) : TPL('tpl-recup', { montant: F(g0) });
  $('g-zone').classList.remove('perdu', 'gagne'); $('g-aide').style.display = 'block'; $('g-suivant').style.display = 'none'; ouvrir('m-gratter');
  $('g-taille').value = localStorage.getItem('cp_gomme') || 55;
  const cv = $('g-cv'), z = $('g-zone'), w = z.clientWidth, h = z.clientHeight, d = window.devicePixelRatio || 1;
  cv.style.opacity = 1; cv.style.transition = 'none'; cv.width = w * d; cv.height = h * d;
  const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.scale(d, d); x.globalCompositeOperation = 'source-over';
  const g = x.createLinearGradient(0, 0, w, h);                                         // feuille métallisée
  if (or) { g.addColorStop(0, '#B8860B'); g.addColorStop(.3, '#F6D365'); g.addColorStop(.55, '#C79A1C'); g.addColorStop(.8, '#FBE38C'); g.addColorStop(1, '#A87408') }
  else { g.addColorStop(0, '#6F88C0'); g.addColorStop(.3, '#DCE6FF'); g.addColorStop(.55, '#8FA7DC'); g.addColorStop(.8, '#EEF3FF'); g.addColorStop(1, '#6A82BA') }
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 7; for (let k = -h; k < w; k += 20) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + h, h); x.stroke() }
  for (let k = 0; k < 40; k++) { x.fillStyle = 'rgba(255,255,255,' + alea(.15, .5) + ')'; x.beginPath(); x.arc(alea(0, w), alea(0, h), alea(1, 3.2), 0, 7); x.fill() }
  x.textAlign = 'center'; x.fillStyle = or ? 'rgba(58,38,0,.7)' : 'rgba(10,52,240,.6)'; x.font = '800 22px Sora,sans-serif'; x.fillText('CASHPLAY', w / 2, h / 2 - 4); x.font = '600 13px "Plus Jakarta Sans",sans-serif'; x.fillText('∞  GRATTEZ ICI  ∞', w / 2, h / 2 + 20);
  x.globalCompositeOperation = 'destination-out'; x.lineCap = x.lineJoin = 'round';
  $('g-taille').oninput = () => { localStorage.setItem('cp_gomme', $('g-taille').value); x.lineWidth = gomme().px };
  x.lineWidth = gomme().px;
  let bas = false, der = null, n = 0;
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] };
  const toutEffacer = () => { x.clearRect(0, 0, w, h); terminer() };
  cv.onpointerdown = e => { bas = true; cv.setPointerCapture(e.pointerId); $('g-aide').style.display = 'none'; if (gomme().max) return toutEffacer(); der = pos(e); x.beginPath(); x.moveTo(...der); x.lineTo(der[0] + .1, der[1]); x.stroke() };
  cv.onpointermove = e => {
    if (!bas || courant.fini) return; if (gomme().max) return toutEffacer(); const p = pos(e);
    x.beginPath(); x.moveTo(...der); x.lineTo(...p); x.stroke(); der = p; if (++n % 4 === 0) { verif(x, cv); if (n % 12 === 0) vib(5) }
  };
  cv.onpointerup = cv.onpointercancel = () => { bas = false; der = null; verif(x, cv) }
}
function verif(x, cv) {
  if (!courant || courant.fini) return;
  const s = x.getImageData(0, 0, cv.width, cv.height).data; let v = 0, n = 0;
  for (let k = 3; k < s.length; k += 160) { n++; if (s[k] === 0) v++ }
  if (v / n > .42) terminer()
}
async function terminer() {
  if (!courant || courant.fini) return; courant.fini = true; $('g-cv').style.transition = 'opacity .5s'; $('g-cv').style.opacity = 0;
  $('g-suivant').style.display = tickets.length ? 'block' : 'none';
  if (P) { P.solde += courant.gain; P.retirable += courant.gain; rendre() }
  if (courant.victoire) { $('g-zone').classList.add('gagne'); palette(courant.gain, courant.prix); compteGain(); vib([60, 40, 60, 40, 140]) } else vib([30, 30, 30]);
  charger()
}
function compteGain() {                                                                    // le montant gagné « monte » de 0 jusqu'au gain
  const el = $('g-res').querySelector('.gros'); if (!el) return; const to = courant.gain, t0 = performance.now();
  const pas = t => { const k = Math.min(1, (t - t0) / 1000); el.textContent = F(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(pas) }; requestAnimationFrame(pas)
}
function suivant() { if (tickets.length) gratter(tickets[0].id) }
function fermerGratter() { if (courant && !courant.fini) terminer(); fermer('m-gratter'); charger() }
function palette(g, prix) {
  const p = $('palette'); p.innerHTML = ''; p.style.display = 'block';
  const cv = document.createElement('canvas'), d = Math.min(window.devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
  cv.width = W * d; cv.height = H * d; p.appendChild(cv); const x = cv.getContext('2d'); x.scale(d, d);
  const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches, gros = prix ? Math.min(4, (g || 0) / prix) : 1;
  const n = reduit ? 30 : Math.round(80 + gros * 45), cols = ['#0A34F0', '#5B8CFF', '#FFD23F', '#FF5C8A', '#2EE6A6', '#FFFFFF', '#FF9F1C'];
  const part = [];
  const lancer = (px, py, a0, nb) => { for (let k = 0; k < nb; k++) { const a = a0 + (Math.random() - .5) * 1.3, v = 8 + Math.random() * 12;
    part.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 7, h: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .45, c: cols[k % cols.length], rond: Math.random() > .72 }) } };
  lancer(W / 2, H * .6, -Math.PI / 2, n); setTimeout(() => { lancer(W * .08, H * .75, -Math.PI / 3, n / 2); lancer(W * .92, H * .75, -Math.PI * 2 / 3, n / 2) }, 280);
  const t0 = performance.now(); let der = t0;
  const image = t => {
    const dt = Math.min(2.2, (t - der) / 16.7); der = t; const age = t - t0; x.clearRect(0, 0, W, H);
    if (age < 700) { const k = 1 - age / 700, r = 80 + age * .9, gr = x.createRadialGradient(W / 2, H * .55, 0, W / 2, H * .55, r); gr.addColorStop(0, `rgba(255,214,70,${.5 * k})`); gr.addColorStop(1, 'rgba(255,214,70,0)'); x.fillStyle = gr; x.fillRect(0, 0, W, H) }
    const fond = Math.max(0, Math.min(1, (3600 - age) / 900));
    for (const q of part) { q.vy += .34 * dt; q.vx *= .992; q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.vr * dt; x.save(); x.globalAlpha = fond; x.translate(q.x, q.y); x.rotate(q.r); x.fillStyle = q.c;
      if (q.rond) { x.beginPath(); x.arc(0, 0, q.w / 2.2, 0, 7); x.fill() } else x.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); x.restore() }
    if (age < 3700) requestAnimationFrame(image); else { p.style.display = 'none'; p.innerHTML = '' }
  };
  requestAnimationFrame(image)
}

/* ---------- Lancement ---------- */
document.addEventListener('visibilitychange', () => { if (!document.hidden && P) charger() });
setInterval(() => { if (!document.hidden && P) charger() }, 60000);
setInterval(() => { if (!document.hidden && P && $('s-chat').classList.contains('actif')) chargerMessages() }, 8000);
initNoel();
(async () => {
  const qs = new URLSearchParams(location.search), ref = (qs.get('ref') || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
  if (ref) localStorage.setItem('cp_ref', ref);
  if (localStorage.getItem('cp_ref')) basculer(true);
  if (qs.get('diag')) $('diag-zone').style.display = 'block';
  if (!standalone && !localStorage.getItem('cp_intro')) ouvrirIntro();
  if (!sb) { $('auth').classList.add('actif'); $('c-err').textContent = errCfg(); return fin() }
  try {
    chargerReglages();                                                  // en parallèle : on n'attend plus le réseau avant de lire la session
    const { data } = await sb.auth.getSession();
    if (data.session) { await demarrer(); if (location.search.includes('depot=retour')) { const tx = new URLSearchParams(location.search).get('tx'); history.replaceState(null, '', location.pathname); retourPaiement(tx) } }
    else { $('auth').classList.add('actif'); fin() }
  } catch (e) { $('auth').classList.add('actif'); fin() }
})();
