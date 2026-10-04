/**
 * F0.14 (D4, R-O1) — les plafonds OTP, lus dans `setting`, repli sur le
 * contrat, gardés 60 s en mémoire.
 */
import { createHash } from 'node:crypto';
import { auth } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import type { RegleNommee } from '../../plateforme/debit.js';

export interface ParametresOtp {
  readonly ttlS: number;
  readonly maxParMinute: number;
  readonly maxParHeure: number;
  readonly maxParJour: number;
  readonly maxParIp10min: number;
  readonly maxTentatives: number;
}

/** Les clés de `setting` — les noms du mini-plan (§3). */
export const CLES_PARAMETRES_OTP = {
  ttlS: 'otp_ttl_s',
  maxParMinute: 'otp_max_par_minute',
  maxParHeure: 'otp_max_par_heure',
  maxParJour: 'otp_max_par_jour',
  maxParIp10min: 'otp_max_par_ip_10min',
  maxTentatives: 'otp_max_tentatives',
} as const satisfies Record<keyof ParametresOtp, string>;

/** Le repli : les valeurs du contrat, celles que la migration a posées. */
export const PARAMETRES_OTP_DEFAUT: ParametresOtp = {
  ttlS: auth.OTP_TTL_SECONDS,
  maxParMinute: auth.OTP_RATE_LIMITS.perMinute,
  maxParHeure: auth.OTP_RATE_LIMITS.perHour,
  maxParJour: auth.OTP_RATE_LIMITS.perDay,
  maxParIp10min: auth.OTP_RATE_LIMITS.perIp10Min,
  maxTentatives: auth.OTP_MAX_ATTEMPTS,
};

/** 60 s : un changement de seuil vaut en une minute, sans une requête par demande de code. */
export const DUREE_CACHE_PARAMETRES_MS = 60_000;

let cache: { readonly lu: number; readonly valeurs: ParametresOtp } | null = null;

/**
 * Les seuils en vigueur. Une ligne absente ou illisible retombe sur le
 * défaut CLÉ PAR CLÉ : un seul paramètre abîmé ne doit pas faire oublier les
 * cinq autres. (Le CHECK `setting_otp_entier_positif` rend le cas rare.)
 */
export async function parametresOtp(
  db: PrismaClient,
  maintenant: number = Date.now(),
): Promise<ParametresOtp> {
  if (cache && maintenant - cache.lu < DUREE_CACHE_PARAMETRES_MS) return cache.valeurs;
  const lignes = await db.setting.findMany({
    where: { cle: { in: Object.values(CLES_PARAMETRES_OTP) } },
    select: { cle: true, valeur: true },
  });
  const lu = new Map(lignes.map((l) => [l.cle, l.valeur]));
  const valeurs = Object.fromEntries(
    (Object.keys(CLES_PARAMETRES_OTP) as (keyof ParametresOtp)[]).map((champ) => {
      const n = Number(lu.get(CLES_PARAMETRES_OTP[champ]));
      return [champ, Number.isInteger(n) && n > 0 ? n : PARAMETRES_OTP_DEFAUT[champ]];
    }),
  ) as unknown as ParametresOtp;
  cache = { lu: maintenant, valeurs };
  return valeurs;
}

/** Pour les tests, et pour un futur « appliquer maintenant » du back-office. */
export function oublierParametresOtp(): void {
  cache = null;
}

const MINUTE = 60_000;

/**
 * RD-2 — les quatre règles, dans l'ordre IP → jour → heure → minute : le
 * refus le plus large d'abord, pour ne pas dire par la granularité du refus
 * qu'une adresse est connue. Les clés portent l'EMPREINTE de l'adresse (RD-5).
 */
export function reglesOtp(p: ParametresOtp, email: string, ip: string): readonly RegleNommee[] {
  const e = empreinteAdresse(email);
  return [
    {
      nom: 'ip',
      cle: `otp:ip:${reseauIp(ip)}`,
      regle: { max: p.maxParIp10min, fenetreMs: 10 * MINUTE },
    },
    {
      nom: 'jour',
      cle: `otp:jour:${e}`,
      regle: { max: p.maxParJour, fenetreMs: 24 * 60 * MINUTE },
    },
    { nom: 'heure', cle: `otp:heure:${e}`, regle: { max: p.maxParHeure, fenetreMs: 60 * MINUTE } },
    { nom: 'minute', cle: `otp:minute:${e}`, regle: { max: p.maxParMinute, fenetreMs: MINUTE } },
  ];
}

/**
 * La portée d'une adresse IP pour le plafond : l'adresse IPv4 entière, le
 * préfixe /64 en IPv6 — un opérateur attribue un /64 à UN abonné, qui peut en
 * tirer des milliards d'adresses ; compter par adresse ne bornerait rien.
 */
export function reseauIp(ip: string): string {
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (v4) return v4[1]!;
  if (!ip.includes(':')) return ip;
  const [tete = '', queue = ''] = ip.toLowerCase().split('::');
  const debut = tete ? tete.split(':') : [];
  const fin = queue ? queue.split(':') : [];
  const groupes = ip.includes('::')
    ? [...debut, ...Array<string>(Math.max(0, 8 - debut.length - fin.length)).fill('0'), ...fin]
    : debut;
  return `${groupes
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

/** RD-5 — SHA-256 de l'adresse normalisée : la même personne, sans son adresse. */
export function empreinteAdresse(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

/**
 * RD-3 — un délai qu'on lit : « 24 s » sous la minute, sinon arrondi à la
 * minute SUPÉRIEURE (« 4 min ») — annoncer moins que l'attente réelle ferait
 * revenir trop tôt, et refuser encore.
 */
export function delaiLisible(secondes: number): string {
  if (secondes < 60) return `${Math.max(1, Math.ceil(secondes))} s`;
  const minutes = Math.ceil(secondes / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}
