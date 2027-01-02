import { ACCOUNT_ADDRESS, BELONGING_ADDRESS, companyParts, isPartKey, LOG_ADDRESS, SET_UP_ADDRESS, PART_ADDRESSES, SETTINGS_ADDRESS, TRIAL_EMAILS_ADDRESS, type CompanyPart, type wording } from '@madav-hr-management-v1/shared';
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

/** The page for us. It is no place of the menu, and the server answers it only while its setting is on. */
export const WATCH_ADDRESS = '/watch';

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

/** The pages that are in no menu, by their address, and the name of each for a fault. They name the browser's tab themselves, once they know that they are there. */
export const beside: Record<string, string> = { [WATCH_ADDRESS]: 'watch', [LOG_ADDRESS]: 'log', [SETTINGS_ADDRESS]: 'settings', [TRIAL_EMAILS_ADDRESS]: 'trial-emails' };

export const placeAt = (address: string): Place | undefined => places.find((one) => one.path === address);

/** The pages of places, teams, legal companies, and who is where. Behind the address of a list stands the key of one of it. They name the tab themselves. */
export function partAt(address: string): { which: CompanyPart | 'who'; id?: string } | undefined {
  const [, list = '', id] = /^(\/[a-z-]+)(?:\/([^/]+))?$/.exec(address) ?? [];
  const which = list === BELONGING_ADDRESS ? 'who' : companyParts.find((part) => PART_ADDRESSES[part] === list);
  return which && (id === undefined || isPartKey(id)) ? { which, ...(id !== undefined && { id }) } : undefined;
}

/** The name of what an address shows, as a fault names its place: a place of the menu, one that is in no menu, or "app" for everything else. */
export const screenAt = (address: string): string => (address === ACCOUNT_ADDRESS ? 'sign-in' : address === SET_UP_ADDRESS ? 'set-up' : beside[address]) ?? (partAt(address) && 'parts') ?? placeAt(address)?.id ?? 'app';
