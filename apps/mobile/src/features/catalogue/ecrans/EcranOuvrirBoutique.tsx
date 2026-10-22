/**
 * « Ouvrir ma boutique » — F1.1, design §1.2 (RA-1, D1)
 *
 * Un champ, et sous lui le lien que la boutique aura, calculé par la MÊME
 * fonction que le serveur (`slugDe`) : l'écran ne promet pas un lien que le
 * serveur écrirait autrement.
 */
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { article } from '@jp/contracts';

import { PageVerification } from '../../verification/composants/cadre.js';
import { BoutonPrincipal, ChampTexte, MessageErreur, Soutien } from '../../../composants/champs.js';
import { PALETTE } from '../../../composants/theme.js';
import type { ClientCatalogue } from '../api.js';
import { messageErreur } from '../erreur.js';
import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import type { LibellesArticle } from '../libelles.js';

/** L'adresse publique d'une vitrine, telle qu'affichée (F1.11 la rendra cliquable). */
export function lienAffiche(slug: string): string {
  return `jp.mg/b/${slug}`;
}

export function EcranOuvrirBoutique(props: {
  readonly l: LibellesArticle;
  readonly client: ClientCatalogue;
  readonly surOuverte: (b: article.ShopOwn) => void;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const [nom, setNom] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const horsLigne = useHorsLigne();
  const unique = useEnvoiUnique();
  const valide = article.ShopOpenSchema.safeParse({ name: nom }).success;
  const slug = article.slugDe(nom);

  const ouvrir = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      const nomPropre = nom.trim();
      props.surOuverte(
        await unique(nomPropre, (cle) => props.client.ouvrirBoutique(nomPropre, cle)),
      );
    } catch (e) {
      setErreur(messageErreur(l, e));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <PageVerification
      titre={l.ouvrirTitre}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
      pied={
        <BoutonPrincipal
          libelle={l.ouvrir}
          libelleAttente={l.enregistrement}
          enCours={envoi}
          actif={valide && !envoi}
          surAppui={() => void ouvrir()}
        />
      }
    >
      <Soutien>{l.ouvrirAide}</Soutien>
      <ChampTexte
        label={l.nomBoutique}
        valeur={nom}
        exemple="Chez Hanta"
        enErreur={false}
        surSaisie={setNom}
        autoCapitalize="words"
        maxLength={article.SHOP_NAME_MAX}
      />
      <Text style={styles.lien} accessibilityLiveRegion="polite">
        {l.lienBoutique} : {lienAffiche(slug || 'boutique')}
      </Text>
      {erreur ? <MessageErreur texte={erreur} /> : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  lien: { marginTop: 8, fontSize: 14, color: PALETTE.texteSecondaire },
});
