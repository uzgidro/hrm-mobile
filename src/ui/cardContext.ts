import { createContext, useContext } from 'react';

/**
 * What an element lies on. A card inside a card must not draw a second glass with a second
 * shadow, and glass on a solid sheet needs a lighter ground to be seen.
 */
export type Ground = 'page' | 'card' | 'sheet';

export const GroundContext = createContext<Ground>('page');
export const useGround = (): Ground => useContext(GroundContext);
export const useOnCard = (): boolean => useContext(GroundContext) !== 'page';
