// Vérifie que le calcul serveur (calc.ts) donne le même acompte que le devis du site (devis.js), sur des milliers de cas.
import fs from "node:fs"; import vm from "node:vm";
import { montants } from "../supabase/functions/cdh-acompte/calc.ts";
const w = { CDH_CONFIG: {} }; const ctx = vm.createContext({ window: w, document: { getElementById: () => null, addEventListener() {} }, localStorage: {} });
vm.runInContext(fs.readFileSync("assets/js/tarifs.js", "utf8"), ctx);
vm.runInContext(fs.readFileSync("assets/js/devis.js", "utf8"), ctx);
const T = ctx.window.CDH_TARIFS, compute = ctx.window.cdhComputeDevis;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick = (x) => x[rnd(0, x.length - 1)];
let n = 0, ko = 0;
for (let i = 0; i < 5000; i++) {
  const s = { type: pick(Object.keys(T.types)), qty: rnd(1, 40), variantes: rnd(0, 6), formule: pick(Object.keys(T.formules)), langues: rnd(1, 9),
    supports: { porteCles: rnd(0, 6) }, pays: pick(["France", ...T.livraison.pays]), couleur: "nuit", couleurPerso: "", nomMaquette: "", forfait: "autonomie", facturation: "mensuel" };
  const a = compute(s), b = montants(T, s); n++;
  if (Math.abs(a.acompte - b.acompte) > 0.001 || Math.abs(a.creation - b.creation) > 0.001) { ko++; if (ko < 4) console.log("ÉCART", JSON.stringify(s), a.acompte, b.acompte); }
}
console.log(n, "cas,", ko, "écart(s)");
process.exit(ko ? 1 : 0);
