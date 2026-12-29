/* Carnet d'Hôte · « Mon parc » : décors et bâtiments des îles 3D.
   Les images sont rendues à l'avance (assets/parc/<decor>-<batiment>.webp, 1000 × 1000, fond transparent).
   Un livret peut fixer son décor dans contenu.parc = { decor, batiment } ; sinon on le devine. */
(function () {
  var DECORS = [
    { k: "campagne", l: "Campagne" },
    { k: "ville", l: "Ville" },
    { k: "mer", l: "Bord de mer" },
    { k: "montagne", l: "Montagne" }
  ];
  var BATIMENTS = [
    { k: "maison", l: "Maison" },
    { k: "appartement", l: "Appartement ou hôtel" },
    { k: "villa", l: "Villa ou gîte avec piscine" },
    { k: "chalet", l: "Chalet" }
  ];
  /* repères dans l'image, en % : pin = au-dessus du toit, c = centre du bâtiment (zoom) */
  var POS = {
    maison: { pin: [54.5, 22.6], c: [54.5, 44.9] },
    appartement: { pin: [55.1, 12.0], c: [55.1, 38.4] },
    villa: { pin: [53.8, 31.9], c: [56.8, 50.1] },
    chalet: { pin: [54.5, 25.4], c: [54.5, 45.3] }
  };
  var ok = function (liste, v) { return liste.some(function (x) { return x.k === v; }) ? v : ""; };
  function texte(c) {
    return [c.nom, c.sousTitre, c.ville, c.carte, c.adresse, c.type].filter(Boolean).join(" ").toLowerCase();
  }
  function batiment(c) {
    var t = texte(c);
    if (/chalet/.test(t)) return "chalet";
    if (/piscine|villa|\bspa\b|g[iî]te|mas\b/.test(t)) return "villa";
    if (c.type === "hotel" || /appartement|studio|\bloft|duplex|[ée]tage|\bt[1-6]\b|r[ée]sidence|h[oô]tel/.test(t)) return "appartement";
    return "maison";
  }
  function decor(c, bat) {
    var t = texte(c);
    if (/\bmer\b|plage|oc[ée]an|littoral|\bc[oô]te (d'|de |des |bleue|basque|vermeille|sauvage)|\bport\b|\bbaie\b|\bdune|presqu'[iî]le|bord de l'eau/.test(t)) return "mer";
    if (/montagne|\bski|station|alpes|alpin|pyr[ée]n[ée]es|vosges|jura|massif|\bmont\b|chalet|altitude|savoie/.test(t)) return "montagne";
    if (bat === "appartement" || /centre|quartier|petite france|\brue\b|avenue|boulevard|\bplace\b|vieille ville|hyper-centre|gare/.test(t)) return "ville";
    return "campagne";
  }
  function choix(c) {
    c = c || {};
    var p = c.parc || {};
    var b = ok(BATIMENTS, p.batiment) || batiment(c);
    var d = ok(DECORS, p.decor) || decor(c, b);
    return { decor: d, batiment: b, auto: !p.decor && !p.batiment };
  }
  window.CDH_PARC = {
    decors: DECORS,
    batiments: BATIMENTS,
    pos: POS,
    choix: choix,
    image: function (d, b) { return "assets/parc/" + d + "-" + b + ".webp?v=2"; },
    libre: function () { return "assets/parc/libre-libre.webp?v=2"; }
  };
})();
