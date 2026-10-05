/**
 * Un identifiant reçu dans une adresse (`/boutique/articles/:id`) est lu avant
 * d'atteindre la base : un texte quelconque comparé à une colonne `uuid` fait
 * échouer la requête SQL (500), alors que la réponse juste est 404.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function estUuid(texte: string): boolean {
  return UUID.test(texte);
}
