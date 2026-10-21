/**
 * « /boutique/commandes/:id » — F3.9, une commande reçue : le détail, et
 * « Annuler et rembourser » tant que rien n'est parti (motif obligatoire).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { order } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import { useCatalogue } from '../../../src/features/catalogue/index.js';
import {
  actionBoutique,
  etapesFrise,
  remiseOuverte,
  useLivraison,
  annulableBoutique,
  consequenceBoutique,
  EcranCommande,
  erreurAnnulation,
  LIBELLES_COMMANDE,
  phraseAnnulee,
  useAnnulationBoutique,
  useClientCommande,
  useCommandeBoutique,
} from '../../../src/features/commande/index.js';
import { LIBELLES_LITIGE, lienSignalement } from '../../../src/features/litige/index.js';

export default function CommandeRecue() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { acces, langue } = useCatalogue();
  const l = LIBELLES_COMMANDE[langue];
  const commande = useCommandeBoutique(acces, String(id));
  const client = useClientCommande(acces);
  const a = useAnnulationBoutique(client, String(id), commande.reessayer);
  const liv = useLivraison(client, String(id), commande.reessayer);
  const c = commande.etat.etat === 'pret' ? commande.etat.donnee : null;
  const geste = c ? actionBoutique(c, l) : null;
  return (
    <EcranCommande
      l={l}
      commande={commande}
      pourBoutique
      surRetour={() => router.back()}
      frise={c ? etapesFrise(c, l, 'boutique') : []}
      signalement={
        c && lienSignalement(c, LIBELLES_LITIGE[langue], true)
          ? {
              libelle: lienSignalement(c, LIBELLES_LITIGE[langue], true) ?? '',
              surAppui: () =>
                router.push({
                  pathname: '/boutique/commandes/signalement/[id]',
                  params: { id: c.id },
                }),
            }
          : null
      }
      remise={
        c && remiseOuverte(c)
          ? {
              libelle: l.remiseEntree,
              surAppui: () =>
                router.push({ pathname: '/boutique/commandes/remise/[id]', params: { id: c.id } }),
            }
          : null
      }
      bordereau={
        c && c.timeline.length > 0 && c.status !== 'cancelled' && c.status !== 'refunded'
          ? {
              libelle: l.bordereauEntree,
              surAppui: () =>
                router.push({
                  pathname: '/boutique/commandes/bordereau/[id]',
                  params: { id: c.id },
                }),
            }
          : null
      }
      livraison={
        geste
          ? {
              bouton: geste.libelle,
              avertissement: geste.statut === 'shipped' ? l.avertissementExpedition : null,
              moyenTitre: geste.statut === 'shipped' ? l.moyenTitre : null,
              moyens: order.SHIPPING_METHODS.map((m) => ({ code: m, libelle: l.moyens[m] })),
              moyen: liv.moyen,
              choisirMoyen: (m) => liv.choisirMoyen(m as order.ShippingMethod),
              enCours: liv.enCours,
              erreur: liv.erreur ? erreurAnnulation(liv.erreur, l) : null,
              surAppui: () => void liv.avancer(geste.statut),
            }
          : null
      }
      annulation={
        c
          ? {
              proposee: annulableBoutique(c),
              ouverte: a.ouverte,
              enCours: a.enCours,
              erreur: a.erreur ? erreurAnnulation(a.erreur, l) : null,
              lienLibelle: l.annulerRembourser.replace(
                '{montant}',
                formatBare(ariary(c.totalAriary)),
              ),
              titre: l.annulerTitre,
              consequence: consequenceBoutique(c, l),
              avertissement: l.avertissementScore,
              motifTitre: l.motifObligatoire,
              motifs: order.SHOP_CANCEL_REASONS.map((m) => ({
                code: m,
                libelle: l.motifsBoutique[m],
              })),
              motif: a.motif,
              note:
                a.motif === 'autre'
                  ? { libelle: l.precisez, valeur: a.note, surSaisie: a.saisirNote }
                  : null,
              confirmerLibelle: l.annulerRembourser.replace(
                '{montant}',
                formatBare(ariary(c.totalAriary)),
              ),
              confirmerActif: a.pret,
              garderLibelle: l.garder,
              phraseAnnulee: phraseAnnulee(c, l, 'boutique'),
              ouvrir: a.ouvrir,
              fermer: a.fermer,
              choisir: (m) => a.choisir(m as order.ShopCancelReason),
              confirmer: () => void a.confirmer(),
            }
          : null
      }
    />
  );
}
