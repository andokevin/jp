/**
 * F0.2 — le libellé que l'appareil se donne
 *
 * Le risque n'est pas l'injection : React échappe déjà. C'est l'usurpation
 * d'affichage — un nom d'appareil qui se fait passer pour un texte de
 * l'application, ou qui inverse le sens de lecture.
 */
import { describe, expect, it } from 'vitest';
import { auth } from '@jp/contracts';

import { APPAREIL_INCONNU, libelleDepuisUserAgent, libelleValide } from './appareil.js';

describe('F0.2 — le nettoyage du libellé', () => {
  it('laisse passer un nom ordinaire', () => {
    expect(libelleValide('Tecno Spark 8')).toBe('Tecno Spark 8');
  });

  it('TRONQUE plutôt que de refuser un nom de 500 caractères', () => {
    // Un téléphone renommé par sa propriétaire est un cas réel. Le refuser
    // priverait la rangée de son seul élément distinctif — or c'est parfois
    // la seule chose qui distingue deux téléphones du stand.
    const long = 'A'.repeat(500);
    expect(libelleValide(long)).toHaveLength(auth.DEVICE_LABEL_MAX_LENGTH);
  });

  it('refuse un caractère qui inverse le sens de lecture', () => {
    // U+202E permet d'afficher un texte qui n'est pas celui qu'on a stocké.
    expect(libelleValide('Tecno‮Spark')).toBe(APPAREIL_INCONNU);
  });

  it('retombe sur un repli plutôt que sur une rangée vide', () => {
    expect(libelleValide(null)).toBe(APPAREIL_INCONNU);
    expect(libelleValide('   ')).toBe(APPAREIL_INCONNU);
  });
});

describe('F0.2 — le libellé tiré du navigateur', () => {
  it('reconnaît les familles, du plus spécifique au plus général', () => {
    // Edge et Opera annoncent « Chrome », et Chrome annonce « Safari » : sans
    // cet ordre, tout le monde s'appellerait Chrome.
    const edge =
      'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36 Edg/120';
    const chrome =
      'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
    const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Safari/604.1';

    expect(libelleDepuisUserAgent(edge)).toBe('Navigateur Edge');
    expect(libelleDepuisUserAgent(chrome)).toBe('Navigateur Chrome');
    expect(libelleDepuisUserAgent(safari)).toBe('Navigateur Safari');
  });

  it('ne devine pas quand il ne sait pas', () => {
    // Une chaîne plus précise servirait à reconnaître la personne, pas son
    // appareil — c'est ce que RG-7 refuse pour l'adresse IP.
    expect(libelleDepuisUserAgent('curl/8.4.0')).toBe(APPAREIL_INCONNU);
    expect(libelleDepuisUserAgent(undefined)).toBe(APPAREIL_INCONNU);
  });
});
