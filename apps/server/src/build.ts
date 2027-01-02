// Builds the page in its real form, for the app as it runs for real: node apps/server/src/build.ts
// It goes into the folder that the setting PAGE_FOLDER names, which is emptied first.
import { buildPage } from '@madav-hr-management-v1/web';

const folder = process.env.PAGE_FOLDER?.trim();
if (!folder) {
  console.error('The page was not built. The setting PAGE_FOLDER is missing. It is the folder the page goes into.');
  process.exit(1);
}
await buildPage(folder);
console.log(`The page is built: ${folder}`);
