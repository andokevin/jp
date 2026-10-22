/**
 * F6.3 / F6.4 — le signalement d'une commande, **même écran des deux côtés**.
 * Sans dossier, l'acheteuse voit le formulaire (motif, description, photos) ;
 * avec, les deux parties voient le fil : messages alignés selon l'auteur,
 * proposition de la boutique mise en avant, « C'est réglé » pour l'acheteuse.
 * Aucune phrase ne laisse croire que JP rembourse ou arbitre (RB12).
 */
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { dispute } from '@jp/contracts';

import { BoutonPrincipal, MessageErreur } from '../../../composants/champs.js';
import { PALETTE, RAYONS } from '../../../composants/theme.js';
import { PageVerification } from '../../verification/composants/cadre.js';
import type { UseSignalement } from '../hooks/useSignalement.js';
import type { LibellesLitige } from '../libelles.js';
import { erreurLitige, mentionDossier, saisieOuverture } from '../vue.js';

export function EcranSignalement(props: {
  readonly l: LibellesLitige;
  readonly s: UseSignalement;
  readonly date: (iso: string) => string;
  readonly surPhotos: () => void;
  readonly surRetour: () => void;
}) {
  const { l, s } = props;
  const e = s.etat;
  return (
    <PageVerification
      titre={e.etat === 'pret' && e.dossier ? l.entreeSuivi : l.titre}
      horsLigne={e.etat === 'horsLigne'}
      texteHorsLigne={l.horsLigne}
      surRetour={props.surRetour}
    >
      {e.etat === 'chargement' ? (
        <View style={styles.fantome} accessibilityState={{ busy: true }} />
      ) : e.etat === 'erreur' || e.etat === 'horsLigne' ? (
        <View>
          {e.etat === 'erreur' ? <MessageErreur texte={l.erreur} /> : null}
          <Pressable onPress={s.reessayer} accessibilityRole="button" style={styles.cible}>
            <Text style={styles.lien}>{l.reessayer}</Text>
          </Pressable>
        </View>
      ) : e.dossier ? (
        <Fil {...props} d={e.dossier} />
      ) : (
        <Formulaire {...props} />
      )}
      {s.erreur ? <MessageErreur texte={erreurLitige(s.erreur, l)} /> : null}
    </PageVerification>
  );
}

function Vignettes(props: {
  readonly photos: readonly string[];
  readonly surRetirer?: (apercu: string) => void;
}) {
  if (props.photos.length === 0) return null;
  return (
    <View style={styles.vignettes}>
      {props.photos.map((p) => (
        <Pressable
          key={p}
          onPress={props.surRetirer ? () => props.surRetirer?.(p) : undefined}
          accessibilityRole={props.surRetirer ? 'button' : 'image'}
        >
          <Image source={{ uri: p }} style={styles.vignette} />
        </Pressable>
      ))}
    </View>
  );
}

function Formulaire(props: {
  readonly l: LibellesLitige;
  readonly s: UseSignalement;
  readonly surPhotos: () => void;
}) {
  const { l, s } = props;
  const pret = saisieOuverture(s.motif, s.description, []) !== null;
  return (
    <View style={styles.colonne}>
      <View style={styles.information}>
        <Text style={styles.texte}>{l.information}</Text>
      </View>
      <Text style={styles.titre} accessibilityRole="header">
        {l.question}
      </Text>
      <View accessibilityRole="radiogroup" style={styles.colonne}>
        {dispute.DISPUTE_REASONS.map((m) => {
          const choisi = s.motif === m;
          return (
            <Pressable
              key={m}
              onPress={() => s.choisirMotif(m)}
              accessibilityRole="radio"
              accessibilityState={{ checked: choisi }}
              style={[styles.motif, choisi && styles.motifChoisi]}
            >
              <Text style={[styles.texte, choisi && styles.fort]}>{l.motifs[m]}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.petit}>{l.photosAide}</Text>
      <Vignettes photos={s.photos} surRetirer={s.retirerPhoto} />
      {s.photos.length < dispute.DISPUTE_PHOTOS_MAX ? (
        <Pressable onPress={props.surPhotos} accessibilityRole="button" style={styles.ajout}>
          <Text style={styles.lien}>{l.ajouterPhoto}</Text>
        </Pressable>
      ) : null}
      <Text style={styles.petit}>{l.descriptionAide}</Text>
      <TextInput
        style={styles.zone}
        value={s.description}
        onChangeText={s.saisirDescription}
        placeholder={l.description}
        placeholderTextColor={PALETTE.texteSecondaire}
        accessibilityLabel={l.description}
        maxLength={dispute.DISPUTE_TEXT_MAX}
        multiline
        textAlignVertical="top"
      />
      <BoutonPrincipal
        libelle={l.envoyer}
        libelleAttente={l.envoi}
        enCours={s.enCours}
        actif={pret && !s.enCours}
        surAppui={() => void s.ouvrir()}
      />
      <Text style={[styles.petit, styles.centre]}>{l.pied}</Text>
    </View>
  );
}

function Fil(props: {
  readonly l: LibellesLitige;
  readonly s: UseSignalement;
  readonly d: dispute.Dispute;
  readonly date: (iso: string) => string;
  readonly surPhotos: () => void;
}) {
  const { l, s, d } = props;
  const ouvert = d.status !== 'resolved';
  const derniereProposition = [...d.messages].reverse().find((m) => m.kind === 'proposition');
  return (
    <View style={styles.colonne}>
      <View style={styles.carte}>
        <Text style={styles.titre}>
          {l.motifs[d.reason]} · {l.statuts[d.status]}
        </Text>
        <Text style={styles.petit}>{mentionDossier(d, l, props.date)}</Text>
      </View>

      {d.messages.map((m) => (
        <View
          key={m.id}
          style={[
            styles.bulle,
            m.mine ? styles.bulleMoi : styles.bulleAutre,
            m.kind === 'proposition' && styles.bulleProposition,
          ]}
        >
          {m.kind === 'proposition' ? <Text style={styles.etiquette}>{l.proposition}</Text> : null}
          <Text style={styles.texte} selectable>
            {m.text}
          </Text>
          <Vignettes photos={m.photos.map((p) => p.list)} />
          {m.kind === 'proposition' ? <Text style={styles.heure}>{l.parLaBoutique}</Text> : null}
          <Text style={styles.heure}>{props.date(m.at)}</Text>
        </View>
      ))}

      {ouvert && d.role === 'buyer' && derniereProposition ? (
        <BoutonPrincipal
          libelle={l.cestRegle}
          libelleAttente={l.envoi}
          enCours={s.enCours}
          actif={!s.enCours}
          surAppui={() => void s.resoudre(d.id)}
        />
      ) : null}

      {ouvert ? (
        <View style={styles.colonne}>
          <Vignettes photos={s.photos} surRetirer={s.retirerPhoto} />
          <TextInput
            style={styles.zone}
            value={s.brouillon}
            onChangeText={s.saisirBrouillon}
            placeholder={l.votreMessage}
            placeholderTextColor={PALETTE.texteSecondaire}
            accessibilityLabel={l.votreMessage}
            maxLength={dispute.DISPUTE_TEXT_MAX}
            multiline
            textAlignVertical="top"
          />
          <View style={styles.rangee}>
            {s.photos.length < dispute.DISPUTE_PHOTOS_MAX ? (
              <Pressable onPress={props.surPhotos} accessibilityRole="button" style={styles.cible}>
                <Text style={styles.lien}>{l.ajouterPhoto}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => void s.ecrire(d.id, false)}
              disabled={s.enCours || s.brouillon.trim() === ''}
              accessibilityRole="button"
              style={[styles.envoyer, (s.enCours || s.brouillon.trim() === '') && styles.eteint]}
            >
              <Text style={styles.envoyerTexte}>{l.envoyerMessage}</Text>
            </Pressable>
          </View>
          {d.role === 'shop' ? (
            <Pressable
              onPress={() => void s.ecrire(d.id, true)}
              disabled={s.enCours || s.brouillon.trim() === ''}
              accessibilityRole="button"
              style={styles.cible}
            >
              <Text style={[styles.lien, styles.centre]}>{l.proposer}</Text>
            </Pressable>
          ) : null}
          {d.role === 'buyer' && !derniereProposition ? (
            <Pressable
              onPress={() => void s.resoudre(d.id)}
              disabled={s.enCours}
              accessibilityRole="button"
              style={styles.cible}
            >
              <Text style={[styles.lien, styles.centre]}>{l.cestRegle}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.petit, styles.centre]}>{l.clos}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { gap: 12 },
  rangee: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  information: { padding: 14, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  carte: {
    gap: 6,
    padding: 14,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  titre: { fontSize: 17, fontWeight: '700', color: PALETTE.texte },
  texte: { fontSize: 15, lineHeight: 21, color: PALETTE.texte },
  fort: { fontWeight: '700' },
  petit: { fontSize: 13, lineHeight: 18, color: PALETTE.texteSecondaire },
  centre: { textAlign: 'center' },
  motif: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  motifChoisi: { borderColor: PALETTE.action },
  vignettes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vignette: { width: 72, height: 72, borderRadius: RAYONS.carte },
  ajout: {
    minHeight: 72,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: PALETTE.bordure,
  },
  zone: {
    minHeight: 96,
    padding: 12,
    fontSize: 15,
    color: PALETTE.texte,
    borderRadius: RAYONS.champ,
    borderWidth: 1,
    borderColor: PALETTE.bordure,
  },
  bulle: { maxWidth: '88%', gap: 6, padding: 12, borderRadius: RAYONS.carte },
  bulleMoi: { alignSelf: 'flex-end', backgroundColor: PALETTE.fondIdentite },
  bulleAutre: { alignSelf: 'flex-start', backgroundColor: PALETTE.fondBandeau },
  bulleProposition: { borderWidth: 2, borderColor: PALETTE.action },
  etiquette: { fontSize: 12, fontWeight: '700', color: PALETTE.action, textTransform: 'uppercase' },
  heure: { fontSize: 12, color: PALETTE.texteSecondaire },
  envoyer: {
    minHeight: 48,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: RAYONS.pilule,
    backgroundColor: PALETTE.action,
  },
  envoyerTexte: { fontSize: 15, fontWeight: '700', color: PALETTE.texteInverse },
  eteint: { opacity: 0.5 },
  fantome: { height: 320, borderRadius: RAYONS.carte, backgroundColor: PALETTE.fondBandeau },
  cible: { minHeight: 48, justifyContent: 'center' },
  lien: { fontSize: 15, fontWeight: '600', color: PALETTE.action },
});
