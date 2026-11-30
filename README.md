# Nutella School Showdown (Three.js + Node.js)

A 3D third-person action game built with Three.js and Express, ready for Render deployment.

## Controls
- **W A S D**: Move
- **Shift**: Sprint
- **C / Ctrl**: Slide (momentum boost while sprinting!)
- **Left Click**: Slap with Nutella tissue (Melee, 1 dmg)
- **Right Click (Hold)**: Aim Down Sights (ADS) + Parabolic Throw Arc
- **ADS + Left Click**: Throw Nutella tissue (High damage / instant-kill on minions)
- **R**: Reload (Pull clean tissue from pocket & wipe on back of trousers)

## Local Setup
1. Run `npm install`
2. Run `npm start`
3. Open `http://localhost:3000`

## Render Deployment
1. Push this folder to a GitHub repository.
2. Create a new **Web Service** on Render.
3. Build Command: `npm install`
4. Start Command: `npm start`

The game server also hosts the `/multiplayer` WebSocket endpoint on the same Render port. Render terminates HTTPS in front of the service, and the browser automatically uses a secure WebSocket (`wss`) connection there.

## Multiplayer
- Choose Blondini, Stinklo, or Teo before spawning.
- Enter a player name; connected players and their selected characters appear in the level.
- A multiplayer connection is established automatically after spawning. The game remains playable if the connection is unavailable.
