/** V2-11 — les mots de la fidélité. ⚠ Le malgache attend une relecture. */
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesFidelite {
  readonly entree: string;
  readonly titre: string;
  readonly chargement: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  readonly aucune: string;
  readonly aucuneAide: string;
  /** R-R6 — l'état de démarrage. */
  readonly demarrage: (min: number) => string;
  /** R-R3 — le calcul, en une phrase. */
  readonly phrase: string;
  readonly tris: Readonly<Record<'rang' | 'mois' | 'recentes', string>>;
  readonly tous: string;
  readonly inactives: string;
  readonly ligne: (montant: string, commandes: number) => string;
  readonly derniere: (date: string) => string;
  readonly plus: string;
  // ── La fiche ─────────────────────────────────────────────────────────
  readonly commandes: string;
  readonly tailles: string;
  readonly preferes: string;
  readonly litiges: (n: number) => string;
  readonly annulations: (n: number) => string;
  readonly garde: (date: string) => string;
  readonly note: string;
  readonly noteAide: string;
  readonly enregistrer: string;
  readonly enregistree: string;
  // ── Les paliers ──────────────────────────────────────────────────────
  readonly paliers: string;
  readonly activer: string;
  readonly desactiveAide: string;
  readonly nomPalier: string;
  readonly seuilCommandes: string;
  readonly seuilMontant: string;
  readonly seuilAide: string;
  readonly ajouter: string;
  readonly enregistrerPaliers: string;
  readonly enregistres: string;
  readonly retirer: string;
  readonly problemes: Readonly<Record<'seuil_vide' | 'ordre', string>>;
  readonly nomVide: string;
  readonly envoi: string;
  // ── Côté acheteuse (F7.19) ───────────────────────────────────────────
  readonly vousEtes: (palier: string, boutique: string) => string;
  readonly encore: (commandes: number | null, montant: string | null, palier: string) => string;
  readonly premierPalier: (palier: string, commandes: number | null) => string;
  readonly jusquau: (date: string) => string;
  /** V2-12 (F7.24) — une offre de palier sur la vitrine : la mienne, ou à gagner. */
  readonly offreMienne: (offre: string, palier: string) => string;
  readonly offreAGagner: (offre: string, palier: string) => string;
  readonly offre: {
    readonly percentage: (v: number) => string;
    readonly amount: (m: string) => string;
  };
  /** V2-12 (F7.9) — « Votre code JCAB23CD : 5 000 Ar, jusqu'au 12 janv. » */
  readonly monCode: (code: string, montant: string, date: string) => string;
  // ── La fiche cliente (F7.9) ──────────────────────────────────────────
  readonly envoyerCode: string;
  readonly montantCode: string;
  readonly validite: string;
  readonly jours: (n: number) => string;
  readonly codeEnvoye: (code: string) => string;
  readonly codes: string;
  readonly statutsCode: Readonly<Record<'disponible' | 'reserve' | 'utilise' | 'expire', string>>;
  readonly montantInvalide: string;
  readonly mois: readonly string[];
}

export const LIBELLES_FIDELITE: Readonly<Record<ScreenLanguage, LibellesFidelite>> = {
  fr: {
    entree: 'Mes clientes',
    titre: 'Mes clientes',
    chargement: 'Chargement…',
    erreur: 'La liste n’a pas pu être chargée.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
    aucune: 'Pas encore de cliente.',
    aucuneAide: 'Une cliente apparaît ici dès sa première commande confirmée.',
    demarrage: (n) =>
      `Les paliers s’activeront à partir de ${n} clientes : d’ici là, voici simplement vos clientes.`,
    phrase:
      'Le rang compte les achats confirmés des 12 derniers mois : 1 point par 1 000 Ar, 10 points par commande, moins 20 points par commande annulée après paiement.',
    tris: { rang: 'Par rang', mois: 'Meilleures du mois', recentes: 'Récentes' },
    tous: 'Tous les paliers',
    inactives: 'Inactives depuis 3 mois',
    ligne: (m, c) => `${m} Ar · ${c} commande(s)`,
    derniere: (d) => `Dernière : ${d}`,
    plus: 'Afficher plus',
    commandes: 'Commandes',
    tailles: 'Tailles achetées',
    preferes: 'Articles préférés',
    litiges: (n) => `${n} signalement(s)`,
    annulations: (n) => `${n} annulation(s) après paiement`,
    garde: (d) => `Garde son palier jusqu’au ${d} sans nouvelle commande`,
    note: 'Note privée',
    noteAide: 'Visible de vous seule. Jamais de la cliente.',
    enregistrer: 'Enregistrer la note',
    enregistree: 'Note enregistrée.',
    paliers: 'Mes paliers',
    activer: 'Paliers de fidélité',
    desactiveAide: 'Désactivés : la liste de vos clientes reste disponible, sans palier.',
    nomPalier: 'Nom',
    seuilCommandes: 'Dès (commandes)',
    seuilMontant: 'Ou dès (Ar sur 12 mois)',
    seuilAide: 'Laissez 0 pour ne pas utiliser un critère.',
    ajouter: 'Ajouter un palier',
    enregistrerPaliers: 'Enregistrer les paliers',
    enregistres: 'Paliers enregistrés : vos clientes sont reclassées.',
    retirer: 'Retirer',
    problemes: {
      seuil_vide: 'Chaque palier a besoin d’au moins un seuil.',
      ordre: 'Chaque palier doit demander plus que le précédent.',
    },
    nomVide: 'Chaque palier a besoin d’un nom.',
    envoi: 'Envoi…',
    vousEtes: (p, b) => `Vous êtes cliente ${p} chez ${b}`,
    encore: (c, m, p) =>
      `Encore ${[c ? `${c} commande(s)` : null, m ? `${m} Ar` : null].filter(Boolean).join(' ou ')} pour devenir ${p}`,
    premierPalier: (p, c) => `Dès ${c ?? 1} commande confirmée, vous serez cliente ${p}`,
    jusquau: (d) => `jusqu’au ${d}`,
    offreMienne: (o, p) => `Votre offre clientes ${p} : ${o}`,
    offreAGagner: (o, p) => `Réservée aux clientes ${p} : ${o}`,
    offre: { percentage: (v) => `−${v} %`, amount: (m) => `−${m} Ar par article` },
    monCode: (c, m, d) => `Votre code ${c} : ${m} Ar, jusqu’au ${d} — déduit tout seul`,
    envoyerCode: 'Envoyer un code',
    montantCode: 'Montant offert (Ar)',
    validite: 'Valable',
    jours: (n) => `${n} jours`,
    codeEnvoye: (c) => `Code ${c} envoyé.`,
    codes: 'Codes envoyés',
    statutsCode: {
      disponible: 'Disponible',
      reserve: 'Sur une commande à payer',
      utilise: 'Utilisé',
      expire: 'Expiré',
    },
    montantInvalide: 'Entre 500 et 200 000 Ar.',
    mois: [
      'janv.',
      'févr.',
      'mars',
      'avr.',
      'mai',
      'juin',
      'juil.',
      'août',
      'sept.',
      'oct.',
      'nov.',
      'déc.',
    ],
  },
  mg: {
    entree: 'Ny mpanjifako',
    titre: 'Ny mpanjifako',
    chargement: 'Mampiditra…',
    erreur: 'Tsy voaangona ny lisitra.',
    horsLigne: 'Tsy misy tambajotra.',
    reessayer: 'Andramo indray',
    aucune: 'Mbola tsy misy mpanjifa.',
    aucuneAide: 'Miseho eto ny mpanjifa raha vao voamarina ny kaomandiny voalohany.',
    demarrage: (n) => `Mandeha ny sokajy rehefa misy mpanjifa ${n} : ireto aloha ny mpanjifanao.`,
    phrase:
      'Ny laharana dia mijery ny vidiana voamarina tao anatin’ny 12 volana : isa 1 isaky ny 1 000 Ar, isa 10 isaky ny kaomandy, esorina isa 20 isaky ny kaomandy nofoanana taorian’ny fandoavana.',
    tris: {
      rang: 'Araka ny laharana',
      mois: 'Tsara indrindra tamin’ity volana',
      recentes: 'Vao haingana',
    },
    tous: 'Sokajy rehetra',
    inactives: 'Tsy nividy 3 volana',
    ligne: (m, c) => `${m} Ar · kaomandy ${c}`,
    derniere: (d) => `Farany : ${d}`,
    plus: 'Hijery bebe kokoa',
    commandes: 'Kaomandy',
    tailles: 'Habe novidiana',
    preferes: 'Entana tiany',
    litiges: (n) => `Fitarainana ${n}`,
    annulations: (n) => `Fanafoanana ${n} taorian’ny fandoavana`,
    garde: (d) => `Mitazona ny sokajiny hatramin’ny ${d}`,
    note: 'Fanamarihana manokana',
    noteAide: 'Ianao irery no mahita azy. Tsy hitan’ny mpanjifa mihitsy.',
    enregistrer: 'Raketo',
    enregistree: 'Voaray ny fanamarihana.',
    paliers: 'Ny sokajiko',
    activer: 'Sokajy fitokisana',
    desactiveAide: 'Raha atsahatra : mijanona ny lisitry ny mpanjifa, tsy misy sokajy.',
    nomPalier: 'Anarana',
    seuilCommandes: 'Manomboka (kaomandy)',
    seuilMontant: 'Na manomboka (Ar, 12 volana)',
    seuilAide: 'Avelao ho 0 raha tsy ampiasaina.',
    ajouter: 'Hanampy sokajy',
    enregistrerPaliers: 'Raketo ny sokajy',
    enregistres: 'Voaray ny sokajy : voalahatra indray ny mpanjifa.',
    retirer: 'Esory',
    problemes: {
      seuil_vide: 'Mila fetra iray farafahakeliny ny sokajy tsirairay.',
      ordre: 'Tsy maintsy mitaky bebe kokoa noho ny teo aloha ny sokajy tsirairay.',
    },
    nomVide: 'Mila anarana ny sokajy tsirairay.',
    envoi: 'Alefa…',
    vousEtes: (p, b) => `Mpanjifa ${p} ao amin’i ${b} ianao`,
    encore: (c, m, p) =>
      `${[c ? `Kaomandy ${c}` : null, m ? `${m} Ar` : null].filter(Boolean).join(' na ')} sisa dia ho ${p}`,
    premierPalier: (p, c) => `Rehefa voamarina ny kaomandy ${c ?? 1}, ho mpanjifa ${p} ianao`,
    jusquau: (d) => `hatramin’ny ${d}`,
    offreMienne: (o, p) => `Tolotrao mpanjifa ${p} : ${o}`,
    offreAGagner: (o, p) => `Ho an’ny mpanjifa ${p} : ${o}`,
    offre: { percentage: (v) => `−${v} %`, amount: (m) => `−${m} Ar isaky ny entana` },
    monCode: (c, m, d) => `Kaodinao ${c} : ${m} Ar, hatramin’ny ${d} — esorina ho azy`,
    envoyerCode: 'Handefa kaody',
    montantCode: 'Vola omena (Ar)',
    validite: 'Manan-kery',
    jours: (n) => `${n} andro`,
    codeEnvoye: (c) => `Lasa ny kaody ${c}.`,
    codes: 'Kaody nalefa',
    statutsCode: {
      disponible: 'Azo ampiasaina',
      reserve: 'Amin’ny kaomandy tsy voaloa',
      utilise: 'Efa nampiasaina',
      expire: 'Lany daty',
    },
    montantInvalide: 'Eo anelanelan’ny 500 sy 200 000 Ar.',
    mois: ['Jan', 'Feb', 'Mar', 'Apr', 'Mey', 'Jon', 'Jol', 'Aog', 'Sep', 'Okt', 'Nov', 'Des'],
  },
};
