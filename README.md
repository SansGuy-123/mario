# Pip Hop Online

A pixel-art platformer with online lobbies. Race through 5 levels, open gift
blocks for guns, and design your own pixel skin. Friends in the same lobby
appear in your level live.

## Run it

1. Install Node.js 18 or newer from https://nodejs.org
2. In this folder run:

       npm install
       npm start

3. Open http://localhost:3000

Other devices on your Wi-Fi can join with http://YOUR-PC-IP:3000

## Put it online

The game needs a host that runs Node.js and supports WebSockets (for example
Render, Railway or Fly.io). Static hosts like GitHub Pages or Netlify will
not work because the lobbies need the server.

- Build command: `npm install`
- Start command: `npm start`
- The port is read from the `PORT` environment variable.

## Files

- `server.js`: web server and lobby server (WebSocket)
- `public/index.html`: the whole game
