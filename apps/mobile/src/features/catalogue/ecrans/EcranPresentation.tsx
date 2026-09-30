/**
 * F1.11 (D3) — « Présentation » : le texte de l'onglet « À propos » de la
 * vitrine. 500 caractères au plus, compteur, « Enregistrer » (clé
 * d'idempotence gardée si l'envoi est rejoué, `useEnvoiUnique`).
 */
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { storefront } from '@jp/contracts';
import { Offline } from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import type { ClientCatalogue } from '../api.js';
import { messageErreur } from '../erreur.js';
import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import type { LibellesArticle } from '../libelles.js';

export function EcranPresentation(props: {
  readonly l: LibellesArticle;
  readonly client: ClientCatalogue;
  readonly initiale: string | null;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const [texte, setTexte] = useState(props.initiale ?? '');
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const envoyer = useEnvoiUnique();

  const enregistrer = async () => {
    setEnCours(true);
    setMessage(null);
    try {
      const r = await envoyer({ texte }, (cle) => props.client.fixerPresentation(texte, cle));
      setHorsLigne(false);
      if (r) setMessage(l.presentationEnregistree);
    } catch (e) {
      // Revue — le bandeau hors ligne suit l'état réel du dernier envoi.
      setHorsLigne(e instanceof Offline);
      setMessage(messageErreur(l, e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <PageVerification
      titre={l.presentation}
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
        <TextInput
          style={styles.saisie}
          value={texte}
          onChangeText={setTexte}
          multiline
          maxLength={storefront.SHOP_DESCRIPTION_MAX}
          placeholder={l.presentationExemple}
          placeholderTextColor={PALETTE.texteSecondaire}
          accessibilityLabel={l.presentation}
          textAlignVertical="top"
        />
        <Text style={styles.compteur}>
          {l.presentationCompteur.replace('{n}', String(texte.length))}
        </Text>
        {message ? (
          <Text style={styles.message} accessibilityLiveRegion="polite">
            {message}
          </Text>
        ) : null}
      </View>
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: 8 },
  saisie: {
    minHeight: 160,
    padding: 12,
    fontSize: 16,
    lineHeight: 22,
    color: PALETTE.texte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    borderRadius: RAYONS.champ,
  },
  compteur: { alignSelf: 'flex-end', fontSize: 13, color: PALETTE.texteSecondaire },
  message: { fontSize: 15, color: PALETTE.texte },
});
