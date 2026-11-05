/**
 * La coquille connectée — ce qui se décide sans dessiner.
 */
import type { LibellesCoquille } from './libelles.js';

/** La pastille d'un onglet : rien à zéro, « 9+ » au-delà de neuf. */
export function pastille(n: number): string | undefined {
  if (n <= 0) return undefined;
  return n > 9 ? '9+' : String(n);
}

/** « 1 article réservé » / « 3 articles réservés » — `null` : rien à annoncer. */
export function textePanier(l: LibellesCoquille, n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? l.panierEnCoursUn : l.panierEnCours.replace('{n}', String(n));
}

/** Les entrées de « Moi », chacune vers sa route. */
export type CleEntreeMoi =
  | 'adresses'
  | 'notifications'
  | 'abonnements'
  | 'alertes'
  | 'parrainage'
  | 'profil'
  | 'email'
  | 'telephone'
  | 'appareils'
  | 'compte'
  | 'boutique'
  | 'langue'
  | 'economie'
  | 'blocages'
  | 'cgu'
  | 'confidentialite';

export interface SectionMoi {
  readonly titre: keyof LibellesCoquille['sections'];
  readonly entrees: readonly { readonly cle: CleEntreeMoi; readonly route: string }[];
}

/**
 * Regroupées par ce que la personne vient chercher, pas par module : acheter,
 * son compte, vendre, ses préférences, les textes. « Vendre sur JP » a sa
 * section, loin du panier : on n'ouvre pas une boutique en cherchant ses
 * achats.
 */
export const SECTIONS_MOI: readonly SectionMoi[] = [
  {
    titre: 'achats',
    entrees: [
      { cle: 'adresses', route: '/adresses' },
      { cle: 'notifications', route: '/notifications' },
      // V2-3 (F7.15) — les boutiques suivies.
      { cle: 'abonnements', route: '/abonnements' },
      // V2-7 (F7.4) — les tailles attendues.
      { cle: 'alertes', route: '/alertes' },
      // V2-9 (F7.12) — inviter, mes bons, « J'ai un code ».
      { cle: 'parrainage', route: '/parrainage' },
    ],
  },
  {
    titre: 'compte',
    entrees: [
      { cle: 'profil', route: '/profil' },
      { cle: 'email', route: '/changement-email' },
      { cle: 'telephone', route: '/telephone' },
      { cle: 'appareils', route: '/appareils' },
      { cle: 'compte', route: '/compte' },
    ],
  },
  { titre: 'vendre', entrees: [{ cle: 'boutique', route: '/boutique' }] },
  {
    titre: 'preferences',
    entrees: [
      { cle: 'langue', route: '/langue' },
      { cle: 'economie', route: '/economie' },
      { cle: 'blocages', route: '/blocages' },
    ],
  },
  {
    titre: 'informations',
    entrees: [
      { cle: 'cgu', route: '/juridique/cgu' },
      { cle: 'confidentialite', route: '/juridique/confidentialite' },
    ],
  },
];
