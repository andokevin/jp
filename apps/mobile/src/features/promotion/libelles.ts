/** V2-10 — les mots des promotions boutique. ⚠ Le malgache attend une relecture. */
import type { promotion } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

export interface LibellesPromotion {
  readonly entree: string;
  readonly titre: string;
  readonly nouvelle: string;
  readonly chargement: string;
  readonly erreur: string;
  readonly horsLigne: string;
  readonly reessayer: string;
  readonly aucune: string;
  readonly aucuneAide: string;
  readonly statuts: Readonly<Record<promotion.PromotionStatus, string>>;
  readonly arreter: string;
  /** « −20 % », « −5 000 Ar par article », « Livraison offerte dès 30 000 Ar » */
  readonly offre: {
    readonly percentage: (v: number) => string;
    readonly amount: (montant: string) => string;
    readonly free_shipping: string;
    readonly freeShippingDes: (montant: string) => string;
  };
  readonly perimetres: Readonly<Record<promotion.PromotionScope, string>>;
  readonly periode: (debut: string, fin: string) => string;
  readonly resultats: (
    prevenues: number,
    ouvertes: number,
    commandes: number,
    ventes: string,
  ) => string;
  readonly articlesPoses: (n: number) => string;
  // ── Nouvelle promotion ───────────────────────────────────────────────
  readonly type: string;
  readonly types: Readonly<Record<promotion.PromotionType, string>>;
  readonly valeurPourcent: string;
  readonly valeurMontant: string;
  readonly minimum: string;
  readonly minimumAide: string;
  readonly debut: string;
  readonly debuts: Readonly<Record<'maintenant' | 'demain' | 'apresDemain', string>>;
  readonly duree: string;
  readonly jours: (n: number) => string;
  readonly perimetre: string;
  readonly choisirArticles: string;
  readonly prevenir: (n: number) => string;
  /** V2-12 (F7.24) — la cible. */
  readonly pour: string;
  readonly toutLeMonde: string;
  readonly palierEtPlus: (palier: string) => string;
  readonly prevenirClientes: (n: number) => string;
  readonly reservee: (palier: string) => string;
  readonly confirmerForte: string;
  /** R-U10 — « Robe 50 000 Ar → 40 000 Ar, commission 3 200 Ar : vous recevez 36 800 Ar. » */
  readonly net: (
    nom: string,
    avant: string,
    apres: string,
    commission: string,
    net: string,
  ) => string;
  readonly concernes: (n: number) => string;
  readonly gardent: (n: number) => string;
  readonly tropBas: (n: number) => string;
  /** F7.26 — la règle de non-cumul, affichée à la création. */
  readonly regleCumul: string;
  readonly livraisonAide: string;
  readonly lancer: string;
  readonly programmer: string;
  readonly envoi: string;
  readonly problemes: Readonly<Record<promotion.PromotionProblem, string>>;
  readonly mois: readonly string[];
  // ── Panier, commande, vitrine ────────────────────────────────────────
  readonly livraisonOfferte: string;
  /** V2-12 — au panier : « Offre clientes Or », « Votre code ». */
  readonly offrePalier: (palier: string) => string;
  readonly votreCode: string;
  readonly plusQue: (montant: string) => string;
  readonly jusquau: (date: string) => string;
}

export const LIBELLES_PROMOTION: Readonly<Record<ScreenLanguage, LibellesPromotion>> = {
  fr: {
    entree: 'Promotions',
    titre: 'Mes promotions',
    nouvelle: 'Nouvelle promotion',
    chargement: 'Chargement…',
    erreur: 'Les promotions n’ont pas pu être chargées.',
    horsLigne: 'Pas de connexion.',
    reessayer: 'Réessayer',
    aucune: 'Aucune promotion.',
    aucuneAide: 'Une promotion prévient vos abonnées et fait revenir les clientes.',
    statuts: {
      scheduled: 'Programmée',
      active: 'En cours',
      ended: 'Terminée',
      cancelled: 'Annulée',
    },
    arreter: 'Arrêter',
    offre: {
      percentage: (v) => `−${v} %`,
      amount: (m) => `−${m} Ar par article`,
      free_shipping: 'Livraison offerte',
      freeShippingDes: (m) => `Livraison offerte dès ${m} Ar`,
    },
    perimetres: {
      shop: 'toute la boutique',
      category: 'une catégorie',
      selection: 'une sélection',
    },
    periode: (d, f) => `Du ${d} au ${f}`,
    resultats: (p, o, c, v) => `${p} prévenue(s) · ${o} ouverte(s) · ${c} commande(s) · ${v} Ar`,
    articlesPoses: (n) => `${n} article(s) à ce prix`,
    type: 'Type',
    types: { percentage: 'Pourcentage', amount: 'Montant', free_shipping: 'Livraison offerte' },
    valeurPourcent: 'Remise (%)',
    valeurMontant: 'Remise par article (Ar)',
    minimum: 'Dès (Ar d’articles)',
    minimumAide: 'Laissez vide : sans minimum.',
    debut: 'Début',
    debuts: { maintenant: 'Maintenant', demain: 'Demain 8 h', apresDemain: 'Après-demain 8 h' },
    duree: 'Durée',
    jours: (n) => (n === 1 ? '1 jour' : `${n} jours`),
    perimetre: 'Sur',
    choisirArticles: 'Choisissez les articles',
    prevenir: (n) => `Prévenir mes ${n} abonnée(s)`,
    pour: 'Pour',
    toutLeMonde: 'Tout le monde',
    palierEtPlus: (p) => `Clientes ${p} et plus`,
    prevenirClientes: (n) => `Prévenir les ${n} cliente(s) concernée(s)`,
    reservee: (p) => `réservée aux clientes ${p} et plus`,
    confirmerForte: 'Je confirme une remise de plus de 50 %',
    net: (n, a, p, c, v) => `${n} : ${a} Ar → ${p} Ar, commission ${c} Ar. Vous recevez ${v} Ar.`,
    concernes: (n) => `${n} article(s) concerné(s).`,
    gardent: (n) => `${n} article(s) gardent une promotion plus avantageuse.`,
    tropBas: (n) => `${n} article(s) trop bon marché pour cette remise : inchangés.`,
    regleCumul:
      'Une seule remise par article : la plus avantageuse pour la cliente, jamais l’addition.',
    livraisonAide: 'Vous payez la livraison des commandes concernées.',
    lancer: 'Lancer la promotion',
    programmer: 'Programmer la promotion',
    envoi: 'Envoi…',
    problemes: {
      valeur_faible: 'Remise trop faible : 5 % ou 100 Ar au moins.',
      valeur_forte: 'Remise trop forte : 90 % au plus.',
      confirmation_requise: 'Plus de 50 % : confirmez la remise.',
      perimetre_incomplet: 'Choisissez au moins un article.',
      livraison_toute_boutique: 'La livraison offerte vaut pour toute la boutique.',
      debut_passe: 'Le début est déjà passé.',
      debut_trop_loin: 'Programmez au plus 60 jours à l’avance.',
      duree_courte: 'Une heure au moins.',
      duree_longue: 'Trente jours au plus.',
      livraison_pour_toutes: 'La livraison offerte vaut pour tout le monde.',
    },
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
    livraisonOfferte: 'Livraison offerte',
    offrePalier: (p) => `Offre clientes ${p}`,
    votreCode: 'Votre code',
    plusQue: (m) => `Plus que ${m} Ar pour la livraison offerte`,
    jusquau: (d) => `jusqu’au ${d}`,
  },
  mg: {
    entree: 'Fihenam-bidy',
    titre: 'Ny fihenam-bidiko',
    nouvelle: 'Fihenam-bidy vaovao',
    chargement: 'Mampiditra…',
    erreur: 'Tsy voaangona ny fihenam-bidy.',
    horsLigne: 'Tsy misy tambajotra.',
    reessayer: 'Andramo indray',
    aucune: 'Tsy misy fihenam-bidy.',
    aucuneAide: 'Mampahafantatra ny mpanaraka ary mampiverina ny mpividy ny fihenam-bidy.',
    statuts: { scheduled: 'Voalahatra', active: 'Mandeha', ended: 'Vita', cancelled: 'Nofoanana' },
    arreter: 'Ajanony',
    offre: {
      percentage: (v) => `−${v} %`,
      amount: (m) => `−${m} Ar isaky ny entana`,
      free_shipping: 'Fandefasana maimaim-poana',
      freeShippingDes: (m) => `Fandefasana maimaim-poana manomboka ${m} Ar`,
    },
    perimetres: {
      shop: 'ny fivarotana manontolo',
      category: 'sokajy iray',
      selection: 'entana voafidy',
    },
    periode: (d, f) => `${d} – ${f}`,
    resultats: (p, o, c, v) => `${p} nampahafantarina · ${o} nisokatra · ${c} kaomandy · ${v} Ar`,
    articlesPoses: (n) => `Entana ${n} amin’io vidiny io`,
    type: 'Karazany',
    types: { percentage: 'Isan-jato', amount: 'Vola', free_shipping: 'Fandefasana maimaim-poana' },
    valeurPourcent: 'Fihenana (%)',
    valeurMontant: 'Fihenana isaky ny entana (Ar)',
    minimum: 'Manomboka (Ar)',
    minimumAide: 'Avelao ho banga : tsy misy farany ambany.',
    debut: 'Fiandohana',
    debuts: { maintenant: 'Izao', demain: 'Rahampitso 8 ora', apresDemain: 'Rahafakampitso 8 ora' },
    duree: 'Faharetana',
    jours: (n) => `${n} andro`,
    perimetre: 'Amin’ny',
    choisirArticles: 'Fidio ny entana',
    prevenir: (n) => `Hampahafantatra ny mpanaraka ${n}`,
    pour: 'Ho an’ny',
    toutLeMonde: 'Ny rehetra',
    palierEtPlus: (p) => `Mpanjifa ${p} sy ambony`,
    prevenirClientes: (n) => `Hampahafantatra ny mpanjifa ${n} voakasika`,
    reservee: (p) => `ho an’ny mpanjifa ${p} sy ambony ihany`,
    confirmerForte: 'Manamafy fihenana mihoatra ny 50 % aho',
    net: (n, a, p, c, v) => `${n} : ${a} Ar → ${p} Ar, komisiona ${c} Ar. Azonao ${v} Ar.`,
    concernes: (n) => `Entana ${n} voakasika.`,
    gardent: (n) => `Entana ${n} mitazona fihenam-bidy tsara kokoa.`,
    tropBas: (n) => `Entana ${n} mora loatra : tsy miova.`,
    regleCumul: 'Fihenana iray isaky ny entana : ny tsara indrindra ho an’ny mpividy.',
    livraisonAide: 'Ianao no mandoa ny fandefasana.',
    lancer: 'Alefaso',
    programmer: 'Alaharo',
    envoi: 'Alefa…',
    problemes: {
      valeur_faible: 'Kely loatra : 5 % na 100 Ar farafahakeliny.',
      valeur_forte: 'Be loatra : 90 % farafahabetsany.',
      confirmation_requise: 'Mihoatra ny 50 % : hamafiso.',
      perimetre_incomplet: 'Fidio entana iray farafahakeliny.',
      livraison_toute_boutique: 'Ho an’ny fivarotana manontolo ny fandefasana maimaim-poana.',
      debut_passe: 'Efa lasa ny fiandohana.',
      debut_trop_loin: '60 andro mialoha farafahabetsany.',
      duree_courte: 'Adiny iray farafahakeliny.',
      duree_longue: '30 andro farafahabetsany.',
      livraison_pour_toutes: 'Ho an’ny rehetra ny fandefasana maimaim-poana.',
    },
    mois: ['Jan', 'Feb', 'Mar', 'Apr', 'Mey', 'Jon', 'Jol', 'Aog', 'Sep', 'Okt', 'Nov', 'Des'],
    livraisonOfferte: 'Fandefasana maimaim-poana',
    offrePalier: (p) => `Tolotra mpanjifa ${p}`,
    votreCode: 'Ny kaodinao',
    plusQue: (m) => `${m} Ar sisa dia maimaim-poana ny fandefasana`,
    jusquau: (d) => `hatramin’ny ${d}`,
  },
};
