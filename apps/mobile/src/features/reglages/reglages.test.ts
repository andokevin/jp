/**
 * F0.11 — ce qui peut casser sans bruit dans les écrans du compte
 *
 * Le mobile n'a pas de moteur de rendu de test *(voir `design/badge.test.ts`)*.
 * Les règles du parcours sont testées dans `@jp/identite` ; ce fichier garde
 * les quatre règles du DESIGN qui vivent dans le rendu et qu'une retouche
 * ferait tomber sans qu'aucun test du paquet ne bronche.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_LABELS, BLOCK_LABELS } from '@jp/identite';

const ICI = fileURLToPath(new URL('.', import.meta.url));
const lire = (chemin: string) => readFileSync(join(ICI, chemin), 'utf8');
/** Le code sans ses commentaires : un commentaire peut citer un libellé, le rendu non. */
const code = (chemin: string) =>
  lire(chemin)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const ECRANS = ['ecrans', 'composants'].flatMap((d) =>
  readdirSync(join(ICI, d)).map((f) => `${d}/${f}`),
);

describe('F0.11 — les écrans du compte', () => {
  it('« Entrée » ferme le clavier et n’envoie JAMAIS la suppression (design §5)', () => {
    const c = lire('ecrans/EcranSuppression.tsx');
    expect(c).toContain('returnKeyType="done"');
    expect(c).not.toContain('onSubmitEditing');
  });

  it('le bouton destructif n’est jamais framboise (D-22) et fonce pressé (D-10)', () => {
    const b = lire('composants/blocs.tsx');
    const bloc = b.slice(b.indexOf('destructif: {'), b.indexOf('destructifTexteEteint:'));
    expect(bloc).not.toMatch(/action/i);
    expect(bloc).toContain('COLORS.dangerPressed');
  });

  it('la règle du mot n’est jamais réécrite dans un écran : elle vient du contrat', () => {
    for (const f of ECRANS) {
      const c = code(f);
      expect(c, f).not.toMatch(/toUpperCase|SUPPRIMER|FAFAO/);
    }
  });

  it('aucun libellé du compte n’est écrit en dur hors d’ACCOUNT_LABELS', () => {
    const phrases = Object.values(ACCOUNT_LABELS.fr).filter((v) => v.length > 12);
    for (const f of ECRANS) {
      const c = code(f);
      for (const p of phrases) expect(c.includes(p), `${f} : « ${p} »`).toBe(false);
    }
  });

  it('l’ambre ne porte jamais de texte : 4,48:1 sur le gris des cartes (design §4)', () => {
    for (const f of ECRANS) {
      const c = lire(f);
      expect(c, f).not.toMatch(/color:\s*COLORS\.warning/);
    }
  });
});

describe('F0.8 — une seule source de la langue', () => {
  const APP = fileURLToPath(new URL('../../../app', import.meta.url));
  const routes = (dossier: string): string[] =>
    readdirSync(dossier, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? routes(join(dossier, e.name)) : [join(dossier, e.name)],
    );

  it('la racine monte le fournisseur de langue', () => {
    expect(readFileSync(join(APP, '_layout.tsx'), 'utf8')).toContain('<FournisseurLangue');
  });

  it('aucune route ne relit la langue de l’appareil : elle passe par useLangue', () => {
    for (const f of routes(APP)) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/getLocales|langueDepuisEtiquettes/);
    }
  });

  it('l’écran « Langue » n’a pas de bouton « Enregistrer » (design D-2)', () => {
    expect(code('ecrans/EcranLangue.tsx')).not.toMatch(/BoutonPrincipal|BoutonDestructif/);
  });
});

describe('F0.9 — l’économie de données', () => {
  const APP = fileURLToPath(new URL('../../../app', import.meta.url));
  const SRC = fileURLToPath(new URL('../..', import.meta.url));

  it('la racine monte le fournisseur d’économie, sous celui de la langue', () => {
    const racine = readFileSync(join(APP, '_layout.tsx'), 'utf8');
    expect(racine.indexOf('<FournisseurLangue')).toBeLessThan(
      racine.indexOf('<FournisseurEconomie'),
    );
  });

  it('l’écran n’a pas de bouton, et la bascule n’est pas le Switch natif (design §2)', () => {
    expect(code('ecrans/EcranEconomie.tsx')).not.toMatch(/BoutonPrincipal|Switch\b/);
    expect(code('composants/blocs.tsx')).not.toMatch(/\bSwitch\b[^R]/);
  });

  it('l’image de liste passe par la règle partagée, jamais une décision locale', () => {
    const img = readFileSync(join(SRC, 'design/ImageAdaptee.tsx'), 'utf8');
    expect(img).toContain('progressiveImage');
  });

  it('le bandeau « Connexion lente » s’affiche sous celui du compte', () => {
    const accueil = readFileSync(join(APP, '(onglets)', 'accueil.tsx'), 'utf8');
    expect(accueil.indexOf('<BandeauCompte')).toBeLessThan(accueil.indexOf('<BandeauEconomie'));
  });
});

describe('F0.12 — « Personnes bloquées »', () => {
  it('aucun libellé du blocage n’est écrit en dur dans l’écran', () => {
    const c = code('ecrans/EcranBlocages.tsx');
    for (const l of ['fr', 'mg'] as const) {
      for (const v of Object.values(BLOCK_LABELS[l])) {
        if (typeof v === 'string') expect(c).not.toContain(v);
      }
    }
  });

  it('chaque « Débloquer » dit QUI il débloque au lecteur d’écran', () => {
    expect(code('ecrans/EcranBlocages.tsx')).toContain(
      'accessibilityLabel={`${t.unblock} — ${nom}`}',
    );
  });

  it('hors ligne, « Débloquer » est désactivé, pas caché (spec §6)', () => {
    const c = code('ecrans/EcranBlocages.tsx');
    expect(c).toContain('accessibilityState={{ disabled: !actif }}');
    expect(c).toContain('canUnblock(state)');
  });

  it('la route existe et l’onglet « Moi » y mène', () => {
    expect(lire('../../../app/blocages.tsx')).toContain('<EcranBlocages');
    expect(code('../coquille/vue.ts')).toContain("route: '/blocages'");
  });
});
