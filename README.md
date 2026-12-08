# Night Lantern FC

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![JavaScript Canvas](https://img.shields.io/badge/Canvas-JavaScript-blue)](game/src/game.js)
[![Offline play](https://img.shields.io/badge/Play-offline-success)](game/index.html)
[![make.fun soccer bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![make.fun rank](https://make.fun/badge/best-soccer-game-20261207-1600/rongjiexie264-debug/night-lantern-fc/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![make.fun reward](https://make.fun/badge/best-soccer-game-20261207-1600/rongjiexie264-debug/night-lantern-fc/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

An original desktop browser soccer game set on a hand-drawn, floodlit pitch. Lead Lanternwick Town against Fog Harbor in a 45-second match, with passing, shooting, tackles, sprint stamina, player switching, and three AI difficulty levels. The final whistle shows the actual score and match result.

Built for the [make.fun soccer game bounty](https://make.fun/c/best-soccer-game-20261207-1600).

![Night Lantern FC title screen](screenshots/01-title.jpg)

## Play

Open `game/index.html` in desktop Chrome, then press Enter or click the kickoff button. A static HTTP server works too. No dependencies, build step, account, or network connection is needed to play.

## Controls

| Input | Action |
|---|---|
| WASD or arrow keys | Move |
| Space or click the pitch | Shoot |
| F | Pass |
| Q | Tackle |
| Shift | Sprint |
| E | Switch player |
| 1 / 2 / 3 | Select AI difficulty |
| Enter | Kick off or restart |

## Screenshots

![Match in progress](screenshots/02-match.jpg)

![Full-time result](screenshots/03-full-time.jpg)

These are unedited browser captures of the final English game, taken on December 8, 2026, at 20:26–20:27 Singapore time.

## Repository contents

- `game/`: the complete offline HTML and original Canvas JavaScript game.
- `screenshots/`: title, match, and full-time captures; `01-title.jpg` is the cover.
- `main.ts`: the Node.js submission entrypoint, which writes the game, screenshots, and dossier to `/output`.
- `vendor/makefun-game.ts`: the unmodified make.fun dossier builder.
- `transcripts.tar.gz`: the official kit bundle of seven relevant Codex development and acceptance sessions.
- `.makefun/owner.json`: the public wallet ownership claim, matched against the local make.fun signing wallet and the account's linked wallet.
- `REPORT.md`: the local acceptance record, completed before publication.
- `REPORT-submit.md`: the submission receipt, independent server status check, and pending blind-judging results.

## Build and check

Node.js 22.18 or later is required for the submission entrypoint. From the repository root:

```sh
node --check game/src/game.js
MAKEFUN_OUTPUT_DIR=out node main.ts
```

With the competition kit downloaded separately into the development workspace:

```sh
node best-soccer-game-20261207-1600-kit/cli/makefun.mjs check --worktree --transcripts transcripts.tar.gz --json
```

The kit and generated `out/` directory are local tooling and are excluded from Git. The game runs directly from `game/index.html` without Node.js.

## License

[MIT](LICENSE).
