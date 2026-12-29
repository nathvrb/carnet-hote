/* ------------------------------------------------------------------
   Carnet d'Hôte — réglages généraux du site
   Modifiez ici le nom de la marque et vos coordonnées :
   tout le site (vitrine, livrets, console, devis) les reprend.
------------------------------------------------------------------- */
window.CDH_CONFIG = {
  marque: "Carnet d'Hôte",
  slogan: "Le livret d'accueil qui tient dans un QR code",
  email: "contact@carnetdhote.fr",          // ← à remplacer par votre adresse pro
  telephone: "",                            // numéro affiché sur le site (vide = non affiché)
  zone: "Partout en France, 100 % à distance",
  // Adresse publique du site une fois en ligne (sert aux QR codes des livrets).
  // Laissez vide : le site utilisera automatiquement l'adresse où il est ouvert.
  domaine: "https://carnetdhote.fr",
  // Statistiques de consultation des livrets (Umami Cloud, gratuit, sans cookies).
  // Créez un site sur cloud.umami.is et collez ici son « Website ID ».
  // Vide = aucune statistique.
  umamiId: "",
  // Formulaire « Envoyer ma demande » (devis).
  // Sur GitHub Pages : créez un formulaire gratuit sur formspree.io et collez ici
  // son adresse (ex. "https://formspree.io/f/abcdwxyz"). Les demandes arrivent par e-mail.
  // Vide : sur Netlify, Netlify Forms est utilisé ; ailleurs, le visiteur copie
  // le récapitulatif et vous l'envoie par e-mail.
  formulaireDevis: "https://formspree.io/f/xdeearza",
  // Questionnaire en ligne (questionnaire.html). Même principe : un formulaire Formspree.
  // Vide : le questionnaire utilise formulaireDevis ; si celui-ci est vide aussi,
  // le client copie ou télécharge ses réponses et vous les envoie par e-mail.
  formulaireQuestionnaire: "https://formspree.io/f/xdeearza",
  // Espace client (forfait Autonomie) : base Supabase où vivent les livrets des clients.
  // Supabase → Project Settings → API Keys : « Project URL » et clé « Publishable »
  // (sb_publishable_…, faite pour être publique). Vides : la console reste une démonstration.
  supabaseUrl: "https://banisbeqqzdodnrxnast.supabase.co",
  supabaseCle: "sb_publishable_rxgiSoqSFq1DajBuY0aMvA_Q5TCQ8Z3",
  // Mentions légales (pages mentions-legales.html, cgv.html, confidentialite.html).
  // Laissés vides, ces champs apparaissent en jaune « à compléter » sur les pages.
  editeur: "Nathan Verbrugghe",       // Nom et prénom de l'exploitant (entrepreneur individuel)
  adresse: "8 rue Bellevue, 68800 Thann",       // Adresse postale professionnelle (siège de l'entreprise)
  mediateur: "CM2C (Centre de la Médiation de la Consommation de Conciliateurs de Justice), 49 rue de Ponthieu, 75008 Paris, www.cm2c.net",     // Médiateur de la consommation (obligatoire pour vendre à des particuliers)
  // Mentions du devis
  siret: "SIRET 132 137 035 00011",
  mentionTVA: "TVA non applicable, art. 293 B du CGI",
  validiteDevisJours: 30,
  // Paiement par carte (Stripe, liens de paiement créés dans le tableau de bord Stripe)
  // Acompte automatique : fonction Supabase qui recalcule le devis et ouvre le paiement Stripe au montant exact
  acompteApi: "https://banisbeqqzdodnrxnast.supabase.co/functions/v1/cdh-acompte",
  paiement: {
    acompteConfort: "https://buy.stripe.com/dRmfZif9F4Ne4Rx7UGfAc00",   // 24,50 €
    acomptePremium: "https://buy.stripe.com/5kQdRa2mTcfG0Bh2AmfAc01",   // 49,50 €
    autonomie: "https://buy.stripe.com/28EeVe1iPenO0Bhej4fAc02",        // 7,90 €/mois, essai 14 j
    serenite: "https://buy.stripe.com/9B6fZi0eLgvW97Nfn8fAc03",         // 19,90 €/mois, essai 14 j
    portail: "https://billing.stripe.com/p/login/dRmfZif9F4Ne4Rx7UGfAc00", // gérer / résilier l'abonnement
    menage: "https://buy.stripe.com/3cI28s4v1bbC1Fl0sefAc08"              // option ménage et linge, 3 €/mois par logement
  },
  conditions: "Acompte de 50 % à la commande, non remboursable une fois le travail commencé. Essai de 14 jours après la mise en ligne, puis solde de la création et forfait (sans engagement, résiliable avec 30 jours de préavis). PDF du livret remis à l'arrêt du forfait après au moins 3 mois d'abonnement."
};

/* Liens « Gérer mon abonnement » : adresse du portail Stripe (config.js → paiement.portail) */
document.addEventListener("DOMContentLoaded", function () {
  var u = window.CDH_CONFIG && window.CDH_CONFIG.paiement && window.CDH_CONFIG.paiement.portail;
  document.querySelectorAll("[data-portail]").forEach(function (a) { if (u) a.href = u; else a.hidden = true; });
});
