/**
 * Les règles du formulaire d'article — F1.1, sans écran
 *
 * Le prix s'écrit avec des espaces de milliers à la frappe (« 45 000 »), se lit
 * en entier, et le bouton « Enregistrer » ne s'allume que pour un brouillon
 * utile (design §2) : une photo envoyée, aucune en cours, un nom, un prix.
 */
import { article } from '@jp/contracts';

/** « 45000 » ou « 45 000 Ar » → 45000 ; vide ou hors bornes (RA-3) → `null`. */
export function lirePrix(texte: string): number | null {
  const chiffres = texte.replace(/\D/g, '');
  if (chiffres.length === 0 || chiffres.length > 9) return null;
  const n = Number(chiffres);
  return n >= article.PRICE_MIN_ARIARY && n <= article.PRICE_MAX_ARIARY ? n : null;
}

/** La saisie telle qu'affichée : chiffres seuls, espaces de milliers. */
export function saisiePrix(texte: string): string {
  const chiffres = texte
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 9);
  return chiffres.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

const ESPACE_FINE = String.fromCharCode(0x202f);
const ESPACE_INSECABLE = String.fromCharCode(0x00a0);

/** 45000 → « 45 000 Ar ». Espaces insécables : le montant ne se coupe pas. */
export function formaterPrix(n: number): string {
  return `${formaterMontant(n)}${ESPACE_INSECABLE}Ar`;
}

/** F1.19 — les chiffres seuls, groupés par trois : `90 000`. */
export function formaterMontant(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_FINE);
}

/** RA-6 — une quantité de 0 à 9 999, ou `null`. */
export function lireQuantite(texte: string): number | null {
  const chiffres = texte.replace(/\D/g, '');
  if (chiffres.length === 0) return null;
  const n = Number(chiffres);
  return n <= article.QUANTITY_MAX ? n : null;
}

/** Design §2 — « Enregistrer » allumé seulement pour un brouillon utile. */
export function peutEnregistrer(f: {
  readonly nom: string;
  readonly prix: string;
  readonly photosPretes: number;
  readonly photosEnCours: number;
}): boolean {
  return (
    f.photosPretes > 0 &&
    f.photosEnCours === 0 &&
    f.nom.trim().length > 0 &&
    lirePrix(f.prix) !== null
  );
}

/** Un champ facultatif : `undefined` s'il est vide, sinon le texte sans espaces aux bords. */
export function facultatif(texte: string): string | undefined {
  const t = texte.trim();
  return t.length > 0 ? t : undefined;
}

/** RA-5 — le côté d'une photo envoyée : le détail en a besoin, pas plus. */
export const COTE_ENVOI = 1080;

/**
 * RA-5 — le carré centré d'une image `largeur × hauteur`, à recadrer sur le
 * téléphone AVANT l'envoi : une photo de 4 Mo coûte une minute en 3G.
 */
export function recadrage(
  largeur: number,
  hauteur: number,
): {
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;
} {
  const cote = Math.max(1, Math.floor(Math.min(largeur, hauteur)));
  return {
    originX: Math.floor((largeur - cote) / 2),
    originY: Math.floor((hauteur - cote) / 2),
    width: cote,
    height: cote,
  };
}
