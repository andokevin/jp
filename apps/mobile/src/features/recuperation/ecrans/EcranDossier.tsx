/**
 * F0.3 — le suivi d'un dossier (design §4) : en attente, acceptée (code sur
 * la nouvelle adresse, puis session), refusée (motif + pas de recours),
 * annulée. Le refus n'est pas rouge : c'est une décision, pas une faute.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import {
  LABELS,
  Offline,
  RECOVERY_LABELS,
  RecoveryClient,
  fill,
  type ScreenLanguage,
} from '@jp/identite';
import { time } from '@jp/i18n';
import type { auth, recovery } from '@jp/contracts';

import { PageAuth, Ressort } from '../../identite/composants/chrome.js';
import {
  BoutonPrincipal,
  ChampTexte,
  MessageErreur,
  Soutien,
  Titre,
} from '../../../composants/champs.js';
import { PALETTE, SERIF } from '../../../composants/theme.js';
import { useEconomie } from '../../../noyau/EconomieContexte.js';

export function EcranDossier(props: {
  readonly base: string;
  readonly langue: ScreenLanguage;
  readonly numero: string;
  /** L'adresse de la demande, si l'appareil la connaît — pour « Recevez un code sur … ». */
  readonly nouvelleAdresse: string | null;
  readonly surSession: (session: auth.SessionResponse) => void;
  readonly surCreerCompte: () => void;
  /** Après une expiration : refaire une demande. */
  readonly surNouvelle: () => void;
  /** Un état final (refusée, expirée, confirmée) : le dossier n'a plus à être suivi. */
  readonly surFin: () => void;
}) {
  const t = RECOVERY_LABELS[props.langue];
  const tl = LABELS[props.langue];
  const dataSaver = useEconomie().actif;
  const client = useMemo(
    () => new RecoveryClient({ base: props.base, language: props.langue, dataSaver }),
    [props.base, props.langue, dataSaver],
  );
  const [etat, setEtat] = useState<recovery.RecoveryStatusResponse | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [codeEnvoye, setCodeEnvoye] = useState(false);
  const [code, setCode] = useState('');

  const message = useCallback(
    (e: unknown) =>
      e instanceof Offline ? tl.offline : ((e as { message?: string }).message ?? tl.offline),
    [tl.offline],
  );

  const { surFin } = props;
  const charger = useCallback(async () => {
    setErreur(null);
    try {
      const e = await client.status(props.numero);
      setEtat(e);
      // Un état final : « Suivre ma demande » n'a plus à s'afficher.
      if (e.status === 'rejected' || e.status === 'expired' || e.status === 'confirmed') surFin();
    } catch (e) {
      setErreur(message(e));
    }
  }, [client, props.numero, message, surFin]);

  useEffect(() => {
    void charger();
  }, [charger]);

  const agir = async (action: () => Promise<void>) => {
    if (enCours) return;
    setEnCours(true);
    setErreur(null);
    try {
      await action();
    } catch (e) {
      setErreur(message(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <PageAuth horsLigne={false} texteHorsLigne="">
      <Titre texte={t.title} />
      <Text style={styles.numero}>{fill(t.file, { numero: props.numero })}</Text>

      {etat?.status === 'pending' ? (
        <>
          <Soutien>
            {`${t.pending} ${fill(t.answerFrom, { time: time(new Date(etat.answerAt), props.langue) })}.`}
          </Soutien>
          <Pressable onPress={() => void charger()} accessibilityRole="button" style={styles.lien}>
            <Text style={styles.lienTexte}>{t.refresh}</Text>
          </Pressable>
        </>
      ) : null}

      {etat?.status === 'rejected' ? (
        <>
          <Text style={styles.texte}>{etat.reason}</Text>
          <Text style={styles.secondaire}>{t.noAppeal}</Text>
          <Pressable onPress={props.surCreerCompte} accessibilityRole="link" style={styles.lien}>
            <Text style={styles.lienTexte}>{t.createAccount}</Text>
          </Pressable>
        </>
      ) : null}

      {etat?.status === 'expired' ? (
        <>
          <Text style={styles.texte}>{t.expired}</Text>
          <Pressable onPress={props.surNouvelle} accessibilityRole="link" style={styles.lien}>
            <Text style={styles.lienTexte}>{t.title}</Text>
          </Pressable>
        </>
      ) : null}

      {etat?.status === 'confirmed' ? <Text style={styles.texte}>{t.confirmed}</Text> : null}

      {etat?.status === 'accepted' ? (
        <>
          <Soutien>{fill(t.accepted, { email: props.nouvelleAdresse ?? '…' })}</Soutien>
          {codeEnvoye ? (
            <>
              <ChampTexte
                label={tl.screen2Label}
                exemple="123456"
                valeur={code}
                enErreur={false}
                surSaisie={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
              />
              {/* Un code expiré ou épuisé ne doit pas laisser la personne sans issue. */}
              <Pressable
                onPress={() => void agir(async () => client.sendCode(props.numero))}
                accessibilityRole="button"
                style={styles.lien}
              >
                <Text style={styles.lienTexte}>{t.resendCode}</Text>
              </Pressable>
            </>
          ) : null}
        </>
      ) : null}

      {erreur ? <MessageErreur texte={erreur} /> : null}
      <Ressort />

      {etat?.status === 'accepted' ? (
        codeEnvoye ? (
          <BoutonPrincipal
            libelle={tl.screen2Button}
            libelleAttente={tl.waiting}
            enCours={enCours}
            actif={code.length === 6}
            surAppui={() =>
              void agir(async () => props.surSession(await client.confirm(props.numero, code)))
            }
          />
        ) : (
          <BoutonPrincipal
            libelle={t.getCode}
            libelleAttente={tl.waiting}
            enCours={enCours}
            actif
            surAppui={() =>
              void agir(async () => {
                await client.sendCode(props.numero);
                setCodeEnvoye(true);
              })
            }
          />
        )
      ) : null}
    </PageAuth>
  );
}

const styles = StyleSheet.create({
  numero: { fontFamily: SERIF, fontSize: 20, color: PALETTE.texte, marginTop: 8 },
  texte: { fontSize: 16, lineHeight: 24, color: PALETTE.texte, marginTop: 16 },
  secondaire: { fontSize: 14, lineHeight: 20, color: PALETTE.texteSecondaire, marginTop: 8 },
  lien: { minHeight: 48, justifyContent: 'center' },
  lienTexte: { fontSize: 16, color: PALETTE.action, textDecorationLine: 'underline' },
});
