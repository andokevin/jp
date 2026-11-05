/**
 * « /direct/:id » — V2-4a, le direct côté acheteuse. Sans compte : on
 * regarde et on lit le chat ; « Je prends » est celui de la fiche (F1.15) —
 * la même feuille, la même réservation, avec l'origine `direct` et le direct.
 */
import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import type { live } from '@jp/contracts';
import { screenLanguage } from '@jp/identite';

import {
  feuille,
  FeuilleJePrends,
  LIBELLES_ACHAT,
  useAchatFiche,
} from '../../src/features/achat/index.js';
import { EcranDirect, LIBELLES_DIRECT, useDirectPublic } from '../../src/features/direct/index.js';
import { share } from '@jp/contracts';
import { FeuillePartage, LIBELLES_PARTAGE, usePartage } from '../../src/features/partage/index.js';
import { baseApi } from '../../src/noyau/config.js';
import { useEconomie } from '../../src/noyau/EconomieContexte.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);
/** La durée d'une réservation en direct (réglage par défaut, F1.10). */
const DUREE_DIRECT_MIN = 10;

export default function Direct() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const liveId = String(id);
  const { langue } = useLangue();
  const ecran = screenLanguage(langue);
  const la = LIBELLES_ACHAT[ecran];
  const direct = useDirectPublic({ base: BASE, language: langue, id: liveId });
  // V2-8 (F7.11) — partager le direct : le canal d'acquisition principal.
  const partage = usePartage({ base: BASE, language: langue });
  // L'article ouvert dans la feuille : figé à l'appui, pas suivi en direct —
  // la boutique peut passer à l'article suivant pendant que l'acheteuse choisit.
  const [choisi, setChoisi] = useState<live.LiveOnscreenArticle | null>(null);
  const achat = useAchatFiche({ base: BASE, langue, articleId: choisi?.id ?? '', reprise: null });
  const preferee = useMemo(
    () => (choisi ? feuille.taillePreferee(choisi.variants, achat.profil) : null),
    [choisi, achat.profil],
  );
  // La feuille montre le disponible à jour quand l'article est encore à l'écran.
  const aJour =
    direct.etat.etat === 'pret' && direct.etat.direct.onscreen?.id === choisi?.id
      ? direct.etat.direct.onscreen
      : choisi;

  return (
    <>
      <EcranDirect
        l={LIBELLES_DIRECT[ecran]}
        langue={ecran}
        direct={direct}
        economie={useEconomie().actif}
        surJePrends={(a) => {
          setChoisi(a);
          achat.ouvrir();
        }}
        surArticle={(x) => router.push({ pathname: '/article/[id]', params: { id: x } })}
        surBoutique={(ref) => router.push({ pathname: '/b/[ref]', params: { ref } })}
        surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        partage={{
          libelle: LIBELLES_PARTAGE[ecran].partager,
          surAppui: (d) =>
            partage.ouvrir({
              targetType: 'direct',
              targetId: d.id,
              titre: `${d.boutique.nom} — ${d.title}`,
              sousTitre: d.boutique.nom,
              image: d.onscreen?.photo?.list ?? null,
              repli: share.lienDirect(d.id),
            }),
        }}
      />
      <FeuillePartage l={LIBELLES_PARTAGE[ecran]} p={partage} />
      {aJour ? (
        <FeuilleJePrends
          l={la}
          visible={achat.ouverte}
          article={{
            id: aJour.id,
            name: aJour.name,
            priceAriary: aJour.priceAriary,
            vignette: aJour.photo?.thumb ?? null,
          }}
          variantes={aJour.variants}
          origine="direct"
          preferee={preferee}
          envoyerAuto={false}
          reservationCourante={achat.reservation}
          recuMs={achat.recuMs}
          surReserver={(saisie) => achat.surReserver({ ...saisie, liveStreamId: liveId })}
          surAnnuler={achat.annuler}
          surRupture={direct.relire}
          surFermer={achat.fermer}
          surVoirBoutique={() => {
            achat.fermer();
            if (direct.etat.etat === 'pret') {
              router.push({
                pathname: '/b/[ref]',
                params: { ref: direct.etat.direct.boutique.slug },
              });
            }
          }}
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
          dureeMinutes={DUREE_DIRECT_MIN}
        />
      ) : null}
    </>
  );
}
