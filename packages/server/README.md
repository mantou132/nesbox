# NESBox API

## development

install postgresql, diesel_cli@2.x, create database, create `.env` file:

```bash
# install diesel_cli with postgres support
cargo install diesel_cli --no-default-features --features postgres
```

```
DATABASE_URL=postgres://username:password@localhost/database_name
```

```bash
# Generate a unique signing secret once per environment before the first start.
# Keep .env private. Changing SECRET invalidates existing login tokens.
printf 'SECRET=%s\n' "$(openssl rand -hex 32)" >> .env

# init database
diesel migration run
# modify table
diesel migration generate add_age_to_users
```

start:

```bash
cargo watch -x run
```

## Optional Cloudflare TURN for netplay

By default players connect directly over WebRTC with public STUN servers. The NESBox API carries signaling. It never relays game frames, game audio or controls.

To enable a fallback, set both `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` in the **server** environment and restart the API. Use the ID and secret of a [Cloudflare Realtime TURN key](https://developers.cloudflare.com/realtime/turn/generate-credentials/). Keep both out of the web bundle. Leave them unset for direct connections only. Enabling the relay may incur [Cloudflare usage charges](https://developers.cloudflare.com/realtime/turn/faq/).

After a direct connection fails or is still pending five seconds after the answer, the guest requests short-lived credentials through the authenticated `turnIceServers` GraphQL query. Only players in the requested room can get credentials. If available, the peers retry with Cloudflare TURN alongside direct candidates. Credentials last 12 hours and stay in memory for up to one hour for reconnects. If the service is unavailable, direct connections still work.

## manage games

### use github issue

exposes local port to a remote server, can use [bore](https://github.com/ekzhang/bore):

```bash
bore local 8080 --to bore.pub
```

add webhook to your own github repo, eg: `http://bore.pub:<port_number>/webhook`

Set the GitHub webhook secret to the same value as `SECRET` in the server environment.
The server requires at least 32 bytes. Use separate values for development and production.
Game creation is available through the signed webhook. GraphQL clients can only read the catalog.

to also update the AI search index when a game changes, add the token configured on the Worker (`wrangler secret put AI_SEARCH_TOKEN`):

```bash
AI_SEARCH_TOKEN=your_token
```

restart local server. now, if you create an issue, will notify your local server. if issue meets the game to the conditions, it will be updated to the database when the issue is closed. conditions:

- operator is repo owner
- one or more picture
- a `.zip` file

reference: https://github.com/mantou132/nesbox/issues/1

### use sql

download [sql file](https://github.com/mantou132/nesbox/releases/download/0.0.1/games.sql)

```bash
psql database_name -U username < games.sql
```

## docker

```bash
docker build -t 594mantou/nesbox .
docker push 594mantou/nesbox
```

## deploy prepare

```bash
git pull
diesel migration run
```

## Anonymous accounts

Apply the database migration and deploy the API before the guest-enabled WebApp.
Existing regular accounts continue to work. The game app creates a guest account
on entry (not on the public website). The guest account and JWT expire after 30 days of inactivity. The app renews both while in use, at most once per day. Signing
up from a guest session updates the same user ID, preserves settings, favorites
and play history, and revokes the old guest token. Expired guests are removed by
the hourly maintenance task. An offline guest's room reservation is released after
a two-minute reconnect grace period. Guests can host and join public rooms via
links. Private rooms require a registered host; persistent social writes also
require a registered account.

Guest creation has an in-process fixed-window limit (60 sessions per socket peer
and 300 total per minute). If the API is behind a reverse proxy, the socket peer
is the proxy; use ingress rate limiting for production traffic, and don't trust
arbitrary forwarded IP headers. Signaling requires both users to be in the same
room.
