/* Livret ménage et linge : page de l'équipe de ménage, ouverte avec le lien secret menage.html#<jeton>.
   Pas de compte. Trois écrans : le ménage du jour (pièces et avancement), une pièce (tâches à cocher,
   photo du résultat attendu), la fin (photos de preuve, mot pour l'hôte, prénom, « Valider le ménage »).
   Barre du bas toujours visible : « Signaler » (casse, panne, oubli, stock, linge) et « Terminer ». */
(function () {
  var K = window.CDH_CLOUD, I = window.cdhIcon || function () { return ""; };
  var app = document.getElementById("app");
  var jeton = String(location.hash || "").replace(/^#/, "").trim();
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var TYPES = [["casse", "Casse"], ["panne", "Panne"], ["oubli", "Objet oublié"], ["stock", "Stock à racheter"], ["linge", "Linge"], ["autre", "Autre"]];
  var NOMS = {}; TYPES.forEach(function (t) { NOMS[t[0]] = t[1]; });
  var COUL = [["#F7E1D6", "#B04E29"], ["#DDEAE3", "#2F6B55"], ["#E3E8F0", "#182B40"], ["#F3E7C9", "#8A6416"], ["#E6E0F0", "#57407E"]];
  var KEY = "cdh:menage:" + jeton, d = null;
  var st = { coches: {}, preuves: [], sigs: [], commentaire: "" };   // preuves / sigs : { blob, url, type, texte, path }
  var vue = "accueil", cur = 0, sigType = "casse", sigPhoto = null;
  try { var sv = JSON.parse(localStorage.getItem(KEY) || "null"); if (sv && sv.coches) { st.coches = sv.coches; st.commentaire = sv.commentaire || ""; } } catch (e) {}
  function sauver() { try { localStorage.setItem(KEY, JSON.stringify({ coches: st.coches, commentaire: st.commentaire, le: Date.now() })); } catch (e) {} }
  var reduit = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function erreur(t) { app.innerHTML = '<div class="mn-fin">' + I("alerte", "ico") + "<h1>Lien indisponible</h1><p>" + esc(t) + "</p></div>"; }
  /* Exemple public : menage.html#demo, sans service ni envoi (vitrine, aperçu dans le téléphone) */
  var DEMO = jeton === "demo";
  if (window.name === "cdh-vitrine-menage") document.documentElement.classList.add("in-phone");
  if (DEMO) {
    if (window.name !== "cdh-vitrine-menage") document.body.insertAdjacentHTML("afterbegin", '<div class="mn-demo"><span>Exemple fictif, rien n\'est envoyé.</span><a href="index.html#offres">Voir l\'option</a></div>');
    K = {
      menageLire: function () { return Promise.resolve({
        nom: "Le Nid des Tanneurs", telephone: "06 39 98 12 47",
        horaires: "Départ des voyageurs : 11 h\nProchaine arrivée : 16 h\n2 voyageurs · 1 lit double",
        cles: "Boîte à clés à droite de la porte, code 2408", linge: "Draps propres dans le placard du couloir", produits: "Sous l'évier de la cuisine",
        consignes: "Aérer toutes les pièces. Poubelles dans la cour : bac jaune pour le plastique, mardi soir.",
        preuves: false, nbPreuves: 3,
        pieces: [
          { nom: "Cuisine", photo: "photos/nid-des-tanneurs/cafetiere.jpg", taches: ["Vider le lave-vaisselle", "Plan de travail et plaques", "Frigo : jeter ce qui reste", "Capsules de café en place", "Sol"] },
          { nom: "Chambre", taches: ["Changer les draps", "Serviettes propres pliées sur le lit", "Poussière et miroir", "Aspirateur"] },
          { nom: "Salle de bain", taches: ["Douche et lavabo", "WC", "Recharger savon et papier", "Serviettes sales dans la machine"] },
          { nom: "Salon", taches: ["Coussins en place", "Table basse", "Sol"] },
          { nom: "Entrée", taches: ["Paillasson", "Clés remises dans la boîte"] }
        ] }); },
      menagePhoto: function () { return Promise.resolve("demo.jpg"); },
      menageTerminer: function () { return Promise.resolve(1); },
      menagePrevenir: function () {}
    };
  }
  if (!K || !K.menageLire) { erreur("Le service n'est pas disponible pour le moment."); return; }
  if (!DEMO && !/^[A-Za-z0-9]{24,48}$/.test(jeton)) { erreur("Ce lien est incomplet. Demandez à l'hôte de vous le renvoyer."); return; }

  K.menageLire(jeton).then(function (r) {
    if (!r) { erreur("Ce lien n'est plus actif. Demandez le nouveau lien à l'hôte."); return; }
    d = r; rendre();
  }, function (e) { erreur(e && e.code === "reseau" ? "Pas de connexion internet. Vérifiez le réseau puis rechargez la page." : "Impossible d'ouvrir le livret ménage. Rechargez la page dans un instant."); });

  /* Réduit une photo (1400 px, JPEG) avant l'envoi : rapide sur le réseau et léger à stocker */
  function reduire(file) {
    return new Promise(function (ok, ko) {
      var fin = function (src, w, h, rel) {
        var k = Math.min(1, 1400 / Math.max(w, h)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); if (rel) rel();
        c.toBlob(function (b) { b ? ok(b) : ko(); }, "image/jpeg", 0.72);
      };
      var viaImg = function () { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { fin(im, im.naturalWidth, im.naturalHeight, function () { URL.revokeObjectURL(u); }); }; im.onerror = function () { URL.revokeObjectURL(u); ko(); }; im.src = u; };
      if (window.createImageBitmap) createImageBitmap(file, { imageOrientation: "from-image" }).then(function (bm) { fin(bm, bm.width, bm.height, function () { if (bm.close) bm.close(); }); }, viaImg);
      else viaImg();
    });
  }

  /* ------------------------------------------------ données */
  function pieces() {
    return (d.pieces || []).map(function (p, i) {
      var ts = (p.taches || []).map(function (t, j) { return { k: i + "-" + j, t: String(t).trim() }; }).filter(function (x) { return x.t; });
      return { i: i, nom: p.nom || "Pièce " + (i + 1), photo: p.photo || "", taches: ts };
    }).filter(function (p) { return p.taches.length || p.photo; });
  }
  function toutes() { var o = []; pieces().forEach(function (p) { p.taches.forEach(function (t) { o.push({ k: t.k, piece: p.nom, t: t.t }); }); }); return o; }
  function faites(ts) { return ts.filter(function (t) { return st.coches[t.k]; }).length; }
  function icone(nom) {
    var n = String(nom).toLowerCase();
    if (/cuisine|kitchen/.test(n)) return "couverts";
    if (/chambre|lit|dortoir|mezzanine/.test(n)) return "lit";
    if (/bain|douche|wc|toilette|sanitaire|lavabo/.test(n)) return "eau";
    if (/salon|s[ée]jour|living|tv/.test(n)) return "tv";
    if (/entr[ée]e|couloir|hall|escalier/.test(n)) return "porte";
    if (/ext[ée]rieur|terrasse|jardin|balcon|piscine/.test(n)) return "feuille";
    if (/buanderie|linge/.test(n)) return "lavelinge";
    return "maison";
  }
  function jour() {
    try { return new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short" }); } catch (e) { return ""; }
  }
  function anneau(n, tot) {
    var r = 40, c = 2 * Math.PI * r, f = tot ? n / tot : 0;
    return '<svg class="ring" viewBox="0 0 92 92" aria-hidden="true"><circle cx="46" cy="46" r="' + r + '" fill="none" stroke="rgba(244,239,230,.16)" stroke-width="8"></circle>' +
      '<circle cx="46" cy="46" r="' + r + '" fill="none" stroke="#F2A887" stroke-width="8" stroke-linecap="round" stroke-opacity="' + (f ? 1 : 0) + '" stroke-dasharray="' + (c * f).toFixed(1) + " " + c.toFixed(1) + '" transform="rotate(-90 46 46)"></circle></svg>';
  }

  /* ------------------------------------------------ écrans */
  function rendre() {
    document.title = "Ménage · " + (d.nom || "Logement");
    var P = pieces(), T = toutes(), n = faites(T);
    var h = [];
    if (vue === "piece" && P[cur]) h.push(ecranPiece(P, cur));
    else if (vue === "fin") h.push(ecranFin(T, n));
    else h.push(ecranAccueil(P, T, n));
    if (vue !== "fin") h.push(barre(T, n));
    h.push(feuilleSignal());
    app.innerHTML = h.join("");
    if (vue === "fin") { dessinerPreuves(); dessinerSigs(); }
  }

  function ecranAccueil(P, T, n) {
    var lignes = String(d.horaires || "").split(/\n|;/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 3);
    var h = '<section class="mn-hero"><p class="mn-kicker">Ménage du jour' + (jour() ? " · " + esc(jour()) : "") + "</p><h1>" + esc(d.nom || "Logement") + "</h1>" +
      '<div class="mn-hero-row"><div class="mn-ring">' + anneau(n, T.length) + '<span><b>' + n + "</b>/" + T.length + "</span></div>" +
      '<div class="mn-infos">' + (lignes.length ? lignes.map(function (l) { return '<span><i aria-hidden="true">' + I("horloge", "ico") + "</i>" + esc(l) + "</span>"; }).join("") : '<span><i aria-hidden="true">' + I("check", "ico") + "</i>" + (T.length ? T.length + " tâches à faire" : "Aucune tâche listée") + "</span>") +
      (d.telephone ? '<a class="mn-tel" href="tel:' + esc(String(d.telephone).replace(/[^\d+]/g, "")) + '"><i aria-hidden="true">' + I("telephone", "ico") + "</i>Appeler l'hôte</a>" : "") + "</div></div></section>";
    var av = [["cle", "Clés", d.cles, 0], ["linge", "Linge", d.linge, 1], ["panier", "Produits", d.produits, 2]].filter(function (x) { return String(x[2] || "").trim(); });
    if (av.length || d.consignes) {
      h += '<section class="mn-sec"><h2>Avant de commencer</h2>';
      if (av.length) h += '<div class="mn-avant" style="grid-template-columns:repeat(' + av.length + ',minmax(0,1fr))">' + av.map(function (x) {
        return '<div class="mn-av"><span class="mn-ic" style="background:' + COUL[x[3]][0] + ";color:" + COUL[x[3]][1] + '">' + I(x[0], "ico") + "</span><b>" + x[1] + "</b><p>" + esc(x[2]) + "</p></div>";
      }).join("") + "</div>";
      if (d.consignes) h += '<details class="mn-consignes"' + (String(d.consignes).length < 220 ? " open" : "") + "><summary>" + I("info", "ico") + "Consignes de l'hôte</summary><p>" + esc(d.consignes) + "</p></details>";
      h += "</section>";
    }
    if (P.length) {
      h += '<section class="mn-sec"><div class="mn-sec-t"><h2>Les pièces</h2><span>' + plur(P.length, "pièce", "pièces") + "</span></div><div class=\"mn-pieces\">" + P.map(function (p, k) {
        var f = faites(p.taches), tot = p.taches.length, cc = COUL[k % COUL.length], ok = tot && f === tot;
        return '<button type="button" class="mn-piece' + (ok ? " ok" : "") + '" data-piece="' + k + '"><span class="mn-ic big" style="background:' + cc[0] + ";color:" + cc[1] + '">' + I(icone(p.nom), "ico") + "</span>" +
          '<span class="mn-pc"><b>' + esc(p.nom) + '<em>' + (ok ? I("check", "ico") : f + "/" + tot) + '</em></b><span class="mn-bar"><i style="width:' + (tot ? f / tot * 100 : 0) + '%"></i></span></span>' +
          '<span class="mn-go" aria-hidden="true">' + I("fleche", "ico") + "</span></button>";
      }).join("") + "</div></section>";
    } else {
      h += '<section class="mn-sec"><p class="mn-vide">L\'hôte n\'a pas encore listé les tâches. Faites le ménage habituel, puis appuyez sur « Terminer ».</p></section>';
    }
    return '<div class="mn-ecran">' + h + "</div>";
  }

  function ecranPiece(P, k) {
    var p = P[k], f = faites(p.taches), dernier = k === P.length - 1;
    return '<div class="mn-ecran mn-ecran-p"><div class="mn-top"><button type="button" class="mn-rond" data-retour aria-label="Retour aux pièces">' + I("retour", "ico") + "</button>" +
      '<div class="mn-top-t"><p>Pièce ' + (k + 1) + " sur " + P.length + "</p><h1>" + esc(p.nom) + "</h1></div><span class=\"mn-cpt\">" + f + "/" + p.taches.length + "</span></div>" +
      (p.photo ? '<figure class="mn-photo"><img src="' + esc(p.photo) + '" alt="Résultat attendu : ' + esc(p.nom) + '"><figcaption>C\'est l\'état à retrouver en sortant de la pièce.</figcaption></figure>' : "") +
      '<div class="mn-taches">' + p.taches.map(function (t) {
        var on = !!st.coches[t.k];
        return '<button type="button" class="mn-tache' + (on ? " on" : "") + '" data-t="' + esc(t.k) + '" aria-pressed="' + on + '"><span class="mn-ck" aria-hidden="true">' + I("check", "ico") + "</span><span>" + esc(t.t) + "</span></button>";
      }).join("") + "</div>" +
      '<button type="button" class="mn-suivante" ' + (dernier ? "data-fin" : 'data-piece="' + (k + 1) + '"') + "><span>" + (dernier ? "Terminer le ménage" : "Pièce suivante · " + esc(P[k + 1].nom)) + "</span>" + I("fleche", "ico") + "</button></div>";
  }

  function ecranFin(T, n) {
    var prenom = ""; try { prenom = localStorage.getItem("cdh:menage:prenom") || ""; } catch (e) {}
    var reste = T.length - n;
    var h = '<div class="mn-top"><button type="button" class="mn-rond" data-retour aria-label="Retour aux pièces">' + I("retour", "ico") + '</button><div class="mn-top-t"><p>Dernière étape</p><h1>Fin du ménage</h1></div></div>';
    h += '<div class="mn-recap' + (reste ? " warn" : "") + '">' + I(reste ? "alerte" : "check", "ico") + "<span>" + (T.length ? (reste ? plur(reste, "tâche n'est pas cochée", "tâches ne sont pas cochées") + ". Vous pouvez valider quand même." : "Toutes les tâches sont faites. Bravo !") : "Ménage prêt à être validé.") + "</span></div>";
    if (d.preuves) {
      var max = Math.max(1, Math.min(8, +d.nbPreuves || 3));
      h += '<section class="mn-carte"><h2>' + I("photo", "ico") + "Photos du résultat</h2><p class=\"mn-doux\">L'hôte demande " + max + " photo" + (max > 1 ? "s" : "") + " maximum, par exemple de la chambre et de la salle de bain une fois prêtes.</p>" +
        '<div class="mn-thumbs" id="preuves"></div><label class="mn-btn clair file" id="preuve-btn">' + I("photo", "ico") + 'Prendre une photo<input type="file" accept="image/*" capture="environment" id="preuve-in"></label></section>';
    }
    h += '<section class="mn-carte"><h2>' + I("alerte", "ico") + 'Signalements</h2><div id="sigs"></div><button type="button" class="mn-btn clair" data-signal>' + I("plus", "ico") + "Signaler un problème</button></section>";
    h += '<section class="mn-carte"><h2>' + I("message", "ico") + "Un mot pour l'hôte</h2><label class=\"mn-fld\"><span class=\"sr\">Commentaire</span><textarea id=\"comm\" maxlength=\"2000\" placeholder=\"Facultatif\">" + esc(st.commentaire) + "</textarea></label></section>";
    h += '<section class="mn-carte"><label class="mn-fld">Votre prénom<input id="prenom" maxlength="60" autocomplete="given-name" value="' + esc(prenom) + '"></label>' +
      '<p class="mn-err" id="err" role="alert" hidden></p><button class="mn-btn vert" type="button" id="fini">' + I("check", "ico") + "Valider le ménage</button></section>";
    return '<div class="mn-ecran mn-ecran-f">' + h + "</div>";
  }

  function barre(T, n) {
    var nb = st.sigs.length;
    return '<nav class="mn-barre" aria-label="Actions"><button type="button" class="mn-btn peche" data-signal>' + I("alerte", "ico") + "Signaler" + (nb ? ' <span class="mn-nb">' + nb + "</span>" : "") + "</button>" +
      '<button type="button" class="mn-btn vert" data-fin>' + I("check", "ico") + "Terminer" + (T.length ? " · " + n + "/" + T.length : "") + "</button></nav>";
  }

  function feuilleSignal() {
    return '<div class="mn-voile" id="voile" hidden></div><section class="mn-feuille" id="feuille" hidden role="dialog" aria-modal="true" aria-labelledby="f-t">' +
      '<span class="mn-poignee" aria-hidden="true"></span><h2 id="f-t">Signaler un problème</h2><p class="mn-doux">L\'hôte est prévenu à la fin du ménage.</p>' +
      '<div class="mn-chips" role="group" aria-label="Type de problème">' + TYPES.map(function (t) { return '<button type="button" class="mn-chip" data-type="' + t[0] + '" aria-pressed="' + (t[0] === sigType) + '">' + t[1] + "</button>"; }).join("") + "</div>" +
      '<label class="mn-fld">Détail<textarea id="sig-texte" maxlength="1000" placeholder="Ex. : verre cassé dans la cuisine, ampoule grillée dans la chambre…"></textarea></label>' +
      '<label class="mn-btn clair file">' + I("photo", "ico") + '<span id="sig-photo-l">Ajouter une photo</span><input type="file" accept="image/*" capture="environment" id="sig-photo"></label>' +
      '<div class="mn-duo"><button class="mn-btn clair" type="button" data-sig-fermer>Annuler</button><button class="mn-btn bleu" type="button" id="sig-ok">Ajouter</button></div></section>';
  }

  function plur(n, a, b) { return n + " " + (n > 1 ? b : a); }

  function dessinerPreuves() {
    var box = document.getElementById("preuves"); if (!box) return;
    box.innerHTML = st.preuves.map(function (p, i) { return '<div class="mn-thumb"><img src="' + p.url + '" alt="Photo ' + (i + 1) + '"><button type="button" data-del-preuve="' + i + '" aria-label="Retirer la photo">' + I("croix", "ico") + "</button></div>"; }).join("");
    var max = Math.max(1, Math.min(8, +d.nbPreuves || 3)), b = document.getElementById("preuve-btn");
    if (b) b.hidden = st.preuves.length >= max;
  }
  function dessinerSigs() {
    var box = document.getElementById("sigs"); if (!box) return;
    box.innerHTML = st.sigs.length ? st.sigs.map(function (s, i) {
      return '<div class="mn-sig">' + (s.url ? '<img src="' + s.url + '" alt="">' : '<span class="mn-ic" style="background:#F7E1D6;color:#B04E29">' + I("alerte", "ico") + "</span>") + "<div><b>" + esc(NOMS[s.type]) + "</b><small>" + esc(s.texte || "") + '</small></div><button class="mn-rond petit" type="button" data-del-sig="' + i + '" aria-label="Retirer ce signalement">' + I("croix", "ico") + "</button></div>";
    }).join("") : '<p class="mn-doux">Aucun signalement. Tout va bien ?</p>';
  }

  /* ------------------------------------------------ navigation */
  function aller(v, k) {
    vue = v; if (k != null) cur = k;
    rendre();
    window.scrollTo({ top: 0, behavior: reduit ? "auto" : "smooth" });
    var t = app.querySelector("h1"); if (t) { t.setAttribute("tabindex", "-1"); t.focus({ preventScroll: true }); }
  }
  function ouvrirSignal() {
    var f = document.getElementById("feuille"), v = document.getElementById("voile");
    f.hidden = false; v.hidden = false; document.body.classList.add("mn-bloque");
    setTimeout(function () { var t = document.getElementById("sig-texte"); if (t) t.focus(); }, 60);
  }
  function fermerSignal() {
    var f = document.getElementById("feuille"), v = document.getElementById("voile");
    if (!f) return; f.hidden = true; v.hidden = true; document.body.classList.remove("mn-bloque");
    sigPhoto = null; document.getElementById("sig-texte").value = ""; document.getElementById("sig-photo-l").textContent = "Ajouter une photo";
  }

  app.addEventListener("click", function (e) {
    var t = e.target, b;
    if ((b = t.closest("[data-piece]"))) { aller("piece", +b.dataset.piece); return; }
    if (t.closest("[data-retour]")) { aller("accueil"); return; }
    if (t.closest("[data-fin]")) { aller("fin"); return; }
    if ((b = t.closest("[data-t]"))) {
      var k = b.dataset.t, on = !st.coches[k];
      if (on) st.coches[k] = 1; else delete st.coches[k];
      sauver();
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
      var P = pieces(), p = P[cur], T = toutes(), n = faites(T);
      var c = app.querySelector(".mn-cpt"); if (c && p) c.textContent = faites(p.taches) + "/" + p.taches.length;
      var tb = app.querySelector(".mn-barre [data-fin]"); if (tb) tb.innerHTML = I("check", "ico") + "Terminer · " + n + "/" + T.length;
      return;
    }
    if (t.closest("[data-signal]")) { ouvrirSignal(); return; }
    if (t.closest("[data-sig-fermer]") || t.id === "voile") { fermerSignal(); return; }
    if ((b = t.closest("[data-type]"))) {
      sigType = b.dataset.type;
      app.querySelectorAll("[data-type]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      return;
    }
    if (t.closest("#sig-ok")) {
      var tx = document.getElementById("sig-texte").value.trim();
      if (!tx && !sigPhoto) { document.getElementById("sig-texte").focus(); return; }
      if (st.sigs.length >= 10) { alert("10 signalements maximum par ménage."); return; }
      st.sigs.push({ type: sigType, texte: tx, blob: sigPhoto, url: sigPhoto ? URL.createObjectURL(sigPhoto) : "" });
      fermerSignal();
      if (vue === "fin") dessinerSigs();
      else { var nb = app.querySelector(".mn-barre [data-signal]"); if (nb) nb.innerHTML = I("alerte", "ico") + 'Signaler <span class="mn-nb">' + st.sigs.length + "</span>"; }
      return;
    }
    if ((b = t.closest("[data-del-preuve]"))) { st.preuves.splice(+b.dataset.delPreuve, 1); dessinerPreuves(); return; }
    if ((b = t.closest("[data-del-sig]"))) { st.sigs.splice(+b.dataset.delSig, 1); dessinerSigs(); return; }
    if (t.closest("#fini")) envoyer();
  });
  app.addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    if (e.target.id === "preuve-in") {
      e.target.value = ""; if (!f) return;
      reduire(f).then(function (b) { st.preuves.push({ blob: b, url: URL.createObjectURL(b) }); dessinerPreuves(); }, function () { alert("Cette photo n'a pas pu être lue."); });
    }
    if (e.target.id === "sig-photo") {
      e.target.value = ""; if (!f) return;
      reduire(f).then(function (b) { sigPhoto = b; document.getElementById("sig-photo-l").textContent = "Photo ajoutée ✓"; }, function () { alert("Cette photo n'a pas pu être lue."); });
    }
  });
  app.addEventListener("input", function (e) { if (e.target.id === "comm") { st.commentaire = e.target.value; sauver(); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fermerSignal(); });

  /* ------------------------------------------------ envoi */
  function envoyer() {
    var go = document.getElementById("fini"), err = document.getElementById("err");
    var prenom = document.getElementById("prenom").value.trim();
    err.hidden = true;
    if (!prenom) { err.textContent = "Indiquez votre prénom pour valider le ménage."; err.hidden = false; document.getElementById("prenom").focus(); return; }
    try { localStorage.setItem("cdh:menage:prenom", prenom); } catch (e) {}
    go.disabled = true; var lab = go.innerHTML; go.textContent = "Envoi en cours…";
    var envois = [];
    st.preuves.forEach(function (p) { if (!p.path) envois.push(function () { return K.menagePhoto(jeton, p.blob).then(function (path) { p.path = path; }); }); });
    st.sigs.forEach(function (s) { if (s.blob && !s.path) envois.push(function () { return K.menagePhoto(jeton, s.blob).then(function (path) { s.path = path; }); }); });
    var i = 0;
    (function suivant() {
      if (i < envois.length) { go.textContent = "Envoi des photos " + (i + 1) + "/" + envois.length + "…"; return envois[i++]().then(suivant); }
      return K.menageTerminer(jeton, {
        prenom: prenom, commentaire: st.commentaire,
        coches: toutes().filter(function (x) { return st.coches[x.k]; }).map(function (x) { return (x.piece ? x.piece + " : " : "") + x.t; }),
        preuves: st.preuves.map(function (p) { return p.path; }).filter(Boolean),
        signalements: st.sigs.map(function (s) { return { type: s.type, texte: s.texte, photo: s.path || "" }; })
      }).then(function (id) {
        K.menagePrevenir(jeton, id);
        try { localStorage.removeItem(KEY); } catch (e) {}
        app.innerHTML = '<div class="mn-fin"><span class="mn-fin-ic">' + I("check", "ico") + "</span><h1>Merci " + esc(prenom) + " !</h1><p>Le ménage est enregistré" + (st.sigs.length ? " avec " + plur(st.sigs.length, "signalement", "signalements") : "") + ". L'hôte est prévenu.</p></div>";
        window.scrollTo({ top: 0 });
      });
    })().catch(function (e) {
      go.disabled = false; go.innerHTML = lab;
      err.textContent = e && e.code === "reseau" ? "Pas de connexion internet. Vos coches sont gardées : réessayez dès que le réseau revient." : e && e.code === "trop_de_demandes" ? "Trop d'envois aujourd'hui pour ce logement. Prévenez l'hôte directement." : "L'envoi n'a pas abouti. Réessayez dans un instant.";
      err.hidden = false;
    });
  }
})();
