/* Espace client · rubrique « Ménage et linge » : réglages du livret ménage de chaque logement,
   lien à envoyer à l'équipe, historique des ménages et signalements (photos privées). */
(function () {
  var K = window.CDH_CLOUD, I = window.cdhIcon, esc = window.cdhEsc, C = window.CDH_CONFIG || {};
  var toast = function (t) { if (window.cdhToast) window.cdhToast(t); };
  var NOMS = { casse: "Casse", panne: "Panne", oubli: "Objet oublié", stock: "Stock à racheter", linge: "Linge", autre: "Autre" };
  var TYPES = [
    { nom: "Entrée", taches: ["Aspirer et laver le sol", "Essuyer la poignée et les interrupteurs", "Vérifier le livret et le porte-clés"] },
    { nom: "Cuisine", taches: ["Vaisselle propre et rangée", "Plan de travail, plaques et évier nettoyés", "Vider et nettoyer le réfrigérateur", "Micro-ondes et four propres", "Sortir les poubelles et remettre des sacs", "Recharger éponge, liquide vaisselle, café"] },
    { nom: "Salon", taches: ["Dépoussiérer les meubles", "Aspirer canapé et sol", "Ranger coussins et plaids", "Vérifier télécommandes et piles"] },
    { nom: "Chambre", taches: ["Changer draps et taies", "Faire le lit comme sur la photo", "Aspirer sous le lit", "Vérifier les placards (objets oubliés)"] },
    { nom: "Salle de bain", taches: ["Douche, lavabo et miroir détartrés", "Serviettes propres posées", "Recharger savon, papier, gel douche", "Vider la poubelle"] },
    { nom: "WC", taches: ["Cuvette et abattant désinfectés", "Rouleaux de papier en réserve"] },
    { nom: "Linge", taches: ["Lancer le linge sale", "Plier et ranger le linge propre", "Noter le linge abîmé ou manquant"] }
  ];
  var ETAT = {};   // id → { contenu, actif, jeton }
  window.cdhMenageEtat = ETAT;

  window.cdhMenage = function (ls, admin) {
    var box = document.getElementById("menage-list"); if (!box) return;
    if (!ls.length) return;
    box.innerHTML = ls.map(function (l) { return '<article class="es-box mnx" data-mn="' + esc(l.id) + '"><h2>' + esc(l.nom || l.id) + '</h2><p class="meta">Chargement…</p></article>'; }).join("");
    ls.forEach(function (l) { charger(l, admin); });
  };

  function charger(l, admin) {
    var el = document.querySelector('[data-mn="' + l.id + '"]');
    K.menage(l.id).then(function (r) {
      r = r || {}; ETAT[l.id] = { contenu: r.contenu || {}, actif: !!r.actif, jeton: r.jeton || "" };
      dessiner(el, l, admin);
    }, function (e) {
      el.querySelector(".meta").textContent = e && e.code === "installation" ? "Le livret ménage n'est pas encore installé sur le serveur." : "Impossible de charger le livret ménage pour le moment.";
    });
  }

  function lien(j) { return location.origin + location.pathname.replace(/[^/]*$/, "") + "menage.html#" + j; }

  function dessiner(el, l, admin) {
    var E = ETAT[l.id], c = E.contenu, pieces = c.pieces || [];
    var h = ['<h2>' + esc(l.nom || l.id) + "</h2>"];
    if (!E.actif) {
      var pay = (C.paiement || {}).menage;
      h.push('<p class="mnx-off">' + I("info", "ico-s") + " L'option n'est pas encore active pour ce logement. Vous pouvez déjà préparer le livret ménage : le lien fonctionnera dès l'activation. Le paiement l'active automatiquement en quelques secondes : rechargez ensuite cette page.</p>" +
        '<div class="actions">' + (pay ? '<a class="btn primary" href="' + esc(pay + (pay.indexOf("?") < 0 ? "?" : "&") + "client_reference_id=" + encodeURIComponent(l.id) + (K.email && K.email() ? "&prefilled_email=" + encodeURIComponent(K.email()) : "")) + '" target="_blank" rel="noopener">Activer l\'option (3 €/mois)</a>' : '<a class="btn primary" href="mailto:' + esc(C.email || "contact@carnetdhote.fr") + "?subject=" + encodeURIComponent("Option ménage et linge : " + (l.nom || l.id)) + '">Demander l\'activation (3 €/mois)</a>') + "</div>");
    }
    if (admin) h.push('<label class="switch"><input type="checkbox" data-act' + (E.actif ? " checked" : "") + '><span class="sw"></span>Option active (administrateur)</label>');
    if (E.jeton) {
      var u = lien(E.jeton);
      h.push('<div class="mnx-lien"><b>Lien pour l\'équipe de ménage</b><code>' + esc(u) + '</code><div class="actions"><button class="btn primary" type="button" data-copy="' + esc(u) + '">' + I("copier", "ico-s") + 'Copier le lien</button><a class="btn" href="' + esc(u) + '" target="_blank" rel="noopener">' + I("oeil", "ico-s") + 'Ouvrir</a><button class="btn" type="button" data-relien>Nouveau lien</button></div><p class="meta" data-relien-msg hidden>L\'ancien lien ne fonctionnera plus. <button class="btn tiny" type="button" data-relien-ok>Confirmer</button></p></div>');
    }
    h.push('<details class="mnx-reg"' + (pieces.length ? "" : " open") + "><summary>Réglages du livret ménage</summary><div class=\"stack\">" +
      '<label class="fld"><span>Horaires du ménage</span><textarea data-f="horaires" placeholder="Ex. : entre 11 h et 15 h les jours de départ">' + esc(c.horaires || "") + "</textarea></label>" +
      '<label class="fld"><span>Consignes générales</span><textarea class="tall" data-f="consignes" placeholder="Accès, produits, où ranger le linge, tri des déchets…">' + esc(c.consignes || "") + "</textarea></label>" +
      '<label class="fld"><span>Téléphone à appeler en cas de souci <small>(facultatif)</small></span><input data-f="telephone" type="tel" value="' + esc(c.telephone || "") + '"></label>' +
      "<h3>Avant de commencer <small>(facultatif)</small></h3>" +
      '<label class="fld"><span>Clés</span><input data-f="cles" maxlength="160" placeholder="Ex. : boîte à clés à gauche de la porte" value="' + esc(c.cles || "") + '"></label>' +
      '<label class="fld"><span>Linge</span><input data-f="linge" maxlength="160" placeholder="Ex. : draps propres dans le placard du couloir" value="' + esc(c.linge || "") + '"></label>' +
      '<label class="fld"><span>Produits</span><input data-f="produits" maxlength="160" placeholder="Ex. : sous l\'évier de la cuisine" value="' + esc(c.produits || "") + '"></label>' +
      "<h3>Checklist par pièce</h3><div class=\"mnx-pieces\">" + pieces.map(function (p, i) { return pieceHtml(p, i); }).join("") + "</div>" +
      '<div class="actions"><button class="btn" type="button" data-add-piece>' + I("plus", "ico-s") + "Ajouter une pièce</button>" + (pieces.length ? "" : '<button class="btn" type="button" data-types>Partir d\'une checklist type</button>') + "</div>" +
      "<h3>Photos de preuve</h3>" +
      '<label class="switch"><input type="checkbox" data-f="preuves"' + (c.preuves ? " checked" : "") + '><span class="sw"></span>Demander quelques photos du résultat à la fin du ménage</label>' +
      '<label class="fld mnx-nb"><span>Nombre de photos maximum</span><input data-f="nbPreuves" type="number" min="1" max="8" value="' + (+c.nbPreuves || 3) + '"></label>' +
      '<p class="meta">Les photos sont compressées et supprimées automatiquement après 30 jours, sauf les signalements que vous choisissez de garder.</p>' +
      "<h3>E-mails</h3>" +
      '<label class="radio"><input type="radio" name="em-' + esc(l.id) + '" value="chaque"' + (c.emails !== "probleme" ? " checked" : "") + "> Un e-mail à chaque ménage terminé</label>" +
      '<label class="radio"><input type="radio" name="em-' + esc(l.id) + '" value="probleme"' + (c.emails === "probleme" ? " checked" : "") + "> Seulement en cas de signalement</label>" +
      '<p class="msg" data-msg hidden></p><div class="actions"><button class="btn primary" type="button" data-save>Enregistrer</button></div></div></details>');
    h.push('<div class="mnx-hist" data-hist><p class="meta">Chargement de l\'historique…</p></div>');
    el.innerHTML = h.join("");
    lier(el, l, admin);
    historique(el, l);
  }

  function pieceHtml(p, i) {
    return '<div class="mnx-piece" data-p="' + i + '"><div class="grid2"><label class="fld"><span>Pièce</span><input data-pf="nom" value="' + esc(p.nom || "") + '" maxlength="60"></label>' +
      '<div class="mnx-ph">' + (p.photo ? '<img src="' + esc(p.photo) + '" alt="Résultat attendu">' : "") + '<label class="btn small file-btn">' + I("photo", "ico-s") + (p.photo ? "Changer la photo" : "Photo du résultat attendu") + '<input type="file" accept="image/*" data-pphoto></label>' + (p.photo ? '<button class="btn tiny" type="button" data-pphoto-del>Retirer</button>' : "") + "</div></div>" +
      '<label class="fld"><span>Tâches <small>(une par ligne)</small></span><textarea data-pf="taches">' + esc((p.taches || []).join("\n")) + "</textarea></label>" +
      '<button class="btn tiny" type="button" data-del-piece>Supprimer la pièce</button></div>';
  }

  function lire(el, id) {
    var c = Object.assign({}, ETAT[id].contenu);
    el.querySelectorAll("[data-f]").forEach(function (f) {
      var k = f.dataset.f;
      c[k] = f.type === "checkbox" ? f.checked : k === "nbPreuves" ? Math.max(1, Math.min(8, +f.value || 3)) : f.value.trim();
    });
    var r = el.querySelector('input[type="radio"]:checked'); c.emails = r ? r.value : "chaque";
    c.pieces = Array.prototype.map.call(el.querySelectorAll(".mnx-piece"), function (pe) {
      var i = +pe.dataset.p, old = (ETAT[id].contenu.pieces || [])[i] || {};
      return { nom: pe.querySelector('[data-pf="nom"]').value.trim(), taches: pe.querySelector('[data-pf="taches"]').value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 40), photo: old.photo || "" };
    }).filter(function (p) { return p.nom || p.taches.length; });
    return c;
  }

  function lier(el, l, admin) {
    if (el.dataset.lie) return; el.dataset.lie = "1";
    var id = l.id;
    el.addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest("[data-add-piece]")) { ETAT[id].contenu = lire(el, id); (ETAT[id].contenu.pieces = ETAT[id].contenu.pieces || []).push({ nom: "", taches: [] }); dessiner(el, l, admin); el.querySelector(".mnx-reg").open = true; return; }
      if (t.closest("[data-types]")) { ETAT[id].contenu = lire(el, id); ETAT[id].contenu.pieces = JSON.parse(JSON.stringify(TYPES)); dessiner(el, l, admin); el.querySelector(".mnx-reg").open = true; return; }
      var dp = t.closest("[data-del-piece]");
      if (dp) { var i = +dp.closest(".mnx-piece").dataset.p; ETAT[id].contenu = lire(el, id); ETAT[id].contenu.pieces.splice(i, 1); dessiner(el, l, admin); el.querySelector(".mnx-reg").open = true; return; }
      var pd = t.closest("[data-pphoto-del]");
      if (pd) { var j = +pd.closest(".mnx-piece").dataset.p; ETAT[id].contenu = lire(el, id); ETAT[id].contenu.pieces[j].photo = ""; dessiner(el, l, admin); el.querySelector(".mnx-reg").open = true; return; }
      if (t.closest("[data-save]")) {
        var b = t.closest("[data-save]"), c = lire(el, id); b.disabled = true; b.textContent = "Enregistrement…";
        K.menageEnregistrer(id, c).then(function () { ETAT[id].contenu = c; toast("Livret ménage enregistré"); return K.menage(id); })
          .then(function (r) { if (r && r.jeton && !ETAT[id].jeton) { ETAT[id].jeton = r.jeton; dessiner(el, l, admin); } else { b.disabled = false; b.textContent = "Enregistrer"; } },
            function (er) { b.disabled = false; b.textContent = "Enregistrer"; var msg = el.querySelector("[data-msg]"); msg.hidden = false; msg.className = "msg err"; msg.textContent = er.message || "Enregistrement impossible."; });
        return;
      }
      if (t.closest("[data-relien]")) { el.querySelector("[data-relien-msg]").hidden = false; return; }
      if (t.closest("[data-relien-ok]")) {
        K.menageNouveauLien(id).then(function (j) { ETAT[id].jeton = j; ETAT[id].contenu = lire(el, id); dessiner(el, l, admin); toast("Nouveau lien créé : envoyez-le à l'équipe"); }, function () { toast("Impossible pour le moment"); });
        return;
      }
      var sg = t.closest("[data-sg]");
      if (sg) {
        var sid = +sg.dataset.sg, act = sg.dataset.act;
        sg.disabled = true;
        K.signalementMaj(sid, act === "garder" ? sg.getAttribute("aria-pressed") !== "true" : null, act === "traite" ? true : null).then(function () { historique(el, l); }, function () { sg.disabled = false; toast("Impossible pour le moment"); });
      }
    });
    el.addEventListener("change", function (e) {
      var t = e.target;
      if (t.matches("[data-act]")) { K.menageActiver(id, t.checked).then(function () { ETAT[id].actif = t.checked; K.menage(id).then(function (r) { ETAT[id].jeton = (r && r.jeton) || ETAT[id].jeton; ETAT[id].contenu = lire(el, id); dessiner(el, l, admin); }); toast(t.checked ? "Option activée" : "Option désactivée"); }, function () { t.checked = !t.checked; toast("Impossible pour le moment"); }); return; }
      if (t.matches("[data-pphoto]")) {
        var f = t.files && t.files[0]; if (!f) return;
        var j = +t.closest(".mnx-piece").dataset.p, lab = t.closest("label");
        lab.setAttribute("aria-busy", "true");
        reduire(f).then(function (b) { return K.envoyerPhoto(id, b, "menage-" + (j + 1)); }).then(function (url) {
          ETAT[id].contenu = lire(el, id); ETAT[id].contenu.pieces[j].photo = url; dessiner(el, l, admin); el.querySelector(".mnx-reg").open = true; toast("Photo ajoutée : pensez à enregistrer");
        }, function (er) { lab.removeAttribute("aria-busy"); toast((er && er.message) || "Photo impossible à envoyer"); });
      }
    });
  }

  function reduire(file) {
    return new Promise(function (ok, ko) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(function (b) { b ? ok(b) : ko(); }, "image/jpeg", 0.8);
      };
      im.onerror = function () { URL.revokeObjectURL(u); ko(); };
      im.src = u;
    });
  }

  var JOUR = function (iso) { var d = new Date(iso); return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) + " à " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
  function historique(el, l) {
    var box = el.querySelector("[data-hist]"); if (!box) return;
    K.menageHistorique(l.id).then(function (r) {
      r = r || {}; var ps = r.passages || [], ss = r.signalements || [];
      var ouverts = ss.filter(function (s) { return !s.traite; });
      var h = ["<h3>Signalements" + (ouverts.length ? " à traiter (" + ouverts.length + ")" : "") + "</h3>"];
      h.push(ss.length ? '<ul class="mnx-sigs">' + ss.map(function (s) {
        return '<li class="' + (s.traite ? "fait" : "") + '">' + (s.photo ? '<img data-ph="' + esc(s.photo) + '" alt="Photo du signalement">' : "") + "<div><b>" + esc(NOMS[s.type] || s.type) + "</b> <small>" + esc(JOUR(s.le)) + "</small><p>" + esc(s.texte || "") + "</p></div>" +
          '<div class="actions">' + (s.photo ? '<button class="btn tiny" type="button" data-sg="' + (+s.id) + '" data-act="garder" aria-pressed="' + !!s.garder + '">' + (s.garder ? "Photo gardée ✓" : "Garder la photo") + "</button>" : "") +
          (s.traite ? '<span class="meta">Réglé</span>' : '<button class="btn tiny" type="button" data-sg="' + (+s.id) + '" data-act="traite">C\'est réglé</button>') + "</div></li>";
      }).join("") + "</ul>" : '<p class="meta">Aucun signalement.</p>');
      h.push("<h3>Derniers ménages</h3>");
      h.push(ps.length ? '<ul class="mnx-pass">' + ps.map(function (p) {
        return "<li><div><b>" + esc(p.prenom) + "</b> <small>" + esc(JOUR(p.le)) + " · " + (p.coches || []).length + " tâche" + ((p.coches || []).length > 1 ? "s" : "") + " cochée" + ((p.coches || []).length > 1 ? "s" : "") + "</small>" + (p.commentaire ? "<p>« " + esc(p.commentaire) + " »</p>" : "") + "</div>" +
          ((p.preuves || []).length ? '<div class="mnx-thumbs">' + p.preuves.map(function (x) { return '<img data-ph="' + esc(x) + '" alt="Photo du ménage">'; }).join("") + "</div>" : "") + "</li>";
      }).join("") + "</ul>" : '<p class="meta">Aucun ménage validé pour le moment.</p>');
      box.innerHTML = h.join("");
      box.querySelectorAll("img[data-ph]").forEach(function (img) {
        K.photoMenage(img.dataset.ph).then(function (b) { img.src = URL.createObjectURL(b); img.addEventListener("click", function () { window.open(img.src, "_blank"); }); }, function () { img.replaceWith(document.createTextNode("(photo supprimée)")); });
      });
    }, function () { box.innerHTML = '<p class="meta">Historique indisponible pour le moment.</p>'; });
  }
})();
