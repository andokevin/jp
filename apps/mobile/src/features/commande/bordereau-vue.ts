/** F5.1 — le bordereau côté écran, logique pure : des lignes à recopier sans ambiguïté. */
import { article, type order } from '@jp/contracts';

import type { LibellesCommande } from './libelles.js';

/** « Robe wax · M Bleu × 2 » */
export function ligneBordereau(x: order.PackingSlip['lines'][number]): string {
  const v = article.libelleVariante(x.size, x.color);
  return `${x.name}${v === '—' ? '' : ` · ${v}`} × ${x.quantity}`;
}

/** « 0341234567 · vérifié par SMS », ou « Pas de numéro ». */
export function telephoneBordereau(b: order.PackingSlip, l: LibellesCommande): string {
  if (!b.recipient.phone) return l.sansTelephone;
  return `${b.recipient.phone} · ${b.recipient.phoneVerified ? l.verifieSms : l.nonVerifieSms}`;
}

/** Les lignes de l'adresse, dans l'ordre où on les cherche sur place. */
export function adresseBordereau(b: order.PackingSlip): readonly string[] {
  if (!b.address) return [];
  return [b.address.neighborhood, b.address.landmarks ?? '', b.address.label].filter(
    (x) => x.trim() !== '',
  );
}
