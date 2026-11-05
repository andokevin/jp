/**
 * V2-8 — le partage côté écran, logique pure : où envoyer le message selon
 * le canal, et le lien de repli quand le lien court n'a pas pu être créé.
 */
import type { share } from '@jp/contracts';

/** Ce que l'écran partage : la cible, son aperçu provisoire, et le lien long de repli. */
export interface CiblePartage {
  readonly targetType: share.ShareTarget;
  readonly targetId: string;
  readonly titre: string;
  readonly sousTitre: string;
  readonly image: string | null;
  /** Le lien canonique (`/a/…`, `/b/…`, `/d/…`) : partagé tel quel hors ligne. */
  readonly repli: string;
}

/** Le message : un titre, puis le lien (l'aperçu se construit sur le lien). */
export function message(titre: string, url: string): string {
  return `${titre}\n${url}`;
}

/**
 * Les adresses qui ouvrent l'application du canal, de la plus directe à la
 * plus sûre : l'application si elle est installée, sinon la version web.
 * `autre` : la feuille de partage du téléphone.
 */
export function destinations(
  canal: share.ShareChannel,
  titre: string,
  url: string,
): readonly string[] {
  const m = encodeURIComponent(message(titre, url));
  const u = encodeURIComponent(url);
  switch (canal) {
    case 'whatsapp':
      return [`whatsapp://send?text=${m}`, `https://wa.me/?text=${m}`];
    case 'messenger':
      return [`fb-messenger://share/?link=${u}`];
    case 'facebook':
      return [`https://www.facebook.com/sharer/sharer.php?u=${u}`];
    case 'autre':
      return [];
  }
}
