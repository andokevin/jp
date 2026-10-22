/**
 * F3.5 — « Frais de livraison » (spec §6) : une ligne par zone, un montant
 * ou rien. Enregistrer n'envoie que les zones changées.
 */
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { shipping } from '@jp/contracts';
import { ApiRequestFailed, Offline } from '@jp/identite';
import { SPACING, TYPOGRAPHY } from '@jp/ui';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { HAUTEUR_CONTROLE, PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import type { UseTarifs } from '../hooks/useTarifs.js';
import type { LibellesFrais } from '../libelles-frais.js';
import {
  enteteZone,
  fautives,
  grilleModifiee,
  indication,
  saisieDe,
  type Saisie,
} from '../tarifs-vue.js';

function messageDe(e: unknown, l: LibellesFrais): string {
  if (e instanceof Offline) return l.horsLigne;
  if (e instanceof ApiRequestFailed && e.body?.message) return e.body.message;
  return l.erreur;
}

export function EcranTarifs(props: {
  readonly l: LibellesFrais;
  readonly tarifs: UseTarifs;
  readonly surRetour: () => void;
}) {
  const { l } = props;
  const e = props.tarifs.etat;
  return (
    <PageVerification
      titre={l.titre}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      <Text style={styles.intro}>{l.intro}</Text>
      {e.etat === 'chargement' ? (
        <View style={styles.fantome} accessibilityState={{ busy: true }} />
      ) : e.etat === 'pret' ? (
        <Grille l={l} zones={e.grille.zones} tarifs={props.tarifs} />
      ) : (
        <View>
          {e.etat === 'erreur' ? <MessageErreur texte={l.erreur} /> : null}
          <Pressable
            onPress={props.tarifs.reessayer}
            accessibilityRole="button"
            style={styles.cible}
          >
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      )}
    </PageVerification>
  );
}

function Grille(props: {
  readonly l: LibellesFrais;
  readonly zones: readonly shipping.DeliveryZoneRate[];
  readonly tarifs: UseTarifs;
}) {
  const { l, zones } = props;
  const [saisie, setSaisie] = useState<Saisie>(() => saisieDe(zones));
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const occupe = useRef(false);
  const patch = grilleModifiee(zones, saisie);
  const erreurs = fautives(saisie);

  const enregistrer = async () => {
    if (!patch || occupe.current) return;
    occupe.current = true;
    setEnCours(true);
    setMessage(null);
    try {
      const r = await props.tarifs.enregistrer(patch);
      if (r !== null) {
        // Revue — seules les zones envoyées reprennent leur forme lue
        // (« 3000 » → « 3 000 ») : une autre zone touchée entre-temps garde
        // ce que la vendeuse y a tapé.
        const envoyees = new Set(patch.rates.map((x) => x.zoneId));
        setSaisie((s) => ({ ...s, ...saisieDe(r.zones.filter((z) => envoyees.has(z.zoneId))) }));
        setMessage({ texte: l.enregistre, erreur: false });
      }
    } catch (err) {
      setMessage({ texte: messageDe(err, l), erreur: true });
    } finally {
      occupe.current = false;
      setEnCours(false);
    }
  };

  return (
    <View>
      {zones.map((z) => {
        const texte = saisie[z.zoneId] ?? '';
        const aide = indication(texte, l);
        const fautif = erreurs.includes(z.zoneId);
        return (
          <View key={z.zoneId} style={styles.zone}>
            <View style={styles.ligne}>
              <Text style={styles.nom}>{enteteZone(z, l)}</Text>
              <View style={[styles.boite, fautif && styles.fautive]}>
                <TextInput
                  style={styles.saisie}
                  value={texte}
                  onChangeText={(s) => {
                    setMessage(null);
                    setSaisie((x) => ({ ...x, [z.zoneId]: s }));
                  }}
                  editable={!enCours}
                  keyboardType="number-pad"
                  accessibilityLabel={l.champ.replace('{zone}', z.name)}
                  // Revue — l'indication (erreur comprise) lue avec le champ.
                  {...(aide ? { accessibilityHint: aide } : {})}
                />
                <Text
                  style={styles.unite}
                  importantForAccessibility="no"
                  accessibilityElementsHidden
                >
                  Ar
                </Text>
              </View>
            </View>
            {z.fallback ? (
              <Text style={styles.aide}>{l.repliAide}</Text>
            ) : (
              <Pressable
                onPress={() => setOuverte(ouverte === z.zoneId ? null : z.zoneId)}
                accessibilityRole="button"
                accessibilityState={{ expanded: ouverte === z.zoneId }}
                style={styles.cible}
              >
                <Text style={styles.aide} numberOfLines={ouverte === z.zoneId ? undefined : 1}>
                  {z.neighborhoods.join(', ')}
                </Text>
                {ouverte === z.zoneId ? null : <Text style={styles.lien}>{l.voirQuartiers}</Text>}
              </Pressable>
            )}
            {aide ? (
              fautif ? (
                <MessageErreur texte={aide} />
              ) : (
                <Text style={styles.indication}>{aide}</Text>
              )
            ) : null}
          </View>
        );
      })}
      {message ? (
        message.erreur ? (
          <MessageErreur texte={message.texte} />
        ) : (
          <Text style={styles.indication} accessibilityLiveRegion="polite">
            {message.texte}
          </Text>
        )
      ) : null}
      <View style={styles.pied}>
        <BoutonPrincipal
          libelle={l.enregistrer}
          libelleAttente={l.enregistrement}
          enCours={enCours}
          actif={patch !== null && !enCours}
          surAppui={() => void enregistrer()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: {
    fontSize: TYPOGRAPHY.body.size,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    color: PALETTE.texteSecondaire,
    marginBottom: SPACING.m,
  },
  fantome: { height: 240, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  zone: {
    paddingVertical: SPACING.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: PALETTE.bordure,
  },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: SPACING.s },
  // Revue — capitales par le style : le lecteur d'écran lit le nom, pas un sigle.
  nom: {
    flex: 1,
    fontSize: 13,
    letterSpacing: 13 * 0.08,
    color: PALETTE.texte,
    textTransform: 'uppercase',
  },
  boite: {
    width: 130,
    height: HAUTEUR_CONTROLE,
    paddingHorizontal: 14,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  fautive: { borderColor: PALETTE.danger },
  saisie: { flex: 1, fontSize: 17, textAlign: 'right', color: PALETTE.texte },
  unite: { fontSize: 15, color: PALETTE.texteSecondaire },
  aide: {
    marginTop: SPACING.xs,
    fontSize: TYPOGRAPHY.small.size,
    lineHeight: TYPOGRAPHY.small.lineHeight,
    color: PALETTE.texteSecondaire,
  },
  indication: { marginTop: SPACING.xs, fontSize: TYPOGRAPHY.small.size, color: PALETTE.texte },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
  cible: { minHeight: 44, justifyContent: 'center' },
  pied: { marginTop: SPACING.l },
});
