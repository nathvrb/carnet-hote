/* Espace client · « Mon parc » : une île 3D par logement, zoom à l'entrée, fiche du logement.
   Appelé par espace.js : window.cdhParc(livrets, admin). Aucune limite de nombre de logements :
   au-delà de ce qui tient dans la largeur, les îles rapetissent puis la scène défile. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var P = window.CDH_PARC, K = window.CDH_CLOUD, C = window.CDH_CONFIG || {};
  var I = window.cdhIcon || function () { return ""; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var LS = [], ADMIN = false, CONT = {}, QST = {}, SEL = -1, GEO = [], RAF = 0;
  var COMPACT = function () { return window.innerWidth < 760; };
  var reduit = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");

  function toast(t) { if (window.cdhToast) window.cdhToast(t); }
  function plur(n, a, b) { return n + " " + (n > 1 ? b : a); }

  /* ------------------------------------------------ données */
  function contenuDe(l) {
    if (CONT[l.id]) return CONT[l.id];
    return { nom: l.nom, ville: l.ville, sousTitre: l.sousTitre, type: l.type, carte: l.carte, adresse: l.adresse, parc: l.parc };
  }
  function choixDe(l) { return P.choix(contenuDe(l)); }
  /* ancienne fonction cdh_moi (sans « parc ») : on lit chaque livret pour deviner le décor */
  function completer() {
    var manque = LS.filter(function (l) { return !("parc" in l) && !("sousTitre" in l) && !CONT[l.id]; });
    if (!manque.length || !K || !K.lire) return;
    var reste = manque.length;
    manque.forEach(function (l) {
      K.lire(l.id).then(function (r) { if (r && r.contenu) CONT[l.id] = r.contenu; }, function () {}).then(function () {
        if (--reste === 0) dessiner();
      });
    });
  }

  /* ------------------------------------------------ rendu */
  window.cdhParc = function (ls, admin) {
    LS = ls || []; ADMIN = !!admin; SEL = -1;
    var box = $("parc"); if (!box) return;
    var en = LS.filter(function (l) { return l.actif; }).length;
    var vues = LS.reduce(function (a, l) { return a + (+l.vues30 || 0); }, 0);
    if (!LS.length) {
      box.innerHTML = '<div class="parc"><div class="parc-head"><div><p class="es-sur">Espace client</p><h1>Mon parc</h1>' +
        '<p class="lead">Aucun logement n\'est encore relié à ce compte. Écrivez-nous : nous l\'associons à votre compte.</p>' +
        '<div class="quick"><a class="btn primary" href="mailto:' + esc(C.email || "contact@carnetdhote.fr") + '">Nous écrire</a></div></div></div></div>';
      return;
    }
    box.innerHTML = '<div class="parc" id="parc-root">' +
      '<div class="parc-head"><div class="parc-titre"><p class="es-sur">Espace client</p><h1>Mon parc</h1>' +
      '<p class="lead">' + plur(LS.length, "logement", "logements") + ", " + plur(en, "livret en ligne", "livrets en ligne") + ". Touchez une maison pour entrer dedans.</p></div>" +
      '<div class="parc-kpi">' +
      kpi("globe", "o", vues, vues > 1 ? "ouvertures · 30 j" : "ouverture · 30 j") +
      kpi("recherche", "q", "…", "questions ce mois") +
      kpi("maison", "l", LS.length, LS.length > 1 ? "logements" : "logement") +
      "</div></div>" +
      '<div class="parc-scene" id="parc-scene"><div class="parc-monde" id="parc-monde"></div>' +
      '<section class="parc-fiche" id="parc-fiche" hidden aria-labelledby="pf-nom" tabindex="-1"></section></div>' +
      (LS.length > 1 ? '<div class="parc-liste" role="list" aria-label="Vos logements">' + LS.map(function (l, i) {
        var ch = choixDe(l);
        return '<button type="button" role="listitem" class="pl-chip" data-ile="' + i + '"><span class="ile-ic ic-' + ch.decor + '" aria-hidden="true">' + I("maison", "ico-s") + "</span>" + esc(l.nom || l.id) + '<span class="ile-badge" data-badge-l="' + i + '" hidden></span></button>';
      }).join("") + "</div>" : "") +
      "</div>";
    dessiner();
    completer();
    var sc = $("parc-scene"), larg = 0;
    if (window.ResizeObserver && sc) new ResizeObserver(function () {
      var cle = sc.clientWidth + "x" + (document.body.classList.contains("es-pleine") ? sc.clientHeight : 0);
      if (cle === larg) return; larg = cle;
      var s = SEL; placer(); if (s > -1) entrer(s);
    }).observe(sc);
  };
  function kpi(ic, k, v, lab) {
    return '<div class="pk pk-' + k + '"><span class="pk-ic" aria-hidden="true">' + I(ic, "ico-s") + '</span><b data-kpi="' + k + '">' + v + "</b><span>" + lab + "</span></div>";
  }
  window.cdhParcQuestions = function (id, r) {
    QST[id] = r || {};
    var tot = 0, n = 0;
    Object.keys(QST).forEach(function (k) { tot += +QST[k].mois || 0; n++; });
    var el = document.querySelector('[data-kpi="q"]'); if (el && n >= LS.length) el.textContent = tot;
    else if (el) el.textContent = tot;
    majBadges();
  };
  function majBadges() {
    LS.forEach(function (l, i) {
      var b = document.querySelector('[data-badge="' + i + '"]'); if (!b) return;
      var q = QST[l.id], n = q && q.sansReponse ? q.sansReponse.length : 0;
      b.hidden = !n; b.textContent = n; b.title = n ? plur(n, "question sans réponse", "questions sans réponse") : "";
      var b2 = document.querySelector('[data-badge-l="' + i + '"]'); if (b2) { b2.hidden = !n; b2.textContent = n; }
    });
  }

  /* Une seule île : chaque logement est une parcelle carrée, les parcelles libres complètent le rectangle.
     Pas des parcelles dans l'image (en fraction de sa largeur) : AX, AY ; sommet du losange à (50 %, 42,4 %). */
  var AX = 0.3611, AY = 0.1914, SLOTS = [], LIBRES = [];
  function grille(n) {
    var c = Math.max(1, Math.ceil(Math.sqrt(n))), r = Math.ceil(n / c);
    /* les logements en bord de mer vont sur le bord avant gauche, là où l'eau touche le bord de l'île */
    var cases = [], k, i, j;
    for (j = 0; j < r; j++) for (i = 0; i < c; i++) cases.push({ i: i, j: j });
    var mer = [], autres = [];
    LS.forEach(function (l, idx) { (choixDe(l).decor === "mer" ? mer : autres).push(idx); });
    var avant = cases.filter(function (q) { return q.j === r - 1; }), reste = cases.filter(function (q) { return q.j !== r - 1; });
    var ordre = [], pris = {};
    mer.forEach(function (idx) { var q = avant.shift() || reste.shift(); ordre[idx] = q; });
    var libres = avant.concat(reste);
    autres.forEach(function (idx) { ordre[idx] = libres.shift(); });
    return { c: c, r: r, slots: ordre, libres: libres };
  }
  function placer() {
    var sc = $("parc-scene"), monde = $("parc-monde"); if (!sc || !monde) return;
    var n = LS.length, W = sc.clientWidth, compact = COMPACT();
    if (!W) return;
    $("parc-root").classList.toggle("compact", compact);
    $("parc-root").classList.toggle("dense", n > (compact ? 4 : 6));
    var g = grille(n), c = g.c, r = g.r, k2 = c + r - 2, plein = document.body.classList.contains("es-pleine");
    var T, largeur, PADT = 66, X0, Y0, H, dy, gauche = 12, Wu = W - 24;
    if (plein) {
      /* pleine page : l'île occupe la place à droite du titre, à la hauteur de l'écran */
      H = sc.clientHeight; gauche = W > 1300 ? 500 : 450; Wu = W - gauche - 40; PADT = 70;
      T = Math.max(170, Math.min(n === 1 ? 600 : 680, Wu / (k2 * AX + 0.722), (H - PADT - 30) / (k2 * AY + 0.95)));
    } else {
      var maxT = n === 1 ? (compact ? 340 : 500) : 470, mini = compact ? 150 : 180;
      if (compact) PADT = n > 4 ? 22 : 46;
      T = Math.max(mini, Math.min(maxT, Wu / (k2 * AX + 0.722)));
    }
    largeur = (k2 * AX + 0.722) * T;
    X0 = gauche + Math.max(0, (Wu - largeur) / 2) + (r - 1) * AX * T - 0.139 * T;
    Y0 = PADT - 0.1 * T;
    var haut = Y0 + k2 * AY * T + 0.92 * T + 12;
    if (!plein) H = Math.max(haut, compact ? 240 : 480);
    dy = Math.max(0, (H - haut) / 2);
    monde.style.width = Math.max(W, gauche + largeur + 24) + "px"; monde.style.height = H + "px";
    if (!plein) sc.style.height = H + "px"; else sc.style.height = "";
    GEO = [];
    function pose(el, q) {
      var x = X0 + (q.i - q.j) * AX * T, y = dy + Y0 + (q.i + q.j) * AY * T;
      el.style.left = x + "px"; el.style.top = y + "px"; el.style.width = T + "px"; el.style.zIndex = 10 + q.i + q.j;
      return { x: x, y: y, T: T };
    }
    monde.querySelectorAll(".ile[data-i]").forEach(function (el) {
      var idx = +el.dataset.i, q = g.slots[idx]; GEO[idx] = pose(el, q);
      var nom = monde.querySelector('.ile-nom[data-ile="' + idx + '"]'), pos = P.pos[el.dataset.bat];
      if (nom && pos) { nom.style.left = (GEO[idx].x + T * pos.pin[0] / 100) + "px"; nom.style.top = (GEO[idx].y + T * pos.pin[1] / 100) + "px"; nom.classList.toggle("petite", T < 300 || n > 6 || compact); }
    });
    var lib = monde.querySelectorAll(".ile-libre");
    lib.forEach(function (el, k) { el.hidden = k >= g.libres.length; if (k < g.libres.length) pose(el, g.libres[k]); });
    var aj = monde.querySelector(".ile-ajout");
    if (aj) { aj.hidden = !g.libres.length; if (g.libres.length) { var q = g.libres[0], x = X0 + (q.i - q.j) * AX * T, y = dy + Y0 + (q.i + q.j) * AY * T; aj.style.left = (x + T * 0.5) + "px"; aj.style.top = (y + T * 0.6) + "px"; } }
    var om = monde.querySelector(".parc-ombre");
    if (om) { var cx = X0 + ((c - 1) - (r - 1)) / 2 * AX * T + 0.5 * T, by = dy + Y0 + k2 * AY * T + 0.88 * T; om.style.left = (cx - largeur * 0.42) + "px"; om.style.width = (largeur * 0.84) + "px"; om.style.top = (by - 0.06 * T) + "px"; om.style.height = (0.16 * T) + "px"; }
    if (compact && largeur + 24 > W) sc.scrollLeft = (largeur + 24 - W) / 2;
  }

  function dessiner() {
    var monde = $("parc-monde"); if (!monde) return;
    var g = grille(LS.length);
    monde.innerHTML = '<div class="parc-ombre" aria-hidden="true"></div>' + LS.map(function (l, i) {
      var ch = choixDe(l);
      return '<div class="ile" data-i="' + i + '" data-bat="' + ch.batiment + '">' +
        '<img src="' + P.image(ch.decor, ch.batiment) + '" alt="" loading="' + (i < 12 ? "eager" : "lazy") + '" decoding="async" draggable="false">' +
        '<button type="button" class="ile-hit" data-ile="' + i + '" aria-label="Entrer dans ' + esc(l.nom || l.id) + '"></button>' +
        "</div>";
    }).join("") + g.libres.map(function () {
      return '<div class="ile ile-libre" aria-hidden="true"><img src="' + P.libre() + '" alt="" decoding="async" draggable="false"></div>';
    }).join("") +
      '<a class="ile-ajout" href="mailto:' + esc(C.email || "contact@carnetdhote.fr") + "?subject=" + encodeURIComponent("Ajouter un logement") + '">+ Ajouter un logement</a>' +
      '<div class="parc-noms">' + LS.map(function (l, i) {
      var ch = choixDe(l), pos = P.pos[ch.batiment], v = +l.vues30 || 0;
      return '<button type="button" class="ile-nom" data-ile="' + i + '" style="left:' + pos.pin[0] + "%;top:" + pos.pin[1] + '%" tabindex="-1" aria-hidden="true">' +
        '<span class="ile-ic ic-' + ch.decor + '" aria-hidden="true">' + I("maison", "ico-s") + "</span>" +
        "<span><b>" + esc(l.nom || l.id) + '</b><small><i class="' + (l.actif ? "on" : "off") + '"></i>' + (l.actif ? "En ligne" : "Hors ligne") + " · " + plur(v, "ouverture", "ouvertures") + "</small></span>" +
        '<span class="ile-badge" data-badge="' + i + '" hidden></span></button>';
    }).join("") + "</div>";
    monde.querySelectorAll("img").forEach(function (img) {
      img.addEventListener("error", function () { img.style.visibility = "hidden"; });
    });
    placer();
    majBadges();
  }

  /* ------------------------------------------------ zoom et fiche */
  function entrer(i) {
    var l = LS[i]; if (!l) return;
    SEL = i;
    var root = $("parc-root"), monde = $("parc-monde"), sc = $("parc-scene");
    root.classList.add("zoom");
    if (COMPACT()) { var top = sc.getBoundingClientRect().top + window.scrollY - 70; window.scrollTo({ top: top, behavior: reduit && reduit.matches ? "auto" : "smooth" }); }
    monde.querySelectorAll(".ile[data-i]").forEach(function (el) { var k = +el.dataset.i; el.classList.toggle("autre", k !== i); el.classList.toggle("choisie", k === i); });
    if (GEO[i]) {
      var g = GEO[i], ch = choixDe(l), pos = P.pos[ch.batiment];
      var cx = g.x + g.T * pos.c[0] / 100, cy = g.y + g.T * pos.c[1] / 100;
      var W = sc.clientWidth, H = sc.clientHeight, compact = COMPACT();
      var s = Math.min(2.6, Math.max(1.15, (H * (compact ? 0.62 : 0.82)) / g.T));
      var plein = document.body.classList.contains("es-pleine");
      if (plein) s = Math.min(2.4, Math.max(1.15, (H * 0.7) / g.T));
      var tx = (compact ? W * 0.5 + sc.scrollLeft : plein ? (W - 420) * 0.5 : W * 0.3) - cx * s, ty = (compact ? H * 0.42 : H * 0.52) - cy * s;
      monde.style.transform = "translate(" + tx.toFixed(0) + "px," + ty.toFixed(0) + "px) scale(" + s.toFixed(3) + ")";
    }
    fiche(l, i);
  }
  function sortir() {
    var root = $("parc-root"), monde = $("parc-monde"), f = $("parc-fiche");
    if (!root) return;
    root.classList.remove("zoom");
    monde.style.transform = "";
    monde.querySelectorAll(".ile").forEach(function (el) { el.classList.remove("autre", "choisie"); });
    if (f) f.hidden = true;
    var i0 = SEL; SEL = -1;
    dessiner();
    var b = i0 > -1 && monde.querySelector('.ile-hit[data-ile="' + i0 + '"]');
    if (b) b.focus({ preventScroll: true });
  }
  function fiche(l, i) {
    var f = $("parc-fiche"), url = window.cdhLivretUrl ? window.cdhLivretUrl(l.id) : "livret.html#" + l.id;
    var ch = choixDe(l), q = QST[l.id], nq = q && q.sansReponse ? q.sansReponse.length : 0;
    var M = (window.cdhMenageEtat || {})[l.id];
    var opt = function (liste, v) { return liste.map(function (x) { return '<option value="' + x.k + '"' + (x.k === v ? " selected" : "") + ">" + esc(x.l) + "</option>"; }).join(""); };
    var menage = M && M.actif
      ? '<p class="meta">Option active : votre équipe a son lien, ses consignes et sa liste de tâches.</p><div class="pf-actions">' +
        (M.jeton ? '<a class="btn" href="menage.html#' + esc(M.jeton) + '" target="_blank" rel="noopener">' + I("oeil", "ico-s") + "Voir le livret ménage</a>" : "") +
        '<button class="btn" type="button" data-goto="menage">' + I("linge", "ico-s") + "Réglages et passages</button></div>"
      : '<p class="meta">Un livret pour la personne qui fait le ménage : consignes, tâches par pièce, signalements avec photo. 3 € par mois et par logement.</p><div class="pf-actions"><button class="btn" type="button" data-goto="menage">' + I("linge", "ico-s") + "Découvrir l'option</button></div>";
    f.innerHTML =
      '<button type="button" class="pf-retour" data-parc-retour>' + I("retour", "ico-s") + "Retour au parc</button>" +
      '<p class="es-sur">' + esc(P.decors.filter(function (x) { return x.k === ch.decor; })[0].l) + (l.ville ? " · " + esc(l.ville) : "") + "</p>" +
      '<h2 id="pf-nom">' + esc(l.nom || l.id) + "</h2>" +
      '<p class="meta"><span class="status ' + (l.actif ? "ok" : "off") + '">' + (l.actif ? "En ligne" : "Hors ligne") + "</span> " + plur(+l.vues30 || 0, "ouverture", "ouvertures") + " ces 30 derniers jours" + (nq ? " · <b>" + plur(nq, "question sans réponse", "questions sans réponse") + "</b>" : "") + "</p>" +
      '<div class="pf-bloc"><h3>' + I("livre", "ico-s") + "Livret d'accueil</h3>" +
      '<div class="pf-actions"><a class="btn primary" href="console.html?compte#' + esc(l.id) + '">' + I("crayon", "ico-s") + "Modifier</a>" +
      '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">' + I("oeil", "ico-s") + "Voir</a>" +
      '<button class="btn" type="button" data-copy="' + esc(url) + '">' + I("copier", "ico-s") + "Copier le lien</button>" +
      '<button class="btn" type="button" data-goto="affiche">' + I("qr", "ico-s") + "QR code</button>" +
      (nq ? '<button class="btn" type="button" data-goto="questions">' + I("recherche", "ico-s") + "Questions</button>" : "") + "</div></div>" +
      '<div class="pf-bloc"><h3>' + I("linge", "ico-s") + "Ménage et linge</h3>" + menage + "</div>" +
      '<div class="pf-bloc"><h3>' + I("crayon", "ico-s") + "Réglages de l'île</h3>" +
      '<div class="pf-reg"><label class="fld" for="pf-decor"><span>Décor</span><select id="pf-decor">' + opt(P.decors, ch.decor) + "</select></label>" +
      '<label class="fld" for="pf-bat"><span>Bâtiment</span><select id="pf-bat">' + opt(P.batiments, ch.batiment) + "</select></label></div>" +
      '<div class="pf-actions"><button class="btn" type="button" id="pf-save" data-i="' + i + '">Enregistrer le décor</button></div>' +
      '<p class="meta pf-note">' + (ch.auto ? "Décor choisi automatiquement d'après votre livret." : "Décor choisi pour ce logement.") + "</p></div>";
    f.hidden = false;
    f.querySelectorAll("[data-goto]").forEach(function (b) { b.addEventListener("click", sortir); });
    setTimeout(function () { f.focus({ preventScroll: true }); }, reduit && reduit.matches ? 0 : 380);
  }
  function apercu() {
    if (SEL < 0) return;
    var d = $("pf-decor").value, b = $("pf-bat").value;
    var img = document.querySelector('.ile[data-i="' + SEL + '"] img'); if (img) img.src = P.image(d, b);
    var ile = document.querySelector('.ile[data-i="' + SEL + '"]'); if (ile) ile.dataset.bat = b;
  }
  function enregistrer(btn) {
    var i = +btn.dataset.i, l = LS[i]; if (!l || !K) return;
    var parc = { decor: $("pf-decor").value, batiment: $("pf-bat").value };
    btn.disabled = true; btn.textContent = "Enregistrement…";
    K.lire(l.id).then(function (r) {
      var c = (r && r.contenu) || {};
      c.parc = parc;
      return K.publier(l.id, c, r.publieLe).then(function (o) { CONT[l.id] = c; l.parc = parc; if (o && o.publieLe) l.publieLe = o.publieLe; });
    }).then(function () {
      toast("Décor enregistré");
      btn.disabled = false; btn.textContent = "Enregistrer le décor";
      var n = document.querySelector(".pf-note"); if (n) n.textContent = "Décor choisi pour ce logement.";
    }, function (er) {
      btn.disabled = false; btn.textContent = "Enregistrer le décor";
      toast(er && er.message ? er.message : "Impossible pour le moment, réessayez");
    });
  }

  /* ------------------------------------------------ événements */
  document.addEventListener("click", function (e) {
    var t = e.target;
    var ile = t.closest && t.closest("[data-ile]");
    if (ile && $("parc-root") && $("parc-root").contains(ile)) {
      var i = +ile.dataset.ile;
      if (SEL === i) return; e.preventDefault(); entrer(i); return;
    }
    if (t.closest && t.closest("[data-parc-retour]")) { sortir(); return; }
    if (t.id === "pf-save") { enregistrer(t); return; }
    if (SEL > -1 && t.closest && !t.closest("#parc-fiche") && !t.closest(".ile.choisie") && (t.closest("#parc-scene") || (COMPACT() && t.closest("#parc-root")))) sortir();
  });
  /* ------------------------------------------------ menu en haut et pleine page (ordinateur) */
  var nav = $("es-nav"), cbar = $("cbar"), chez = nav && nav.parentNode, apres = nav && nav.nextSibling;
  var mqHaut = window.matchMedia("(min-width: 861px)");
  var COURT = { accueil: "Mon parc", livrets: "Livrets", stats: "Statistiques", questions: "Questions", menage: "Ménage", affiche: "QR code", boutique: "Boutique", aide: "Aide", compte: "Mon compte" };
  if (nav) nav.querySelectorAll("[data-sp]").forEach(function (b) {
    var t = b.lastChild; if (!t || t.nodeType !== 3) return;
    var long = document.createElement("span"); long.className = "l-long"; long.textContent = t.textContent;
    var court = document.createElement("span"); court.className = "l-court"; court.textContent = COURT[b.dataset.sp] || t.textContent;
    b.replaceChild(long, t); b.appendChild(court);
  });
  function majVue() {
    if (!nav) return;
    var tab = document.querySelector('[data-view="tableau"]'), vis = !!(tab && !tab.hidden);
    var acc = document.querySelector('[data-panel="accueil"]');
    if (nav.parentNode === cbar) { if (nav.hidden === vis) nav.hidden = !vis; }
    var plein = mqHaut.matches && vis && !!acc && !acc.hidden;
    if (plein !== document.body.classList.contains("es-pleine")) {
      document.body.classList.toggle("es-pleine", plein);
      requestAnimationFrame(function () { var s = SEL; placer(); if (s > -1) entrer(s); });
    }
  }
  function placerNav() {
    if (!nav || !cbar) return;
    document.body.classList.toggle("es-haut", mqHaut.matches);
    if (mqHaut.matches) { if (nav.parentNode !== cbar) cbar.insertBefore(nav, $("who")); }
    else if (nav.parentNode !== chez) { chez.insertBefore(nav, apres); nav.hidden = false; }
    majVue();
  }
  if ($("main")) new MutationObserver(majVue).observe($("main"), { attributes: true, subtree: true, attributeFilter: ["hidden"] });
  if (mqHaut.addEventListener) mqHaut.addEventListener("change", placerNav); else if (mqHaut.addListener) mqHaut.addListener(placerNav);
  placerNav();

  function survol(e, on) {
    var h = e.target.closest && e.target.closest(".ile-hit"); if (!h) return;
    var nom = document.querySelector('.ile-nom[data-ile="' + h.dataset.ile + '"]'); if (nom) nom.classList.toggle("vu", on);
  }
  document.addEventListener("mouseover", function (e) { survol(e, true); });
  document.addEventListener("mouseout", function (e) { survol(e, false); });
  document.addEventListener("focusin", function (e) { survol(e, true); });
  document.addEventListener("focusout", function (e) { survol(e, false); });
  document.addEventListener("change", function (e) { if (e.target.id === "pf-decor" || e.target.id === "pf-bat") apercu(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && SEL > -1) sortir(); });
  if (!window.ResizeObserver) window.addEventListener("resize", function () {
    cancelAnimationFrame(RAF);
    RAF = requestAnimationFrame(function () { var s = SEL; placer(); if (s > -1) entrer(s); });
  });
})();
