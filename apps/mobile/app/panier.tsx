/**
 * La route « /panier » — F3.1 / F3.2. Compte requis : la session est relue
 * au trousseau ; sans session, retour à « / ». L'adresse des frais vient du
 * carnet (F3.3), relu à chaque retour sur l'écran (une adresse ajoutée
 * depuis « Ajouter une adresse » est aussitôt proposée).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { LIBELLES_ACHAT } from '../src/features/achat/index.js';
import { useClientCommande } from '../src/features/commande/index.js';
import { useCarnet } from '../src/features/livraison/index.js';
import {
  adresseChoisie,
  EcranPanier,
  LIBELLES_PANIER,
  usePanier,
} from '../src/features/panier/index.js';
import { PALETTE } from '../src/composants/theme.js';
import { baseApi } from '../src/noyau/config.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { useEnvoiUnique } from '../src/noyau/useEnvoiUnique.js';
import { etatSession } from '../src/noyau/session.js';
import { secret } from '../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function Panier() {
  const jeton = useRef<string | null>(null);
  const [pret, setPret] = useState(false);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((session) => {
      if (!vivant) return;
      if (session.quoi !== 'ouverte') {
        router.replace('/');
        return;
      }
      jeton.current = session.token;
      setPret(true);
    });
    return () => {
      vivant = false;
    };
  }, []);

  if (!pret) return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;
  return <EcranAvecSession lireJeton={() => jeton.current} />;
}

function EcranAvecSession({ lireJeton }: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const ecran = screenLanguage(langue);
  const token = useRef(lireJeton).current;
  const carnet = useCarnet({ base: BASE, language: langue, token });
  const [choix, setChoix] = useState<string | null>(null);

  // Revenue d'« Ajouter une adresse » : le carnet est relu (le premier
  // passage est déjà fait par `useCarnet`).
  const vu = useRef(false);
  const { recharger } = carnet;
  useFocusEffect(
    useCallback(() => {
      if (vu.current) recharger();
      vu.current = true;
    }, [recharger]),
  );

  const items = carnet.etat.etat === 'pret' ? carnet.etat.carnet.items : null;
  const choisie = items ? adresseChoisie(items, choix) : null;
  // Carnet en lecture : on attend (`undefined`) ; illisible : panier sans frais.
  const adresseId = carnet.etat.etat === 'chargement' ? undefined : (choisie?.id ?? null);
  const panier = usePanier({ base: BASE, language: langue, token, adresseId });
  const commandes = useClientCommande({ base: BASE, language: langue, token });
  const envoyer = useEnvoiUnique();

  // F3.7 — une commande par boutique ; même boutique et même adresse, même
  // clé tant que l'envoi n'a pas abouti (coupure, nouvel appui).
  const commander = async (shopId: string) => {
    if (!choisie) return;
    const saisie = { shopId, addressId: choisie.id };
    const c = await envoyer(saisie, (cle) => commandes.creer(saisie, cle));
    router.push({ pathname: '/commande/[id]', params: { id: c.id } });
  };

  return (
    <EcranPanier
      l={LIBELLES_PANIER[ecran]}
      la={LIBELLES_ACHAT[ecran]}
      panier={panier}
      adresses={{
        items,
        choisie,
        surChoisir: setChoix,
        surAjouter: () => router.push('/adresses'),
      }}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      surArticle={(id) => router.push({ pathname: '/article/[id]', params: { id } })}
      surCommander={commander}
      // F3.10 — la même demande, renvoyée par la fiche (reprise, D4).
      surReprendre={(x) =>
        router.push({
          pathname: '/article/[id]',
          params: { id: x.articleId, variante: x.variantId, quantite: String(x.quantite) },
        })
      }
    />
  );
}
