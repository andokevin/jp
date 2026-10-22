/**
 * plateforme.test.ts — les huit briques de S3, éprouvées
 *
 * Le test qui compte est celui de l'idempotence : c'est là que se joue RB10.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  empreinte,
  erreurs,
  ErreurMetier,
  executerUneSeuleFois,
  garde,
  gardeSoiMeme,
  jetonDepuisEnTete,
  Limiteur,
  masquerEmail,
  MagasinMemoire,
  ouvrirSession,
  projeterCommande,
  revoquerToutesLesSessions,
  rafraichirSession,
  appliquerPlafondSessions,
  marquerReverifiee,
  fenetreConfianceOuverte,
  decouperJetonRafraichissement,
  revoquerSession,
  verifierJeton,
  type Acteur,
} from '../src/plateforme/index.js';
import { enPage, depuisCurseur } from '../src/plateforme/pagination.js';
import { journaliser } from '../src/plateforme/audit.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

/** PostgreSQL — droits insuffisants. Même constante que socle.test.ts. */
const DROITS_REFUSES = '42501';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});
afterAll(async () => {
  await base?.arreter();
});

async function unUtilisateur(): Promise<string> {
  const u = await base.prisma.user.create({
    data: { email: `p-${crypto.randomUUID()}@jp.test` },
  });
  return u.id;
}

// ═══════════════════════════════════════════════════════════════════════════
describe('idempotence — RB10', () => {
  const requete = (cle: string, corps: unknown) => ({
    cle,
    methode: 'POST',
    chemin: '/commandes',
    corps,
  });

  it('exécute UNE seule fois et rend la même réponse au rejeu', async () => {
    const cle = crypto.randomUUID();
    let executions = 0;
    const action = async () => {
      executions++;
      return { status: 201, corps: { commandeId: 'cmd-1' } };
    };

    const premier = await executerUneSeuleFois(base.prisma, requete(cle, { article: 'a' }), action);
    const rejeu = await executerUneSeuleFois(base.prisma, requete(cle, { article: 'a' }), action);

    expect(executions).toBe(1); // ← le cœur de RB10
    expect(rejeu).toEqual(premier);
    expect(rejeu.corps).toEqual({ commandeId: 'cmd-1' });
  });

  it('refuse la MÊME clé pour une requête DIFFÉRENTE', async () => {
    // Le pire cas : un client bogué recevrait la réponse d'une autre commande.
    const cle = crypto.randomUUID();
    await executerUneSeuleFois(base.prisma, requete(cle, { article: 'a' }), async () => ({
      status: 201,
      corps: { id: 1 },
    }));

    await expect(
      executerUneSeuleFois(base.prisma, requete(cle, { article: 'AUTRE' }), async () => ({
        status: 201,
        corps: { id: 2 },
      })),
    ).rejects.toMatchObject({ code: 'CLE_IDEMPOTENCE_REUTILISEE' });
  });

  it('F1.2 (D7) — refuse la même clé et le même corps sur une AUTRE route', async () => {
    // Avant : l'empreinte ne portait que le corps, et `{ quantity: 1 }` envoyé
    // à deux routes sous la même clé rendait la réponse de la première.
    const cle = crypto.randomUUID();
    await executerUneSeuleFois(base.prisma, requete(cle, { quantity: 1 }), async () => ({
      status: 201,
      corps: { id: 1 },
    }));
    await expect(
      executerUneSeuleFois(
        base.prisma,
        { ...requete(cle, { quantity: 1 }), chemin: '/boutique/articles/express' },
        async () => ({ status: 201, corps: { id: 2 } }),
      ),
    ).rejects.toMatchObject({ code: 'CLE_IDEMPOTENCE_REUTILISEE' });
  });

  it('revue F3.3 — la clé d’un compte, rejouée par un autre, ne rend rien', async () => {
    const [a, b] = await Promise.all(
      ['ia', 'ib'].map((p) =>
        base.prisma.user.create({ data: { email: `${p}-${crypto.randomUUID()}@jp.mg` } }),
      ),
    );
    const cle = crypto.randomUUID();
    const pour = (utilisateurId: string) => ({ ...requete(cle, { x: 1 }), utilisateurId });
    await executerUneSeuleFois(base.prisma, pour(a!.id), async () => ({
      status: 201,
      corps: { secret: 'de A' },
    }));
    await expect(
      executerUneSeuleFois(base.prisma, pour(b!.id), async () => ({ status: 201, corps: {} })),
    ).rejects.toMatchObject({ code: 'CLE_IDEMPOTENCE_REUTILISEE' });
  });

  it('refuse une seconde requête pendant que la première tourne', async () => {
    const cle = crypto.randomUUID();
    let libere: () => void = () => {};
    const enAttente = new Promise<void>((r) => (libere = r));

    const premiere = executerUneSeuleFois(base.prisma, requete(cle, { x: 1 }), async () => {
      await enAttente;
      return { status: 201, corps: { ok: true } };
    });

    await new Promise((r) => setTimeout(r, 50));
    await expect(
      executerUneSeuleFois(base.prisma, requete(cle, { x: 1 }), async () => ({
        status: 201,
        corps: { ok: true },
      })),
    ).rejects.toMatchObject({ code: 'REQUETE_EN_COURS' });

    libere();
    await premiere;
  });

  it('libère la clé si l’action échoue — le client DOIT pouvoir réessayer', async () => {
    const cle = crypto.randomUUID();
    await expect(
      executerUneSeuleFois(base.prisma, requete(cle, { x: 1 }), async () => {
        throw new Error('le prestataire a coupé');
      }),
    ).rejects.toThrow();

    // La clé a été retirée : le rejeu exécute pour de bon.
    const apres = await executerUneSeuleFois(base.prisma, requete(cle, { x: 1 }), async () => ({
      status: 201,
      corps: { rattrape: true },
    }));
    expect(apres.corps).toEqual({ rattrape: true });
  });

  it('l’empreinte distingue deux corps différents', () => {
    expect(empreinte({ a: 1 })).toBe(empreinte({ a: 1 }));
    expect(empreinte({ a: 1 })).not.toBe(empreinte({ a: 2 }));
    expect(empreinte(null)).toBe(empreinte(undefined));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('sessions — rotation, plafond, fenêtre de confiance (F0.2)', () => {
  it('ne stocke JAMAIS un secret en clair, ni dans session ni dans access_token', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });
    const { secret } = decouperJetonRafraichissement(s.jetonRafraichissement)!;

    const session = await base.proprietaire.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM session WHERE refresh_secret_hash = $1`,
      [secret],
    );
    expect(session.rows[0]!.n).toBe('0');

    const acces = await base.proprietaire.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM access_token WHERE token_hash = $1`,
      [s.jetonAcces],
    );
    expect(acces.rows[0]!.n).toBe('0');
  });

  it('un jeton d’accès RÉVOQUÉ qui réapparaît rend null et ne touche à AUCUNE autre session', async () => {
    // NON-RÉGRESSION du défaut D-A. L'ancienne version révoquait toute la
    // famille depuis le hook global NON AUTHENTIFIÉ : quiconque ramassait un
    // jeton mort coupait toutes les sessions de la victime en une requête.
    // `verifierJeton` est désormais une LECTURE PURE (invariant I-3).
    const id = await unUtilisateur();
    const a = await ouvrirSession(base.prisma, { userId: id });
    const b = await ouvrirSession(base.prisma, { userId: id });

    await revoquerSession(base.prisma, a.sessionId);
    expect(await verifierJeton(base.prisma, a.jetonAcces)).toBeNull();

    // b est intacte — c'est tout l'objet de ce test.
    expect(await verifierJeton(base.prisma, b.jetonAcces)).toEqual({
      userId: id,
      sessionId: b.sessionId,
    });

    // Et la présentation du jeton mort n'a révoqué personne.
    const vivantes = await base.prisma.session.count({
      where: { userId: id, revokedAt: null },
    });
    expect(vivantes).toBe(1);
  });

  it('un MAUVAIS secret ne révoque rien, quelle que soit la génération', async () => {
    // L'autre moitié de la preuve de D2 : aucune décision de révocation n'est
    // prise avant que le secret soit authentifié (invariant I-4).
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });

    const invente = 'v1.9999.' + 'A'.repeat(43);
    expect(await rafraichirSession(base.prisma, invente)).toEqual({
      ok: false,
      echec: { quoi: 'inconnu' },
    });

    const session = await base.prisma.session.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect(session.revokedAt).toBeNull();
  });

  it('reconnaît un jeton d’accès valide, refuse un inconnu', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });
    expect(await verifierJeton(base.prisma, s.jetonAcces)).toEqual({
      userId: id,
      sessionId: s.sessionId,
    });
    expect(await verifierJeton(base.prisma, 'jeton-inventé')).toBeNull();
  });

  it('la rotation rend un couple neuf et fait avancer la génération', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });
    expect(s.jetonRafraichissement.startsWith('v1.1.')).toBe(true);

    const r = await rafraichirSession(base.prisma, s.jetonRafraichissement);
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    expect(r.secrets.jetonRafraichissement.startsWith('v1.2.')).toBe(true);
    // Le SECRET est stable, seule la génération tourne (décision D2).
    const avant = decouperJetonRafraichissement(s.jetonRafraichissement)!;
    const apres = decouperJetonRafraichissement(r.secrets.jetonRafraichissement)!;
    expect(apres.secret).toBe(avant.secret);
    expect(apres.generation).toBe(avant.generation + 1);

    // L'ancien jeton d'accès reste valide jusqu'à sa propre expiration.
    expect(await verifierJeton(base.prisma, r.secrets.jetonAcces)).not.toBeNull();
  });

  it('un rejeu DANS la grâce ne révoque personne et rend la génération courante', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });

    const premier = await rafraichirSession(base.prisma, s.jetonRafraichissement);
    expect(premier.ok).toBe(true);

    // Le même jeton, rejoué aussitôt : la réponse s'était perdue sur le réseau.
    const rejeu = await rafraichirSession(base.prisma, s.jetonRafraichissement);
    expect(rejeu.ok).toBe(true);
    if (!rejeu.ok) return;

    // Même génération rendue, sans incrément — et surtout aucune révocation.
    expect(rejeu.secrets.jetonRafraichissement.startsWith('v1.2.')).toBe(true);
    const session = await base.prisma.session.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect(session.revokedAt).toBeNull();
    expect(session.generation).toBe(2);
  });

  it('DEUX rotations vraiment concurrentes rendent le MÊME jeton de rafraîchissement', async () => {
    // L'idempotence de la rotation n'est pas un mécanisme qu'on maintient :
    // c'est une propriété du modèle. Le secret ne change pas, et une seule des
    // deux requêtes incrémente — donc les deux repartent avec la même chaîne.
    //
    // Les jetons d'ACCÈS, eux, sont distincts et tous deux valides. C'est
    // précisément ce qu'une colonne unique écrasée rendait impossible : l'un
    // des deux appelants serait reparti avec un jeton déjà mort (§6.3).
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });

    const [a, b] = await Promise.all([
      rafraichirSession(base.prisma, s.jetonRafraichissement),
      rafraichirSession(base.prisma, s.jetonRafraichissement),
    ]);

    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    if (!a.ok || !b.ok) return;

    expect(a.secrets.jetonRafraichissement).toBe(b.secrets.jetonRafraichissement);
    expect(a.secrets.jetonAcces).not.toBe(b.secrets.jetonAcces);
    expect(await verifierJeton(base.prisma, a.secrets.jetonAcces)).not.toBeNull();
    expect(await verifierJeton(base.prisma, b.secrets.jetonAcces)).not.toBeNull();

    // Et surtout : personne n'a été déconnecté.
    const session = await base.prisma.session.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect(session.revokedAt).toBeNull();
    expect(session.generation).toBe(2);
  });

  it('une rotation gagnante est la SEULE à incrémenter, même à dix appelants', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });

    const resultats = await Promise.all(
      Array.from({ length: 10 }, () => rafraichirSession(base.prisma, s.jetonRafraichissement)),
    );

    expect(resultats.every((r) => r.ok)).toBe(true);
    const session = await base.prisma.session.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect(session.generation).toBe(2);
    expect(session.revokedAt).toBeNull();
  });

  it('un rejeu HORS grâce révoque CETTE session, et elle seule', async () => {
    const id = await unUtilisateur();
    const a = await ouvrirSession(base.prisma, { userId: id });
    const b = await ouvrirSession(base.prisma, { userId: id });

    await rafraichirSession(base.prisma, a.jetonRafraichissement);

    // La base est notre horloge : on fait expirer la grâce plutôt que de
    // simuler `Date`.
    await base.prisma.session.update({
      where: { id: a.sessionId },
      data: { graceUntil: new Date(Date.now() - 1000) },
    });

    const rejeu = await rafraichirSession(base.prisma, a.jetonRafraichissement);
    expect(rejeu.ok).toBe(false);
    if (rejeu.ok) return;
    expect(rejeu.echec.quoi).toBe('reutilisation');

    const coupee = await base.prisma.session.findUniqueOrThrow({ where: { id: a.sessionId } });
    expect(coupee.revokedReason).toBe('reutilisation');

    // L'autre appareil n'est pas touché (invariant I-10).
    const intacte = await base.prisma.session.findUniqueOrThrow({ where: { id: b.sessionId } });
    expect(intacte.revokedAt).toBeNull();
  });

  it('une génération SUPÉRIEURE à la courante révoque la session', async () => {
    // Sans cette règle, un voleur détenant le secret retrouverait la
    // génération courante par dichotomie : une valeur trop haute ne coûterait
    // rien, donc il ne franchirait jamais la courante par le bas.
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });
    const { secret } = decouperJetonRafraichissement(s.jetonRafraichissement)!;

    const r = await rafraichirSession(base.prisma, `v1.500.${secret}`);
    expect(r.ok).toBe(false);

    const session = await base.prisma.session.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect(session.revokedAt).not.toBeNull();
  });

  it('le plafond absolu arrête une session même active', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });

    await base.prisma.session.update({
      where: { id: s.sessionId },
      data: { absoluteExpiresAt: new Date(Date.now() - 1000) },
    });

    const r = await rafraichirSession(base.prisma, s.jetonRafraichissement);
    expect(r).toEqual({ ok: false, echec: { quoi: 'expiree' } });
  });

  it('la sixième session coupe la moins récemment utilisée, et elle seule', async () => {
    const id = await unUtilisateur();
    const ouvertes = [];
    for (let i = 0; i < 5; i += 1) {
      ouvertes.push(await ouvrirSession(base.prisma, { userId: id, device: `appareil-${i}` }));
    }

    // On date les activités : la première est la plus ancienne.
    for (let i = 0; i < 5; i += 1) {
      await base.prisma.session.update({
        where: { id: ouvertes[i]!.sessionId },
        data: { lastUsedAt: new Date(Date.now() - (5 - i) * 60_000) },
      });
    }

    await ouvrirSession(base.prisma, { userId: id, device: 'le-sixieme' });

    const vivantes = await base.prisma.session.count({
      where: { userId: id, revokedAt: null },
    });
    expect(vivantes).toBe(5);

    const premiere = await base.prisma.session.findUniqueOrThrow({
      where: { id: ouvertes[0]!.sessionId },
    });
    expect(premiere.revokedReason).toBe('plafond');

    const deuxieme = await base.prisma.session.findUniqueOrThrow({
      where: { id: ouvertes[1]!.sessionId },
    });
    expect(deuxieme.revokedAt).toBeNull();
  });

  it('une session sans lastUsedAt est évincée EN PREMIER', async () => {
    const id = await unUtilisateur();
    const jamaisServie = await ouvrirSession(base.prisma, { userId: id });

    for (let i = 0; i < 4; i += 1) {
      const s = await ouvrirSession(base.prisma, { userId: id });
      await base.prisma.session.update({
        where: { id: s.sessionId },
        data: { lastUsedAt: new Date(Date.now() - 86_400_000) },
      });
    }

    await ouvrirSession(base.prisma, { userId: id });

    const coupee = await base.prisma.session.findUniqueOrThrow({
      where: { id: jamaisServie.sessionId },
    });
    expect(coupee.revokedReason).toBe('plafond');
  });

  it('une session révoquée ne compte PAS dans le plafond', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });
    await revoquerSession(base.prisma, s.sessionId);

    // Quatre vivantes + une morte : rien à couper.
    for (let i = 0; i < 4; i += 1) await ouvrirSession(base.prisma, { userId: id });
    expect(await appliquerPlafondSessions(base.prisma, id)).toBe(0);
  });

  it('la rotation ne crée pas de session, donc n’applique pas le plafond', async () => {
    const id = await unUtilisateur();
    const ouvertes = [];
    for (let i = 0; i < 5; i += 1) ouvertes.push(await ouvrirSession(base.prisma, { userId: id }));

    await rafraichirSession(base.prisma, ouvertes[0]!.jetonRafraichissement);

    const vivantes = await base.prisma.session.count({
      where: { userId: id, revokedAt: null },
    });
    expect(vivantes).toBe(5);
  });

  it('« tout déconnecter » épargne la session courante', async () => {
    const id = await unUtilisateur();
    const courante = await ouvrirSession(base.prisma, { userId: id });
    await ouvrirSession(base.prisma, { userId: id });
    await ouvrirSession(base.prisma, { userId: id });

    const coupees = await revoquerToutesLesSessions(base.prisma, id, {
      saufSessionId: courante.sessionId,
    });
    expect(coupees).toBe(2);
    expect(await verifierJeton(base.prisma, courante.jetonAcces)).not.toBeNull();
  });

  it('révoquer une session invalide ses jetons d’accès SANS écriture sur access_token', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });

    const avant = await base.prisma.accessToken.count({ where: { sessionId: s.sessionId } });
    await revoquerSession(base.prisma, s.sessionId);

    expect(await verifierJeton(base.prisma, s.jetonAcces)).toBeNull();
    // La ligne est toujours là : la validité se lit par JOINTURE (I-9).
    const apres = await base.prisma.accessToken.count({ where: { sessionId: s.sessionId } });
    expect(apres).toBe(avant);
  });

  it('jp_app ne peut PAS modifier un jeton d’accès', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });

    await expect(
      base.appli.query(`UPDATE access_token SET expires_at = now() WHERE session_id = $1`, [
        s.sessionId,
      ]),
    ).rejects.toMatchObject({ code: DROITS_REFUSES });

    // Contre-épreuve : c'est bien le RÔLE qui refuse, pas la requête.
    await expect(
      base.proprietaire.query(`UPDATE access_token SET expires_at = now() WHERE session_id = $1`, [
        s.sessionId,
      ]),
    ).resolves.toBeDefined();
  });

  it('la fenêtre de confiance s’ouvre, et une rotation ne la PROLONGE pas', async () => {
    const id = await unUtilisateur();
    const s = await ouvrirSession(base.prisma, { userId: id });

    expect(await fenetreConfianceOuverte(base.prisma, s.sessionId)).toBe(false);
    await marquerReverifiee(base.prisma, s.sessionId);
    expect(await fenetreConfianceOuverte(base.prisma, s.sessionId)).toBe(true);

    // On vieillit la preuve de onze minutes, puis on fait tourner le jeton.
    await base.prisma.session.update({
      where: { id: s.sessionId },
      data: { reverifiedAt: new Date(Date.now() - 11 * 60_000) },
    });
    await rafraichirSession(base.prisma, s.jetonRafraichissement);

    // La rotation n'a pas touché `reverifiedAt` : la fenêtre reste fermée.
    expect(await fenetreConfianceOuverte(base.prisma, s.sessionId)).toBe(false);
  });

  it('une fenêtre ouverte sur une session n’autorise RIEN sur une autre', async () => {
    const id = await unUtilisateur();
    const a = await ouvrirSession(base.prisma, { userId: id });
    const b = await ouvrirSession(base.prisma, { userId: id });

    await marquerReverifiee(base.prisma, a.sessionId);
    expect(await fenetreConfianceOuverte(base.prisma, a.sessionId)).toBe(true);
    expect(await fenetreConfianceOuverte(base.prisma, b.sessionId)).toBe(false);
  });

  it('refuse un jeton de rafraîchissement mal formé, sans écriture', async () => {
    for (const mauvais of ['', 'abc', 'v2.1.xxx', 'v1.0.xxx', 'v1.01.xxx', 'v1.x.xxx']) {
      expect(await rafraichirSession(base.prisma, mauvais)).toEqual({
        ok: false,
        echec: { quoi: 'inconnu' },
      });
    }
  });

  it('lit un en-tête Bearer', () => {
    expect(jetonDepuisEnTete('Bearer abc')).toBe('abc');
    expect(jetonDepuisEnTete('bearer abc')).toBe('abc');
    expect(jetonDepuisEnTete('Basic abc')).toBeNull();
    expect(jetonDepuisEnTete(undefined)).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('permissions — les DEUX outils', () => {
  const employe: Acteur = { userId: 'e', roles: ['employe_vendeur'] };
  const vendeur: Acteur = { userId: 'v', roles: ['vendeur'] };
  const operateur: Acteur = { userId: 'o', roles: ['operateur'] };

  it('outil 1 — la garde décide QUI entre', () => {
    expect(() => garde(vendeur, 'vendeur')).not.toThrow();
    expect(() => garde(employe, 'vendeur')).toThrow(ErreurMetier);
    expect(() => gardeSoiMeme(vendeur, 'v')).not.toThrow();
    expect(() => gardeSoiMeme(vendeur, 'quelqu-un-dautre')).toThrow(ErreurMetier);
    // Un opérateur JP passe partout — c'est son métier.
    expect(() => gardeSoiMeme(operateur, 'v')).not.toThrow();
  });

  it('outil 2 — la projection décide CE QUI SORT', () => {
    // C'est le test qui justifie l'existence du second outil : l'employé a
    // le droit d'ouvrir la commande, pas d'y voir l'argent (R-R8).
    const commande = { id: 'c1', article: 'robe', montantTotal: 50_000, commission: 4_000 };

    const vuEmploye = projeterCommande(employe, commande);
    expect(vuEmploye.id).toBe('c1');
    expect(vuEmploye.article).toBe('robe');
    expect(vuEmploye.montantTotal).toBeUndefined();
    expect(vuEmploye.commission).toBeUndefined();

    expect(projeterCommande(vendeur, commande).montantTotal).toBe(50_000);
    expect(projeterCommande(operateur, commande).commission).toBe(4_000);
  });

  it('une garde seule ne suffirait pas', () => {
    // L'employé PASSE la garde de lecture de commande…
    expect(() => garde(employe, 'vendeur', 'employe_vendeur')).not.toThrow();
    // …et c'est bien la projection, et elle seule, qui retire l'argent.
    expect(projeterCommande(employe, { montantTotal: 1 }).montantTotal).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('limitation de débit', () => {
  it('laisse passer jusqu’au plafond puis refuse', async () => {
    const l = new Limiteur(new MagasinMemoire());
    const regle = { max: 3, fenetreMs: 60_000 };
    for (let i = 0; i < 3; i++) {
      expect((await l.verifier('ip:1', regle)).autorise, `essai ${i + 1}`).toBe(true);
    }
    const refuse = await l.verifier('ip:1', regle);
    expect(refuse.autorise).toBe(false);
    expect(refuse.attendreS).toBeGreaterThan(0);
    expect(refuse.restantes).toBe(0);
  });

  it('compte séparément deux clés — identité, adresse, cible', async () => {
    const l = new Limiteur(new MagasinMemoire());
    const regle = { max: 1, fenetreMs: 60_000 };
    expect((await l.verifier('email:a@jp.mg', regle)).autorise).toBe(true);
    expect((await l.verifier('email:b@jp.mg', regle)).autorise).toBe(true);
    expect((await l.verifier('email:a@jp.mg', regle)).autorise).toBe(false);
  });

  it('remet le compteur à zéro après une réussite', async () => {
    const l = new Limiteur(new MagasinMemoire());
    const regle = { max: 2, fenetreMs: 60_000 };
    await l.verifier('c', regle);
    await l.verifier('c', regle);
    await l.reussi('c');
    expect((await l.verifier('c', regle)).autorise).toBe(true);
  });

  it('nettoie les entrées expirées', async () => {
    const m = new MagasinMemoire();
    await m.incrementer('x', -1); // déjà expirée
    expect(m.nettoyer()).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('pagination par curseur', () => {
  const lot = Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, rang: i }));

  it('détecte la suite avec taille + 1, sans COUNT', () => {
    const page = enPage(lot, 5, (e) => ({ id: e.id }));
    expect(page.elements).toHaveLength(5);
    expect(page.curseurSuivant).not.toBeNull();
  });

  it('rend un curseur nul en fin de liste', () => {
    const page = enPage(lot.slice(0, 3), 5, (e) => ({ id: e.id }));
    expect(page.elements).toHaveLength(3);
    expect(page.curseurSuivant).toBeNull(); // null, pas undefined : ça traverse JSON
  });

  it('relit sa propre position', () => {
    const page = enPage(lot, 5, (e) => ({ id: e.id, rang: e.rang }));
    expect(depuisCurseur(page.curseurSuivant ?? undefined)).toEqual({ id: 'a4', rang: 4 });
  });

  it('un curseur illisible rend la première page, pas une erreur', () => {
    expect(depuisCurseur('n-importe-quoi')).toBeNull();
    expect(depuisCurseur(undefined)).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('journal d’audit', () => {
  it('écrit une entrée', async () => {
    const actorId = await unUtilisateur();
    await journaliser(base.prisma, {
      action: 'exploitation.parametre.modifie',
      cibleType: 'parametre',
      targetId: 'taux_commission_defaut',
      avant: { valeur: '80' },
      apres: { valeur: '90' },
      actorId,
    });
    const n = await base.prisma.auditLog.count({ where: { actorId } });
    expect(n).toBe(1);
  });

  it('ne fait JAMAIS échouer l’action métier', async () => {
    // Une cible inexistante ferait échouer l'INSERT ; journaliser avale.
    await expect(
      journaliser(base.prisma, {
        action: 'x',
        cibleType: 'y',
        actorId: '00000000-0000-0000-0000-000000000000',
      }),
    ).resolves.toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('erreurs et contexte', () => {
  it('porte un code stable et un message traduit', () => {
    const e = erreurs.debitDepasse('4 min');
    expect(e.code).toBe('DEBIT_DEPASSE');
    expect(e.statut).toBe(429);
    expect(e.versReponse('fr').message).toBe('Trop de tentatives. Réessayez dans 4 min.');
    expect(e.versReponse('en').message).toBe('Too many attempts. Try again in 4 min.');
  });

  it('reporte l’identifiant de corrélation, pour qu’on puisse le citer', () => {
    expect(erreurs.introuvable().versReponse('fr', 'abc-123').correlation).toBe('abc-123');
  });

  it('masque l’adresse électronique — R-C10', () => {
    // Un journal se copie, s'exporte, part chez un prestataire.
    expect(masquerEmail('miora@jp.mg')).toBe('mi***@jp.mg');
    expect(masquerEmail('pas-une-adresse')).toBe('***');
  });
});
