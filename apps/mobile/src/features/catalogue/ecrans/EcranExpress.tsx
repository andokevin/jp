/**
 * « Création express » — F1.1 (RA-4), design §3
 *
 * Une photo, un prix, une quantité, un bouton. Rien d'autre : c'est l'écran
 * qu'une vendeuse touche en plein direct, d'une main.
 */
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { article as contrat } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE, RAYONS } from '../../../composants/theme.js';
import type { ClientCatalogue } from '../api.js';
import { Compteur, UNIVERS_OUVERTS } from '../composants/controles.js';
import { messageErreur } from '../erreur.js';
import { lirePrix, saisiePrix } from '../formulaire.js';
import { useAjoutPhotos } from '../hooks/useAjoutPhotos.js';
import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import { useFilePhotos } from '../hooks/useFilePhotos.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import type { LibellesArticle } from '../libelles.js';

export function EcranExpress(props: {
  readonly l: LibellesArticle;
  readonly client: ClientCatalogue;
  readonly surCree: (fiche: contrat.ArticleOwn) => void;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const [prix, setPrix] = useState('');
  const [quantite, setQuantite] = useState(1);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const horsLigne = useHorsLigne();
  const unique = useEnvoiUnique();
  const photos = useFilePhotos(props.client);
  const { photographier } = useAjoutPhotos(photos.ajouter);
  const photo = photos.file[0];
  const photoId = photos.ids[0];
  const prixLu = lirePrix(prix);

  const creer = async () => {
    if (!photoId || prixLu === null) return;
    setEnvoi(true);
    setErreur(null);
    try {
      const saisie: contrat.ArticleExpress = {
        universeKey: (UNIVERS_OUVERTS[0]?.key ?? 'mode') as contrat.ArticleExpress['universeKey'],
        photoId,
        priceAriary: prixLu,
        quantity: quantite,
      };
      props.surCree(await unique(saisie, (cle) => props.client.creerExpress(saisie, cle)));
    } catch (e) {
      setErreur(messageErreur(l, e));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <PageVerification
      titre={l.express}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
      pied={
        <View style={styles.pied}>
          <BoutonPrincipal
            libelle={l.mettreEcran}
            libelleAttente={l.enregistrement}
            enCours={envoi}
            actif={!!photoId && prixLu !== null && photos.enCours === 0 && !envoi}
            surAppui={() => void creer()}
          />
          <Text style={styles.gris}>{l.apresDirect}</Text>
        </View>
      }
    >
      <Pressable
        onPress={() => {
          if (photo) photos.retirer(photo.cle);
          void photographier();
        }}
        accessibilityRole="button"
        accessibilityLabel={l.ajouterPhoto}
        style={styles.carre}
      >
        {photo ? (
          <Image
            source={{ uri: photo.apercu }}
            style={[styles.image, photo.etat !== 'envoyee' && styles.voile]}
          />
        ) : (
          <Text style={styles.plus}>+ {l.ajouterPhoto}</Text>
        )}
      </Pressable>
      {photo?.etat === 'echec' ? (
        <Pressable onPress={() => photos.renvoyer(photo.cle)} accessibilityRole="button">
          <Text style={styles.lien}>{l.renvoyer}</Text>
        </Pressable>
      ) : null}
      <ChampTexte
        label={l.prix}
        valeur={prix}
        exemple="45 000"
        enErreur={prix.length > 0 && prixLu === null}
        surSaisie={(v) => setPrix(saisiePrix(v))}
        keyboardType="number-pad"
        unite="Ar"
        autoComplete="off"
      />
      <Text style={styles.titreChamp}>{l.quantite}</Text>
      <Compteur
        libelle={l.quantite}
        valeur={quantite}
        min={1}
        max={contrat.QUANTITY_MAX}
        surChange={setQuantite}
      />
      {erreur ? <MessageErreur texte={erreur} /> : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  pied: { gap: ESPACE.s },
  carre: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: RAYONS.case,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: PALETTE.texteSecondaire,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  voile: { opacity: 0.4 },
  plus: { fontSize: 18, color: PALETTE.texteSecondaire },
  titreChamp: {
    marginTop: ESPACE.m,
    marginBottom: 6,
    fontSize: 14,
    fontWeight: '600',
    color: PALETTE.texte,
  },
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire, textAlign: 'center' },
  lien: {
    minHeight: 48,
    textAlignVertical: 'center',
    fontSize: 15,
    color: PALETTE.action,
    textDecorationLine: 'underline',
  },
});
