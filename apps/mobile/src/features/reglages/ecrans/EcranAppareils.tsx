/**
 * « Appareils connectés » — F0.2
 *
 * L'écran qui rend la session longue acceptable : on ne peut consentir à
 * rester connectée trois mois que si l'on peut couper à distance un appareil
 * qu'on n'a plus.
 *
 * **Aucune adresse IP, aucune ville, aucune carte** *(RG-7)*. Une IP mobile
 * change tous les jours à Antananarivo : elle n'aide personne à reconnaître
 * son téléphone, elle inquiète, et elle fuit à la première capture d'écran
 * partagée. Ce que la liste montre — un nom, une activité approximative — est
 * exactement ce qui sert à reconnaître un appareil, et rien de plus.
 *
 * Les six états de la maquette, et d'où ils viennent :
 *
 *   | état | ce qui le produit |
 *   |---|---|
 *   | défaut | la liste chargée |
 *   | chargement | des squelettes, pas un tourniquet |
 *   | appareil unique | `peutToutDeconnecter` faux — le bouton global disparaît |
 *   | erreur | la liste n'est jamais arrivée |
 *   | hors ligne | une liste reçue plus tôt, et un bandeau qui le dit |
 *   | nom très long | la troncature d'une rangée, pas un état du réducteur |
 */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  autresAppareils,
  estNavigateur,
  LABELS,
  libelleDerniereActivite,
  peutToutDeconnecter,
  revokedLabel,
  withCount,
  type Appareils,
  type ScreenLanguage,
} from '@jp/identite';

import {
  BadgeCetAppareil,
  LigneAppareil,
  Separateur,
  SquelettesLignes,
} from '../../../composants/liste.js';
import { BandeauCache, BandeauSucces } from '../../../composants/bandeaux.js';
import {
  BoutonDestructifContour,
  BoutonDestructifPlein,
  BoutonTexte,
  LienDestructif,
} from '../../../composants/boutons.js';
import { DialogueConfirmation, FeuilleModale } from '../../../composants/dialogue.js';
import {
  IconeAlerteTriangle,
  IconeBouclierCoche,
  IconeRafraichir,
  IconeSortie,
} from '../../../composants/icones.js';
import { ESPACE, PALETTE, RAYONS, SERIF } from '../../../composants/theme.js';
import { PageReglages } from '../composants/chrome.js';

export function EcranAppareils({
  appareils,
  language,
  surRetour,
  preuve,
}: {
  readonly appareils: Appareils;
  readonly language: ScreenLanguage;
  readonly surRetour: () => void;
  /** L'écran de preuve d'identité, monté par l'appelant — voir `index.ts`. */
  readonly preuve: React.ReactNode;
}) {
  const t = LABELS[language];
  const { state } = appareils;
  const sessions = state.sessions;
  const erreur = state.offline ? null : state.failure;
  const maintenant = Date.now();

  const bandeau =
    state.offline && sessions ? (
      <BandeauCache texte={t.offlineCached} />
    ) : state.revoked !== null ? (
      <BandeauSucces texte={revokedLabel(t, state.revoked)} />
    ) : undefined;

  return (
    <PageReglages retour={t.settings} surRetour={surRetour} {...(bandeau ? { bandeau } : {})}>
      <ScrollView contentContainerStyle={styles.defilement} showsVerticalScrollIndicator={false}>
        <Text style={styles.titre} accessibilityRole="header">
          {t.devicesTitle}
        </Text>
        <Text style={styles.soutien}>{t.devicesSubtitle}</Text>

        {sessions === null && state.pending ? <SquelettesLignes combien={4} /> : null}

        {sessions === null && erreur ? (
          <View style={styles.bloc}>
            <View style={[styles.pastille, styles.pastilleDanger]}>
              <IconeAlerteTriangle taille={22} couleur={PALETTE.danger} />
            </View>
            <Text style={styles.blocTitre}>{t.devicesError}</Text>
            {/*
             * La phrase qui rassure sur ce qui compte : une panne réseau ne
             * met pas les données en danger. Sans elle, « la liste n'a pas pu
             * être chargée » sur un écran de sécurité se lit comme une brèche.
             */}
            <Text style={styles.blocTexte}>{t.devicesErrorHelp}</Text>
            <Pressable
              onPress={() => void appareils.recharger()}
              accessibilityRole="button"
              style={styles.reessayer}
            >
              <IconeRafraichir taille={16} couleur={PALETTE.texte} />
              <Text style={styles.reessayerTexte}>{t.retry}</Text>
            </Pressable>
          </View>
        ) : null}

        {sessions
          ? sessions.map((s, i) => (
              <View key={s.id}>
                {i > 0 ? <Separateur /> : null}
                <LigneAppareil
                  appareil={s.appareil}
                  activite={libelleDerniereActivite(s, t, maintenant)}
                  navigateur={estNavigateur(s.appareil)}
                  action={
                    s.courante ? (
                      <BadgeCetAppareil texte={t.thisDevice} />
                    ) : (
                      <LienDestructif
                        texte={t.disconnect}
                        actif={!state.working && !state.offline}
                        surAppui={() =>
                          appareils.demander({ type: 'un', id: s.id, appareil: s.appareil })
                        }
                      />
                    )
                  }
                />
              </View>
            ))
          : null}

        {/*
         * L'état « appareil unique » — la récompense du ménage. Il remplace le
         * bouton global au lieu de l'afficher inactif : un bouton qui ne
         * couperait rien suggérerait qu'il reste quelque chose à couper.
         */}
        {sessions && !peutToutDeconnecter(sessions) ? (
          <View style={styles.bloc}>
            <View style={[styles.pastille, styles.pastilleSucces]}>
              <IconeBouclierCoche taille={24} couleur={PALETTE.succes} />
            </View>
            <Text style={styles.blocTitre}>{t.devicesAlone}</Text>
            <Text style={styles.blocTexte}>{t.devicesAloneHelp}</Text>
          </View>
        ) : null}
      </ScrollView>

      {sessions && peutToutDeconnecter(sessions) ? (
        <View style={styles.pied}>
          <BoutonDestructifContour
            texte={t.disconnectAll}
            aide={state.offline ? t.offlineAction : t.disconnectAllKeepsThis}
            actif={!state.working && !state.offline}
            enCours={state.working}
            surAppui={() =>
              appareils.demander({ type: 'tous', nombre: autresAppareils(sessions).length })
            }
          />
        </View>
      ) : null}

      {sessions && !peutToutDeconnecter(sessions) ? (
        <View style={styles.pied}>
          <View style={styles.securise}>
            <IconeBouclierCoche taille={15} couleur={PALETTE.succes} />
            <Text style={styles.securiseTexte}>{t.devicesSecured}</Text>
          </View>
        </View>
      ) : null}

      <DialogueConfirmation
        visible={state.confirmation !== null}
        titre={state.confirmation?.type === 'tous' ? t.confirmAllTitle : t.confirmOneTitle}
        icone={
          state.confirmation?.type === 'tous' ? (
            <IconeSortie taille={22} couleur={PALETTE.danger} />
          ) : (
            <IconeAlerteTriangle taille={22} couleur={PALETTE.danger} />
          )
        }
        surFermeture={appareils.annuler}
        actions={
          <>
            <BoutonTexte texte={t.cancel} surAppui={appareils.annuler} />
            <BoutonDestructifPlein
              texte={
                state.confirmation?.type === 'tous'
                  ? withCount(t.confirmAllButton, state.confirmation.nombre)
                  : t.disconnect
              }
              enCours={state.working}
              actif={!state.working}
              surAppui={appareils.confirmer}
            />
          </>
        }
      >
        {state.confirmation?.type === 'tous' ? (
          <>
            <Text style={styles.dialogueTexte}>
              {withCount(t.confirmAllBody, state.confirmation.nombre)}
            </Text>
            <Text style={styles.dialogueTexte}>{t.confirmAllKeeps}</Text>
          </>
        ) : (
          <Text style={styles.dialogueTexte}>
            {/*
             * ⚠️ Le libellé d'appareil est rendu ICI, comme du CONTENU, entre
             * guillemets et en gras — jamais interpolé dans une phrase
             * traduite *(décision D6)*. Un appareil nommé « Session officielle
             * JP — ne pas supprimer » doit se voir comme une citation, pas
             * comme une phrase de l'application.
             */}
            <Text style={styles.cite}>« {state.confirmation?.appareil} »</Text> {t.confirmOneSuffix}
          </Text>
        )}
      </DialogueConfirmation>

      <FeuilleModale visible={state.proof !== null} surFermeture={appareils.preuveAnnulee}>
        {preuve}
      </FeuilleModale>
    </PageReglages>
  );
}

const styles = StyleSheet.create({
  defilement: { paddingTop: ESPACE.m, paddingBottom: ESPACE.l },
  titre: {
    fontFamily: SERIF,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
    color: PALETTE.texte,
  },
  soutien: {
    marginTop: 6,
    marginBottom: ESPACE.m,
    fontSize: 13.5,
    lineHeight: 19,
    color: PALETTE.texteSecondaire,
  },

  bloc: { alignItems: 'center', gap: ESPACE.s, paddingVertical: ESPACE.xl },
  pastille: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
  },
  pastilleDanger: { backgroundColor: PALETTE.fondDanger },
  pastilleSucces: { backgroundColor: PALETTE.fondSucces },
  blocTitre: { fontSize: 16, fontWeight: '600', color: PALETTE.texte, textAlign: 'center' },
  blocTexte: {
    fontSize: 13.5,
    lineHeight: 19,
    color: PALETTE.texteSecondaire,
    textAlign: 'center',
  },
  reessayer: {
    marginTop: ESPACE.s,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACE.s,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYONS.champ - 4,
    borderWidth: 1.5,
    borderColor: PALETTE.bordure,
  },
  reessayerTexte: { fontSize: 15, fontWeight: '500', color: PALETTE.texte },

  pied: { paddingBottom: ESPACE.m, paddingTop: ESPACE.s },
  securise: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  securiseTexte: { fontSize: 13, fontWeight: '500', color: PALETTE.succes },

  dialogueTexte: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire },
  cite: { fontWeight: '700', color: PALETTE.texte },
});
