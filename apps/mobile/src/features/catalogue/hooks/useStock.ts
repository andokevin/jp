/**
 * L'écran « Stock » — F1.6 : un filtre, des pages accumulées, une ligne
 * remplacée après une correction.
 *
 * Le filtre change : on repart de la première page. Une réponse arrivée après
 * un changement de filtre est ignorée (`tour`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { stock } from '@jp/contracts';

import type { ClientCatalogue } from '../api.js';

export type EtatStock =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur'; readonly erreur: unknown }
  | {
      readonly etat: 'pret';
      readonly lignes: readonly stock.StockRow[];
      readonly suite: string | null;
    };

export function useStock(client: ClientCatalogue) {
  const [filtre, setFiltre] = useState<stock.StockFilter>('all');
  const [etat, setEtat] = useState<EtatStock>({ etat: 'chargement' });
  const tour = useRef(0);

  const recharger = useCallback(() => {
    const ce = (tour.current += 1);
    setEtat((avant) => (avant.etat === 'pret' ? avant : { etat: 'chargement' }));
    void client.stock(filtre).then(
      (page) => {
        if (tour.current === ce) {
          setEtat({ etat: 'pret', lignes: page.elements, suite: page.curseurSuivant });
        }
      },
      (erreur: unknown) => {
        if (tour.current === ce) setEtat({ etat: 'erreur', erreur });
      },
    );
  }, [client, filtre]);

  useEffect(() => {
    setEtat({ etat: 'chargement' });
    recharger();
    return () => {
      tour.current += 1;
    };
  }, [recharger]);

  /** La page suivante, ajoutée sous les lignes déjà là. */
  const plus = useCallback(() => {
    if (etat.etat !== 'pret' || !etat.suite) return;
    const ce = tour.current;
    void client.stock(filtre, etat.suite).then((page) => {
      if (tour.current !== ce) return;
      setEtat((avant) =>
        avant.etat === 'pret'
          ? {
              etat: 'pret',
              lignes: [...avant.lignes, ...page.elements],
              suite: page.curseurSuivant,
            }
          : avant,
      );
    });
  }, [client, filtre, etat]);

  /** Une ligne relue après une correction ou un seuil. */
  const remplacer = useCallback((ligne: stock.StockRow) => {
    setEtat((avant) =>
      avant.etat === 'pret'
        ? {
            ...avant,
            lignes: avant.lignes.map((l) => (l.variantId === ligne.variantId ? ligne : l)),
          }
        : avant,
    );
  }, []);

  return { filtre, setFiltre, etat, recharger, plus, remplacer };
}
