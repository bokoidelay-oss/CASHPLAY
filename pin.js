/* Écran de code (clavier numérique) — utilisé par l'application et par l'administration.
   PIN.ouvrir({ titre, sous, bouton, longueur, classique, lienClassique, onRetour, onValider(code, estClassique) })
   onValider retourne { erreur: "message" } pour afficher une erreur ; s'il ouvre un nouvel écran (PIN.ouvrir) l'écran suivant remplace celui-ci. */
const PIN = (() => {
  let el, cfg = null, code = '', voir = false, classique = false, occupe = false;
  const LOGO = '<svg viewBox="0 0 128 128" class="pin-logo"><defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0A34F0"/><stop offset="1" stop-color="#4C7DFF"/></linearGradient></defs><rect width="128" height="128" rx="32" fill="url(#pg)"/><path d="M64 64C52 44 24 36 24 64s28 20 40 0 40-20 40 0-28 28-40 0z" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/></svg>';
  const OEIL = '<svg viewBox="0 0 24 24" class="pin-i"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const OEIL_OFF = '<svg viewBox="0 0 24 24" class="pin-i"><path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0112 5c6 0 10 7 10 7a17 17 0 01-3.2 4M6.5 6.6C3.7 8.4 2 12 2 12s4 7 10 7a9.5 9.5 0 004.2-1"/></svg>';
  const EFFACE = '<svg viewBox="0 0 24 24" class="pin-i"><path d="M9 5h10a2 2 0 012 2v10a2 2 0 01-2 2H9l-6-7z"/><path d="M13 9.5l5 5M18 9.5l-5 5"/></svg>';
  const RETOUR = '<svg viewBox="0 0 24 24" class="pin-i"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
  const $ = s => el.querySelector(s);
  function construire() {
    el = document.createElement('div'); el.id = 'pin';
    el.innerHTML = `<button class="pin-retour" type="button" data-a="retour">${RETOUR}</button>
      <div class="pin-haut">${LOGO}<h2 id="pin-titre"></h2><p id="pin-sous"></p><div class="pin-pts" id="pin-pts"></div><div class="pin-err" id="pin-err"></div>
        <a class="pin-lien" id="pin-lien" href="#" data-a="classique"></a></div>
      <div class="pin-bas">
        <div class="pin-clavier" id="pin-clavier">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-n="${n}">${n}</button>`).join('')}
          <button type="button" data-a="oeil" class="pin-oeil" id="pin-oeil"></button><button type="button" data-n="0">0</button><button type="button" data-a="efface" class="pin-efface">${EFFACE}</button></div>
        <div class="pin-mdp" id="pin-mdp"><input type="password" id="pin-champ" autocomplete="current-password"></div>
        <button class="btn" type="button" id="pin-ok" data-a="ok"></button>
      </div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-n],[data-a]'); if (!b) return; e.preventDefault();
      if (b.dataset.n !== undefined) return taper(b.dataset.n);
      ({ efface, oeil, ok: valider, classique: basculerClassique, retour: () => cfg && cfg.onRetour ? cfg.onRetour() : fermer() })[b.dataset.a]()
    });
    el.addEventListener('keydown', e => { if (e.key === 'Enter') valider(); else if (!classique && /^\d$/.test(e.key)) taper(e.key); else if (!classique && e.key === 'Backspace') efface() });
  }
  function points() {
    const L = cfg.longueur; $('#pin-pts').innerHTML = Array.from({ length: L }, (_, i) => `<span class="${i < code.length ? 'p-plein' : ''}">${voir && i < code.length ? code[i] : ''}</span>`).join('');
    $('#pin-oeil').innerHTML = voir ? OEIL_OFF : OEIL; $('#pin-ok').disabled = classique ? false : code.length < L
  }
  function taper(n) { if (occupe || classique || code.length >= cfg.longueur) return; code += n; if (navigator.vibrate) navigator.vibrate(6); erreur(''); points() }
  function efface() { if (occupe) return; code = code.slice(0, -1); points() }
  function oeil() { voir = !voir; points() }
  function erreur(m) { $('#pin-err').textContent = m || '' }
  function basculerClassique() {
    classique = !classique; code = ''; $('#pin-clavier').style.display = classique ? 'none' : 'grid'; $('#pin-mdp').style.display = classique ? 'block' : 'none';
    $('#pin-pts').style.display = classique ? 'none' : 'flex'; $('#pin-lien').textContent = classique ? cfg.lienClavier : cfg.lienClassique; $('#pin-champ').value = ''; points();
    if (classique) setTimeout(() => $('#pin-champ').focus(), 50)
  }
  async function valider() {
    if (occupe) return; const c = classique ? $('#pin-champ').value : code; if (!c || (!classique && c.length < cfg.longueur)) return;
    const courant = cfg; occupe = true; const b = $('#pin-ok'); b.classList.add('charge'); b.insertAdjacentHTML('beforeend', '<span class="pts"><i></i><i></i><i></i></span>');
    el.classList.add('veille'); let r;
    try { r = await cfg.onValider(c, classique) } catch (e) { r = { erreur: String(e.message || e) } }
    occupe = false; b.classList.remove('charge'); const p = b.querySelector('.pts'); if (p) p.remove(); el.classList.remove('veille');
    if (cfg !== courant) return;                                   // un nouvel écran a été ouvert par le gestionnaire
    if (r && r.erreur) { erreur(r.erreur); code = ''; $('#pin-champ').value = ''; points(); const pts = $('#pin-pts'); pts.classList.remove('secoue'); void pts.offsetWidth; pts.classList.add('secoue'); if (navigator.vibrate) navigator.vibrate(120) }
    else fermer()
  }
  function ouvrir(c) {
    if (!el) construire();
    cfg = Object.assign({ longueur: 6, classique: false, lienClassique: '', lienClavier: '', bouton: 'OK' }, c); code = ''; voir = false; classique = false; occupe = false;
    $('#pin-titre').textContent = cfg.titre || ''; $('#pin-sous').textContent = cfg.sous || ''; $('#pin-ok').textContent = cfg.bouton; erreur('');
    $('#pin-clavier').style.display = 'grid'; $('#pin-mdp').style.display = 'none'; $('#pin-pts').style.display = 'flex';
    $('#pin-lien').style.display = cfg.classique ? 'inline' : 'none'; $('#pin-lien').textContent = cfg.lienClassique;
    el.classList.add('vu'); points()
  }
  function fermer() { if (el) el.classList.remove('vu'); code = ''; cfg = null }
  return { ouvrir, fermer }
})();