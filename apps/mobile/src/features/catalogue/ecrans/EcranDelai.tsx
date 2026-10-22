/**
 * F5.9 (RD-2, RD-5) — « Délai d'expédition » : le délai que la boutique
 * annonce tant qu'elle n'a pas 3 expéditions mesurées. Pastilles de jours,
 * « Aucun », l'avertissement (un retard compte dans le score) ; dès qu'il
 * existe, le délai mesuré — c'est lui que voient les acheteuses.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { article } from '@jp/contracts';
import { Offline } from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { ClientCatalogue } from '../api.js';
import { messageErreur } from '../erreur.js';
import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import type { LibellesArticle } from '../libelles.js';

/** Les choix proposés, en jours ; `null` : aucun délai annoncé. */
export const JOURS_DELAI = [1, 2, 3, 5, 7, 10, 14] as const;

export function EcranDelai(props: {
  readonly l: LibellesArticle;
  readonly client: ClientCatalogue;
  readonly initiale: article.ShopOwn;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const [jours, setJours] = useState<number | null>(props.initiale.declaredShippingDays);
  const [mesure, setMesure] = useState(props.initiale.measuredShippingDays);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const envoyer = useEnvoiUnique();

  const enregistrer = async () => {
    setEnCours(true);
    setMessage(null);
    try {
      const b = await envoyer({ jours }, (cle) => props.client.fixerDelai(jours, cle));
      setHorsLigne(false);
      setMesure(b.measuredShippingDays);
      setMessage(l.delaiEnregistre);
    } catch (e) {
      setHorsLigne(e instanceof Offline);
      setMessage(messageErreur(l, e));
    } finally {
      setEnCours(false);
    }
  };

  const options: readonly (number | null)[] = [...JOURS_DELAI, null];
  return (
    <PageVerification
      titre={l.delai}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
      pied={
        <BoutonPrincipal
          libelle={l.enregistrer}
          libelleAttente={l.enregistrer}
          enCours={enCours}
          actif={!enCours}
          surAppui={() => void enregistrer()}
        />
      }
    >
      <View style={styles.bloc}>
        <Text style={styles.texte}>{l.delaiAide}</Text>
        <View style={styles.puces} accessibilityRole="radiogroup">
          {options.map((n) => {
            const choisi = jours === n;
            return (
              <Pressable
                key={n ?? 'aucun'}
                onPress={() => setJours(n)}
                accessibilityRole="radio"
                accessibilityState={{ checked: choisi }}
                style={[styles.puce, choisi && styles.puceChoisie]}
              >
                <Text style={[styles.puceTexte, choisi && styles.puceTexteChoisie]}>
                  {n === null ? l.delaiAucun : l.delaiJours.replace('{n}', String(n))}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.petit}>{l.delaiAvertissement}</Text>
        {mesure !== null ? (
          <Text style={styles.texte}>{l.delaiMesure.replace('{n}', String(mesure))}</Text>
        ) : null}
        {message ? (
          <Text style={styles.texte} accessibilityLiveRegion="polite">
            {message}
          </Text>
        ) : null}
      </View>
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: 12 },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  puce: {
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  puceChoisie: { borderColor: PALETTE.action },
  puceTexte: { fontSize: 15, color: PALETTE.texte },
  puceTexteChoisie: { fontWeight: '700', color: PALETTE.action },
});
