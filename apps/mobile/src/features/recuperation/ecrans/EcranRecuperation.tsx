/**
 * F0.3 — « Récupérer mon compte » (design §2 et §3)
 *
 * Le formulaire, puis « Demande reçue » avec le numéro et l'heure de réponse.
 * La règle de ce qui part est dans `@jp/identite` (`toRecoveryRequest`) : les
 * champs facultatifs mal remplis sont omis, pas bloquants.
 */
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  EMPTY_RECOVERY_FORM,
  Offline,
  RECOVERY_LABELS,
  LABELS,
  RecoveryClient,
  fill,
  toRecoveryRequest,
  type RecoveryForm,
  type ScreenLanguage,
} from '@jp/identite';
import { time } from '@jp/i18n';
import type { recovery } from '@jp/contracts';

import { PageAuth, Ressort } from '../../identite/composants/chrome.js';
import {
  Aide,
  BoutonPrincipal,
  ChampTexte,
  MessageErreur,
  Soutien,
  Titre,
} from '../../../composants/champs.js';
import { PALETTE, SERIF } from '../../../composants/theme.js';
import { useEconomie } from '../../../noyau/EconomieContexte.js';

export function EcranRecuperation(props: {
  readonly base: string;
  readonly langue: ScreenLanguage;
  readonly surRecue: (reponse: recovery.RecoveryAccepted, nouvelleAdresse: string) => void;
  readonly surSuivre: (numero: string) => void;
}) {
  const t = RECOVERY_LABELS[props.langue];
  const dataSaver = useEconomie().actif;
  const client = useMemo(
    () => new RecoveryClient({ base: props.base, language: props.langue, dataSaver }),
    [props.base, props.langue, dataSaver],
  );
  const [f, setF] = useState<RecoveryForm>(EMPTY_RECOVERY_FORM);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recue, setRecue] = useState<recovery.RecoveryAccepted | null>(null);
  const corps = toRecoveryRequest(f);
  const champ = (cle: keyof RecoveryForm) => (v: string) => {
    setErreur(null);
    setF((x) => ({ ...x, [cle]: v }));
  };

  const envoyer = async () => {
    if (corps === null || envoi) return;
    setEnvoi(true);
    try {
      const r = await client.request(corps);
      setRecue(r);
      props.surRecue(r, corps.newEmail);
    } catch (e) {
      setErreur(
        e instanceof Offline
          ? LABELS[props.langue].offline
          : ((e as { message?: string }).message ?? LABELS[props.langue].offline),
      );
    } finally {
      setEnvoi(false);
    }
  };

  if (recue) {
    return (
      <PageAuth horsLigne={false} texteHorsLigne="">
        <Titre texte={t.received} />
        <Text style={styles.numero}>{fill(t.file, { numero: recue.numero })}</Text>
        <Soutien>
          {fill(t.answerFrom, { time: time(new Date(recue.answerAt), props.langue) })}
        </Soutien>
        <Ressort />
        <BoutonPrincipal
          libelle={t.follow}
          libelleAttente={LABELS[props.langue].waiting}
          enCours={false}
          actif
          surAppui={() => props.surSuivre(recue.numero)}
        />
      </PageAuth>
    );
  }

  const avecMention = (libelle: string) => `${libelle} · ${t.optional}`;
  return (
    <PageAuth horsLigne={false} texteHorsLigne="">
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Titre texte={t.title} />
        <Soutien>{t.intro}</Soutien>
        <ChampTexte
          label={t.oldEmail}
          exemple="hanta@gmail.com"
          valeur={f.oldEmail}
          enErreur={false}
          surSaisie={champ('oldEmail')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          returnKeyType="next"
        />
        <ChampTexte
          label={t.newEmail}
          exemple="hanta.nouvelle@gmail.com"
          valeur={f.newEmail}
          enErreur={false}
          surSaisie={champ('newEmail')}
          keyboardType="email-address"
          autoCapitalize="none"
          returnKeyType="next"
        />
        <Aide texte={t.newEmailHelp} />
        <ChampTexte
          label={t.firstName}
          exemple="Hanta"
          valeur={f.firstName}
          enErreur={false}
          surSaisie={champ('firstName')}
          autoCapitalize="words"
          returnKeyType="next"
        />
        <ChampTexte
          label={avecMention(t.lastOrder)}
          exemple="robe wax bleue"
          valeur={f.lastOrder}
          enErreur={false}
          surSaisie={champ('lastOrder')}
          returnKeyType="next"
        />
        <Aide texte={t.lastOrderHelp} />
        <ChampTexte
          label={avecMention(t.amount)}
          exemple="50 000"
          unite="Ar"
          valeur={f.amount}
          enErreur={false}
          surSaisie={champ('amount')}
          keyboardType="number-pad"
          returnKeyType="next"
        />
        <Aide texte={t.amountHelp} />
        <ChampTexte
          label={avecMention(t.phone)}
          exemple="034 12 345 67"
          valeur={f.phone}
          enErreur={false}
          surSaisie={champ('phone')}
          keyboardType="phone-pad"
          autoComplete="tel"
          returnKeyType="done"
        />
        <View style={styles.carte}>
          <Text style={styles.carteTexte}>{t.freeze}</Text>
        </View>
        {erreur ? <MessageErreur texte={erreur} /> : null}
        <View style={styles.bas}>
          <BoutonPrincipal
            libelle={t.send}
            libelleAttente={LABELS[props.langue].waiting}
            enCours={envoi}
            actif={corps !== null}
            surAppui={() => void envoyer()}
          />
        </View>
      </ScrollView>
    </PageAuth>
  );
}

const styles = StyleSheet.create({
  numero: { fontFamily: SERIF, fontSize: 20, color: PALETTE.texte, marginTop: 8 },
  carte: {
    marginTop: 16,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
    backgroundColor: PALETTE.fondBandeau,
  },
  carteTexte: { fontSize: 14, lineHeight: 20, color: PALETTE.texte },
  bas: { marginTop: 24, marginBottom: 24 },
});
