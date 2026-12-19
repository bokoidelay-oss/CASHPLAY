/* CASHPLAY — Administration (réservée au numéro administrateur ; à garder dans TON éditeur, à ne PAS mettre sur le site public) */
const $ = id => document.getElementById(id);
const F = n => Number(n || 0).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ') + ' FCFA';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = s => String(s || '').replace(/\D/g, '').replace(/^226/, '');
const fmt = t => (t || '').replace(/(\d{2})(?=\d)/g, '$1 ');
const date = d => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const jour = d => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
const MOTIFS = { NOM: 'Nom incorrect', NUMERO: 'Numéro non Orange Money', ERREUR: 'Erreur dans les informations (peut refaire une demande)' };
const TYPES = { achat: 'Achat de tickets', depot: 'Recharge', gain: 'Ticket gratté', demande: 'Demande de retrait', retrait: 'Retrait payé', ajustement: 'Ajustement de solde' };
const ETATS = { ok: 'OK', attente: 'En attente', refuse: 'Refusé' };
/* Hypothèses de frais pour l'estimation de trésorerie (à ajuster selon tes vrais frais) */
const FRAIS_ENC = 0.15;    // commission Chariow sur chaque recharge encaissée (15 %)
const FRAIS_VERS = 0.01;   // frais d'envoi Orange Money pour payer un retrait
let sb = null, convOuverte = null, retraits = [], timer = null, REG = {}, filtreStatut = 'tous', filtreRet = 'en_attente', pageJ = 0, tRech = null;
const SITE = (CONFIG.siteUrl || location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '')).replace(/\/$/, '');   // adresse du site joueur (config.js → siteUrl) : utile si l'admin est ouverte hors du site public
const copier = async t => { try { await navigator.clipboard.writeText(t); alert('Copié ✔') } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); alert('Copié ✔') } catch (x) { prompt('Copie ce texte :', t) } a.remove() } };
let cfgErreur = '';
try {
  if (typeof supabase === 'undefined') cfgErreur = 'La bibliothèque Supabase ne s\'est pas chargée (vérifie ta connexion internet, puis recharge la page).';
  else if (typeof CONFIG === 'undefined') cfgErreur = 'Le fichier config.js est introuvable : il doit être dans le MÊME dossier que admin.html.';
  else if (!(CONFIG.SUPABASE_URL || '').trim() || (CONFIG.SUPABASE_ANON_KEY || '').trim().length < 30) cfgErreur = 'config.js est incomplet : l\'adresse ou la clé Supabase est vide.';
  else sb = supabase.createClient(CONFIG.SUPABASE_URL.trim().replace(/\/$/, ''), CONFIG.SUPABASE_ANON_KEY.trim());
} catch (e) { cfgErreur = 'Erreur de configuration : ' + (e.message || e) }
document.addEventListener('input', e => { if (['a-tel', 'ann-tel', 'aj-tel', 'r-testeurs'].includes(e.target.id) && e.target.id !== 'r-testeurs') e.target.value = fmt(num(e.target.value).slice(0, 8)) });

async function avec(b, fn) {                                   // voile blanc + trois points qui rebondissent
  if (!b || b.disabled) return fn(); b.disabled = true; b.classList.add('charge'); b.insertAdjacentHTML('beforeend', '<span class="pts"><i></i><i></i><i></i></span>');
  try { return await fn() } finally { b.disabled = false; b.classList.remove('charge'); const p = b.querySelector('.pts'); if (p) p.remove() }
}
const double = (a, b) => confirm(a + '\n\n(confirmation 1/2)') && confirm(b || 'Confirmer définitivement ?\n\n(confirmation 2/2)');
const erreur = e => alert('Erreur : ' + ((e && e.message) || e));

/* ---------- Connexion : numéro → code (clavier numérique) ; session conservée ---------- */
const connecter = (t, code) => sb.auth.signInWithPassword({ email: `226${t}@cashplay.app`, password: code + CONFIG.sel });
async function entrer(e) {
  e.preventDefault(); const err = $('a-err'); err.textContent = '';
  return avec(e.submitter || document.querySelector('#entree .btn'), async () => {
    if (!sb) return err.textContent = cfgErreur || 'Configuration manquante : vérifie config.js (adresse et clé).', false;
    const t = num($('a-tel').value); if (t.length !== 8) return err.textContent = 'Numéro invalide (8 chiffres).', false;
    const mig = await sb.rpc('pin_a_migrer', { p_tel: t }); if (mig.data === true) return err.textContent = "Ton code doit d'abord passer à 4 chiffres : connecte-toi une fois sur l'application CASHPLAY (index.html), puis reviens ici.", false;
    PIN.ouvrir({ titre: 'Code administrateur', bouton: 'Se connecter', longueur: 4, onRetour: () => PIN.fermer(),
      onValider: async code => {
        const { error } = await connecter(t, code);
        if (error) return { erreur: /fetch|network/i.test(error.message) ? 'Connexion impossible : vérifie ton internet et config.js.' : 'Identifiants incorrects.' };
        const a = await sb.rpc('est_admin'); if (!a.data) { await sb.auth.signOut(); return { erreur: "Accès refusé : ce compte n'est pas administrateur." } }
        await ouvrirApp(t)
      } });
    return false
  })
}
async function ouvrirApp(t) {
  $('entree').style.display = 'none'; $('app').style.display = 'block'; $('qui').textContent = t ? 'Connecté : ' + fmt(t) : 'Session ouverte'; await tout();
  clearInterval(timer); timer = setInterval(() => { if (!document.hidden) rafraichir() }, 20000)
}
(async () => {                                                  // déjà connecté ? on entre directement
  if (!sb) return; try { const { data } = await sb.auth.getSession(); if (data.session) { const a = await sb.rpc('est_admin'); if (a.data) return ouvrirApp(String(data.session.user.email || '').replace(/^226|@.*$/g, '')) } } catch (e) {}
})();
async function deconnexionAdmin() { if (!confirm('Se déconnecter de l\'administration ?')) return; await sb.auth.signOut(); location.reload() }

async function tout() { await Promise.all([chargerRetraits(), chargerConv()]) }
function rafraichir() { chargerRetraits(); chargerConv(); if (convOuverte) ouvrirConv(convOuverte.id, true); const o = document.querySelector('.onglets .on').dataset.o; if (o === 'bilan') bilan(); if (o === 'joueurs' && !$('q').value) listeJoueurs(true) }
function onglet(o) {
  document.querySelectorAll('.onglets button').forEach(b => b.classList.toggle('on', b.dataset.o === o));
  ['retraits', 'messages', 'joueurs', 'controle', 'bilan', 'croissance', 'annonce', 'reglages'].forEach(x => $('o-' + x).style.display = x === o ? 'block' : 'none');
  if (o === 'bilan') bilan(); if (o === 'retraits') chargerRetraits(); if (o === 'messages') chargerConv(); if (o === 'croissance') croissance(); if (o === 'reglages') reglages();
  if (o === 'controle') controle(); if (o === 'joueurs') listeJoueurs(true)
}
function feuille(html) { $('feuille').innerHTML = html + '<button class="btn clair" onclick="fermer()">Fermer</button>'; $('fond').classList.add('ouvert') }
function fermer() { $('fond').classList.remove('ouvert') }
$('fond').addEventListener('click', e => { if (e.target.id === 'fond') fermer() });

/* ---------- Retraits ---------- */
async function chargerRetraits() {
  const r = await sb.rpc('admin_retraits', { p_statut: filtreRet }); if (r.error) return $('o-retraits').innerHTML = `<div class="carte erreur">${esc(r.error.message)}</div>`;
  retraits = r.data || [];
  if (filtreRet === 'en_attente') { const n = $('n-ret'); n.textContent = retraits.length; n.style.display = retraits.length ? 'flex' : 'none' }
  const chips = `<div class="puces" style="margin-bottom:10px">${[['en_attente', 'En attente'], ['paye', 'Payés'], ['refuse', 'Refusés']].map(([k, v]) => `<button class="${filtreRet === k ? 'on' : ''}" onclick="filtreRet='${k}';chargerRetraits()">${v}</button>`).join('')}</div>`;
  $('o-retraits').innerHTML = chips + (retraits.length ? retraits.map(carteRetrait).join('') : '<div class="carte" style="text-align:center"><b>Aucune demande</b><p class="petit">Les nouvelles demandes apparaîtront ici.</p></div>')
}
function carteRetrait(x) {
  const reste = Math.round((new Date(x.expire_le) - Date.now()) / 3600000), att = !x.statut || x.statut === 'en_attente';
  const autreNum = String(x.om_telephone) !== String(x.tel_compte);
  return `<div class="carte">
    <div class="l"><span>${date(x.cree_le)}</span>${att ? `<span class="badge ${reste < 12 ? 'b-ko' : 'b-at'}">${reste > 0 ? reste + ' h restantes' : 'délai dépassé'}</span>` : ''}</div>
    <div class="gros" style="margin:4px 0">${F(x.montant)}</div><div class="petit">Frais retenus : ${F(x.frais)} · Total débité : ${F(x.montant + x.frais)}</div>
    <hr style="border:0;border-top:1px solid var(--ligne);margin:10px 0">
    <div class="l"><span>Joueur (compte)</span><b>${esc(x.prenom_compte)} ${esc(x.nom_compte)}</b></div>
    <div class="l"><span>Nom d'utilisateur</span><b>${x.username ? '@' + esc(x.username) : '—'}</b></div>
    <div class="l"><span>Téléphone du compte</span><b>${fmt(x.tel_compte)}</b></div>
    <hr style="border:0;border-top:1px solid var(--ligne);margin:10px 0">
    <div class="l"><span>Envoyer à (Orange Money)</span><b>${fmt(x.om_telephone)}</b></div>
    <div class="l"><span>Titulaire indiqué</span><b>${esc(x.om_prenom)} ${esc(x.om_nom)}</b></div>
    <span class="badge ${x.nom_ok ? 'b-ok' : 'b-ko'}">${x.nom_ok ? 'Nom identique au compte' : 'NOM DIFFÉRENT du compte'}</span>
    ${autreNum ? `<div class="alerte">⚠ Numéro Orange Money (${fmt(x.om_telephone)}) DIFFÉRENT du numéro du compte (${fmt(x.tel_compte)}) : vérifie avant de payer.</div>` : ''}
    ${x.depose === 0 ? '<div class="alerte">Aucune recharge payée par ce joueur</div>' : ''}${x.gagne === 0 ? '<div class="alerte">Aucun gain enregistré</div>' : ''}
    <div class="petit" style="margin-top:8px">Rechargé : ${F(x.depose)} · Gagné : ${F(x.gagne)} · Solde : ${F(x.solde)}</div>
    <div class="rangee"><button class="btn clair" onclick="dossier('${x.user_id}')">Voir le dossier</button>${att ? `<button class="btn ok" onclick="payer('${x.id}',this)">Payé ✔</button><button class="btn non" onclick="refuser('${x.id}')">Refuser…</button>` : ''}</div>
  </div>`
}
async function payer(id, b) {
  const x = retraits.find(r => r.id === id); if (!x) return;
  if (!double(`Confirmer : tu as ENVOYÉ ${F(x.montant)} sur le ${fmt(x.om_telephone)} (${x.om_prenom} ${x.om_nom}) ?`, 'Dernière vérification : le joueur sera averti que son retrait est payé.')) return;
  await avec(b, async () => { const r = await sb.rpc('admin_traiter_retrait', { p_id: id, p_accepte: true }); if (r.error) return erreur(r.error); await tout() })
}
function refuser(id) {
  feuille(`<h3>Motif du refus</h3><p class="petit">Écris la raison : le joueur la lira telle quelle (notification + activités) et son solde sera remboursé.</p>
    <textarea id="refus-txt" maxlength="200" placeholder="Ex : le nom du titulaire ne correspond pas à votre compte."></textarea>
    <p class="petit">Raisons rapides (touche pour remplir, puis modifie si tu veux) :</p>
    <div class="puces">${Object.values(MOTIFS).map(v => `<button onclick="$('refus-txt').value=this.textContent">${esc(v)}</button>`).join('')}</div>
    <button class="btn non" onclick="confirmerRefus('${id}',this)">Refuser et envoyer le message</button>`)
}
async function confirmerRefus(id, b) {
  const x = retraits.find(r => r.id === id); if (!x) return; const t = $('refus-txt').value.trim(); if (t.length < 3) return alert('Écris le motif (3 caractères minimum).');
  if (!double(`Refuser le retrait de ${F(x.montant)} de ${x.prenom_compte} ${x.nom_compte} ?\nMotif : ${t}`, 'Dernière vérification : le message sera envoyé immédiatement au joueur.')) return;
  await avec(b, async () => { const r = await sb.rpc('admin_refuser_retrait', { p_id: id, p_texte: t }); if (r.error) return erreur(r.error); fermer(); await tout() })
}

/* ---------- Dossier d'un joueur : fiche, sanctions, code secret, solde (test / réel), tickets offerts ---------- */
const STATUTS = { actif: ['Actif', 'b-ok'], suspendu: ['Suspendu', 'b-su'], banni: ['Banni', 'b-ban'] };
async function dossier(uid) {
  const [r, f] = await Promise.all([sb.rpc('admin_dossier', { p_user: uid }), sb.rpc('admin_fiche', { p_user: uid })]); if (r.error) return erreur(r.error); if (f.error) return erreur(f.error);
  const d = r.data, p = d.profil, t = d.totaux, x = f.data, st = STATUTS[x.statut_compte] || STATUTS.actif;
  feuille(`<h3>${esc(p.prenom)} ${esc(p.nom)} <span class="petit">${p.username ? '@' + esc(p.username) : ''}</span> <span class="badge ${st[1]}">${st[0]}</span></h3>
    ${x.statut_compte !== 'actif' ? `<div class="avert">Motif : ${esc(x.motif_sanction || '—')}${x.sanction_fin ? ' · jusqu\'au ' + date(x.sanction_fin) : ''}</div>` : ''}
    <div class="l"><span>Téléphone</span><b>${fmt(p.telephone)}</b></div><div class="l"><span>Né(e) le</span><b>${new Date(p.naissance).toLocaleDateString('fr-FR')}</b></div>
    <div class="l"><span>Inscrit le</span><b>${date(p.cree_le)}</b></div><div class="l"><span>Parrain</span><b>${x.parrain ? esc(x.parrain) : '—'}</b></div>
    <div class="l"><span>Solde / dont gains retirables</span><b>${F(p.solde)} / ${F(p.retirable)}</b></div><div class="l"><span>Commissions parrainage (à recevoir)</span><b>${F(p.bonus)}</b></div>
    <div class="l"><span>Code secret</span><b>${x.pin4 ? '4 chiffres' : 'ancien (6 chiffres)'}</b></div>
    <hr style="border:0;border-top:1px solid var(--ligne);margin:10px 0">
    <div class="l"><span>Vraies recharges payées (${x.nb_depots})</span><b>${F(x.depots_reels)}</b></div><div class="l"><span>Crédits de TEST posés par l'admin</span><b>${F(x.solde_test)}</b></div>
    <div class="l"><span>Total misé</span><b>${F(t.mise)}</b></div><div class="l"><span>Total gagné</span><b>${F(t.gagne)}</b></div><div class="l"><span>Total retiré</span><b>${F(t.retire)}</b></div><div class="l"><span>Filleuls</span><b>${x.filleuls}</b></div>
    <div class="l"><span>Anciens numéros de téléphone</span><b>${(x.anciens_numeros || []).map(h => fmt(h.ancien) + ' → ' + fmt(h.nouveau) + ' (' + date(h.quand) + ')').join('<br>') || '—'}</b></div>
    <div class="l"><span>Supprimés par le joueur (toujours visibles ici)</span><b>${x.activites_supprimees} activité(s) · ${x.notifs_supprimees} notification(s)</b></div>
    <div class="l"><span>Numéros Orange Money utilisés</span><b>${(x.om_numeros || []).map(fmt).join(', ') || '—'}</b></div>
    <button class="btn" onclick="fermer();ouvrirConv('${uid}');onglet('messages')">Écrire à ce joueur</button>
    <h3 style="margin-top:16px">Sanction du compte</h3><p class="petit">Un compte suspendu ou banni ne peut plus acheter, gratter ni retirer. Le joueur est prévenu avec le motif.</p>
    <div class="rangee"><button class="btn non" onclick="sanction('${uid}','suspendu')">Suspendre…</button><button class="btn non" onclick="sanction('${uid}','banni')">Bannir…</button>${x.statut_compte !== 'actif' ? `<button class="btn ok" onclick="sanction('${uid}','actif')">Débloquer</button>` : ''}</div>
    <h3 style="margin-top:16px">Code secret oublié</h3><p class="petit">Génère un nouveau code à 4 chiffres, à transmettre au joueur (il pourra le changer dans Paramètres).</p>
    <button class="btn clair" onclick="resetPin('${uid}',this)">Réinitialiser le code secret</button>
    <h3 style="margin-top:16px">Créditer / débiter le solde</h3><p class="petit">« Test » = hors vraies recharges, comptabilisé à part dans le bilan. Un crédit n'est jamais retirable, sauf « test retirable » (pour essayer un retrait).</p>
    <select id="aj-type"><option value="test">Crédit de TEST (non retirable)</option><option value="test_retirable">Crédit de TEST retirable (essai de retrait)</option><option value="correction">Correction réelle (erreur, geste commercial)</option></select>
    <input id="aj-mt" type="number" placeholder="Ex : 1000 ou -500"><input id="aj-motif" placeholder="Motif (ex : test, erreur de recharge)">
    <button class="btn clair" onclick="ajuster('${p.telephone}',this)">Appliquer</button>
    <h3 style="margin-top:16px">Diminuer le solde</h3><p class="petit">Retire une somme du solde (par exemple après tes tests). Trois confirmations sont demandées.</p>
    <input id="dim-mt" type="number" placeholder="Somme à retirer (ex : 5000)"><button class="btn non" onclick="diminuer('${p.telephone}',this)">Diminuer le solde</button>
    <h3 style="margin-top:16px">Offrir des tickets gratuits</h3>
    <select id="of-prix"><option value="25">25 FCFA</option><option value="100" selected>100 FCFA</option><option value="500">500 FCFA</option><option value="1000">1 000 FCFA</option><option value="2500">2 500 FCFA</option></select>
    <input id="of-nb" type="number" placeholder="Nombre (1 à 50)"><input id="of-motif" placeholder="Motif (ex : cadeau)"><button class="btn clair" onclick="offrir('${p.telephone}',this)">Offrir</button>
    <h3 style="margin-top:16px">Retraits</h3>${d.retraits.length ? d.retraits.map(y => `<div class="ligne"><span>${date(y.cree_le)} · ${F(y.montant)}<br><span class="petit">${fmt(y.om_telephone)} · ${esc(y.om_prenom)} ${esc(y.om_nom)}${y.motif ? ' · ' + esc(MOTIFS[y.motif] || y.motif) : ''}</span></span><b>${{ en_attente: 'En attente', paye: 'Payé', refuse: 'Refusé' }[y.statut]}</b></div>`).join('') : '<p class="petit">Aucun retrait.</p>'}
    <h3 style="margin-top:16px">Activités (80 dernières)</h3>${d.activites.map(a => `<div class="ligne"><span>${date(a.cree_le)} · ${TYPES[a.type] || a.type}${a.motif ? '<br><span class="petit">' + esc(MOTIFS[a.motif] || a.motif) + '</span>' : ''}</span><b>${F(a.montant)} · ${ETATS[a.etat]}</b></div>`).join('') || '<p class="petit">Aucune activité.</p>'}`)
}
async function sanction(uid, statut) {
  let motif = '', jours = 0;
  if (statut !== 'actif') {
    motif = (prompt(statut === 'banni' ? 'Motif du BANNISSEMENT (visible par le joueur) :' : 'Motif de la SUSPENSION (visible par le joueur) :') || '').trim(); if (motif.length < 3) return alert('Motif obligatoire (3 caractères minimum).');
    if (statut === 'suspendu') jours = parseInt(prompt('Durée en jours (laisser vide ou 0 = jusqu\'à déblocage manuel) :') || '0', 10) || 0
  }
  if (!double(`${statut === 'actif' ? 'DÉBLOQUER' : statut === 'banni' ? 'BANNIR' : 'SUSPENDRE'} ce compte ?${motif ? '\nMotif : ' + motif : ''}${jours ? '\nDurée : ' + jours + ' jour(s)' : ''}`)) return;
  const r = await sb.rpc('admin_sanctionner', { p_user: uid, p_statut: statut, p_motif: motif, p_jours: jours }); if (r.error) return erreur(r.error); alert('Compte mis à jour.'); dossier(uid)
}
async function resetPin(uid, b) {
  if (!double('Réinitialiser le code secret de ce joueur ?\nSon ancien code ne fonctionnera plus.')) return;
  await avec(b, async () => {
    const { data } = await sb.auth.getSession();
    const r = await fetch(CONFIG.SUPABASE_URL.trim().replace(/\/$/, '') + '/functions/v1/admin-reset-pin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token, apikey: CONFIG.SUPABASE_ANON_KEY.trim() }, body: JSON.stringify({ user_id: uid }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.pin) return alert('Échec de la réinitialisation (' + (j.erreur || r.status) + '). Vérifie que la fonction admin-reset-pin est déployée.');
    feuille(`<h3>Nouveau code secret</h3><div class="pin-gros">${j.pin}</div><p class="petit" style="text-align:center">À communiquer au joueur. Ce code n'est affiché qu'une fois.</p><button class="btn" onclick="copier('${j.pin}')">Copier le code</button>`)
  })
}
async function ajuster(t, b) {
  const m = parseInt($('aj-mt').value, 10); if (!m) return alert('Indique un montant (positif ou négatif).'); const type = $('aj-type').value;
  if (!double(`${m > 0 ? 'AJOUTER' : 'RETIRER'} ${F(Math.abs(m))} ${m > 0 ? 'au' : 'du'} solde du ${fmt(t)} ?\nType : ${$('aj-type').selectedOptions[0].textContent}`)) return;
  await avec(b, async () => { const r = await sb.rpc('admin_ajuster', { p_tel: t, p_delta: m, p_motif: $('aj-motif').value, p_type: type }); if (r.error) return erreur(r.error); alert('Solde mis à jour.'); fermer() })
}
async function diminuer(t, b) {
  const m = parseInt($('dim-mt').value, 10); if (!(m > 0)) return alert('Indique la somme à retirer (nombre positif).');
  if (!double(`DIMINUER le solde du ${fmt(t)} de ${F(m)} ?`, 'Confirmation 2/3 : cette somme sera retirée immédiatement du solde.')) return;
  if (!confirm(`Confirmation 3/3 : retirer définitivement ${F(m)} du solde du ${fmt(t)} ?`)) return;
  await avec(b, async () => { const r = await sb.rpc('admin_ajuster', { p_tel: t, p_delta: -m, p_motif: 'diminution admin', p_type: 'test' }); if (r.error) return erreur(r.error); alert('Solde diminué.'); fermer() })
}
async function offrir(t, b) {
  const prix = +$('of-prix').value, nb = +$('of-nb').value; if (!(nb >= 1)) return alert('Indique le nombre de tickets.');
  if (!double(`Offrir ${nb} ticket(s) de ${F(prix)} au ${fmt(t)} ?`)) return;
  await avec(b, async () => { const r = await sb.rpc('admin_offrir_tickets', { p_tel: t, p_prix: prix, p_nb: nb, p_motif: $('of-motif').value }); if (r.error) return erreur(r.error); alert('Tickets offerts.'); fermer() })
}

/* ---------- Messagerie ---------- */
async function chargerConv() {
  const r = await sb.rpc('admin_conversations'); if (r.error) return; const l = r.data || [], nb = l.reduce((s, c) => s + Number(c.non_lus), 0);
  const n = $('n-msg'); n.textContent = nb; n.style.display = nb ? 'flex' : 'none'; if (convOuverte) return;
  $('o-messages').innerHTML = `<div class="carte">${l.length ? l.map(c => `<div class="conv" onclick="ouvrirConv('${c.user_id}')"><div class="av">${esc((c.prenom || '?')[0] + (c.nom || '?')[0]).toUpperCase()}</div><div class="g"><b>${esc(c.prenom)} ${esc(c.nom)} <span class="petit" style="display:inline">${c.username ? '@' + esc(c.username) : ''}</span></b><span>${c.de_admin ? 'Vous : ' : ''}${esc(c.dernier)}</span></div>${c.non_lus > 0 ? `<div class="nl">${c.non_lus}</div>` : `<span class="petit">${date(c.quand)}</span>`}</div>`).join('') : '<p class="petit" style="text-align:center">Aucun message pour le moment.</p>'}</div>`
}
async function ouvrirConv(uid, silencieux) {
  const [m, d, rr] = await Promise.all([sb.rpc('admin_messages', { p_user: uid }), sb.rpc('admin_dossier', { p_user: uid }), sb.rpc('admin_retraits', { p_statut: 'en_attente' })]);
  if (m.error) return erreur(m.error); const p = d.data.profil, t = d.data.totaux, att = (rr.data || []).filter(x => x.user_id === uid);
  retraits = rr.data || []; convOuverte = { id: uid }; const saisie = ($('rep') || {}).value || '';
  $('o-messages').innerHTML = `<div class="carte"><button class="btn clair petit-b" onclick="fermerConv()">← Retour</button>
    <h3 style="margin-top:10px">${esc(p.prenom)} ${esc(p.nom)} <span class="petit">${p.username ? '@' + esc(p.username) : ''}</span></h3>
    <div class="petit">${fmt(p.telephone)} · Solde ${F(p.solde)} · Rechargé ${F(t.depose)} · Gagné ${F(t.gagne)} · Retiré ${F(t.retire)}</div>
    <div class="rangee"><button class="btn clair petit-b" onclick="dossier('${uid}')">Voir tout le dossier</button></div></div>
    ${att.map(carteRetrait).join('')}
    <div class="carte"><div class="fil" id="fil">${m.data.map(x => `<div class="bu ${x.de_admin ? 'a' : 'j'}">${esc(x.texte)}<span>${date(x.cree_le)}</span></div>`).join('') || '<p class="petit">Aucun message.</p>'}</div>
      <form class="saisie" onsubmit="return repondre(event,'${uid}')"><input id="rep" placeholder="Votre réponse…" maxlength="1000" autocomplete="off" value="${esc(saisie)}"><button class="btn">Envoyer</button></form></div>`;
  const f = $('fil'); if (f && !silencieux) f.scrollTop = f.scrollHeight; chargerConv()
}
function fermerConv() { convOuverte = null; chargerConv() }
async function repondre(e, uid) {
  e.preventDefault(); const t = $('rep').value.trim(); if (!t) return false;
  return avec(e.submitter || document.querySelector('.saisie .btn'), async () => { const r = await sb.rpc('admin_repondre', { p_user: uid, p_texte: t }); if (r.error) return erreur(r.error), false; $('rep').value = ''; await ouvrirConv(uid); return false })
}

/* ---------- Joueurs : liste automatique, recherche, filtre ---------- */
function filtrer(st) { filtreStatut = st; document.querySelectorAll('#filtre-statut button').forEach(b => b.classList.toggle('on', b.dataset.s === st)); listeJoueurs(true) }
function rechercheAuto() { clearTimeout(tRech); tRech = setTimeout(() => listeJoueurs(true), 350) }
async function listeJoueurs(reset) {
  if (reset) pageJ = 0;
  const r = await sb.rpc('admin_joueurs', { p_q: $('q').value, p_statut: filtreStatut, p_limite: 30, p_offset: pageJ * 30 }); if (r.error) return erreur(r.error);
  const l = r.data || [], ligne = x => { const st = STATUTS[x.statut_compte] || STATUTS.actif;
    return `<div class="conv" onclick="dossier('${x.id}')"><div class="av">${esc((x.prenom || '?')[0] + (x.nom || '?')[0]).toUpperCase()}</div><div class="g"><b>${esc(x.prenom)} ${esc(x.nom)} ${x.statut_compte !== 'actif' ? `<span class="badge ${st[1]}">${st[0]}</span>` : ''}</b><span>${x.username ? '@' + esc(x.username) + ' · ' : ''}${fmt(x.telephone)} · inscrit ${jour(x.cree_le)}</span></div><b>${F(x.solde)}</b></div>` };
  const html = l.map(ligne).join('');
  if (reset) $('resultats').innerHTML = `<div class="carte" id="liste-j">${html || '<p class="petit" style="text-align:center">Aucun joueur trouvé.</p>'}</div>${l.length === 30 ? '<button class="btn clair" id="plus-j" onclick="pageJ++;listeJoueurs(false)">Voir plus</button>' : ''}`;
  else { $('liste-j').insertAdjacentHTML('beforeend', html); if (l.length < 30) { const p = $('plus-j'); if (p) p.remove() } }
}

/* ---------- Annonces ---------- */
async function annoncer(b) {
  const t = $('ann').value.trim(); if (!t) return;
  if (!double('Envoyer cette annonce à TOUS les joueurs ?\n\n« ' + t + ' »')) return;
  await avec(b, async () => { const r = await sb.rpc('admin_notifier', { p_tel: '', p_texte: t }); if (r.error) return erreur(r.error); $('ann').value = ''; alert('Annonce envoyée à tous les joueurs.') })
}
async function annoncerUn(b) {
  const tel = num($('ann-tel').value), t = $('ann-un').value.trim(); if (tel.length !== 8 || !t) return alert('Numéro (8 chiffres) et message requis.');
  if (!double(`Envoyer ce message au ${fmt(tel)} ?\n\n« ${t} »`)) return;
  await avec(b, async () => { const r = await sb.rpc('admin_notifier', { p_tel: tel, p_texte: t }); if (r.error) return erreur(r.error); $('ann-un').value = ''; alert('Message envoyé.') })
}

/* ---------- Bilan : joueurs, tickets les plus achetés, trésorerie ---------- */
async function bilan() {
  const [s, st, se] = await Promise.all([sb.rpc('admin_stats'), sb.rpc('admin_tickets_stats'), sb.rpc('admin_series')]); if (s.error) return erreur(s.error); const d = s.data;
  const fraisEnc = Math.round(d.depots * FRAIS_ENC), fraisDec = Math.round(d.retraits_payes * FRAIS_VERS);
  const dispo = d.depots - fraisEnc - d.retraits_payes - fraisDec, aVerser = Number(d.retraits_attente), manque = aVerser - dispo;
  const marge = d.mises ? Math.round(100 * (d.mises - d.gains_payants) / d.mises) : 0, tk = st.data || [], plus = tk.slice().sort((a, b) => b.achetes - a.achetes)[0];
  $('o-bilan').innerHTML = `<div class="carte"><div class="l"><span>Période des statistiques</span><b>${d.depuis ? 'depuis le ' + date(d.depuis) : 'depuis le lancement'}</b></div><div class="rangee"><button class="btn non" onclick="reinitStats(false,this)">Réinitialiser les statistiques</button>${d.depuis ? '<button class="btn clair" onclick="reinitStats(true,this)">Revenir à tout l\'historique</button>' : ''}</div><p class="petit">Rien n'est supprimé : les comptes, soldes, tickets et historiques restent intacts, seul ce bilan repart de zéro.</p></div>
    <div class="kpis">
      <div class="kpi bleu"><span>Joueurs inscrits</span><b>${d.joueurs}</b></div><div class="kpi vert"><span>En ligne maintenant</span><b>${d.en_ligne}</b></div>
      <div class="kpi"><span>Actifs aujourd'hui</span><b>${d.actifs_aujourdhui}</b></div><div class="kpi"><span>Inscrits aujourd'hui</span><b>${d.inscrits_aujourdhui}</b></div></div>
    <div class="carte"><h3>Tickets achetés</h3><p class="petit">${plus && plus.achetes ? 'Le plus acheté : ticket de ' + F(plus.prix) + ' (' + plus.achetes + ' fois)' : 'Aucun achat pour le moment'}</p>
      <table class="tab"><tr><th>Ticket</th><th>Achetés</th><th>Total</th><th>Offerts</th></tr>${tk.map(x => `<tr><td>${F(x.prix)}</td><td>${x.achetes}</td><td>${F(x.total)}</td><td>${x.offerts}</td></tr>`).join('') || '<tr><td colspan="4" class="petit">Aucune vente</td></tr>'}</table></div>
    <div class="carte"><h3>Trésorerie estimée</h3>
      <div class="l"><span>Vraies recharges encaissées (${d.nb_depots})</span><b>${F(d.depots)}</b></div><div class="l"><span>Commission de paiement estimée (${Math.round(FRAIS_ENC * 1000) / 10} %)</span><b>− ${F(fraisEnc)}</b></div>
            <div class="l"><span>Retraits déjà payés (${d.nb_retraits_payes})</span><b>− ${F(d.retraits_payes)}</b></div><div class="l"><span>Frais d'envoi Orange Money estimés (${Math.round(FRAIS_VERS * 1000) / 10} %)</span><b>− ${F(fraisDec)}</b></div>
      <hr style="border:0;border-top:1px solid var(--ligne);margin:8px 0"><div class="l"><span>Disponible estimé sur ton compte de paiement</span><b class="gros">${F(dispo)}</b></div>
      <div class="l"><span>Retraits en attente à verser</span><b>${F(aVerser)}</b></div><div class="l"><span>Soldes détenus par les joueurs</span><b>${F(d.soldes_joueurs)}</b></div>
      ${manque > 0 ? `<div class="alerte">Attention : il manque environ ${F(manque)} pour payer toutes les demandes en attente.</div>` : '<div class="badge b-ok" style="margin-top:6px">Trésorerie suffisante pour les demandes en attente</div>'}
      <p class="petit" style="margin-top:8px">Estimation : vérifie toujours le solde réel dans ton tableau de bord de paiement.</p></div>
    <div class="carte"><h3>Marges</h3><div class="l"><span>Marge sur les tickets payants</span><b>${marge} %</b></div><div class="l"><span>Gains sur tickets payants</span><b>${F(d.gains_payants)}</b></div>
      <div class="l"><span>Gains sur tickets offerts (promotions)</span><b>${F(d.gains_offerts)}</b></div><div class="l"><span>Commissions de parrainage versées (total)</span><b>${F(d.commissions_parrain)}</b></div><div class="l"><span>Commissions de parrainage à recevoir par les parrains</span><b>${F(d.bonus_dus)}</b></div><div class="l"><span>Crédits de TEST admin (hors vraies recharges)</span><b>${F(d.credits_test)}</b></div><div class="l"><span>Frais de retrait perçus</span><b>${F(d.frais_retraits)}</b></div></div>
    <div class="carte"><h3>Séries de tickets</h3>${(se.data || []).map(x => `<div class="ligne"><span>Ticket ${F(x.prix)}</span><span>${x.tires}/${x.taille} · ${F(x.gains_verses)} / ${F(x.gains_total)}</span></div>`).join('') || '<p class="petit">Aucune série.</p>'}</div>`
}

async function reinitStats(annuler, b) {
  if (annuler) { if (!confirm('Revenir à l\'affichage de tout l\'historique ?')) return }
  else if (!double('RÉINITIALISER les statistiques ?\nLe bilan repartira de zéro (rien n\'est supprimé).', 'Confirmation 2/4') || !double('Confirmation 3/4 : les chiffres actuels (recharges, mises, gains, retraits) ne seront plus comptés.', 'Confirmation 4/4 : tu es sûr ? Tu pourras revenir à l\'historique complet.')) return;
  await avec(b, async () => { const r = await sb.rpc('admin_reinitialiser_stats', { p_annuler: !!annuler }); if (r.error) return erreur(r.error); alert(annuler ? 'Historique complet rétabli.' : 'Statistiques réinitialisées.'); bilan() })
}

/* ---------- Croissance : jours depuis le lancement + courbe ---------- */
async function croissance() {
  const r = await sb.rpc('admin_croissance'); if (r.error) return erreur(r.error); const l = r.data || [];
  if (!l.length) return $('o-croissance').innerHTML = `<div class="carte" style="text-align:center"><h3>Suivi de croissance</h3><p class="petit">Le suivi n'est pas encore lancé. Active-le le jour du lancement : les jours, les inscrits et la courbe s'affichent ensuite.</p><button class="btn" onclick="lancerSuivi(this)">Lancer le suivi aujourd'hui</button></div>`;
  $('o-croissance').innerHTML = `<div class="carte"><h3>Évolution depuis le lancement</h3>${courbe(l)}<div class="leg"><span><i style="background:#0A34F0"></i>Joueurs inscrits (total)</span><span><i style="background:#0EA765"></i>Joueurs actifs par jour</span></div></div>
    <div class="carte"><h3>Jour par jour</h3><table class="tab"><tr><th>Date</th><th>Nouveaux</th><th>Actifs</th><th>Recharges</th><th>Total</th></tr>${l.slice().reverse().map(x => `<tr><td>${jour(x.jour)}</td><td>${x.inscrits}</td><td>${x.actifs}</td><td>${F(x.recharges)}</td><td>${x.total_inscrits}</td></tr>`).join('')}</table></div>`
}
function courbe(l) {
  const W = 340, H = 200, g = 28, n = l.length, max = Math.max(1, ...l.map(x => Math.max(x.total_inscrits, x.actifs)));
  const X = i => g + (n === 1 ? (W - 2 * g) / 2 : i * (W - 2 * g) / (n - 1)), Y = v => H - g - v / max * (H - 2 * g);
  const ligne = (cle, c) => `<polyline fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${l.map((x, i) => X(i) + ',' + Y(x[cle])).join(' ')}"/>` + l.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x[cle])}" r="3.5" fill="${c}"/>`).join('');
  const etiq = l.map((x, i) => (n <= 8 || i % Math.ceil(n / 6) === 0) ? `<text x="${X(i)}" y="${H - 8}" font-size="9" text-anchor="middle" fill="#6A7396">${jour(x.jour)}</text>` : '').join('');
  return `<svg class="graph" viewBox="0 0 ${W} ${H}"><line x1="${g}" y1="${H - g}" x2="${W - g}" y2="${H - g}" stroke="#CBD2EE"/><text x="4" y="${Y(max) + 3}" font-size="9" fill="#6A7396">${max}</text>${ligne('total_inscrits', '#0A34F0')}${ligne('actifs', '#0EA765')}${etiq}</svg>`
}
async function lancerSuivi(b) {
  if (!double('Lancer le suivi de croissance à partir d\'AUJOURD\'HUI ?')) return;
  await avec(b, async () => { const r = await sb.rpc('admin_reglage', { p_cle: 'lancement', p_valeur: new Date().toISOString().slice(0, 10) }); if (r.error) return erreur(r.error); croissance() })
}

/* ---------- Contrôle (interrupteurs) et Réglages ---------- */
const PALIERS = [700, 1000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 30000], PRIX = [25, 100, 500, 1000, 2500];
const actif = c => /^(tk_|palier_|bienvenue)/.test(c) ? REG[c] !== '0' : REG[c] === '1';
async function chargerReg() { const r = await sb.rpc('admin_reglages'); if (r.error) { erreur(r.error); return false } REG = {}; (r.data || []).forEach(x => REG[x.cle] = x.valeur); return true }
const sw = (cle, titre, sous) => `<div class="interrupteur"><div><b>${titre}</b><div class="petit">${sous}</div></div><button class="sw ${actif(cle) ? 'on' : ''}" onclick="basculerReglage('${cle}',${JSON.stringify(titre).replace(/"/g, '&quot;')})" aria-label="${titre}"></button></div>`;
const cell = (cle, label) => `<div class="cell-sw"><span>${label}</span><button class="sw ${actif(cle) ? 'on' : ''}" onclick="basculerReglage('${cle}','${label}',true)" aria-label="${label}"></button></div>`;
async function controle() {
  if (!(await chargerReg())) return;
  $('o-controle').innerHTML = `<div class="carte"><h3>Retraits</h3>
      ${sw('retraits_ouverts', 'Retraits ouverts à TOUS les joueurs', actif('retraits_ouverts') ? 'Tous les joueurs peuvent demander un retrait' : 'Mode test : seuls ces numéros peuvent retirer : ' + esc(REG.retrait_testeurs || '—'))}</div>
    <div class="carte"><h3>Tickets en vente</h3><p class="petit">Désactivé : la carte du ticket reste affichée chez les joueurs, mais un message « temporairement indisponible » apparaît au clic.</p>
      <div class="grille-sw">${PRIX.map(p => cell('tk_' + p, nf(p) + ' FCFA')).join('')}</div></div>
    <div class="carte"><h3>Paliers de recharge</h3><p class="petit">Même principe : le palier reste visible, avec un message au clic.</p>
      <div class="grille-sw">${PALIERS.map(p => cell('palier_' + p, nf(p))).join('')}</div></div>
    <div class="carte"><h3>Offres</h3>
      ${sw('bienvenue_actif', '2 tickets gratuits de bienvenue', actif('bienvenue_actif') ? 'Offerts à chaque nouvelle inscription' : 'Suspendus (anti faux comptes)')}
      ${sw('ticket_or_actif', 'TICKET OR', actif('ticket_or_actif') ? 'Débloqué pour les joueurs' : 'Verrouillé (cadenas visible)')}</div>
    <div class="carte"><h3>Code TICKET OR du jour</h3><p class="petit">À changer chaque lundi et vendredi, puis à publier sur la chaîne WhatsApp.</p>
      <input id="r-code" placeholder="Nouveau code" value="${esc(REG.code_or || '')}" autocomplete="off">
      <button class="btn" onclick="enregistrerCode(this)">Enregistrer le code</button>
      <button class="btn clair" onclick="copierMessageOr()">Copier le message prêt pour WhatsApp</button></div>
    <div class="carte"><h3>Bonus spécial</h3><p class="petit">Déclenchement automatique, invisible pour les joueurs. Utilisé ${esc(REG.surprise_nb || 0)} / ${esc(REG.surprise_max || 20)} fois.</p>
      ${sw('surprise_actif', 'Bonus spécial', actif('surprise_actif') ? 'Activé' : 'Désactivé')}
      <label class="petit">Gain versé (FCFA)</label><input id="r-sgain" type="number" value="${esc(REG.surprise_gain || 5000)}">
      <label class="petit">Nombre maximum de bénéficiaires (une seule fois par joueur)</label><input id="r-smax" type="number" value="${esc(REG.surprise_max || 20)}">
      <button class="btn clair" onclick="enregistrerSurprise(this)">Enregistrer</button></div>
    <div class="carte"><h3>Chaîne WhatsApp</h3>
      ${sw('whatsapp_actif', 'Chaîne WhatsApp', actif('whatsapp_actif') ? 'Activée : les joueurs ont reçu la fenêtre d\'invitation' : 'Verrouillée (cadenas visible). Activer = invitation + notification pour tous les joueurs')}
      <label class="petit">Lien de la chaîne</label><input id="r-wa" value="${esc(REG.whatsapp_lien || '')}"><button class="btn clair" onclick="enregistrerLien(this)">Enregistrer le lien</button></div>`
}
function nf(n) { return Number(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ') }
async function basculerReglage(cle, nom, simple) {
  const nv = actif(cle) ? '0' : '1';
  if (simple ? !confirm(`${nv === '1' ? 'ACTIVER' : 'DÉSACTIVER'} « ${nom} » ?`) : !double(`${nv === '1' ? 'ACTIVER' : 'DÉSACTIVER'} « ${nom} » pour tous les joueurs ?`)) return;
  const r = await sb.rpc('admin_reglage', { p_cle: cle, p_valeur: nv }); if (r.error) return erreur(r.error);
  const o = document.querySelector('.onglets .on').dataset.o; if (o === 'reglages') reglages(); else controle()
}
async function enregistrerSurprise(b) {
  if (!double('Enregistrer le gain et le nombre maximum de bénéficiaires ?')) return;
  await avec(b, async () => { for (const [c, id] of [['surprise_gain', 'r-sgain'], ['surprise_max', 'r-smax']]) { const r = await sb.rpc('admin_reglage', { p_cle: c, p_valeur: String($(id).value).trim() }); if (r.error) return erreur(r.error) } alert('Enregistré.'); controle() })
}
async function enregistrerLien(b) {
  const v = $('r-wa').value.trim(); if (!double('Enregistrer ce lien WhatsApp ?\n' + v)) return;
  await avec(b, async () => { const r = await sb.rpc('admin_reglage', { p_cle: 'whatsapp_lien', p_valeur: v }); if (r.error) return erreur(r.error); alert('Lien enregistré.') })
}
function copierMessageOr() {
  const c = ($('r-code').value || '').trim(); if (!c) return alert('Écris d\'abord le code.');
  copier(`🥇 TICKET OR CASHPLAY 🥇\n\nLe code du jour : ${c}\n⏰ Valable aujourd'hui seulement (24 h maximum)\n\n1️⃣ Ouvrez CASHPLAY\n2️⃣ Allez dans « Tickets »\n3️⃣ Entrez le code dans la carte dorée et validez\n\n👉 ${SITE}/\n\nBonne chance ! 🍀`)
}
async function reglages() {
  if (!(await chargerReg())) return;
  const champ = (id, titre, cle, type = 'number') => `<label class="petit">${titre}</label><input id="${id}" type="${type}" value="${esc(REG[cle] == null ? '' : REG[cle])}" autocomplete="off">`;
  $('o-reglages').innerHTML = `<div class="carte"><h3>Montants et frais</h3>
      ${champ('r-depot', 'Recharge minimale (FCFA) — les paliers en dessous deviennent indisponibles', 'depot_min')}${champ('r-retmin', 'Retrait minimal (FCFA)', 'retrait_min')}${champ('r-frais', 'Frais de retrait (%)', 'frais_retrait_pct')}
      ${champ('r-pct', 'Commission du parrain sur chaque retrait de son filleul (%)', 'parrain_pct', 'text')}${champ('r-plafp', 'Plafond de commission par filleul (FCFA, 0 = aucun)', 'parrain_plafond')}
      ${champ('r-plafj', 'Plafond de retrait par jour et par joueur (FCFA, 0 = aucun)', 'retrait_plafond_jour')}
      <label class="petit">Numéros autorisés à retirer tant que les retraits ne sont pas ouverts à tous (séparés par une virgule)</label><input id="r-testeurs" value="${esc(REG.retrait_testeurs || '')}" autocomplete="off"></div>
    <div class="carte"><h3>TICKET OR et bienvenue</h3>
      ${champ('r-orfil', 'TICKET OR : nombre de filleuls requis', 'or_filleuls')}${champ('r-orrec', 'TICKET OR : recharges cumulées requises (FCFA)', 'or_recharges')}
      ${champ('r-ormin', 'TICKET OR : gain minimum (FCFA)', 'or_gain_min')}${champ('r-ormax', 'TICKET OR : gain maximum (FCFA, par pas de 5)', 'or_gain_max')}
      ${champ('r-bnb', 'Bienvenue : nombre de tickets offerts (0 à 10)', 'bienvenue_nb')}${champ('r-bmin', 'Bienvenue : gain minimum par ticket (FCFA)', 'bienvenue_gain_min')}${champ('r-bmax', 'Bienvenue : gain maximum par ticket (FCFA)', 'bienvenue_gain_max')}</div>
    <div class="carte"><h3>Application</h3>
      ${champ('r-licence', 'Numéro de licence (affiché sur l\'écran de connexion)', 'licence', 'text')}${champ('r-apk', 'Lien de téléchargement APK', 'apk', 'text')}</div>
    <div class="carte"><h3>Mode maintenance</h3>
      ${sw('maintenance_actif', 'Maintenance', actif('maintenance_actif') ? 'ACTIVE : les joueurs voient le message et ne peuvent plus jouer' : 'Désactivée')}
      <label class="petit">Message affiché aux joueurs</label><textarea id="r-maint" maxlength="300">${esc(REG.maintenance_msg || '')}</textarea></div>
    <button class="btn" onclick="enregistrerMontants(this)">Enregistrer tous les réglages</button>
    <div class="carte" style="margin-top:14px"><h3>Compte</h3><button class="btn non" onclick="deconnexionAdmin()">Se déconnecter de l'administration</button></div>`
}
async function enregistrerCode(b) {
  const c = $('r-code').value.trim(); if (!c) return alert('Écris le code.');
  const j = new Date().getUTCDay(); if (j !== 1 && j !== 5 && !confirm("Aujourd'hui n'est ni un lundi ni un vendredi : le serveur REFUSERA ce code aujourd'hui et il n'ouvrira rien le jour suivant. Continuer quand même ?")) return;
  if (!double(`Définir le code TICKET OR : « ${c} » ?\nValable uniquement le lundi et le vendredi, 24 h maximum après cet enregistrement.`)) return;
  await avec(b, async () => { const r = await sb.rpc('admin_definir_code_or', { p_code: c }); if (r.error) return erreur(r.error); alert('Code enregistré.') })
}
async function enregistrerMontants(b) {
  if (!double('Enregistrer ces réglages ?')) return;
  await avec(b, async () => {
    for (const [cle, id] of [['depot_min', 'r-depot'], ['retrait_min', 'r-retmin'], ['frais_retrait_pct', 'r-frais'], ['parrain_pct', 'r-pct'], ['parrain_plafond', 'r-plafp'], ['retrait_plafond_jour', 'r-plafj'], ['retrait_testeurs', 'r-testeurs'], ['or_filleuls', 'r-orfil'], ['or_recharges', 'r-orrec'], ['or_gain_min', 'r-ormin'], ['or_gain_max', 'r-ormax'], ['bienvenue_nb', 'r-bnb'], ['bienvenue_gain_min', 'r-bmin'], ['bienvenue_gain_max', 'r-bmax'], ['licence', 'r-licence'], ['apk', 'r-apk'], ['maintenance_msg', 'r-maint']]) {
      const r = await sb.rpc('admin_reglage', { p_cle: cle, p_valeur: String($(id).value).trim() }); if (r.error) return erreur(r.error)
    } alert('Réglages enregistrés.')
  })
}
