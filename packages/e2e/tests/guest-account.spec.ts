import { expect, test } from '@playwright/test';

type Account = { token: string; user: { id: number; username: string; guest: boolean } };
type Result<T> = { data?: T; errors?: { extensions?: { code?: number } }[] };

test('guests can join a room and upgrade without losing their identity', async ({ request }) => {
  const api = 'http://localhost:8080';
  const graphql = async <T>(query: string, variables: object = {}, token?: string) => {
    const response = await request.post(`${api}/${token ? 'graphql' : 'guestgraphql'}`, {
      data: { query, variables },
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return {
      status: response.status(),
      result: response.status() === 401 ? undefined : ((await response.json()) as Result<T>),
    };
  };
  const guestLogin = async () => {
    const { result } = await graphql<{ guestLogin: Account }>(
      'mutation { guestLogin { token user { id username guest } } }',
    );
    expect(result?.errors).toBeUndefined();
    expect(result?.data?.guestLogin.user.guest).toBe(true);
    return result!.data!.guestLogin;
  };
  const { result: games } = await graphql<{ games: { id: number }[] }>('query { games { id } }');
  const gameId = games!.data!.games[0].id;
  const host = await guestLogin();
  const guest = await guestLogin();
  expect(guest.user.id).not.toBe(host.user.id);
  let upgraded = guest;
  try {
    const privateRoom = await graphql(
      'mutation ($input: ScNewRoom!) { createRoom(input: $input) { id } }',
      { input: { gameId, private: true } },
      host.token,
    );
    expect(privateRoom.result?.errors?.[0]?.extensions?.code).toBe(403001);
    const create = await graphql<{ createRoom: { id: number } }>(
      'mutation ($input: ScNewRoom!) { createRoom(input: $input) { id } }',
      { input: { gameId, private: false } },
      host.token,
    );
    expect(create.result?.errors).toBeUndefined();
    const roomId = create.result!.data!.createRoom.id;
    const privateUpdate = await graphql(
      'mutation ($input: ScUpdateRoom!) { updateRoom(input: $input) { id } }',
      { input: { id: roomId, gameId, private: true, host: host.user.id } },
      host.token,
    );
    expect(privateUpdate.result?.errors?.[0]?.extensions?.code).toBe(403001);
    const signal = () =>
      graphql(
        'mutation ($input: ScNewSignal!) { signaling(input: $input) }',
        { input: { targetId: host.user.id, json: '{}' } },
        guest.token,
      );
    expect((await signal()).result?.errors?.[0]?.extensions?.code).toBe(404101);
    const join = await graphql(
      'mutation ($input: ScUpdatePlaying!) { enterPubRoom(input: $input) { id } }',
      { input: { roomId } },
      guest.token,
    );
    expect(join.result?.errors).toBeUndefined();
    expect((await signal()).result?.errors).toBeUndefined();
    const comment = await graphql(
      'mutation ($input: ScNewComment!) { createComment(input: $input) { gameId } }',
      { input: { gameId, body: 'test', like: true } },
      guest.token,
    );
    expect(comment.result?.errors?.[0]?.extensions?.code).toBe(403001);
    expect(
      (
        await graphql(
          'mutation ($input: ScNewFavorite!) { favoriteGame(input: $input) }',
          { input: { gameId, favorite: true } },
          guest.token,
        )
      ).result?.errors,
    ).toBeUndefined();
    const settings = JSON.stringify({ keybinding: { Up: 'z' } });
    expect(
      (
        await graphql(
          'mutation ($input: ScUpdateUser!) { updateAccount(input: $input) { id } }',
          { input: { nickname: 'My guest nickname', settings } },
          guest.token,
        )
      ).result?.errors,
    ).toBeUndefined();
    const renewal = await graphql<{ renewGuest: string }>('mutation { renewGuest }', {}, guest.token);
    expect(renewal.result?.errors).toBeUndefined();
    const renewedToken = renewal.result!.data!.renewGuest;
    const claims = (token: string) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    expect(claims(renewedToken).user_id).toBe(guest.user.id);
    expect(claims(renewedToken).exp).toBeGreaterThanOrEqual(claims(guest.token).exp);
    expect((await graphql('query { account { id } }', {}, renewedToken)).status).toBe(200);
    const password = crypto.randomUUID();
    const username = `test-${crypto.randomUUID().slice(0, 10)}`;
    const upgrade = await graphql<{ upgradeGuest: Account }>(
      'mutation ($input: ScRegisterReq!) { upgradeGuest(input: $input) { token user { id username guest } } }',
      { input: { username, password } },
      renewedToken,
    );
    expect(upgrade.result?.errors).toBeUndefined();
    upgraded = upgrade.result!.data!.upgradeGuest;
    expect(upgraded.user).toEqual({ id: guest.user.id, username, guest: false });
    expect(upgraded.token).not.toBe(guest.token);
    expect((await graphql('query { account { id } }', {}, guest.token)).status).toBe(401);
    expect((await graphql('mutation { renewGuest }', {}, renewedToken)).status).toBe(401);
    expect((await graphql('mutation { renewGuest }', {}, upgraded.token)).result?.errors).toBeDefined();
    const account = await graphql<{
      account: { id: number; playing: { id: number }; nickname: string; settings: string };
      favorites: number[];
    }>('query { account { id nickname settings playing { id } } favorites }', {}, upgraded.token);
    expect(account.result?.data?.account).toEqual({
      id: guest.user.id,
      playing: { id: roomId },
      nickname: 'My guest nickname',
      settings,
    });
    expect(account.result?.data?.favorites).toContain(gameId);
    const login = await graphql<{ login: Account }>(
      'mutation ($input: ScLoginReq!) { login(input: $input) { token user { id username guest } } }',
      { input: { username, password } },
    );
    expect(login.result?.data?.login.user.id).toBe(guest.user.id);
    const regularPrivateRoom = await graphql<{ createRoom: { id: number; private: boolean } }>(
      'mutation ($input: ScNewRoom!) { createRoom(input: $input) { id private } }',
      { input: { gameId, private: true } },
      upgraded.token,
    );
    expect(regularPrivateRoom.result?.errors).toBeUndefined();
    expect(regularPrivateRoom.result?.data?.createRoom.private).toBe(true);
    const transferPrivateRoom = await graphql(
      'mutation ($input: ScUpdateRoom!) { updateRoom(input: $input) { id } }',
      { input: { id: regularPrivateRoom.result!.data!.createRoom.id, gameId, private: true, host: host.user.id } },
      upgraded.token,
    );
    expect(transferPrivateRoom.result?.errors?.[0]?.extensions?.code).toBe(403000);
  } finally {
    await graphql('mutation { leaveRoom }', {}, upgraded.token);
    await graphql('mutation { leaveRoom }', {}, host.token);
  }
});
