/* Webhook Stripe : active l'option ménage dès le paiement, la coupe à la résiliation.
   Secrets Supabase : STRIPE_WEBHOOK_SECRET (whsec_…, obligatoire), BREVO_API_KEY (déjà présent, pour te prévenir),
   STRIPE_PAYMENT_LINK_MENAGE (plink_…, facultatif : n'accepter que ce lien de paiement).
   Fonction à déployer SANS vérification JWT (Stripe n'envoie pas de jeton Supabase) : la signature fait foi. */
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const MONTANT_MENAGE = 300; // centimes : 3 €/mois, utilisé seulement si STRIPE_PAYMENT_LINK_MENAGE est absent

function secret(nom: string) {
  const env = Deno.env.toObject();
  const k = Object.keys(env).find((x) => x.trim().toUpperCase() === nom);
  return k ? String(env[k]).trim() : "";
}
function cleServeur() {
  const brut = secret("SUPABASE_SECRET_KEYS");
  try { const o = JSON.parse(brut); const v = Object.values(o ?? {})[0]; if (typeof v === "string" && v) return v; } catch { /* pas de JSON */ }
  if (brut.startsWith("sb_secret_")) return brut;
  return secret("SUPABASE_SERVICE_ROLE_KEY");
}
const SB_KEY = cleServeur();

async function rpc(nom: string, args: unknown) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${nom}`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${nom} ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
function egal(a: string, b: string) { // comparaison à temps constant
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function signatureValide(corps: string, entete: string, cle: string) {
  const parts = Object.fromEntries(entete.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }));
  const t = Number(parts["t"]);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(cle), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const attendu = hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${t}.${corps}`)));
  // l'en-tête peut contenir plusieurs v1 (rotation du secret) : on lit toutes les occurrences
  const v1 = entete.split(",").map((p) => p.trim()).filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  return v1.some((v) => egal(v, attendu));
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
async function prevenir(sujet: string, lignes: string[]) {
  const cle = secret("BREVO_API_KEY");
  if (!cle) return;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#221C15">${lignes.map((l) => `<p>${esc(l)}</p>`).join("")}</div>`;
  try {
    await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": cle, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "Carnet d'Hôte", email: "contact@carnetdhote.fr" },
        to: [{ email: "contact@carnetdhote.fr" }], subject: sujet, htmlContent: html,
      }),
    });
  } catch (e) { console.error("brevo", e); }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok", { status: 200 });
  const cle = secret("STRIPE_WEBHOOK_SECRET");
  if (!cle) { console.error("STRIPE_WEBHOOK_SECRET absent"); return new Response("config", { status: 500 }); }
  const corps = await req.text();
  const sig = req.headers.get("stripe-signature") ?? "";
  if (!sig || !(await signatureValide(corps, sig, cle))) return new Response("signature", { status: 400 });

  let ev: any;
  try { ev = JSON.parse(corps); } catch { return new Response("json", { status: 400 }); }
  const o = ev?.data?.object ?? {};
  try {
    if (ev.type === "checkout.session.completed") {
      if (o.metadata?.type === "acompte") {   // acompte de création (fonction cdh-acompte) : on te prévient, rien d'autre à faire
        const m = o.metadata, mail = o.customer_details?.email ?? o.customer_email ?? "";
        if (o.payment_status === "paid") await prevenir(`Acompte reçu : ${m.formule}${Number(m.livrets) > 1 ? " × " + m.livrets : ""}, ${m.acompte} €`, [
          `Acompte de ${m.acompte} € payé (création ${m.creation} €, solde ${m.solde} € après les 14 jours d'essai).`,
          `Formule ${m.formule} · ${m.hebergement} · ${m.livrets} livret(s) · forfait ${m.forfait || "?"} (${m.facturation || "?"}).`,
          mail ? `Client : ${mail}` : "", `Référence de paiement : ${o.id}`, "Le questionnaire arrive par Formspree avec cette référence.",
        ].filter(Boolean));
        return new Response("acompte noté", { status: 200 });
      }
      const id = String(o.client_reference_id ?? "").trim();
      if (!id) return new Response("ignoré : pas de logement", { status: 200 });   // un autre paiement (livret, etc.)
      const lien = secret("STRIPE_PAYMENT_LINK_MENAGE");
      const bon = lien ? o.payment_link === lien : (o.mode === "subscription" && o.amount_total === MONTANT_MENAGE);
      if (!bon) return new Response("ignoré : autre produit", { status: 200 });
      if (o.payment_status !== "paid" && o.payment_status !== "no_payment_required") return new Response("ignoré : non payé", { status: 200 });
      const fait = await rpc("cdh_menage_stripe", { p_id: id, p_actif: true, p_abonnement: o.subscription ?? "" });
      const mail = o.customer_details?.email ?? o.customer_email ?? "";
      if (fait) await prevenir(`Option ménage activée : ${fait}`, [`L'option ménage et linge vient d'être payée et activée pour le logement « ${fait} ».`, mail ? `Client : ${mail}` : "", "Rien à faire de ton côté."].filter(Boolean));
      else await prevenir("Option ménage payée : logement introuvable", [`Un paiement ménage est arrivé avec la référence « ${id} », mais aucun logement ne porte cet identifiant. À activer à la main.`, mail ? `Client : ${mail}` : ""].filter(Boolean));
    } else if (ev.type === "customer.subscription.deleted") {
      const fait = await rpc("cdh_menage_stripe", { p_id: null, p_actif: false, p_abonnement: o.id ?? "" });
      if (fait) await prevenir(`Option ménage coupée : ${fait}`, [`L'abonnement ménage du logement « ${fait} » est terminé : l'option a été désactivée.`]);
    }
  } catch (e) {
    console.error("stripe", e);
    return new Response("erreur", { status: 500 }); // Stripe réessaiera
  }
  return new Response("ok", { status: 200 });
});
