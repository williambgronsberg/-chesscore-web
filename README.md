# ChessCore

ChessCore comes in two editions that share one online server:

- **Web edition** (`web/`): play Stockfish in the browser, or create and join online rooms. Hosted on GitHub Pages.
- **Terminal edition** (`ascii_chess.py`): the keyboard-only game for the terminal, described below.

Web and terminal players can play each other in the same rooms.

## Web edition

| | URL | Deployed when |
| --- | --- | --- |
| **Prod** | https://williambgronsberg.github.io/-chesscore-web/ | a release PR is merged |
| **Dev** | https://williambgronsberg.github.io/-chesscore-web/dev/ | every push to `main` |
| **Online server** | `wss://chesscore-server.onrender.com` (Render, free plan) | every push to `main` |

**Stack:** Vue 3, Vite and TypeScript (set up like `website-portfolio`); [chessground](https://github.com/lichess-org/chessground) for the board; [chess.js](https://github.com/jhlywa/chess.js) for the rules in the browser; and [Stockfish.js 19](https://github.com/nmrugg/stockfish.js) (lite, single-threaded WASM, in `web/public/engine/`). The engine runs in the visitor's browser, so playing the computer needs no server. Online play uses `chess_server.py`, which checks every move with the rules in `ascii_chess.py`.

Features:

- **Against the computer:** Easy, Intermediate and Hard use the same Stockfish skill levels and think times as the terminal edition. You can play either colour. You get drag-or-click moves, legal-move dots, a promotion picker, check, checkmate and draw detection, a move list, captured pieces, undo, flip, resign and Copy PGN. The game survives a page reload (saved in `localStorage`).
- **Online:** create a room with a time control, share the 5-letter code or the invite link (`?room=CODE`), and play with clocks, chat, draw offers and resign. A dropped connection or a page reload rejoins the room automatically.
- Light and dark mode, and phone widths down to 360 px.

### How dev and prod work

Same flow as `website-portfolio`. Both builds are served from this repo's GitHub Pages site, so no second repo or deploy key is needed:

1. Work on a branch and open a PR. **CI** (`.github/workflows/ci.yml`) typechecks and builds the web app and runs the Python tests.
2. Merge to `main`. **Release and deploy** (`release.yml`) builds `main` into `/dev/`. The dev site shows a "dev" badge and is `noindex`.
3. In the same run, release-please keeps a `chore(main): release x.y.z` PR open with the version bump and changelog. Use conventional commits (`feat:`, `fix:` …) so they show up in it.
4. Merge the release PR. It tags the release, and the root of the site is rebuilt from that tag (prod). Until the first release, the root redirects to `/dev/`.

### One-time setup

1. **Pages:** go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
2. **Release PRs:** go to **Settings → Actions → General → Workflow permissions**, choose **Read and write permissions**, tick **Allow GitHub Actions to create and approve pull requests**, and click **Save**.
3. **Render:** go to [dashboard.render.com](https://dashboard.render.com) → **New → Blueprint** and pick this repo. `render.yaml` creates `chesscore-server` (Docker, free plan, Frankfurt, health check `/health`). If Render gives it a different URL, update `VITE_ONLINE_SERVER` in `web/.env.production`.
4. Optional repository **variable** `PROD_BASE_PATH`: set it to `/` if you put the site on a custom domain (and add a `web/public/CNAME`).

The free Render plan sleeps after 15 idle minutes. The web app pings `/health` when someone opens the online menu, and it shows a "waking the server" message while it waits (up to about a minute). `ALLOWED_ORIGINS` in `render.yaml` limits which websites may connect. Terminal clients don't send an Origin header, so they're always allowed.

### Mac and Windows app

`desktop/` puts the web edition in its own window with Electron. Playing the computer works offline. Every push to `main` that touches the app builds both files (`desktop.yml`) and puts them on the `desktop` release, which the download button points to.

```
cd desktop
npm install
npm run dmg        # on a Mac: desktop/dist/ChessCore-mac.dmg
npm run exe        # on Windows: desktop/dist/ChessCore-windows.exe
```

The apps are not signed with a paid developer certificate, so the first time macOS and Windows ask if you trust them.

### Local development

```
pip install -r requirements.txt
python chess_server.py          # online server on ws://localhost:8765

cd web
npm install
npm run dev                     # http://localhost:5173, talks to the local server
npm run build                   # typecheck and build to web/dist
```

The Stockfish files in `web/public/engine/` come from the `stockfish` npm package (v19.0.2, `bin/stockfish-19-lite-single.*`). They're committed so the build doesn't download the 200 MB package. To update them, run `npm pack stockfish` and copy the two `lite-single` files.

Licence note: Stockfish, Stockfish.js and chessground are GPL-3.0, so the web edition is distributed under GPL-3.0 as well.

---

# ChessCore Terminal Edition

A fully playable chess game for the terminal. No mouse, no typed moves. Offline play needs only the Python standard library. Online play uses a small relay server and the `websockets` package.

## Run (offline)

```
py ascii_chess.py
```

Build a standalone `ChessCore.exe` (one file, no Python or separate Stockfish executable needed on the other computer). Install `pyinstaller` and `websockets` first, and place the Windows Stockfish executable at `stockfish\stockfish.exe`:

```
py -m PyInstaller ChessCore.spec
```

The result is `dist\ChessCore.exe`. Copy it to the other computer and run it in a terminal (Windows Terminal or cmd), then set **Play Online → Server** to the host's address. Saves and `online.json` are written to the folder you run it from.

## Play against the computer

Select **Play against computer**, then **Easy**, **Intermediate**, or **Hard**. You play White; Stockfish plays Black. Saves retain the selected difficulty, including when a game is continued or loaded.

When running from Python, this mode needs a compiled Stockfish executable; the `stockfish` source folder alone is not enough. Place `stockfish.exe` next to `ascii_chess.py`, in `stockfish\`, or in `stockfish\src\` (on Linux/macOS, use `stockfish`), or add it to your PATH. Alternatively, set `CHESSCORE_STOCKFISH` to the full executable path. The Windows build includes Stockfish; the Docker client needs it installed separately.

Stockfish is licensed under GPLv3; its license is included in the build. The official Stockfish 19 source is available at https://github.com/official-stockfish/Stockfish/releases/tag/sf_19. Check its license obligations before distributing the executable.

Easy, Intermediate, and Hard use Stockfish skill levels 0, 10, and 20, with up to 200 ms, 500 ms, and 1 second of thinking time respectively. If the engine cannot start or returns an invalid move, the game displays an error and offers to save before returning to the menu.

## Download page

Open [index.html](./index.html) to preview the terminal-themed download page. To publish it, upload only `index.html` and `dist\ChessCore.exe` to your static host, keeping the EXE in a `dist` folder next to the page.

## Controls

| Key | Action |
| --- | --- |
| Arrow keys | Move cursor / menu selection |
| Space | Select a piece, then move it |
| Enter | Confirm menu choice / promotion piece |
| Esc | Cancel selection |
| F | Flip the board |
| S / L | Save to / load from `save.json` (offline) |
| Q | Quit (asks whether to save; then shows a simulated Ubuntu-style server failure screen before exiting normally) |

Cursor `[♙]`, selected piece `{♙}`, legal move ` ○ `, capture ` ✕ `. The last move is highlighted, and a king in check is shown on a red square. The side panel shows whose turn it is, captured pieces with the material lead, and the move list in standard notation.

The board grows automatically when the terminal is at least 30 rows tall (33 for online play), and gets wider at 88 columns. Smaller windows use the compact board. To enlarge the piece characters too, increase your terminal's font size.

## Online play

One player picks **Play Online → Create room**, chooses a time control and shares the 5-letter room code. The other picks **Join room** and types the code. The server validates every move, runs the clocks and relays chat.

| Key (online) | Action |
| --- | --- |
| T | Chat (Enter sends, Esc cancels) |
| R | Resign |
| D / X | Offer or accept a draw / decline an offer |
| Q | Leave (resigns an active game) |

If the connection drops, the client reconnects automatically. A player who stays away more than 60 seconds forfeits.

The server address is set under **Play Online → Server** (saved in `online.json`), or with the `CHESSCORE_SERVER` environment variable. The default is `ws://localhost:8765`.

## Docker

Run the server:

```
docker compose up -d server
```

It listens on port 8765 and has a health check at `http://localhost:8765/health`. Set `ALLOWED_ORIGINS` (comma-separated) to restrict which web pages may connect. Stop it with `docker compose stop server`.

Run the terminal client in a container (needs an interactive terminal; it connects to the server container):

```
docker compose run --rm client
```

Saves from the container client live in the `chess-data` volume.

To play over the internet, host the server on a machine with a public address and put a TLS reverse proxy in front of port 8765 (for example Caddy or nginx), then set the client's server address to `wss://your.domain`. Plain `ws://` is fine on a local network.

Without Docker: `pip install -r requirements.txt`, then `py chess_server.py` (`HOST` and `PORT` environment variables are supported).

## Tests

```
py -m unittest test_notation test_online test_shutdown test_computer -v
```

## Rules implemented

All piece movement, captures, check, checkmate, stalemate, castling, en passant, promotion, plus draws by insufficient material and the 50-move rule.

## Files

- `ascii_chess.py`: the game, Stockfish opponent and online client. Game logic is pure functions on a state dict (pieces stored as `wp`, `bk`, ...), followed by the save system, engine support, input, rendering, menus, the game loops and the online client.
- `chess_server.py`: the online relay server. It imports the rules from `ascii_chess.py`.
- `Dockerfile`, `docker-compose.yml`, `requirements.txt`: container setup.
- `test_online.py`: server tests.
- `web/`: the web edition (Vue + Vite + TypeScript).
- `render.yaml`: Render Blueprint for the online server.
- `.github/workflows/`: CI, and release plus dev/prod deploy.
