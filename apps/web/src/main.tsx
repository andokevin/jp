/**
 * Le point de montage — S9.2
 *
 * `apps/web` n'en avait aucun : le paquet ne servait jusqu'ici qu'à fabriquer
 * des balises d'aperçu de lien. Il porte désormais aussi le parcours
 * d'authentification web *(F0.1)*.
 *
 * L'adresse de l'API vient de l'environnement de compilation. Le repli vise le
 * serveur local pour que `pnpm --filter @jp/web dev` marche sans configurer
 * quoi que ce soit.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { LoginScreen } from './features/identite/index.js';
import { RetourVerification } from './features/verification/index.js';

const BASE_API = import.meta.env['VITE_API_BASE'] ?? 'http://127.0.0.1:3000';

const racine = document.getElementById('racine');
if (!racine) throw new Error('élément #racine introuvable');

/**
 * Le routage, en une ligne et sans bibliothèque.
 *
 * `apps/web` porte deux écrans : l'authentification et le retour de
 * vérification. Installer un routeur pour deux chemins ajouterait une
 * dépendance à un paquet dont la seule raison d'être est l'aperçu de lien —
 * et un octet de plus sur cette page est un octet payé par quelqu'un en 3G.
 * Le jour où les cinq pages partageables arrivent, la question se reposera.
 */
const page = window.location.pathname.startsWith('/verification/retour') ? (
  <RetourVerification search={window.location.search} />
) : (
  <LoginScreen base={BASE_API} initialLanguage="mg" />
);

createRoot(racine).render(<StrictMode>{page}</StrictMode>);
