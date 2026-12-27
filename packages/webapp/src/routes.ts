import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import { isMtApp } from '@nesbox/mtapp';
import { paramKeys } from 'src/constants';
import { i18n, type LocaleKey } from 'src/i18n/basic';

// Gemkit 负责匹配页面。导航链接和 createPath 共享路径模板及本地化标题。
function route(pattern: string, key?: LocaleKey) {
  const title = () => (key ? i18n.get(key) : '');
  return {
    pattern,
    get title() {
      return title();
    },
    pageTitle: () => {
      const text = title();
      return !text || mediaQuery.isPWA ? text : `${text} - ${i18n.get('global.title')}`;
    },
  };
}

export const routes = {
  home: route('/'),
  games: route('/games', isMtApp ? undefined : 'page.games.title'),
  emulator: route('/emulator', 'page.emulator.title'),
  privacy: route('/privacy', 'page.privacy.title'),
  ramviewer: route('/ramviewer', 'page.ram.title'),
  game: route(`/game/:${paramKeys.GAME_ID}`, 'page.game.title'),
  favorites: route('/favorites', 'page.favorites.title'),
  rooms: route('/rooms', 'page.rooms.title'),
  room: route(`/room/:${paramKeys.ROOM_ID}`, 'page.room.title'),
  login: route('/login', 'page.login.title'),
  register: route('/register', 'page.login.register'),
  notfound: route('*', 'page.notFound.title'),
};
