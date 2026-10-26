/**
 * Les onglets — Accueil · Panier · Commandes · Moi
 *
 * Le groupe `(onglets)` ne change pas les adresses : `/panier` et `/commandes`
 * restent ce qu'elles étaient, un `router.push('/panier')` venu d'une fiche
 * ouvre l'onglet. Ce fichier tient ce qui vaut pour toute la vie connectée, et
 * qui vivait avant dans « / » :
 *
 *   1. la session et son client (`useSessionOuverte`) — sans session, retour
 *      à « / » ;
 *   2. l'état du compte (F0.11, le bandeau « compte désactivé ») ;
 *   3. la file hors ligne, rejouée au retour du réseau ;
 *   4. la poussée (F13.3), enregistrée à chaque ouverture ;
 *   5. les pastilles de la barre (`FournisseurConnecte`).
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { screenLanguage } from '@jp/identite';

import {
  FournisseurConnecte,
  IconeAccueil,
  IconeCommandes,
  IconeMoi,
  IconePanier,
  LIBELLES_COQUILLE,
  pastille,
  useConnecte,
} from '../../src/features/coquille/index.js';
import { activerPush, ClientNotifications } from '../../src/features/notifications/index.js';
import { FournisseurCompte } from '../../src/features/reglages/index.js';
import { PALETTE } from '../../src/composants/theme.js';
import { ecouterReseau } from '../../src/noyau/abonnements.js';
import { baseApi } from '../../src/noyau/config.js';
import { FileEcritures, MagasinFileAppareil } from '../../src/noyau/hors-ligne.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';
import { CLES } from '../../src/noyau/magasin.js';
import { ordinaire } from '../../src/noyau/stockage.js';
import { brancherSynchronisation } from '../../src/noyau/synchronisation.js';
import { useSessionOuverte } from '../../src/noyau/useSessionOuverte.js';

const BASE = baseApi(process.env);

export default function Onglets() {
  const session = useSessionOuverte();
  const { langue } = useLangue();

  // La file hors ligne : rejouée avec le client de la session.
  const client = session?.client ?? null;
  useEffect(() => {
    if (!client) return undefined;
    const file = new FileEcritures(new MagasinFileAppareil(ordinaire, CLES.fileEcritures));
    return brancherSynchronisation({ client, file, ecouterReseau });
  }, [client]);

  // F13.3 — le jeton Expo peut changer : renvoyé à chaque ouverture (l'API le
  // range une fois, sous cette session).
  const token = session?.token ?? null;
  useEffect(() => {
    if (!token) return;
    void activerPush(new ClientNotifications({ base: BASE, language: langue, token }));
  }, [token, langue]);

  if (!session) return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;

  return (
    <FournisseurCompte
      base={BASE}
      language={langue}
      token={session.token}
      client={session.client}
      email={session.compte?.email ?? null}
      aUnMotDePasse={session.compte?.aUnMotDePasse ?? false}
    >
      <FournisseurConnecte session={session} base={BASE} langue={langue}>
        <Barre />
      </FournisseurConnecte>
    </FournisseurCompte>
  );
}

function Barre() {
  const { langue } = useLangue();
  const { pastilles } = useConnecte();
  const l = LIBELLES_COQUILLE[screenLanguage(langue)].onglets;
  const badgePanier = pastille(pastilles.panier);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Framboise : l'élément actif de la navigation est une ACTION (D-22).
        // Doublé du libellé, toujours affiché (R-Z1).
        tabBarActiveTintColor: PALETTE.action,
        tabBarInactiveTintColor: PALETTE.texteSecondaire,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: { borderTopColor: PALETTE.bordure, backgroundColor: PALETTE.fond },
        tabBarBadgeStyle: { backgroundColor: PALETTE.action, color: PALETTE.texteInverse },
      }}
    >
      <Tabs.Screen
        name="accueil"
        options={{
          title: l.accueil,
          tabBarIcon: ({ color, size }) => <IconeAccueil taille={size} couleur={color} />,
        }}
      />
      <Tabs.Screen
        name="panier"
        options={{
          title: l.panier,
          tabBarIcon: ({ color, size }) => <IconePanier taille={size} couleur={color} />,
          ...(badgePanier ? { tabBarBadge: badgePanier } : {}),
        }}
      />
      <Tabs.Screen
        name="commandes"
        options={{
          title: l.commandes,
          tabBarIcon: ({ color, size }) => <IconeCommandes taille={size} couleur={color} />,
        }}
      />
      <Tabs.Screen
        name="moi"
        options={{
          title: l.moi,
          tabBarIcon: ({ color, size }) => <IconeMoi taille={size} couleur={color} />,
        }}
      />
    </Tabs>
  );
}
