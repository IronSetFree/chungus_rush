# Chungus Rush

**[Play Chungus Rush](https://chungus-rush-25.tenaciousshortbread128.chatgpt.site)**

Dodge defenders as No. 25, chase the clock, and compete for a spot in the online top ten. Every touchdown adds five seconds. A tackle costs four. Use Rush to break through a line of defenders.

![Chungus Rush game art](public/art/rush.webp)

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | A / D or left / right | Drag or hold a direction button |
| Rush | Space | Tap Rush |
| Pause | P or Esc | Tap pause |
| Toggle sound | M | Tap the speaker |

After the whistle, enter up to three letters or numbers and choose **Post score**. Open **Leaderboard** to switch between **Online** and **My runs**.

## Run locally

Use Node.js 24.5 or newer. The server uses the built-in SQLite module and has no third-party runtime dependencies.

```sh
git clone https://github.com/IronSetFree/chungus_rush.git
cd chungus_rush
npm test
npm start
```

Open [localhost:3000](http://localhost:3000). Scores are stored in `.local/` by default. To use another location, set `DATA_DIR` before starting the server.

## Deploy a new Railway project

Run the following from the repository root using the Railway CLI. Choose the workspace you want to host the game in. Use these steps for a new project only.

```sh
railway login
railway init --name chungus-rush
railway add --service game
railway volume add --service game --mount-path /data
railway up --service game --detach
railway domain --service game
```

Railway uses the Dockerfile and exposes `PORT`. Keep one replica and the volume mounted at `/data`. The app reads `RAILWAY_VOLUME_MOUNT_PATH`. It checks that a volume is attached at startup on Railway so a redeploy cannot silently discard the leaderboard. Use the service's public HTTPS URL. A service and volume can incur Railway usage charges.

Open Leaderboard and select Online. A fresh database has no public scores. Finish a run, enter up to three letters or numbers and choose Post score. Verify that another browser sees the same result. The endpoint `/health` returns OK when the database is readable.

Each deployment uses its own database. A new Railway instance starts with an empty leaderboard, separate from the live game linked above.

## Score rules

Each browser has an anonymous player ID and can keep one online best. Points rank first, followed by yards, then earlier posts. The public table shows initials, points, touchdowns and yards. The game saves the local top ten separately. Submitting a run also sends its steering and Rush controls for server verification. The server replays those controls without storing the input log. Run tickets expire after two hours and are cleared on later starts. Changing devices or clearing site data creates a new player ID.

## Railway references

- [Service creation](https://docs.railway.com/cli/add)
- [Volumes](https://docs.railway.com/cli/volume)
- [Deployment](https://docs.railway.com/cli/up)
- [Domains](https://docs.railway.com/cli/domain)
