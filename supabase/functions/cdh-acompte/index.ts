/* Acompte automatique : reçoit le devis du client, recalcule le montant côté serveur (on ne fait jamais
   confiance au prix envoyé par le navigateur) et ouvre une session de paiement Stripe au montant exact.
   Secret Supabase : STRIPE_SECRET_KEY (clé restreinte rk_live_… : droit « Checkout Sessions » en écriture).
   Facultatif : SITE_URL (défaut https://carnetdhote.fr). Fonction à déployer SANS vérification JWT. */
import { montants } from "./calc.ts";

const ORIGINES = [/^https:\/\/(www\.)?carnetdhote\.fr$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
function secret(nom: string) {
  const env = Deno.env.toObject();
  const k = Object.keys(env).find((x) => x.trim().toUpperCase() === nom);
  return k ? String(env[k]).trim() : "";
}
const SITE = (secret("SITE_URL") || "https://carnetdhote.fr").replace(/\/+$/, "");

function entetes(origin: string | null) {
  const ok = origin && ORIGINES.some((r) => r.test(origin));
  return {
    "Access-Control-Allow-Origin": ok ? origin! : "https://carnetdhote.fr",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Content-Type": "application/json; charset=utf-8",
    "Vary": "Origin",
  };
}

// Limite grossière par adresse IP : 8 sessions par minute
const parIp = new Map<string, number[]>();
function tropVite(ip: string) {
  const now = Date.now(), t = (parIp.get(ip) ?? []).filter((x) => now - x < 60000);
  t.push(now); parIp.set(ip, t);
  if (parIp.size > 5000) parIp.clear();
  return t.length > 8;
}

// Grille tarifaire : lue sur le site (une seule source de vérité), gardée 5 minutes
let grille: { t: any; le: number } | null = null;
async function tarifs() {
  if (grille && Date.now() - grille.le < 300000) return grille.t;
  const txt = await (await fetch(`${SITE}/assets/js/tarifs.js`, { headers: { "cache-control": "no-cache" } })).text();
  const w: Record<string, any> = {};
  new Function("window", txt)(w);
  if (!w.CDH_TARIFS?.formules) throw new Error("tarifs illisibles");
  grille = { t: w.CDH_TARIFS, le: Date.now() };
  return grille.t;
}

const nettoie = (s: unknown, n: number) => String(s ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, n);

Deno.serve(async (req) => {
  const h = entetes(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return new Response(JSON.stringify({ erreur: "méthode" }), { status: 405, headers: h });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "?";
  if (tropVite(ip)) return new Response(JSON.stringify({ erreur: "trop de demandes, réessayez dans une minute" }), { status: 429, headers: h });
  const cle = secret("STRIPE_SECRET_KEY");
  if (!cle) { console.error("STRIPE_SECRET_KEY absent"); return new Response(JSON.stringify({ erreur: "config" }), { status: 500, headers: h }); }

  try {
    const corps = await req.json();
    const T = await tarifs();
    const m = montants(T, corps?.etat);
    const cents = Math.round(m.acompte * 100);
    if (!(cents >= 500 && cents <= 500000)) throw new Error("montant hors limites");
    const email = /^[^@\s]{1,64}@[^@\s]{1,190}$/.test(String(corps?.email ?? "")) ? String(corps.email).trim() : "";
    const titre = `Acompte de 50 % · Livret ${m.formule}` + (m.livrets > 1 ? ` × ${m.livrets}` : "");

    const f = new URLSearchParams();
    f.set("mode", "payment");
    f.set("locale", "fr");
    f.set("success_url", `${SITE}/questionnaire.html?cs={CHECKOUT_SESSION_ID}`);
    f.set("cancel_url", `${SITE}/questionnaire.html`);
    f.set("customer_creation", "always");
    if (email) f.set("customer_email", email);
    f.set("line_items[0][quantity]", "1");
    f.set("line_items[0][price_data][currency]", "eur");
    f.set("line_items[0][price_data][unit_amount]", String(cents));
    f.set("line_items[0][price_data][product_data][name]", titre);
    f.set("line_items[0][price_data][product_data][description]", `Création : ${m.creation.toFixed(2).replace(".", ",")} €, dont acompte de 50 % réglé maintenant. Solde de ${m.solde.toFixed(2).replace(".", ",")} € après les 14 jours d'essai.`);
    f.set("payment_intent_data[description]", titre);
    const meta: Record<string, string> = {
      type: "acompte", formule: m.formule, hebergement: m.type, livrets: String(m.livrets),
      creation: String(m.creation), acompte: String(m.acompte), solde: String(m.solde),
      forfait: nettoie(corps?.etat?.forfait, 20), facturation: nettoie(corps?.etat?.facturation, 20),
    };
    for (const [k, v] of Object.entries(meta)) { f.set(`metadata[${k}]`, v); f.set(`payment_intent_data[metadata][${k}]`, v); }

    const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: f,
    });
    const j = await r.json();
    if (!r.ok || !j.url) { console.error("stripe", r.status, JSON.stringify(j).slice(0, 400)); throw new Error("stripe"); }
    return new Response(JSON.stringify({ url: j.url, acompte: m.acompte, creation: m.creation, solde: m.solde }), { headers: h });
  } catch (e) {
    console.error("acompte", e);
    return new Response(JSON.stringify({ erreur: "indisponible" }), { status: 400, headers: h });
  }
});
