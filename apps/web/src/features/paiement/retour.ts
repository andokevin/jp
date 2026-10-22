/** F4.1 — la lecture pure de l'adresse de retour (testable sans navigateur). */

export type IssueRetour = 'envoye' | 'echoue';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `?issue=succes` → « envoyé » ; tout le reste → « non abouti » (la prudence). */
export function issueDe(search: string): IssueRetour {
  return new URLSearchParams(search).get('issue') === 'succes' ? 'envoye' : 'echoue';
}

/**
 * Le lien vers la commande dans l'application (`jp://commande/<id>`), ou vers
 * l'accueil si l'identifiant n'en est pas un — rien d'autre ne passe dans
 * l'adresse fabriquée.
 */
export function lienApplication(search: string): string {
  const id = new URLSearchParams(search).get('commande') ?? '';
  return UUID.test(id) ? `jp://commande/${id}` : 'jp://';
}
