/* Livret ménage et linge : page de l'équipe de ménage, ouverte avec le lien secret menage.html#<jeton>.
   Pas de compte : consignes, checklist par pièce, photos de preuve (si l'hôte les demande),
   signalements avec photo, commentaire, puis « Ménage terminé » avec le prénom. */
(function () {
  var K = window.CDH_CLOUD, I = window.cdhIcon || function () { return ""; };
  var app = document.getElementById("app");
  var jeton = String(location.hash || "").replace(/^#/, "").trim();
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var TYPES = [["casse", "Casse"], ["panne", "Panne"], ["oubli", "Objet oublié"], ["stock", "Stock à racheter"], ["linge", "Linge"], ["autre", "Autre"]];
  var NOMS = {}; TYPES.forEach(function (t) { NOMS[t[0]] = t[1]; });
  var KEY = "cdh:menage:" + jeton, d = null;
  var st = { coches: {}, preuves: [], sigs: [], commentaire: "" };   // preuves / sigs : { blob, url, type, texte }
  try { var sv = JSON.parse(localStorage.getItem(KEY) || "null"); if (sv && sv.coches) { st.coches = sv.coches; st.commentaire = sv.commentaire || ""; } } catch (e) {}
  function sauver() { try { localStorage.setItem(KEY, JSON.stringify({ coches: st.coches, commentaire: st.commentaire, le: Date.now() })); } catch (e) {} }

  function erreur(t) { app.innerHTML = '<div class="card done">' + I("alerte", "ico") + "<h1>Lien indisponible</h1><p>" + esc(t) + "</p></div>"; }
  if (!K || !K.menageLire) { erreur("Le service n'est pas disponible pour le moment."); return; }
  if (!/^[A-Za-z0-9]{24,48}$/.test(jeton)) { erreur("Ce lien est incomplet. Demandez à l'hôte de vous le renvoyer."); return; }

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

  function taches() {
    var out = [];
    (d.pieces || []).forEach(function (p, i) { (p.taches || []).forEach(function (t, j) { if (String(t).trim()) out.push({ k: i + "-" + j, piece: p.nom || "", t: String(t).trim() }); }); });
    return out;
  }

  function rendre() {
    document.title = "Ménage · " + (d.nom || "Logement");
    var h = [];
    h.push('<header class="mn-head"><p class="mn-sur">Ménage et linge</p><h1>' + esc(d.nom || "Logement") + "</h1></header>");
    if (d.horaires) h.push('<section class="card"><h2>' + I("horloge", "ico") + "Horaires</h2><p>" + esc(d.horaires) + "</p></section>");
    if (d.consignes) h.push('<section class="card"><h2>' + I("info", "ico") + "Consignes</h2><p>" + esc(d.consignes) + "</p></section>");
    if (d.telephone) h.push('<section class="card"><h2>' + I("telephone", "ico") + "Joindre l'hôte</h2><div class=\"row\"><a class=\"btn small\" href=\"tel:" + esc(String(d.telephone).replace(/[^\d+]/g, "")) + '">' + I("telephone", "ico") + esc(d.telephone) + "</a></div></section>");
    var T = taches();
    if (T.length) {
      h.push('<div class="prog" aria-live="polite"><span id="prog-t"></span><span class="prog-bar" aria-hidden="true"><i id="prog-i"></i></span></div>');
      (d.pieces || []).forEach(function (p, i) {
        var ts = (p.taches || []).map(function (t, j) { return { k: i + "-" + j, t: String(t).trim() }; }).filter(function (x) { return x.t; });
        if (!ts.length && !p.photo) return;
        h.push('<section class="card"><h2>' + esc(p.nom || "Pièce " + (i + 1)) + "</h2>" +
          (p.photo ? '<img class="piece-photo" src="' + esc(p.photo) + '" alt="Résultat attendu : ' + esc(p.nom || "") + '" loading="lazy"><p class="piece-photo-l">Résultat attendu</p>' : "") +
          ts.map(function (x) { return '<label class="tache"><input type="checkbox" data-t="' + esc(x.k) + '"' + (st.coches[x.k] ? " checked" : "") + "><span>" + esc(x.t) + "</span></label>"; }).join("") + "</section>");
      });
    }
    if (d.preuves) {
      var n = Math.max(1, Math.min(8, +d.nbPreuves || 3));
      h.push('<section class="card"><h2>' + I("photo", "ico") + "Photos du résultat</h2><p class=\"muted\">L'hôte demande " + n + " photo" + (n > 1 ? "s" : "") + " maximum, par exemple de la chambre et de la salle de bain une fois prêtes.</p>" +
        '<div class="thumbs" id="preuves"></div><div class="row" style="margin-top:8px"><label class="btn small file-btn" id="preuve-btn">' + I("photo", "ico") + 'Prendre une photo<input type="file" accept="image/*" capture="environment" id="preuve-in"></label></div></section>');
    }
    h.push('<section class="card"><h2>' + I("alerte", "ico") + "Signaler un problème</h2><p class=\"muted\">Casse, panne, objet oublié, produit ou linge à racheter : l'hôte est prévenu.</p>" +
      '<div class="sig-list" id="sigs"></div><button class="btn small" type="button" id="sig-ouvrir">' + I("plus", "ico") + "Ajouter un signalement</button>" +
      '<div class="sig-form" id="sig-form" hidden><div class="chips" role="group" aria-label="Type de problème">' + TYPES.map(function (t, i) { return '<button type="button" class="chip" data-type="' + t[0] + '" aria-pressed="' + (i === 0) + '">' + t[1] + "</button>"; }).join("") + "</div>" +
      '<label class="fld">Détail<textarea id="sig-texte" maxlength="1000" placeholder="Ex. : verre cassé dans la cuisine, ampoule grillée dans la chambre…"></textarea></label>' +
      '<div class="row"><label class="btn small file-btn">' + I("photo", "ico") + '<span id="sig-photo-l">Ajouter une photo</span><input type="file" accept="image/*" capture="environment" id="sig-photo"></label></div>' +
      '<div class="row"><button class="btn small primary" type="button" id="sig-ok">Ajouter</button><button class="btn small" type="button" id="sig-annuler">Annuler</button></div></div></section>');
    h.push('<section class="card"><h2>' + I("message", "ico") + "Un mot pour l'hôte</h2><label class=\"fld\"><span class=\"sr\">Commentaire</span><textarea id=\"comm\" maxlength=\"2000\" placeholder=\"Facultatif\">" + esc(st.commentaire) + "</textarea></label></section>");
    var prenom = ""; try { prenom = localStorage.getItem("cdh:menage:prenom") || ""; } catch (e) {}
    h.push('<section class="card"><label class="fld">Votre prénom<input id="prenom" maxlength="60" autocomplete="given-name" value="' + esc(prenom) + '"></label>' +
      '<p class="msg err" id="err" role="alert" hidden></p><button class="btn go" type="button" id="fini" style="margin-top:12px">' + I("check", "ico") + "Ménage terminé</button></section>");
    app.innerHTML = h.join("");
    lier(T);
  }

  function lier(T) {
    function prog() {
      var n = T.filter(function (x) { return st.coches[x.k]; }).length, t = document.getElementById("prog-t"), b = document.getElementById("prog-i");
      if (t) t.textContent = n + " / " + T.length + " tâches";
      if (b) b.style.width = (T.length ? n / T.length * 100 : 0) + "%";
    }
    prog();
    app.addEventListener("change", function (e) {
      var c = e.target.closest("[data-t]"); if (!c) return;
      if (c.checked) st.coches[c.dataset.t] = 1; else delete st.coches[c.dataset.t];
      sauver(); prog();
    });
    var comm = document.getElementById("comm");
    comm.addEventListener("input", function () { st.commentaire = comm.value; sauver(); });

    /* photos de preuve */
    var pin = document.getElementById("preuve-in");
    function dessinerPreuves() {
      var box = document.getElementById("preuves"); if (!box) return;
      box.innerHTML = st.preuves.map(function (p, i) { return '<div class="thumb"><img src="' + p.url + '" alt="Photo ' + (i + 1) + '"><button type="button" data-del-preuve="' + i + '" aria-label="Retirer la photo">' + I("croix", "ico") + "</button></div>"; }).join("");
      var max = Math.max(1, Math.min(8, +d.nbPreuves || 3));
      document.getElementById("preuve-btn").hidden = st.preuves.length >= max;
    }
    if (pin) pin.addEventListener("change", function () {
      var f = pin.files && pin.files[0]; pin.value = ""; if (!f) return;
      reduire(f).then(function (b) { st.preuves.push({ blob: b, url: URL.createObjectURL(b) }); dessinerPreuves(); }, function () { alert("Cette photo n'a pas pu être lue."); });
    });
    app.addEventListener("click", function (e) {
      var x = e.target.closest("[data-del-preuve]"); if (x) { st.preuves.splice(+x.dataset.delPreuve, 1); dessinerPreuves(); }
      var y = e.target.closest("[data-del-sig]"); if (y) { st.sigs.splice(+y.dataset.delSig, 1); dessinerSigs(); }
    });

    /* signalements */
    var form = document.getElementById("sig-form"), ouvrir = document.getElementById("sig-ouvrir"), sigPhoto = null, sigType = "casse";
    function dessinerSigs() {
      document.getElementById("sigs").innerHTML = st.sigs.map(function (s, i) {
        return '<div class="sig">' + (s.url ? '<img src="' + s.url + '" alt="">' : '<span aria-hidden="true">' + I("alerte", "ico") + "</span>") + "<div><b>" + esc(NOMS[s.type]) + "</b><small>" + esc(s.texte || "") + '</small></div><button class="btn small" type="button" data-del-sig="' + i + '" aria-label="Retirer ce signalement">' + I("croix", "ico") + "</button></div>";
      }).join("");
    }
    function fermer() { form.hidden = true; ouvrir.hidden = false; sigPhoto = null; document.getElementById("sig-texte").value = ""; document.getElementById("sig-photo-l").textContent = "Ajouter une photo"; }
    ouvrir.addEventListener("click", function () { form.hidden = false; ouvrir.hidden = true; document.getElementById("sig-texte").focus(); });
    document.getElementById("sig-annuler").addEventListener("click", fermer);
    form.addEventListener("click", function (e) {
      var c = e.target.closest("[data-type]"); if (!c) return;
      sigType = c.dataset.type; form.querySelectorAll("[data-type]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === c)); });
    });
    document.getElementById("sig-photo").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
      reduire(f).then(function (b) { sigPhoto = b; document.getElementById("sig-photo-l").textContent = "Photo ajoutée ✓"; }, function () { alert("Cette photo n'a pas pu être lue."); });
    });
    document.getElementById("sig-ok").addEventListener("click", function () {
      var t = document.getElementById("sig-texte").value.trim();
      if (!t && !sigPhoto) { document.getElementById("sig-texte").focus(); return; }
      if (st.sigs.length >= 10) { alert("10 signalements maximum par ménage."); return; }
      st.sigs.push({ type: sigType, texte: t, blob: sigPhoto, url: sigPhoto ? URL.createObjectURL(sigPhoto) : "" });
      dessinerSigs(); fermer();
    });

    /* envoi */
    var go = document.getElementById("fini"), err = document.getElementById("err");
    go.addEventListener("click", function () {
      var prenom = document.getElementById("prenom").value.trim();
      err.hidden = true;
      if (!prenom) { err.textContent = "Indiquez votre prénom pour valider le ménage."; err.hidden = false; document.getElementById("prenom").focus(); return; }
      try { localStorage.setItem("cdh:menage:prenom", prenom); } catch (e) {}
      go.disabled = true; var lab = go.innerHTML; go.textContent = "Envoi en cours…";
      var envois = [];
      st.preuves.forEach(function (p) { envois.push(function () { return K.menagePhoto(jeton, p.blob).then(function (path) { p.path = path; }); }); });
      st.sigs.forEach(function (s) { if (s.blob && !s.path) envois.push(function () { return K.menagePhoto(jeton, s.blob).then(function (path) { s.path = path; }); }); });
      var i = 0;
      (function suivant() {
        if (i < envois.length) { go.textContent = "Envoi des photos " + (i + 1) + "/" + envois.length + "…"; return envois[i++]().then(suivant); }
        return K.menageTerminer(jeton, {
          prenom: prenom, commentaire: st.commentaire,
          coches: taches().filter(function (x) { return st.coches[x.k]; }).map(function (x) { return (x.piece ? x.piece + " : " : "") + x.t; }),
          preuves: st.preuves.map(function (p) { return p.path; }).filter(Boolean),
          signalements: st.sigs.map(function (s) { return { type: s.type, texte: s.texte, photo: s.path || "" }; })
        }).then(function (id) {
          K.menagePrevenir(jeton, id);
          try { localStorage.removeItem(KEY); } catch (e) {}
          app.innerHTML = '<div class="card done">' + I("check", "ico") + "<h1>Merci " + esc(prenom) + " !</h1><p>Le ménage est enregistré" + (st.sigs.length ? " avec " + st.sigs.length + " signalement" + (st.sigs.length > 1 ? "s" : "") : "") + ". L'hôte est prévenu.</p></div>";
          window.scrollTo({ top: 0 });
        });
      })().catch(function (e) {
        go.disabled = false; go.innerHTML = lab;
        err.textContent = e && e.code === "reseau" ? "Pas de connexion internet. Vos coches sont gardées : réessayez dès que le réseau revient." : e && e.code === "trop_de_demandes" ? "Trop d'envois aujourd'hui pour ce logement. Prévenez l'hôte directement." : "L'envoi n'a pas abouti. Réessayez dans un instant.";
        err.hidden = false;
      });
    });
  }
})();
