import { getInternalPath, history, QueryString } from '@mantou/gem';
import { createPath } from 'duoyun-ui/elements/route';
import { deleteUser, type Profile } from 'src/configure';
import { queryKeys } from 'src/constants';
import { routes } from 'src/routes';
import { matchRoute } from 'src/utils/common';

export const gotoRedirectUri = () => {
  const url = history.getParams().query.get(queryKeys.REDIRECT_URI);
  try {
    const { pathname, search, hash } = new URL(String(url));
    history.replace({ path: getInternalPath(pathname), query: search, hash });
  } catch {
    history.replace({ path: createPath(routes.games.pattern) });
  }
};

export const gotoLogin = () => {
  history.push({
    path: createPath(routes.login.pattern),
    query: new QueryString({ [queryKeys.REDIRECT_URI]: window.location.href }),
  });
};

export const logout = () => {
  deleteUser();
  if (matchRoute(routes.login)) return;
  history.replace({
    path: createPath(routes.login.pattern),
    query: new QueryString({ [queryKeys.REDIRECT_URI]: window.location.href }),
  });
};

export const isExpiredProfile = (profile: Profile) => {
  return profile.exp - 5 < Date.now() / 1000;
};
