/**
 * La file d'envoi des photos — F1.1 (D2, design §2), sans écran
 *
 * Une photo part dès qu'elle est choisie, **une à la fois** : sur un réseau
 * lent, deux envois parallèles finissent tous les deux plus tard qu'un seul.
 * Chaque photo garde la clé d'idempotence de son premier essai : un renvoi
 * après une coupure ne crée pas un second fichier côté serveur.
 */

export type EtatPhoto = 'attente' | 'envoi' | 'envoyee' | 'echec';

export interface PhotoEnFile {
  /** La clé d'idempotence ET l'identité locale de la case. */
  readonly cle: string;
  /** L'image recadrée sur le téléphone (`file://…`), pour l'aperçu et l'envoi. */
  readonly apercu: string;
  readonly etat: EtatPhoto;
  /** L'identifiant rendu par le serveur, une fois envoyée. */
  readonly id: string | null;
}

export type ActionPhoto =
  | { readonly type: 'ajouter'; readonly cle: string; readonly apercu: string }
  /** Des photos déjà sur le serveur (fiche rouverte). */
  | { readonly type: 'charger'; readonly photos: readonly { id: string; apercu: string }[] }
  | { readonly type: 'demarrer'; readonly cle: string }
  | { readonly type: 'reussir'; readonly cle: string; readonly id: string }
  | { readonly type: 'echouer'; readonly cle: string }
  | { readonly type: 'renvoyer'; readonly cle: string }
  | { readonly type: 'retirer'; readonly cle: string }
  | { readonly type: 'premiere'; readonly cle: string };

export type FilePhotos = readonly PhotoEnFile[];

const changer = (file: FilePhotos, cle: string, f: (p: PhotoEnFile) => PhotoEnFile) =>
  file.map((p) => (p.cle === cle ? f(p) : p));

export function reduirePhotos(file: FilePhotos, action: ActionPhoto): FilePhotos {
  switch (action.type) {
    case 'ajouter':
      return [...file, { cle: action.cle, apercu: action.apercu, etat: 'attente', id: null }];
    case 'charger':
      return action.photos.map((p) => ({ cle: p.id, apercu: p.apercu, etat: 'envoyee', id: p.id }));
    case 'demarrer':
      return changer(file, action.cle, (p) => ({ ...p, etat: 'envoi' }));
    case 'reussir':
      return changer(file, action.cle, (p) => ({ ...p, etat: 'envoyee', id: action.id }));
    case 'echouer':
      return changer(file, action.cle, (p) => ({ ...p, etat: 'echec' }));
    case 'renvoyer':
      return changer(file, action.cle, (p) => (p.etat === 'echec' ? { ...p, etat: 'attente' } : p));
    case 'retirer':
      return file.filter((p) => p.cle !== action.cle);
    case 'premiere': {
      const p = file.find((x) => x.cle === action.cle);
      return p ? [p, ...file.filter((x) => x.cle !== action.cle)] : file;
    }
  }
}

/** La prochaine photo à envoyer, ou `null` — aucune tant qu'une est en vol. */
export function prochaine(file: FilePhotos): PhotoEnFile | null {
  if (file.some((p) => p.etat === 'envoi')) return null;
  return file.find((p) => p.etat === 'attente') ?? null;
}

/** Les identifiants envoyés, dans l'ordre de la fiche. */
export function idsEnvoyes(file: FilePhotos): string[] {
  return file.flatMap((p) => (p.etat === 'envoyee' && p.id ? [p.id] : []));
}

/** Celles qui ne sont pas encore arrivées (attente ou envoi). */
export function enCours(file: FilePhotos): number {
  return file.filter((p) => p.etat === 'attente' || p.etat === 'envoi').length;
}
