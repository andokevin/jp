/**
 * La route « /commande/:id » — F3.7, une commande de l'acheteuse. Compte requis.
 * F4.1 — et son paiement : le bloc est calculé ici (`paiement-vue`), l'écran
 * l'affiche.
 */
import { useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { order } from '@jp/contracts';
import { screenLanguage } from '@jp/identite';

import {
  etapesFrise,
  receptionProposee,
  remiseOuverte,
  useLivraison,
  annulable,
  boutonPaiement,
  mvolaPropose,
  consequence,
  erreurAnnulation,
  phraseAnnulee,
  useAnnulation,
  EcranCommande,
  erreurPaiement,
  etapePaiement,
  LIBELLES_COMMANDE,
  phrasePaiement,
  useClientCommande,
  useCommande,
  usePaiement,
} from '../../src/features/commande/index.js';
import { LIBELLES_LITIGE, lienAvis, lienSignalement } from '../../src/features/litige/index.js';
import { AvecSession } from '../../src/noyau/AvecSession.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Commande() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AvecSession>{(lire) => <Vue id={String(id)} lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly id: string; readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const acces = { base: BASE, language: langue, token };
  const commande = useCommande(acces, props.id);
  const client = useClientCommande(acces);
  const l = LIBELLES_COMMANDE[screenLanguage(langue)];
  const c = commande.etat.etat === 'pret' ? commande.etat.donnee : null;
  const p = usePaiement(client, props.id, c?.status ?? null, commande.reessayer);
  const [feuilleMvola, setFeuilleMvola] = useState(false);
  const etape = c ? etapePaiement(c, p.vue, p.revenu) : 'aucune';
  const a = useAnnulation(client, props.id, commande.reessayer);
  const liv = useLivraison(client, props.id, commande.reessayer);
  return (
    <EcranCommande
      l={l}
      commande={commande}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      frise={c ? etapesFrise(c, l, 'acheteuse') : []}
      avis={
        c && lienAvis(c, LIBELLES_LITIGE[screenLanguage(langue)])
          ? {
              libelle: lienAvis(c, LIBELLES_LITIGE[screenLanguage(langue)])?.libelle ?? '',
              surAppui: lienAvis(c, LIBELLES_LITIGE[screenLanguage(langue)])?.actif
                ? () => router.push({ pathname: '/commande/avis/[id]', params: { id: c.id } })
                : null,
            }
          : null
      }
      signalement={
        c && lienSignalement(c, LIBELLES_LITIGE[screenLanguage(langue)], false)
          ? {
              libelle: lienSignalement(c, LIBELLES_LITIGE[screenLanguage(langue)], false) ?? '',
              surAppui: () =>
                router.push({ pathname: '/commande/signalement/[id]', params: { id: c.id } }),
            }
          : null
      }
      remise={
        c && remiseOuverte(c)
          ? {
              libelle: l.remiseEntree,
              surAppui: () =>
                router.push({ pathname: '/commande/remise/[id]', params: { id: c.id } }),
            }
          : null
      }
      livraison={
        c && receptionProposee(c)
          ? {
              bouton: l.jaiRecu,
              avertissement: null,
              moyenTitre: null,
              moyens: [],
              moyen: null,
              choisirMoyen: () => undefined,
              enCours: liv.enCours,
              erreur: liv.erreur ? l.erreur : null,
              surAppui: () => void liv.confirmer(),
            }
          : null
      }
      paiement={
        c && etape !== 'aucune'
          ? {
              bouton: boutonPaiement(etape, c.totalAriary, l),
              phrase: phrasePaiement(etape, p.vue, l),
              enCours: p.enCours,
              erreur: p.erreur ? erreurPaiement(p.erreur, l) : null,
              surPayer: () => void p.payer(),
              // Lot P — MVola dans l'application, quand C4M est configuré.
              mvola: mvolaPropose(etape, p.moyens.c4mMvola)
                ? {
                    libelle: l.payerMvola,
                    ouverte: feuilleMvola,
                    erreur: p.erreur ? erreurPaiement(p.erreur, l) : null,
                    surOuvrir: () => setFeuilleMvola(true),
                    surFermer: () => setFeuilleMvola(false),
                    surEnvoyer: (numero) =>
                      void p.payer({ provider: 'c4m', phone: numero }).then((parti) => {
                        if (parti) setFeuilleMvola(false);
                      }),
                  }
                : null,
            }
          : null
      }
      annulation={
        c
          ? {
              proposee: annulable(c),
              ouverte: a.ouverte,
              enCours: a.enCours,
              erreur: a.erreur ? erreurAnnulation(a.erreur, l) : null,
              lienLibelle: l.annuler,
              titre: l.annulerTitre,
              consequence: consequence(c, l),
              avertissement: null,
              motifTitre: l.motifTitre,
              motifs: order.BUYER_CANCEL_REASONS.map((m) => ({ code: m, libelle: l.motifs[m] })),
              motif: a.motif,
              note: null,
              confirmerLibelle: l.confirmerAnnulation,
              confirmerActif: true,
              garderLibelle: l.garder,
              phraseAnnulee: phraseAnnulee(c, l),
              ouvrir: a.ouvrir,
              fermer: a.fermer,
              choisir: (m) => a.choisir(m as order.BuyerCancelReason),
              confirmer: () => void a.confirmer(),
            }
          : null
      }
    />
  );
}
