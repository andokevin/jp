/**
 * L'onglet « Panier » (`/panier`) — F3.1 / F3.2. La session vient des onglets
 * (`useConnecte`) : le jeton est celui que la rotation tient à jour. L'adresse
 * des frais vient du carnet (F3.3), relu à chaque retour sur l'onglet (une
 * adresse ajoutée depuis « Ajouter une adresse » est aussitôt proposée).
 */
import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { LIBELLES_ACHAT } from '../../src/features/achat/index.js';
import { useClientCommande } from '../../src/features/commande/index.js';
import { useConnecte } from '../../src/features/coquille/index.js';
import { useCarnet } from '../../src/features/livraison/index.js';
import {
  adresseChoisie,
  EcranPanier,
  LIBELLES_PANIER,
  usePanier,
} from '../../src/features/panier/index.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';
import { useEnvoiUnique } from '../../src/noyau/useEnvoiUnique.js';

const BASE = baseApi(process.env);

export default function Panier() {
  const { langue } = useLangue();
  const ecran = screenLanguage(langue);
  const { token, recharger: rechargerPastilles } = useConnecte();
  const carnet = useCarnet({ base: BASE, language: langue, token });
  const [choix, setChoix] = useState<string | null>(null);

  // Revenue d'« Ajouter une adresse » : le carnet est relu (le premier
  // passage est déjà fait par `useCarnet`). La pastille de l'onglet suit.
  const vu = useRef(false);
  const { recharger } = carnet;
  useFocusEffect(
    useCallback(() => {
      if (vu.current) recharger();
      vu.current = true;
      rechargerPastilles();
    }, [recharger, rechargerPastilles]),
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
      langue={ecran}
      panier={panier}
      // Revue UX V2 — le panier vide renvoie vers l'onglet où l'on trouve des articles.
      surDecouvrir={() => router.navigate('/accueil')}
      adresses={{
        items,
        choisie,
        surChoisir: setChoix,
        surAjouter: () => router.push('/adresses'),
      }}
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
