/**
 * « Mon profil » — F0.5, design §1 à §5
 *
 * Un écran en sections, un bouton « Enregistrer » collé en bas. Tout ce qui se
 * décide vit dans `@jp/identite` (`profile-flow.ts`) ; cet écran ne fait que
 * dessiner l'état et trois choses proprement natives :
 *
 *   1. **aller à la section fautive** — défiler jusqu'à elle, donner le focus à
 *      son titre, l'annoncer ;
 *   2. **annoncer** ce qui ne se voit pas : enregistré, cinq couleurs au plus ;
 *   3. **retenir le départ** quand un brouillon n'est pas enregistré.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ScrollView,
} from 'react-native';
import { profile } from '@jp/contracts';
import {
  BUDGET_RANGES,
  budgetChoice,
  budgetLabel,
  canSave,
  invalidSections,
  isDirty,
  LABELS,
  MEASURE_KEYS,
  measureErrors,
  PROFILE_LABELS,
  sameProfile,
  type MeasureKey,
  type ProfileSection,
  type ScreenLanguage,
  type UseProfile,
} from '@jp/identite';
import { ariary, format } from '@jp/money';

import { BoutonTexte } from '../../../composants/boutons.js';
import { BoutonPrincipal, ChampTexte, MessageErreur } from '../../../composants/champs.js';
import { DialogueConfirmation } from '../../../composants/dialogue.js';
import { IconeAlerteCercle } from '../../../composants/icones.js';
import { ESPACE, PALETTE } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import { Echantillons, GrilleChoix, LignesRadio, Pastilles, Section } from '../composants/choix.js';
import { CartesSilhouettes } from '../composants/silhouettes.js';
import { POINTURES } from '../vue.js';

const formaterMontant = (n: number) => format(ariary(n));

const ETIQUETTE_MESURE = {
  poitrine: 'measureChest',
  taille: 'measureWaist',
  hanches: 'measureHips',
} as const satisfies Record<MeasureKey, string>;

export function EcranProfil({
  profil,
  langue,
  surRetour,
}: {
  readonly profil: UseProfile;
  readonly langue: ScreenLanguage;
  readonly surRetour: () => void;
}) {
  const { state } = profil;
  const t = PROFILE_LABELS[langue];
  const commun = LABELS[langue];

  // ── 1. Aller à la section fautive ─────────────────────────────────────────
  const defilement = useRef<ScrollView>(null);
  const positions = useRef<Partial<Record<ProfileSection, number>>>({});
  const titres = useRef<Partial<Record<ProfileSection, Text | null>>>({});
  const mesurer = (s: ProfileSection) => (e: LayoutChangeEvent) => {
    positions.current[s] = e.nativeEvent.layout.y;
  };
  const fautives = invalidSections(state);
  const { readNotice } = profil;

  useEffect(() => {
    if (state.notice !== 'invalid') return;
    const premiere = fautives[0];
    if (premiere) {
      defilement.current?.scrollTo({
        y: Math.max(0, (positions.current[premiere] ?? 0) - ESPACE.m),
      });
      const titre = titres.current[premiere];
      if (titre) AccessibilityInfo.sendAccessibilityEvent(titre, 'focus');
      AccessibilityInfo.announceForAccessibility(t.invalidSection);
    }
    readNotice();
  }, [state.notice, fautives, readNotice, t.invalidSection]);

  // ── 2. Annoncer ce qui ne se voit pas ─────────────────────────────────────
  const [couleursPleines, setCouleursPleines] = useState(false);
  const [enregistre, setEnregistre] = useState(false);
  useEffect(() => {
    if (state.notice === 'saved') {
      AccessibilityInfo.announceForAccessibility(t.saved);
      setEnregistre(true);
      readNotice();
    } else if (state.notice === 'colors-max') {
      AccessibilityInfo.announceForAccessibility(t.colorsMax);
      setCouleursPleines(true);
      readNotice();
    }
  }, [state.notice, readNotice, t.saved, t.colorsMax]);
  // Le message « 5 au plus » tombe dès que les couleurs changent.
  useEffect(() => setCouleursPleines(false), [state.draft.couleurs]);
  // « Profil enregistré » s'efface au premier changement suivant.
  const modifie = isDirty(state);
  useEffect(() => {
    if (modifie) setEnregistre(false);
  }, [modifie]);

  // ── 3. Retenir le départ ──────────────────────────────────────────────────
  const [quitter, setQuitter] = useState(false);
  const retour = useCallback(() => {
    if (modifie) setQuitter(true);
    else surRetour();
  }, [modifie, surRetour]);
  useEffect(() => {
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
      retour();
      return true;
    });
    return () => abonnement.remove();
  }, [retour]);

  const cadre = (enfants: React.ReactNode, pied?: React.ReactNode) => (
    <PageVerification
      titre={t.profileTitle}
      horsLigne={state.offline}
      texteHorsLigne={commun.offline}
      surRetour={retour}
      defilement={defilement}
      pied={pied}
    >
      {enfants}
    </PageVerification>
  );

  // ── Chargement, erreur ────────────────────────────────────────────────────
  if (state.server === null) {
    if (state.loadFailed) {
      return cadre(
        <View style={styles.erreur}>
          <MessageErreur texte={t.loadError} />
          <BoutonTexte texte={t.retry} surAppui={() => void profil.reload()} />
        </View>,
      );
    }
    return cadre(
      <View style={styles.squelette} accessibilityLabel={commun.waiting}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.blocGris} />
        ))}
      </View>,
    );
  }

  const { draft } = state;
  const erreursMesures = measureErrors(state);
  const choixBudget = budgetChoice(draft.budget);
  const lignesBudget = [
    ...BUDGET_RANGES.map((r, i) => ({
      cle: String(i),
      libelle: budgetLabel(langue, r, formaterMontant),
      coche: choixBudget === i,
    })),
    ...(choixBudget === 'custom' && draft.budget
      ? [
          {
            cle: 'custom',
            libelle: budgetLabel(langue, draft.budget, formaterMontant, true),
            coche: true,
          },
        ]
      : []),
  ];
  const refus = (s: ProfileSection) => (fautives.includes(s) ? t.invalidSection : null);
  const vide = sameProfile(state.server.profil, profile.EMPTY_PROFILE);

  const pied = (
    <View style={styles.pied}>
      {state.offline && modifie ? <Text style={styles.aidePied}>{t.offlineSave}</Text> : null}
      {enregistre ? (
        <Text style={styles.succes} accessibilityLiveRegion="polite">
          {t.saved}
        </Text>
      ) : null}
      {state.failure?.kind === 'other' ? (
        <MessageErreur texte={state.failure.message || t.saveError} />
      ) : null}
      <BoutonPrincipal
        libelle={t.save}
        libelleAttente={commun.waiting}
        enCours={state.saving}
        actif={canSave(state)}
        surAppui={() => void profil.save()}
      />
    </View>
  );

  return (
    <>
      {cadre(
        <>
          {/* 2.1 Identité, en lecture seule */}
          <View style={styles.identite}>
            <View style={styles.avatar}>
              <Text style={styles.initiale}>
                {(state.server.prenom ?? '?').trim().charAt(0).toUpperCase() || '?'}
              </Text>
            </View>
            <View style={styles.identiteTexte}>
              {state.server.prenom ? (
                <Text style={styles.prenom}>{state.server.prenom}</Text>
              ) : null}
              <Text style={styles.prive}>{t.profilePrivate}</Text>
            </View>
          </View>
          {vide ? <Text style={styles.vide}>{t.profileEmpty}</Text> : null}

          {/* 2.2 Tailles */}
          <Section
            ref={(r) => {
              titres.current.sizes = r;
            }}
            titre={t.sectionSizes}
            refus={refus('sizes')}
            surMesure={mesurer('sizes')}
          >
            <Text style={styles.sousTitre}>{t.sizeTop}</Text>
            <GrilleChoix
              groupe={t.sizeTop}
              valeurs={profile.SIZE_BANDS}
              choisie={draft.tailleHaut}
              colonnes={4}
              surAppui={(b) => profil.pickSize('tailleHaut', b)}
            />
            <Text style={styles.sousTitre}>{t.sizeBottom}</Text>
            <GrilleChoix
              groupe={t.sizeBottom}
              valeurs={profile.SIZE_BANDS}
              choisie={draft.tailleBas}
              colonnes={4}
              surAppui={(b) => profil.pickSize('tailleBas', b)}
            />
            <Text style={styles.sousTitre}>{t.sizeShoes}</Text>
            <GrilleChoix
              groupe={t.sizeShoes}
              valeurs={POINTURES}
              choisie={draft.pointure}
              colonnes={5}
              surAppui={profil.pickShoe}
            />
          </Section>

          {/* 2.3 Mesures */}
          <Section
            ref={(r) => {
              titres.current.measures = r;
            }}
            titre={t.sectionMeasures}
            aide={t.measuresHelp}
            refus={refus('measures')}
            surMesure={mesurer('measures')}
          >
            {MEASURE_KEYS.map((k) => (
              <View key={k}>
                <ChampTexte
                  label={t[ETIQUETTE_MESURE[k]]}
                  valeur={state.measureText[k]}
                  exemple=""
                  enErreur={erreursMesures.includes(k)}
                  surSaisie={(v) => profil.typeMeasure(k, v)}
                  onBlur={() => profil.blurMeasure(k)}
                  keyboardType="number-pad"
                  unite="cm"
                />
                {erreursMesures.includes(k) ? <MessageErreur texte={t.measureError} /> : null}
              </View>
            ))}
          </Section>

          {/* 2.4 Silhouette */}
          <Section
            ref={(r) => {
              titres.current.morphology = r;
            }}
            titre={t.sectionMorphology}
            refus={refus('morphology')}
            surMesure={mesurer('morphology')}
          >
            <CartesSilhouettes
              langue={langue}
              choisie={draft.morphologie}
              surAppui={profil.pickMorphology}
            />
          </Section>

          {/* 2.5 Budget */}
          <Section
            ref={(r) => {
              titres.current.budget = r;
            }}
            titre={t.sectionBudget}
            refus={refus('budget')}
            surMesure={mesurer('budget')}
          >
            <LignesRadio
              groupe={t.sectionBudget}
              lignes={lignesBudget}
              surAppui={(cle) => {
                // La ligne « personnalisée » se retire en la touchant, comme les autres.
                const r = cle === 'custom' ? draft.budget : BUDGET_RANGES[Number(cle)];
                if (r) profil.pickBudget(r);
              }}
            />
          </Section>

          {/* 2.6 Styles */}
          <Section
            ref={(r) => {
              titres.current.styles = r;
            }}
            titre={t.sectionStyles}
            refus={refus('styles')}
            surMesure={mesurer('styles')}
          >
            <Pastilles
              valeurs={profile.STYLES}
              choisies={draft.styles}
              libelle={(s) => t.styles[s]}
              surAppui={profil.toggleStyle}
            />
          </Section>

          {/* 2.7 Couleurs */}
          <Section
            ref={(r) => {
              titres.current.colors = r;
            }}
            titre={`${t.sectionColors} · ${t.colorsMax}`}
            refus={refus('colors')}
            surMesure={mesurer('colors')}
          >
            <Echantillons langue={langue} choisies={draft.couleurs} surAppui={profil.toggleColor} />
            {couleursPleines ? (
              <View style={styles.plein}>
                <IconeAlerteCercle taille={16} couleur={PALETTE.texteSecondaire} />
                <Text style={styles.aidePied}>{t.colorsMax}</Text>
              </View>
            ) : null}
          </Section>
        </>,
        pied,
      )}

      <DialogueConfirmation
        visible={quitter}
        titre={t.leaveTitle}
        icone={<IconeAlerteCercle taille={22} couleur={PALETTE.texte} />}
        surFermeture={() => setQuitter(false)}
        actions={
          <>
            <BoutonTexte texte={t.stay} surAppui={() => setQuitter(false)} />
            <BoutonTexte
              texte={t.leave}
              surAppui={() => {
                setQuitter(false);
                surRetour();
              }}
            />
          </>
        }
      >
        {null}
      </DialogueConfirmation>
    </>
  );
}

const styles = StyleSheet.create({
  identite: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m, marginTop: ESPACE.m },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: PALETTE.fondBandeau,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initiale: { fontSize: 22, fontWeight: '600', color: PALETTE.texte },
  identiteTexte: { flexShrink: 1, gap: 2 },
  prenom: { fontSize: 18, fontWeight: '600', color: PALETTE.texte },
  prive: { fontSize: 14, color: PALETTE.texteSecondaire },
  vide: { marginTop: ESPACE.m, fontSize: 15, lineHeight: 22, color: PALETTE.texteSecondaire },
  sousTitre: { marginTop: ESPACE.s, fontSize: 15, fontWeight: '600', color: PALETTE.texte },
  pied: { gap: ESPACE.s },
  aidePied: { flexShrink: 1, fontSize: 14, color: PALETTE.texteSecondaire },
  succes: { fontSize: 14, fontWeight: '600', color: PALETTE.succes },
  plein: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
  erreur: { marginTop: ESPACE.l, gap: ESPACE.m },
  squelette: { marginTop: ESPACE.l, gap: ESPACE.m },
  blocGris: { height: 96, borderRadius: 12, backgroundColor: PALETTE.fondBandeau },
});
