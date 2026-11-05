/**
 * L'onglet « Moi » — le compte, les préférences, la vente, la sortie.
 *
 * Remplace les treize liens de l'accueil provisoire. Groupés (`SECTIONS_MOI`),
 * en lignes pleine largeur de 56 dp avec un chevron : une ligne se reconnaît
 * comme « ouvre un écran » sans avoir à lire (heuristique 6).
 *
 * « Se déconnecter » est en bas, seul, et demande confirmation : il faudra un
 * code par email pour revenir (heuristique 5).
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ACCOUNT_LABELS,
  BLOCK_LABELS,
  DATA_SAVER_LABELS,
  EMAIL_CHANGE_LABELS,
  LABELS,
  LANGUAGE_LABELS,
  PHONE_LABELS,
  PROFILE_LABELS,
  type ScreenLanguage,
} from '@jp/identite';

import {
  BoutonDestructifPlein,
  BoutonTexte,
  DialogueConfirmation,
  ESPACE,
  HAUTEUR_CONTROLE,
  IconeSortie,
  PALETTE,
  RAYONS,
} from '../../../composants/index.js';
import { LIBELLES_JURIDIQUE } from '../../juridique/index.js';
import { LIBELLES_ADRESSES } from '../../livraison/index.js';
import { LIBELLES_ABONNEMENTS } from '../../abonnements/index.js';
import { LIBELLES_ALERTES } from '../../alertes/index.js';
import { LIBELLES_PARRAINAGE } from '../../parrainage/index.js';
import { LIBELLES_NOTIFICATIONS } from '../../notifications/index.js';
import { IconeChevron } from '../composants/icones.js';
import type { LibellesCoquille } from '../libelles.js';
import { pastille, SECTIONS_MOI, type CleEntreeMoi } from '../vue.js';

/** Le titre de l'écran ouvert — le mot sur lequel on appuie est celui qu'on retrouve. */
function libelleEntree(cle: CleEntreeMoi, langue: ScreenLanguage, l: LibellesCoquille): string {
  switch (cle) {
    case 'adresses':
      return LIBELLES_ADRESSES[langue].entree;
    case 'notifications':
      return LIBELLES_NOTIFICATIONS[langue].entree;
    case 'abonnements':
      return LIBELLES_ABONNEMENTS[langue].mesAbonnements;
    case 'alertes':
      return LIBELLES_ALERTES[langue].mesAlertes;
    case 'parrainage':
      return LIBELLES_PARRAINAGE[langue].titre;
    case 'profil':
      return PROFILE_LABELS[langue].profileTitle;
    case 'email':
      return EMAIL_CHANGE_LABELS[langue].entry;
    case 'telephone':
      return PHONE_LABELS[langue].entry;
    case 'appareils':
      return LABELS[langue].devicesTitle;
    case 'compte':
      return ACCOUNT_LABELS[langue].accountTitle;
    case 'boutique':
      return l.vendreSurJp;
    case 'langue':
      return LANGUAGE_LABELS[langue].languageEntry;
    case 'economie':
      return DATA_SAVER_LABELS[langue].dataSaverTitle;
    case 'blocages':
      return BLOCK_LABELS[langue].title;
    case 'cgu':
      return LIBELLES_JURIDIQUE[langue].ligneCgu;
    case 'confidentialite':
      return LIBELLES_JURIDIQUE[langue].ligneConfidentialite;
  }
}

export function EcranMoi(props: {
  readonly l: LibellesCoquille;
  readonly langue: ScreenLanguage;
  /** L'adresse du compte, sous le titre — on sait avec quel compte on est connecté. */
  readonly email: string | null;
  readonly nbNotifications: number;
  readonly surAller: (route: string) => void;
  readonly surDeconnexion: () => Promise<void>;
}) {
  const { l } = props;
  const [confirmer, setConfirmer] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const deconnecter = () => {
    setEnCours(true);
    void props.surDeconnexion().finally(() => {
      setEnCours(false);
      setConfirmer(false);
    });
  };

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <ScrollView contentContainerStyle={styles.defilement}>
        <View style={styles.entete}>
          <Text style={styles.titre} accessibilityRole="header">
            {l.onglets.moi}
          </Text>
          {props.email ? <Text style={styles.email}>{props.email}</Text> : null}
        </View>

        {SECTIONS_MOI.map((section) => (
          <View key={section.titre} style={styles.section}>
            <Text style={styles.sectionTitre} accessibilityRole="header">
              {l.sections[section.titre]}
            </Text>
            <View style={styles.groupe}>
              {section.entrees.map((e, i) => (
                <Ligne
                  key={e.cle}
                  libelle={libelleEntree(e.cle, props.langue, l)}
                  {...(e.cle === 'boutique' ? { aide: l.vendreAide } : {})}
                  {...(e.cle === 'notifications'
                    ? { pastille: pastille(props.nbNotifications) }
                    : {})}
                  premiere={i === 0}
                  surAppui={() => props.surAller(e.route)}
                />
              ))}
            </View>
          </View>
        ))}

        <Pressable
          onPress={() => setConfirmer(true)}
          accessibilityRole="button"
          style={styles.sortie}
        >
          <IconeSortie taille={20} couleur={PALETTE.danger} />
          <Text style={styles.sortieTexte}>{l.seDeconnecter}</Text>
        </Pressable>
      </ScrollView>

      <DialogueConfirmation
        visible={confirmer}
        titre={l.deconnexionTitre}
        icone={<IconeSortie taille={22} couleur={PALETTE.danger} />}
        surFermeture={() => setConfirmer(false)}
        actions={
          <>
            <BoutonTexte texte={l.annuler} surAppui={() => setConfirmer(false)} actif={!enCours} />
            <BoutonDestructifPlein
              texte={l.deconnexionConfirmer}
              enCours={enCours}
              actif={!enCours}
              surAppui={deconnecter}
            />
          </>
        }
      >
        <Text style={styles.dialogueTexte}>{l.deconnexionTexte}</Text>
      </DialogueConfirmation>
    </SafeAreaView>
  );
}

function Ligne(props: {
  readonly libelle: string;
  readonly aide?: string;
  readonly pastille?: string | undefined;
  readonly premiere: boolean;
  readonly surAppui: () => void;
}) {
  return (
    <Pressable
      onPress={props.surAppui}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.ligne,
        !props.premiere && styles.ligneSeparee,
        pressed && styles.ligneAppuyee,
      ]}
    >
      <View style={styles.ligneTexte}>
        <Text style={styles.ligneLibelle}>{props.libelle}</Text>
        {props.aide ? <Text style={styles.ligneAide}>{props.aide}</Text> : null}
      </View>
      {props.pastille ? (
        <View style={styles.pastille}>
          <Text style={styles.pastilleTexte}>{props.pastille}</Text>
        </View>
      ) : null}
      <IconeChevron taille={18} couleur={PALETTE.texteSecondaire} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PALETTE.fond },
  defilement: { padding: ESPACE.m, gap: ESPACE.l, paddingBottom: ESPACE.l },
  entete: { gap: ESPACE.xs },
  titre: { fontSize: 24, fontWeight: '700', color: PALETTE.texte },
  email: { fontSize: 15, color: PALETTE.texteSecondaire },
  section: { gap: ESPACE.s },
  sectionTitre: {
    fontSize: 13,
    fontWeight: '700',
    color: PALETTE.texteSecondaire,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  groupe: {
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    overflow: 'hidden',
  },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.s,
    minHeight: HAUTEUR_CONTROLE,
    paddingHorizontal: ESPACE.m,
    paddingVertical: ESPACE.s,
    backgroundColor: PALETTE.fond,
  },
  ligneSeparee: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: PALETTE.bordure },
  ligneAppuyee: { backgroundColor: PALETTE.fondBandeau },
  ligneTexte: { flex: 1, gap: 2 },
  ligneLibelle: { fontSize: 16, color: PALETTE.texte },
  ligneAide: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  pastille: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: PALETTE.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilleTexte: { color: PALETTE.texteInverse, fontSize: 12, fontWeight: '700' },
  sortie: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ESPACE.s,
    minHeight: HAUTEUR_CONTROLE,
    borderRadius: RAYONS.carte,
    borderWidth: 1.5,
    borderColor: PALETTE.danger,
  },
  sortieTexte: { fontSize: 16, fontWeight: '600', color: PALETTE.danger },
  dialogueTexte: { fontSize: 15, lineHeight: 22, color: PALETTE.texte },
});
