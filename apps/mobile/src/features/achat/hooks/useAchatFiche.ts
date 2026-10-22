/**
 * F1.15 — l'achat depuis une fiche : qui achète (compte ou invitée), la
 * taille préférée, la réservation, la feuille, et le retour après
 * inscription (RA-4, RA-8, D4).
 *
 * Ordre d'exécution :
 *   1. montage → la session est lue ; avec un compte, le profil (tailles) ;
 *   2. « Je prends » (feuille) → `surReserver` : sans compte, le jeton invité
 *      est créé MAINTENANT (RI-2, `jetonPourReserver`), puis
 *      `POST /reservations` ;
 *   3. invitée réservée → « Créer mon compte pour payer » : l'intention est
 *      rangée (`memoriserIntention`), l'écran de connexion s'ouvre ;
 *   4. inscription faite → retour sur `/article/:id?variante&quantite` : la
 *      feuille se rouvre et renvoie la même demande — RR-4 rend la
 *      réservation rattachée au compte (200), sans en créer une seconde.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import type { measure, reservation } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { GuestClient, ProfileClient } from '@jp/identite';

import { jetonPourReserver, memoriserIntention } from '../../../noyau/invite.js';
import { etatSession } from '../../../noyau/session.js';
import { ordinaire, secret } from '../../../noyau/stockage.js';
import { ClientReservation } from '../api.js';
import type { TaillesProfil } from '../feuille.js';
import type { RepriseFiche } from '../fiche.js';
import { useReservation, type Issue } from './useReservation.js';

export function useAchatFiche(o: {
  readonly base: string;
  readonly langue: Language;
  readonly articleId: string;
  readonly reprise: RepriseFiche | null;
}) {
  const jeton = useRef<string | null>(null);
  const invite = useRef<string | null>(null);
  const [session, setSession] = useState<'lecture' | 'compte' | 'invitee'>('lecture');
  const [profil, setProfil] = useState<TaillesProfil | null>(null);
  // F1.18 (D2) — les mesures du corps, pour la comparaison faite sur l'appareil.
  const [corps, setCorps] = useState<measure.MesuresCorps | null>(null);
  const [ouverte, setOuverte] = useState(false);
  const [envoyerAuto, setEnvoyerAuto] = useState(false);
  // Revue — la lecture de la session, attendue par `surReserver` : un appui
  // arrivé avant elle réserverait en invitée alors qu'un compte existe.
  const lue = useRef<Promise<void> | null>(null);

  const client = useMemo(
    () =>
      new ClientReservation({
        base: o.base,
        language: o.langue,
        token: () => jeton.current,
        guestToken: () => invite.current,
      }),
    [o.base, o.langue],
  );
  const r = useReservation(client);

  useEffect(() => {
    let vivant = true;
    lue.current = etatSession(secret).then((s) => {
      if (!vivant) return;
      if (s.quoi !== 'ouverte') {
        setSession('invitee');
        return;
      }
      jeton.current = s.token;
      setSession('compte');
      // Le profil (tailles) suit, sans retenir un « Je prends » qui l'attendrait.
      new ProfileClient({ base: o.base, language: o.langue, token: () => jeton.current })
        .status()
        .then(
          (p) => {
            if (!vivant) return;
            setProfil({
              haut: p.profil.tailleHaut,
              bas: p.profil.tailleBas,
              pointure: p.profil.pointure,
            });
            setCorps({
              chest: p.profil.mesures.poitrine,
              waist: p.profil.mesures.taille,
              hips: p.profil.mesures.hanches,
            });
          },
          // Sans profil lisible, pas de présélection : l'acheteuse choisit.
          () => undefined,
        );
    });
    return () => {
      vivant = false;
    };
  }, [o.base, o.langue]);

  // D4 — retour après inscription : la feuille se rouvre et renvoie la demande.
  // Une fois par arrivée sur l'écran.
  const repris = useRef(false);
  useEffect(() => {
    if (session === 'compte' && o.reprise && !repris.current) {
      repris.current = true;
      setOuverte(true);
      setEnvoyerAuto(true);
    }
  }, [session, o.reprise]);

  const surReserver = useCallback(
    async (saisie: reservation.ReservationCreate): Promise<Issue> => {
      setEnvoyerAuto(false);
      await lue.current;
      if (!jeton.current && !invite.current) {
        try {
          invite.current = await jetonPourReserver(
            secret,
            new GuestClient({ base: o.base, language: o.langue }),
            Date.now(),
          );
        } catch (erreur) {
          return { ok: false, erreur };
        }
      }
      return r.prendre(saisie);
    },
    [o.base, o.langue, r],
  );

  /** RA-8 — l'invitée réservée va s'inscrire ; elle reviendra ici. */
  const creerCompte = useCallback(async () => {
    const courante = r.reservation;
    if (!courante) return;
    await memoriserIntention(
      ordinaire,
      {
        path: `/article/${o.articleId}`,
        articleId: o.articleId,
        variantId: courante.variantId,
        quantity: courante.quantity,
      },
      Date.now(),
    );
    setOuverte(false);
    router.navigate({ pathname: '/', params: { connexion: '1' } });
  }, [r.reservation, o.articleId]);

  return {
    session,
    profil,
    corps,
    ouverte,
    ouvrir: () => setOuverte(true),
    fermer: () => setOuverte(false),
    envoyerAuto,
    reservation: r.reservation,
    recuMs: r.recuMs,
    surReserver,
    annuler: r.annuler,
    creerCompte,
  };
}
