/**
 * « /b/:ref » — F1.11, la vitrine publique d'une boutique (identifiant ou
 * slug). Sans compte, elle se lit ; V2-3 — « Suivre » lit la session à part,
 * et sans session l'appui mène à la connexion.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  BoutonSuivre,
  LIBELLES_ABONNEMENTS,
  useAbonnement,
} from '../../src/features/abonnements/index.js';
import {
  EcranVitrine,
  LIBELLES_VITRINE,
  useClientVitrine,
} from '../../src/features/vitrine/index.js';
import { share } from '@jp/contracts';
import {
  BandeauPalier,
  LIBELLES_FIDELITE,
  useMonPalier,
} from '../../src/features/fidelite/index.js';
import { FeuillePartage, LIBELLES_PARTAGE, usePartage } from '../../src/features/partage/index.js';
import { baseApi } from '../../src/noyau/config.js';
import { useEconomie } from '../../src/noyau/EconomieContexte.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Vitrine() {
  const { ref } = useLocalSearchParams<{ ref: string }>();
  const { langue } = useLangue();
  const client = useClientVitrine(BASE, langue);
  const ecran = screenLanguage(langue);
  const abonnement = useAbonnement({ base: BASE, language: langue, ref: String(ref) });
  const la = LIBELLES_ABONNEMENTS[ecran];
  const partage = usePartage({ base: BASE, language: langue });
  // V2-11 (F7.19) — mon palier chez cette boutique, si je suis connectée.
  const palier = useMonPalier({ base: BASE, language: langue, ref: String(ref) });
  return (
    <>
      <EcranVitrine
        // Revue — une autre boutique dans le même écran (`setParams`) repart
        // de zéro : onglets, pages et position ne passent pas de l'une à l'autre.
        key={String(ref)}
        l={LIBELLES_VITRINE[ecran]}
        langue={ecran}
        client={client}
        refBoutique={String(ref)}
        economie={useEconomie().actif}
        surOuvrirArticle={(id) => router.push({ pathname: '/article/[id]', params: { id } })}
        surOuvrirDirect={(id) => router.push({ pathname: '/direct/[id]', params: { id } })}
        surPartager={(h) =>
          partage.ouvrir({
            targetType: 'boutique',
            targetId: h.boutique.id,
            titre: h.boutique.nom,
            sousTitre: h.description ?? '',
            image: h.boutique.logoUrl,
            repli: share.lienVitrine(h.boutique.slug),
          })
        }
        surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        abonnes={abonnement.etat?.followersCount ?? null}
        palier={(nom) =>
          palier ? (
            <BandeauPalier l={LIBELLES_FIDELITE[ecran]} palier={palier} boutique={nom} />
          ) : null
        }
        suivre={(nom) =>
          abonnement.connecte === false ? (
            // Sans compte : l'appui mène à la connexion (F7.1).
            <BoutonSuivre
              l={la}
              boutique={nom}
              suivie={false}
              enCours={false}
              surAppui={() => router.push('/')}
            />
          ) : (
            <BoutonSuivre
              l={la}
              boutique={nom}
              suivie={abonnement.etat?.following ?? null}
              enCours={abonnement.enCours}
              surAppui={() => void abonnement.appuyer()}
            />
          )
        }
      />
      <FeuillePartage l={LIBELLES_PARTAGE[ecran]} p={partage} />
    </>
  );
}
