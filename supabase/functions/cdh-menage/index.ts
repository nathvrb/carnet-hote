const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ORIGINES = [/^https:\/\/(www\.)?carnetdhote\.fr$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
const NOMS: Record<string, string> = { casse: "Casse", panne: "Panne", oubli: "Objet oublié", stock: "Stock à racheter", linge: "Linge", autre: "Autre" };

// Lecture tolérante des secrets (nom et valeur sans espaces parasites)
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
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// Supprime les photos de plus de 30 jours (sauf signalements gardés), au plus une fois par heure
let dernierNettoyage = 0;
async function nettoyer() {
  if (Date.now() - dernierNettoyage < 3600000) return;
  dernierNettoyage = Date.now();
  const noms: string[] = await rpc("cdh_menage_a_supprimer", {});
  if (!noms || !noms.length) return;
  const r = await fetch(`${SB_URL}/storage/v1/object/menage`, {
    method: "DELETE",
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: noms }),
  });
  if (!r.ok) console.error("nettoyage", r.status, await r.text());
  else console.log("photos supprimées", noms.length);
}

async function envoyerMail(info: Record<string, any>) {
  const cle = secret("BREVO_API_KEY");
  if (!cle) { console.error("BREVO_API_KEY absente"); return "cle"; }
  const sigs: any[] = info.signalements ?? [];
  const quand = new Date(info.le).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const sujet = sigs.length
    ? `${info.nom} : ${sigs.length} signalement${sigs.length > 1 ? "s" : ""} après le ménage`
    : `${info.nom} : ménage terminé`;
  const lignes = [
    `<p>Bonjour,</p>`,
    `<p><b>${esc(info.prenom)}</b> a terminé le ménage de <b>${esc(info.nom)}</b> le ${esc(quand)}${info.nbTaches ? ` (${info.nbTaches} tâche${info.nbTaches > 1 ? "s" : ""} cochée${info.nbTaches > 1 ? "s" : ""})` : ""}.</p>`,
  ];
  if (info.commentaire) lignes.push(`<p>Son message : « ${esc(info.commentaire)} »</p>`);
  if (sigs.length) lignes.push(`<p><b>Signalements :</b></p><ul>${sigs.map((s) => `<li><b>${esc(NOMS[s.type] ?? s.type)}</b>${s.texte ? ` : ${esc(s.texte)}` : ""}${s.photo ? " (avec photo)" : ""}</li>`).join("")}</ul>`);
  if (info.nbPreuves) lignes.push(`<p>${info.nbPreuves} photo${info.nbPreuves > 1 ? "s" : ""} du résultat.</p>`);
  lignes.push(`<p><a href="https://carnetdhote.fr/espace.html">Voir le détail et les photos dans votre espace</a> (rubrique Ménage et linge).</p><p>L'équipe Carnet d'Hôte</p>`);
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#221C15">${lignes.join("")}</div>`;
  const texte = html.replace(/<li>/g, "\n- ").replace(/<\/p>/g, "\n\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": cle, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "L'équipe Carnet d'Hôte", email: "contact@carnetdhote.fr" },
      to: (info.emails as string[]).map((e) => ({ email: e })),
      subject: sujet, htmlContent: html, textContent: texte,
    }),
  });
  if (!r.ok) { console.error("brevo", r.status, await r.text()); return "brevo-" + r.status; }
  return "ok";
}

Deno.serve(async (req) => {
  const h = entetes(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const repondre = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: h });
  if (req.method !== "POST") return repondre({ erreur: "methode" }, 405);
  let b: { jeton?: string; passage?: number };
  try { b = await req.json(); } catch { return repondre({ erreur: "requete" }, 400); }
  const jeton = String(b.jeton ?? ""), passage = Number(b.passage);
  if (!/^[A-Za-z0-9]{24,48}$/.test(jeton) || !Number.isFinite(passage)) return repondre({ erreur: "requete" }, 400);
  try {
    const info = await rpc("cdh_menage_pour_mail", { p_passage: passage, p_jeton: jeton });
    let mail = "rien";
    if (info && (info.emails ?? []).length && (info.mode !== "probleme" || (info.signalements ?? []).length)) mail = await envoyerMail(info);
    await nettoyer().catch((e) => console.error("nettoyage", e));
    return repondre({ ok: true, mail });
  } catch (e) {
    console.error(e);
    return repondre({ ok: false });
  }
});
