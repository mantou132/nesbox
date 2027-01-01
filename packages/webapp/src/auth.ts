import { history } from '@mantou/gem';
import { createPath } from 'duoyun-ui/elements/route';
import { configure, deleteUser, type Profile, toggleSettingsState } from 'src/configure';
import { routes } from 'src/routes';
import { matchRoute } from 'src/utils/common';

const openAuth = (mode: 'login' | 'register') => {
  if (configure.settingsState) toggleSettingsState();
  configure({ authMode: mode, sideNavState: false, friendListState: false, searchState: false });
};

export const openLogin = () => openAuth('login');
export const openRegister = () => openAuth('register');
export const closeAuth = () => configure({ authMode: undefined });

// Logging out or expiring a session returns to anonymous play instead of
// redirecting to a page. The app root obtains the next guest session.
export const logout = () => {
  deleteUser();
  closeAuth();
  if (matchRoute(routes.room)) history.replace({ path: createPath(routes.games.pattern) });
};

export const isExpiredProfile = (profile: Profile) => profile.exp - 5 < Date.now() / 1000;
