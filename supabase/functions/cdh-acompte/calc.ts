/* Calcul du montant de la création et de l'acompte, côté serveur.
   Miroir de compute() dans assets/js/devis.js (seul le total compte ici). Les prix viennent de tarifs.js,
   lu sur le site : changer un prix là-bas suffit. Un test (test/acompte-parite.js) vérifie que les deux calculs concordent. */
const r2 = (n: number) => Math.round(n * 100) / 100;
const entier = (v: unknown, a: number, b: number) => { const n = parseInt(String(v), 10); return Math.min(b, Math.max(a, isNaN(n) ? a : n)); };

export function prixLivret(F: any, n: number) {
  if (n <= 1 || !F.prixSuivants || !F.prixSuivants.length) return F.prix;
  return F.prixSuivants[Math.min(n - 2, F.prixSuivants.length - 1)];
}

export function montants(T: any, e: any) {
  const F = T.formules[e?.formule], TY = T.types[e?.type];
  if (!F || !TY) throw new Error("devis invalide");
  const loc = TY.mode !== "chambres";
  const qty = entier(e.qty, 1, 200), livrets = loc ? qty : 1;
  let base = 0;
  for (let n = 1; n <= livrets; n++) base += prixLivret(F, n);
  base = r2(base);
  const variantes = loc ? 0 : entier(e.variantes, 0, 50);
  const varCost = variantes * T.variante.prix;
  const langues = entier(e.langues, 1, 30);
  const langSup = F.languesIllimitees ? 0 : Math.max(0, langues - F.langues);
  const langCost = langSup * T.options.langue.prix * livrets;
  let supportsCost = 0;
  for (const k of Object.keys(T.supports)) supportsCost += entier(e.supports?.[k], 0, 500) * T.supports[k].prix;
  const livrCost = e.pays && e.pays !== "France" && T.livraison.pays.includes(e.pays) ? T.livraison.prix : 0;
  const creation = r2(base + varCost + langCost + supportsCost + livrCost);
  const acompte = r2(creation * T.acompte);
  return { creation, acompte, solde: r2(creation - acompte), livrets, formule: F.nom as string, type: TY.label as string };
}
