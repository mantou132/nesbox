import { COMMAND } from 'src/constants';
import { i18n } from 'src/i18n/basic';
import { routes } from 'src/routes';
import { themeStore } from 'src/theme';

export function genWebManifest() {
  return {
    id: `com.nesbox${COMMAND === 'serve' ? '.dev' : ''}`,
    name: i18n.get('global.title') + (COMMAND === 'serve' ? '(DEV)' : ''),
    short_name: i18n.get('global.title'),
    categories: ['entertainment', 'games'],
    description: i18n.get('global.description'),
    scope: '/',
    start_url: `${routes.games.pattern}?utm_source=web_app_manifest`,
    background_color: themeStore.backgroundColor,
    theme_color: themeStore.titleBarColor,
    display: 'standalone',
    orientation: 'landscape',
    file_handlers: [
      {
        action: routes.emulator.pattern,
        name: 'Game File',
        accept: {
          'application/octet-stream': ['.nes'],
        },
      },
    ],
    share_target: {
      action: '/_share_target',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: {
        files: [
          {
            name: 'nes',
            accept: ['application/octet-stream', '.nes'],
          },
        ],
      },
    },
    launch_handler: {
      client_mode: 'navigate-new',
    },
    shortcuts: [
      {
        name: i18n.get('page.games.title'),
        url: routes.games.pattern,
      },
      {
        name: i18n.get('page.favorites.title'),
        url: routes.favorites.pattern,
      },
    ],
    icons: [
      {
        src: '/logo-32.png',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        src: '/logo-96.png',
        sizes: '96x96',
        type: 'image/png',
      },
      {
        src: '/logo-maskable-144.png',
        sizes: '144x144',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/logo-144.png',
        sizes: '144x144',
        type: 'image/png',
      },
    ],
    screenshots: [
      {
        src: 'https://raw.githubusercontent.com/mantou132/nesbox/master/screenshots/homepage.png',
        sizes: '1280x861',
        type: 'image/png',
        form_factor: 'wide',
        label: 'HomeScreen of NESBox',
      },
      {
        src: 'https://raw.githubusercontent.com/mantou132/nesbox/master/screenshots/playing.png',
        sizes: '1280x861',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Playing game in NESBox',
      },
      {
        src: 'https://raw.githubusercontent.com/mantou132/nesbox/master/screenshots/settings.png',
        sizes: '1280x861',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Settings in NESBox',
      },
    ],
  };
}
