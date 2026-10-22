/**
 * Lot MVP 1 — les courriels par Brevo (docs/specs/courriels-brevo.md §5).
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  brancherCourriel,
  brevo,
  courrielCode,
  envoyerSansAttendre,
  FOURNISSEUR_COURRIEL_DEV,
  type EnvoiCourriel,
  type FournisseurCourriel,
} from '../src/modules/notification/index.js';
import { URL_BREVO } from '../src/modules/notification/courriel.js';
import { configCourriel } from '../src/plateforme/config.js';
import { service as identite } from '../src/modules/identite/service.js';
import { emettreCode } from '../src/modules/identite/codes.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { creerUtilisateur, unEmailNeuf } from './fixtures.js';

/** Un faux fournisseur qui garde ce qu'on lui confie. */
function fauxFournisseur(echoue = false) {
  const envois: EnvoiCourriel[] = [];
  const f: FournisseurCourriel = {
    nom: 'faux',
    reel: true,
    envoyer: async (e) => {
      envois.push(e);
      if (echoue) throw new Error('panne');
      return { reference: `ref-${envois.length}` };
    },
  };
  return { f, envois };
}

/** Laisse partir les envois « sans attendre ». */
const vider = () => new Promise((r) => setTimeout(r, 20));

describe('brevo — la requête', () => {
  it('POST /v3/smtp/email : la clé en en-tête, l’expéditeur, le destinataire, le texte', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const faux = (async (url: string, init: RequestInit) => {
      appels.push({ url, init });
      return new Response(JSON.stringify({ messageId: '<abc@brevo>' }), { status: 201 });
    }) as unknown as typeof fetch;
    const f = brevo({
      cle: 'cle-test',
      expediteur: 'bonjour@jp.mg',
      nomExpediteur: 'JP',
      fetch: faux,
    });

    const r = await f.envoyer({ a: 'hanta@exemple.mg', sujet: 'Sujet', texte: 'Texte' });

    expect(r.reference).toBe('<abc@brevo>');
    expect(appels[0]!.url).toBe(URL_BREVO);
    const h = appels[0]!.init.headers as Record<string, string>;
    expect(h['api-key']).toBe('cle-test');
    expect(JSON.parse(appels[0]!.init.body as string)).toEqual({
      sender: { email: 'bonjour@jp.mg', name: 'JP' },
      to: [{ email: 'hanta@exemple.mg' }],
      subject: 'Sujet',
      textContent: 'Texte',
    });
  });

  it('une réponse en erreur lève, avec le statut', async () => {
    const faux = (async () => new Response('{}', { status: 401 })) as unknown as typeof fetch;
    const f = brevo({ cle: 'x', expediteur: 'a@b.mg', nomExpediteur: 'JP', fetch: faux });
    await expect(f.envoyer({ a: 'c@d.mg', sujet: 's', texte: 't' })).rejects.toThrow(/401/);
  });
});

describe('configCourriel', () => {
  it('rien en développement : null ; rien en production : refus de démarrer', () => {
    expect(configCourriel({})).toBeNull();
    expect(() => configCourriel({ NODE_ENV: 'production' })).toThrow(/BREVO_CLE/);
  });

  it('l’une sans l’autre, ou un expéditeur qui n’est pas une adresse : refus', () => {
    expect(() => configCourriel({ BREVO_CLE: 'x' })).toThrow(/ensemble/);
    expect(() => configCourriel({ BREVO_EXPEDITEUR: 'a@b.mg' })).toThrow(/ensemble/);
    expect(() => configCourriel({ BREVO_CLE: 'x', BREVO_EXPEDITEUR: 'jp' })).toThrow(/adresse/);
  });

  it('les deux : la configuration, « JP » comme nom par défaut', () => {
    expect(configCourriel({ BREVO_CLE: ' x ', BREVO_EXPEDITEUR: 'a@b.mg' })).toEqual({
      cle: 'x',
      expediteur: 'a@b.mg',
      nomExpediteur: 'JP',
    });
  });
});

describe('courrielCode', () => {
  it('le code dans le sujet et le texte, la durée en minutes, dans la langue', () => {
    const fr = courrielCode('a@b.mg', '482153', 600, 'fr');
    expect(fr.sujet).toBe('482153 est votre code JP');
    expect(fr.texte).toContain('valable 10 minutes');
    const mg = courrielCode('a@b.mg', '482153', 600, 'mg');
    expect(mg.sujet).toContain('482153');
    expect(mg.texte).toContain('10 minitra');
  });

  it('envoyerSansAttendre ne lève jamais : un échec se journalise', async () => {
    const { f } = fauxFournisseur(true);
    brancherCourriel(f);
    await expect(envoyerSansAttendre({ a: 'a@b.mg', sujet: 's', texte: 't' })).resolves.toBe(
      undefined,
    );
    brancherCourriel(FOURNISSEUR_COURRIEL_DEV);
  });
});

describe('les codes partent par courriel', () => {
  let base: BaseDeTest;
  beforeAll(async () => {
    base = await demarrerBase();
  });
  afterAll(async () => {
    await base?.arreter();
  });
  afterEach(() => brancherCourriel(FOURNISSEUR_COURRIEL_DEV));

  it('connexion d’un compte existant : un courriel avec un code de six chiffres', async () => {
    const { f, envois } = fauxFournisseur();
    brancherCourriel(f);
    const email = unEmailNeuf('courriel');
    await creerUtilisateur(base.prisma, email);

    await identite.demanderCode(base.prisma, { email, purpose: 'login' });
    await vider();

    expect(envois).toHaveLength(1);
    expect(envois[0]!.a).toBe(email);
    expect(envois[0]!.sujet).toMatch(/\d{6}/);
  });

  it('R-C9 — connexion d’une adresse sans compte : la même réponse, aucun courriel', async () => {
    const { f, envois } = fauxFournisseur();
    brancherCourriel(f);
    const r = await identite.demanderCode(base.prisma, {
      email: unEmailNeuf('inconnue'),
      purpose: 'login',
    });
    await vider();
    expect(r.ok).toBe(true);
    expect(envois).toHaveLength(0);
  });

  it('Brevo en panne : la demande répond quand même (l’échec est journalisé)', async () => {
    const { f, envois } = fauxFournisseur(true);
    brancherCourriel(f);
    const r = await identite.demanderCode(base.prisma, {
      email: unEmailNeuf('panne'),
      purpose: 'signup',
    });
    await vider();
    expect(r.ok).toBe(true);
    expect(envois).toHaveLength(1);
  });

  it('emettreCode : une adresse reçoit un courriel ; un numéro, non', async () => {
    const { f, envois } = fauxFournisseur();
    brancherCourriel(f);
    await emettreCode(base.prisma, `recuperation:${crypto.randomUUID()}`, 'nouvelle@exemple.mg');
    await emettreCode(base.prisma, `telephone:${crypto.randomUUID()}`, '0340000000');
    await vider();
    expect(envois.map((e) => e.a)).toEqual(['nouvelle@exemple.mg']);
  });
});
