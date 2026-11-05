/**
 * Les composants génériques de l'application native
 *
 * **Ils ont été promus hors de `features/identite`** *(F0.2, spéc technique
 * §9)*. `@jp/ui` ne contient aucun composant React — seulement des décisions —
 * et les pièces réelles vivaient jusqu'ici dans la fonctionnalité qui les avait
 * écrites en premier. Un écran de réglages qui serait allé les y chercher
 * aurait couplé deux domaines par leur mise en page.
 *
 * Ce qui reste dans `features/identite` : `PageAuth`, son chrome propre. Ce qui
 * est ici : tout ce dont un deuxième écran a eu besoin.
 */
export * from './theme.js';
export * from './icones.js';
export * from './champs.js';
export * from './CasesCode.js';
export * from './liste.js';
export * from './bandeaux.js';
export * from './boutons.js';
export * from './dialogue.js';
export * from './etats.js';
