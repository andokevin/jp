/**
 * Le choix de catégorie — F1.7, design §3
 *
 * S'ouvre à la place de la fiche. Les groupes de l'univers en petites
 * capitales, leurs feuilles en lignes de 56 ; seules les feuilles se
 * choisissent (RE-6). Un appui choisit et revient.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { category } from '@jp/contracts';
import type { ScreenLanguage } from '@jp/identite';

import { PageVerification } from '../../verification/composants/cadre.js';
import { MessageErreur } from '../../../composants/champs.js';
import { ESPACE, PALETTE } from '../../../composants/theme.js';
import type { ClientCatalogue } from '../api.js';
import { Libelle } from '../composants/controles.js';
import { messageErreur } from '../erreur.js';
import { groupesDe } from '../etat-vue.js';
import { useCategories } from '../hooks/useCatalogue.js';
import { useHorsLigne } from '../hooks/useHorsLigne.js';
import type { LibellesArticle } from '../libelles.js';

export function EcranCategorie(props: {
  readonly l: LibellesArticle;
  readonly langue: ScreenLanguage;
  readonly client: ClientCatalogue;
  readonly univers: string;
  readonly valeur: string | null;
  readonly surChoix: (id: string) => void;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const horsLigne = useHorsLigne();
  const liste = useCategories(props.client, props.univers);
  return (
    <PageVerification
      titre={l.categorie}
      horsLigne={horsLigne}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {liste.etat.etat === 'chargement' ? <Text style={styles.gris}>{l.chargement}</Text> : null}
      {liste.etat.etat === 'erreur' ? (
        <View>
          <MessageErreur texte={messageErreur(l, liste.etat.erreur)} />
          <Pressable onPress={liste.recharger} accessibilityRole="button" style={styles.ligne}>
            <Text style={styles.texte}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : null}
      {liste.etat.etat === 'pret'
        ? groupesDe(liste.etat.donnee).map(({ groupe, feuilles }) => (
            <View key={groupe.id} accessibilityRole="radiogroup">
              <Libelle texte={category.libelleCategorie(groupe, props.langue)} />
              {feuilles.map((f) => {
                const choisie = f.id === props.valeur;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => props.surChoix(f.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: choisie }}
                    style={styles.ligne}
                  >
                    <Text style={[styles.texte, choisie && styles.choisie]}>
                      {category.libelleCategorie(f, props.langue)}
                    </Text>
                    {choisie ? <Text style={styles.coche}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          ))
        : null}
    </PageVerification>
  );
}

const styles = StyleSheet.create({
  gris: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  ligne: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.bordure,
    paddingHorizontal: ESPACE.xs,
  },
  texte: { fontSize: 16, color: PALETTE.texte },
  choisie: { fontWeight: '600' },
  coche: { fontSize: 18, color: PALETTE.texte },
});
