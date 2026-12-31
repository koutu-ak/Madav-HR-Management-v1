import type { wording } from '@madav-hr-management-v1/shared';
import { icons, type Icon } from '@madav-hr-management-v1/ui';
import type { ComponentType } from 'react';
import { Home } from './page.tsx';

export interface Place {
  /** Its name is `wording.places[id]`. */
  id: keyof typeof wording.places;
  /** Its address. People keep it and send it on, so it stays. */
  path: string;
  icon: Icon;
  /** What it shows. Without one it says in the quiet empty form that it is built later. */
  screen?: ComponentType;
}

/** The places of the menu, in its order. A step gives its place a screen here, and touches nothing else of the frame. */
export const places: Place[] = [
  { id: 'home', path: '/', icon: icons.House, screen: Home },
  { id: 'hiring', path: '/hiring', icon: icons.UserSearch },
  { id: 'joining', path: '/joining', icon: icons.UserPlus },
  { id: 'people', path: '/people', icon: icons.Users },
  { id: 'figures', path: '/figures', icon: icons.ChartColumn },
  { id: 'bringInStaff', path: '/bring-in-staff', icon: icons.FileUp },
  { id: 'fields', path: '/fields', icon: icons.SlidersHorizontal },
];
