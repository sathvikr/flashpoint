# Flashpoint room server

The relay pairs two players with a six-character room code and forwards their game inputs. Each client runs the match locally. Invitations expire after ten minutes or when a guest joins.

## Run locally

Use Node.js 22 or later. From this directory, run

```sh
npm ci
npm test
npm start
```

The tests use temporary loopback servers and the client code one directory up. The local server listens on `127.0.0.1:8765` by default. It serves WebSockets at `/v1` and a health check at `/health`. Use `HOST` and `PORT` to change the bind address.

## Connect a custom build

To use another hosted relay, update the WebSocket URL in [online.js](../online.js) and the allowed `connect-src` origin in [mac/build.py](../mac/build.py). Rebuild the app for both players.

For a standalone deployment, use `server.cjs`, `package.json`, `package-lock.json` and `railway.json`. Run one instance because rooms live in memory. Restarting the server disconnects players and clears waiting rooms.
