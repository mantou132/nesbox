import { expect, test } from '@playwright/test';

type Account = { token: string; user: { id: number } };
type Result<T> = { data?: T; errors?: { extensions?: { code?: number } }[] };

test('room capacity is enforced for public joins and invitations', async ({ request }) => {
  // This test creates disposable accounts and rooms. Never target a remote API.
  const api = 'http://localhost:8080';
  async function graphql<T>(query: string, variables: object = {}, token?: string): Promise<Result<T>> {
    const response = await request.post(`${api}/${token ? 'graphql' : 'guestgraphql'}`, {
      data: { query, variables },
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return response.json();
  }

  const register = async (): Promise<Account> => {
    const result = await graphql<{ register: Account }>(
      'mutation ($input: ScRegisterReq!) { register(input: $input) { token user { id } } }',
      { input: { username: `test-${crypto.randomUUID().slice(0, 10)}`, password: crypto.randomUUID() } },
    );
    expect(result.errors).toBeUndefined();
    return result.data!.register;
  };
  const game = await graphql<{ games: { id: number }[] }>('query { games { id } }');
  expect(game.errors).toBeUndefined();
  const gameId = game.data!.games[0].id;
  const createRoom = async (account: Account, isPrivate: boolean) => {
    const result = await graphql<{ createRoom: { id: number } }>(
      'mutation ($input: ScNewRoom!) { createRoom(input: $input) { id } }',
      { input: { gameId, private: isPrivate } },
      account.token,
    );
    expect(result.errors).toBeUndefined();
    return result.data!.createRoom.id;
  };
  const join = (account: Account, roomId: number) =>
    graphql(
      'mutation ($input: ScUpdatePlaying!) { enterPubRoom(input: $input) { id } }',
      { input: { roomId } },
      account.token,
    );
  const leave = (account: Account) => graphql('mutation { leaveRoom }', {}, account.token);
  const currentRoom = async (account: Account) =>
    (
      await graphql<{ account: { playing: { id: number } | null } }>(
        'query { account { playing { id } } }',
        {},
        account.token,
      )
    ).data?.account.playing?.id;
  const expectFull = (result: Result<unknown>) =>
    expect(result.errors).toEqual(expect.arrayContaining([expect.objectContaining({ extensions: { code: 409001 } })]));

  const accounts = await Promise.all(Array.from({ length: 9 }, register));
  const [host, ...guests] = accounts;
  try {
    const roomId = await createRoom(host, false);
    // Seven people already occupy the room; two guests race for the final place.
    for (const guest of guests.slice(0, 6)) expect((await join(guest, roomId)).errors).toBeUndefined();
    const contenders = guests.slice(6);
    const attempts = await Promise.all(contenders.map(async (guest) => ({ guest, result: await join(guest, roomId) })));
    expect(attempts.filter(({ result }) => !result.errors)).toHaveLength(1);
    const denied = attempts.find(({ result }) => result.errors)!;
    expectFull(denied.result);

    // A member re-entering a full room must not consume another place.
    expect((await join(guests[0], roomId)).errors).toBeUndefined();
    const oldRoom = await createRoom(denied.guest, false);
    expectFull(await join(denied.guest, roomId));
    expect(await currentRoom(denied.guest)).toBe(oldRoom);

    const invite = await graphql(
      'mutation ($input: ScNewInvite!) { createInvite(input: $input) }',
      { input: { roomId, targetId: denied.guest.user.id } },
      host.token,
    );
    expect(invite.errors).toBeUndefined();
    const invites = await graphql<{ invites: { id: number; room: { id: number } }[] }>(
      'query { invites { id room { id } } }',
      {},
      denied.guest.token,
    );
    const inviteId = invites.data!.invites.find((entry) => entry.room.id === roomId)!.id;
    const accept = () =>
      graphql(
        'mutation ($input: ScUpdateInvite!) { acceptInvite(input: $input) }',
        { input: { inviteId, accept: true } },
        denied.guest.token,
      );
    expectFull(await accept());
    expect(await currentRoom(denied.guest)).toBe(oldRoom);

    // Free one slot; the same invitation should now succeed.
    expect((await leave(guests[0])).errors).toBeUndefined();
    expect((await accept()).errors).toBeUndefined();
    expect(await currentRoom(denied.guest)).toBe(roomId);
    expect((await join(denied.guest, oldRoom)).errors).toBeDefined();
    expect(await currentRoom(denied.guest)).toBe(roomId);

    // Creating a new room and directly entering a public room both close a
    // previous hosted room, just like accepting an invitation.
    const firstHosted = await createRoom(guests[0], false);
    const secondHosted = await createRoom(guests[0], false);
    expect((await join(guests[0], firstHosted)).errors).toBeDefined();
    expect(await currentRoom(guests[0])).toBe(secondHosted);

    const destination = await createRoom(guests[1], false);
    expect((await join(guests[0], destination)).errors).toBeUndefined();
    expect((await join(guests[0], secondHosted)).errors).toBeDefined();
    expect(await currentRoom(guests[0])).toBe(destination);
  } finally {
    for (const guest of guests) await leave(guest);
    await leave(host);
  }
});
