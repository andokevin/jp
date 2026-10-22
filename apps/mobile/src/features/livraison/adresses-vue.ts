/**
 * F3.3 — la logique pure du carnet et du formulaire (design §1, §2), à part
 * des composants : vitest ne charge pas React Native.
 */
import { address, phone } from '@jp/contracts';

import type { LibellesAdresses } from './libelles.js';

export type Puce = 'maison' | 'travail' | 'autre';

/** Le formulaire : la puce choisie et les chaînes brutes. */
export interface Formulaire extends address.SaisieAdresse {
  readonly puce: Puce;
}

const NOMS: Readonly<Record<Exclude<Puce, 'autre'>, string>> = {
  maison: address.LIBELLES_SUGGERES[0],
  travail: address.LIBELLES_SUGGERES[1],
};

/**
 * Le nom enregistré. Revue de design — les deux noms proposés sont stockés en
 * français, quelle que soit la langue de l'écran : la boutique lit « Maison »
 * sans connaître la langue de l'acheteuse ; l'affichage les retraduit.
 */
export const nomDe = (f: Pick<Formulaire, 'puce' | 'label'>): string =>
  f.puce === 'autre' ? f.label : NOMS[f.puce];

/** Le nom à afficher : « Maison » redevient « Trano » en malgache. */
export function nomAffiche(label: string, l: LibellesAdresses): string {
  if (label === NOMS.maison) return l.maison;
  if (label === NOMS.travail) return l.travail;
  return label;
}

/** Le formulaire rempli depuis une adresse existante, ou vide. */
export function formulaireDe(a?: address.Address | null): Formulaire {
  if (!a) return { puce: 'maison', label: '', neighborhood: '', landmarks: '', recipientPhone: '' };
  const puce: Puce =
    a.label === NOMS.maison ? 'maison' : a.label === NOMS.travail ? 'travail' : 'autre';
  return {
    puce,
    label: puce === 'autre' ? a.label : '',
    neighborhood: a.neighborhood,
    landmarks: a.landmarks ?? '',
    recipientPhone: a.recipientPhone ? address.grouperTelephone(a.recipientPhone) : '',
  };
}

/** Les champs fautifs, le nom compris tel qu'il sera envoyé. */
export const fautesDe = (f: Formulaire): readonly address.ChampAdresse[] =>
  address.champsFautifsAdresse({ ...f, label: nomDe(f) });

/** `POST` : les champs facultatifs vides ne partent pas. */
export function corpsCreation(f: Formulaire): address.AddressInput {
  const reperes = f.landmarks.trim();
  const numero = f.recipientPhone.trim();
  return {
    label: nomDe(f).trim(),
    neighborhood: f.neighborhood.trim(),
    ...(reperes ? { landmarks: reperes } : {}),
    ...(numero ? { recipientPhone: numero } : {}),
  };
}

/**
 * `PATCH` : seuls les champs changés ; un facultatif vidé part en `null`.
 * `null` si rien n'a changé — rien à envoyer.
 */
export function corpsModification(
  avant: address.Address,
  f: Formulaire,
): address.AddressPatch | null {
  const patch: {
    label?: string;
    neighborhood?: string;
    landmarks?: string | null;
    recipientPhone?: string | null;
  } = {};
  const nom = nomDe(f).trim();
  if (nom !== avant.label) patch.label = nom;
  const quartier = f.neighborhood.trim();
  if (quartier !== avant.neighborhood) patch.neighborhood = quartier;
  const reperes = f.landmarks.trim() || null;
  if (reperes !== avant.landmarks) patch.landmarks = reperes;
  const numero = f.recipientPhone.trim();
  const normalise = numero ? (phone.normaliserTelephone(numero) ?? numero) : null;
  if (normalise !== avant.recipientPhone) patch.recipientPhone = numero || null;
  return Object.keys(patch).length > 0 ? patch : null;
}

/** La ligne sous le bouton : « 3 adresses sur 10 », ou le carnet plein. */
export function ligneCompte(n: number, max: number, l: LibellesAdresses): string {
  const gabarit = n >= max ? l.plein : n === 1 ? l.compteUn : l.compte;
  return gabarit.replaceAll('{n}', String(n)).replaceAll('{max}', String(max));
}

/** Ajouter reste possible tant que le carnet n'est pas plein (RD-2). */
export const peutAjouter = (n: number, max: number): boolean => n < max;
