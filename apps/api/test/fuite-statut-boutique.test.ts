/**
 * F0.7 — le test transverse : le statut brut d'une boutique ne sort pas
 *
 * **Pourquoi un test sur le code et pas sur les réponses** : aucune route
 * publique ne rend encore de boutique. Un test qui appellerait « toutes les
 * routes » ne prouverait rien aujourd'hui, et rien ne dit que la prochaine
 * route qu'on écrira y serait ajoutée.
 *
 * Celui-ci prend le problème par l'autre bout : **seul le module `identite`
 * a le droit de lire `verificationStatus`**. Les autres modules passent par
 * `SELECT_RESUME_BOUTIQUE` et `resumeBoutique`, qui ne rendent que
 * `verifiee: boolean` *(spec F0.7 D2)*. La première route du catalogue qui
 * sélectionnerait le statut brut fera échouer ce test — sans qu'on ait pensé à
 * l'y inscrire.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const RACINE_API = new URL('..', import.meta.url).pathname;
const SOURCES = join(RACINE_API, 'src');

/** Le module propriétaire du statut, et le client généré par Prisma. */
const AUTORISES = [join('src', 'modules', 'identite') + sep, join('src', 'genere') + sep];

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

describe('F0.7 — le statut de vérification ne sort que par le résumé de boutique', () => {
  it('aucun module hors `identite` ne lit `verificationStatus`', () => {
    const fautifs = fichiers(SOURCES)
      .map((chemin) => relative(RACINE_API, chemin))
      .filter((rel) => !AUTORISES.some((a) => rel.startsWith(a)))
      .filter((rel) =>
        /verificationStatus|verification_status/.test(readFileSync(join(RACINE_API, rel), 'utf8')),
      );

    // Si ce test échoue : sélectionnez la boutique avec `SELECT_RESUME_BOUTIQUE`
    // et projetez-la avec `resumeBoutique` (façade `modules/identite`).
    expect(fautifs).toEqual([]);
  });

  it('le test regarde bien quelque chose', () => {
    // Garde-fou : un chemin faux rendrait la liste vide et le test vert.
    expect(fichiers(SOURCES).length).toBeGreaterThan(20);
    expect(
      fichiers(join(SOURCES, 'modules', 'identite')).some((f) =>
        readFileSync(f, 'utf8').includes('verificationStatus'),
      ),
    ).toBe(true);
  });
});
