import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,

  name: 'HellaFast',
  version: '1.0.0',

  description: 'Automate FitGirl downloads, skip file-host countdowns, and extract direct links for download managers.',

  permissions: ['tabs', 'storage', 'downloads', 'webRequest', 'alarms'],

  host_permissions: [
    'https://fitgirl-repacks.site/*',
    'https://filekeeper.net/*',
    'https://*.fetchio.cc/*',
    'https://datanodes.to/*',
    'https://raw.githubusercontent.com/infpdev/HellaFast/*',
  ],

  background: {
    service_worker: 'src/entryPoints/background.ts',
    type: 'module',
  },

  content_scripts: [
    {
      matches: ['https://fitgirl-repacks.site/*'],
      js: ['src/content/fitgirl.ts'],
      run_at: 'document_end',
    },
    {
      matches: ['https://fuckingfast.co/*', 'https://filekeeper.net/*', 'https://datanodes.to/*'],
      js: ['src/content/bridge.ts'],
      run_at: 'document_start',
    },
    {
      matches: ['https://fuckingfast.co/*'],
      js: ['src/content/fuckingfast/interceptor.ts'],
      run_at: 'document_start',
      world: 'MAIN',
    },
    {
      matches: ['https://filekeeper.net/*'],
      js: ['src/content/filekeeper/trigger.ts'],
      run_at: 'document_start',
      world: 'MAIN',
    },
    {
      matches: ['https://datanodes.to/*'],
      js: ['src/content/datanodes/freemium.ts'],
      run_at: 'document_idle',
      world: 'MAIN',
    },
  ],

  action: {
    default_popup: 'popup.html',
    default_title: 'HellaFast',

    default_icon: {
      '16': 'icons/icon-16.png',
      '32': 'icons/icon-32.png',
      '48': 'icons/icon-48.png',
      '128': 'icons/icon-128.png',
    },
  },

  icons: {
    '16': 'icons/icon-16.png',
    '32': 'icons/icon-32.png',
    '48': 'icons/icon-48.png',
    '128': 'icons/icon-128.png',
  },

  web_accessible_resources: [
    {
      resources: ['assets/fonts/*'],
      matches: ['*://*/*'],
    },
  ],
});
