import { SETTINGS_ADDRESS, type NextThing } from '@madav-hr-management-v1/shared';

/** Where each thing of the list of what comes next is done. One without an address is not built yet, and says so. */
export const WHERE: Partial<Record<NextThing, string>> = { 'your-name': SETTINGS_ADDRESS };
