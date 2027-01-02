import { b64ToUtf8 } from 'duoyun-ui/lib/encode';
import { isExpiredProfile } from 'src/auth';
import { configure, deleteUser, type Profile, parseAccount, saveConfigure } from 'src/configure';
import {
  GetAccount,
  type GetAccountQuery,
  RenewGuest,
  type RenewGuestMutation,
  type RenewGuestMutationVariables,
  UpgradeGuest,
  type UpgradeGuestMutation,
  type UpgradeGuestMutationVariables,
} from 'src/generated/graphql';
import {
  GetComments,
  type GetCommentsQuery,
  type GetCommentsQueryVariables,
  GetGames,
  type GetGamesQuery,
  type GetGamesQueryVariables,
  GetRooms,
  type GetRoomsQuery,
  type GetRoomsQueryVariables,
  GuestLogin,
  type GuestLoginMutation,
  Login,
  type LoginMutation,
  type LoginMutationVariables,
  Register,
  type RegisterMutation,
  type RegisterMutationVariables,
  type ScLoginReq,
  type ScRegisterReq,
} from 'src/generated/guestgraphql';
import { isCurrentLang } from 'src/i18n/basic';
import { request } from 'src/services';
import { convertGame, store } from 'src/store';

export const GUEST_ENDPOINT = '/guestgraphql';

function parseProfile(token: string): Profile {
  const parsed = JSON.parse(b64ToUtf8(token.split('.')[1]));
  return {
    guest: !!parsed.guest,
    token,
    exp: parsed.exp,
    nickname: parsed.nickname,
    username: parsed.preferred_username,
  };
}

function setUser(resp: LoginMutation['login']) {
  configure({ user: parseAccount(resp.user), profile: parseProfile(resp.token) });
  saveConfigure();
}

let renewingGuest = false;
// Renew at most once per day during normal use. Keep the profile identity so
// requests already in flight remain valid, and do not overwrite current game state.
export const renewGuest = async () => {
  const profile = configure.profile;
  if (!profile?.guest || renewingGuest || profile.exp > Date.now() / 1000 + 29 * 86400) return;
  renewingGuest = true;
  try {
    const { renewGuest: token } = await request<RenewGuestMutation, RenewGuestMutationVariables>(RenewGuest, {});
    if (configure.profile === profile) {
      Object.assign(profile, parseProfile(token));
      configure();
      saveConfigure();
    }
  } finally {
    renewingGuest = false;
  }
};

const options = {
  endpoint: GUEST_ENDPOINT,
  skipAuth: true,
};

let pendingAccount: Promise<void> | undefined;

// The app layout and actions share a single in-flight request. The public
// website and local emulator never create a guest just for a page view.
export const ensureAccount = () => {
  if (configure.profile && !isExpiredProfile(configure.profile) && configure.user) return Promise.resolve();
  if (pendingAccount) return pendingAccount;
  const startProfile = configure.profile;
  if (!startProfile || isExpiredProfile(startProfile)) deleteUser();
  let profile = configure.profile;
  pendingAccount = (async () => {
    if (profile && !isExpiredProfile(profile)) {
      try {
        const { account } = await request<GetAccountQuery, Record<string, never>>(GetAccount, {});
        if (configure.profile === profile) configure({ user: parseAccount(account) });
        return;
      } catch (error) {
        // A revoked cached session was cleared by request(). Continue as guest
        // rather than waiting for a second account-initialization effect.
        if (error !== null || configure.profile) throw error;
        profile = undefined;
      }
    }
    const { guestLogin } = await request<GuestLoginMutation, Record<string, never>>(GuestLogin, {}, options);
    // A user who explicitly signed in while the request was in flight wins.
    if (configure.profile === profile) setUser(guestLogin);
  })().finally(() => {
    pendingAccount = undefined;
  });
  return pendingAccount;
};

export const upgradeGuest = async (input: ScRegisterReq) => {
  const { upgradeGuest } = await request<UpgradeGuestMutation, UpgradeGuestMutationVariables>(UpgradeGuest, { input });
  setUser(upgradeGuest);
};

export const login = async (input: ScLoginReq) => {
  const { login } = await request<LoginMutation, LoginMutationVariables>(Login, { input }, options);
  setUser(login);
};

export const register = async (input: ScRegisterReq) => {
  const { register } = await request<RegisterMutation, RegisterMutationVariables>(Register, { input }, options);
  setUser(register);
};

let pendingGames: Promise<void> | undefined;

export const getGames = () => {
  if (pendingGames) return pendingGames;
  pendingGames = (async () => {
    const { games, topGames } = await request<GetGamesQuery, GetGamesQueryVariables>(GetGames, {}, options);
    const catalog = Object.fromEntries(games.map((game) => [game.id, convertGame(game)]));
    const gameIds = games.filter(isCurrentLang).map(({ id }) => id);
    store({
      games: catalog,
      gameIds,
      topGameIds: [...new Set([...topGames, ...gameIds])].filter((id) => isCurrentLang(catalog[id])).slice(0, 5),
    });
  })().finally(() => {
    pendingGames = undefined;
  });
  return pendingGames;
};

export const getRooms = async () => {
  const { rooms } = await request<GetRoomsQuery, GetRoomsQueryVariables>(GetRooms, {}, options);
  if (!store.gameIds?.length) await getGames();
  store({
    roomIds: rooms
      .filter(({ gameId }) => isCurrentLang(store.games[gameId]))
      .map((e) => {
        store.rooms[e.id] = e;
        return e.id;
      }),
  });
};

export const getComments = async (gameId: number) => {
  const { comments } = await request<GetCommentsQuery, GetCommentsQueryVariables>(GetComments, { gameId }, options);
  store.comment[gameId] = {
    userIds: comments.map((e) => e.user.id),
    comments: Object.fromEntries(comments.map((e) => [e.user.id, e])),
  };
  store();
};
