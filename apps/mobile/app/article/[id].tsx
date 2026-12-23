/**
 * « /article/:id » — F1.11, la fiche publique d'un article, et F1.15 : le
 * « Je prends » hors direct. Sans compte possible (l'invitée réserve avant
 * de s'inscrire). `?variante&quantite` : le retour après inscription (D4).
 */
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  BarreJePrends,
  feuille,
  FeuilleJePrends,
  LIBELLES_ACHAT,
  lireReprise,
  texteDelai,
  useAchatFiche,
} from '../../src/features/achat/index.js';
import {
  EcranFichePublique,
  LIBELLES_VITRINE,
  useClientFiche,
  useFiche,
} from '../../src/features/vitrine/index.js';
import { ariary, formatBare } from '@jp/money';
import { share } from '@jp/contracts';
import { FeuillePartage, LIBELLES_PARTAGE, usePartage } from '../../src/features/partage/index.js';
import {
  FeuilleAlerte,
  LIBELLES_ALERTES,
  useAlerteVariante,
} from '../../src/features/alertes/index.js';
import {
  LIBELLES_QUESTIONS,
  SectionQuestions,
  useQuestionsFiche,
} from '../../src/features/questions/index.js';
import { baseApi } from '../../src/noyau/config.js';
import { useEconomie } from '../../src/noyau/EconomieContexte.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);
/** RR-3 — la durée d'une réservation hors direct (réglage par défaut, F1.10). */
const DUREE_CATALOGUE_MIN = 30;

export default function FichePublique() {
  const params = useLocalSearchParams<{ id: string; variante?: string; quantite?: string }>();
  const id = String(params.id);
  const { langue } = useLangue();
  // V2-12 (F7.24) — la fiche porte mon prix de palier si je suis connectée.
  const client = useClientFiche(BASE, langue);
  const fiche = useFiche(client, id);
  const ecran = screenLanguage(langue);
  const la = LIBELLES_ACHAT[ecran];
  const reprise = useMemo(
    () => lireReprise(params),
    // Les paramètres de retour ne comptent qu'à l'arrivée sur l'écran.
    [params.variante, params.quantite],
  );
  const achat = useAchatFiche({ base: BASE, langue, articleId: id, reprise });
  // V2-6 (F1.20) — les questions publiques, sous la fiche.
  const questions = useQuestionsFiche({ base: BASE, language: langue, articleId: id });
  // V2-7 (F7.4) — « Prévenez-moi quand ça revient » sur une taille épuisée.
  const alerte = useAlerteVariante({ base: BASE, language: langue });
  // V2-8 (F7.11) — partager vers WhatsApp, Messenger, Facebook.
  const partage = usePartage({ base: BASE, language: langue });
  const lp = LIBELLES_PARTAGE[ecran];
  const f = fiche.lecture.etat === 'pret' ? fiche.lecture.donnee : null;
  const preferee = useMemo(
    () => (f ? feuille.taillePreferee(f.variants, achat.profil) : null),
    [f, achat.profil],
  );

  return (
    <>
      <EcranFichePublique
        l={LIBELLES_VITRINE[ecran]}
        langue={ecran}
        lecture={fiche.lecture}
        largeur={useWindowDimensions().width}
        economie={useEconomie().actif}
        delai={(x) => texteDelai(la, x.shippingDelay)}
        corps={achat.corps}
        surVarianteEpuisee={alerte.ouvrir}
        partage={{
          libelle: lp.partager,
          surAppui: (x) =>
            partage.ouvrir({
              targetType: 'article',
              targetId: x.id,
              titre: `${x.name} — ${formatBare(ariary(x.priceAriary))} Ar`,
              sousTitre: x.boutique.nom,
              image: x.photos[0]?.urls.list ?? null,
              repli: share.lienArticle(x.id),
            }),
        }}
        indiceEpuisee={LIBELLES_ALERTES[ecran].epuiseeA11y}
        questions={(x) => (
          <SectionQuestions
            l={LIBELLES_QUESTIONS[ecran]}
            q={questions}
            ouvert={x.listed}
            surConnexion={() => router.push('/')}
          />
        )}
        pied={(x) => (
          <BarreJePrends
            l={la}
            langue={ecran}
            fiche={x}
            invitee={achat.session === 'invitee'}
            pret={achat.session !== 'lecture'}
            reservationVivante={
              achat.reservation?.status === 'active' || achat.reservation?.status === 'queued'
            }
            surJePrends={achat.ouvrir}
          />
        )}
        surReessayer={fiche.recharger}
        surBoutique={(ref) => router.push({ pathname: '/b/[ref]', params: { ref } })}
        surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      {f ? (
        <FeuilleJePrends
          l={la}
          visible={achat.ouverte}
          article={{
            id: f.id,
            name: f.name,
            priceAriary: f.priceAriary,
            vignette: f.photos[0]?.urls.thumb ?? null,
          }}
          variantes={f.variants}
          origine="catalogue"
          preferee={preferee}
          {...(reprise ? { reprise } : {})}
          envoyerAuto={achat.envoyerAuto}
          reservationCourante={achat.reservation}
          recuMs={achat.recuMs}
          surReserver={achat.surReserver}
          surAnnuler={achat.annuler}
          // RA-6 — la fiche relue : le disponible affiché se recale.
          surRupture={fiche.rafraichir}
          surFermer={achat.fermer}
          surVoirBoutique={() => {
            achat.fermer();
            router.push({ pathname: '/b/[ref]', params: { ref: f.boutique.slug } });
          }}
          // Invitée : le compte d'abord ; compte : le panier, ses frais et son total (F3.1).
          suite={
            achat.session === 'invitee'
              ? { libelle: la.creerComptePayer, surAppui: () => void achat.creerCompte() }
              : {
                  libelle: la.payer,
                  surAppui: () => {
                    achat.fermer();
                    router.push('/panier');
                  },
                }
          }
          dureeMinutes={DUREE_CATALOGUE_MIN}
        />
      ) : null}
      <FeuilleAlerte
        l={LIBELLES_ALERTES[ecran]}
        a={alerte}
        surConnexion={() => {
          alerte.fermer();
          router.push('/');
        }}
      />
      <FeuillePartage l={lp} p={partage} />
    </>
  );
}
