# Receivarr Web: guide for contributors and coding agents

This file explains how the web app is built, why it is built that way, and how to change it. It is written for language models and for people who are new to the code. `README.md` is for the people who install and use it.

## Every change updates its documentation

**A change is not finished until everything that describes it is true again.** In the same change, update:

- [ ] This file: architecture, features, defaults, file names, commands
- [ ] `README.md`, when a user or someone installing it would notice the change
- [ ] `.env.example` and `docker-compose.yml`, for a server setting
- [ ] The **Portuguese** text in `src/lib/i18n.pt.js`, for any new or changed text
- [ ] `vite.config.js`, for a new address on the server
- [ ] The keyboard list in `src/features/shortcuts/shortcuts.js`, for a new key
- [ ] Tests: a new one for new behaviour, a corrected one for changed behaviour
- [ ] The Android apps and the companion, when the change touches something they share (see [The other repositories](#the-other-repositories))

If this file and the code disagree, the code is right: fix the file. Don't describe plans here, only what exists.

## What it is

Receivarr is an IPTV **player**. It provides no channels. This is its browser version: a React page, and a small Node server that stands between the page and the viewer's sources.

It runs in one of three ways, decided by the **server's settings**, not by the viewer:

| Mode | How it is chosen | What it adds |
|---|---|---|
| **Simple** | `DISPATCHARR_URL` is not set | Each viewer adds an Xtream login or an M3U link. No accounts, recordings or casting |
| **Dispatcharr** | `DISPATCHARR_URL` is set | Viewers sign in with their Dispatcharr user. Account page, recordings, casting |
| **Dispatcharr + companion** | `COMPANION_URL` is set too | Settings that follow the viewer, recordings per person, programme pictures |

**It must work fully without the companion.**

### Words used in the code

| Word | Meaning |
|---|---|
| **Programme** (`prog`, `p`) | One entry in the guide. `s` and `e` are its start and end, in milliseconds |
| **Channel** (`c`) | A live channel. `num` is its number, `gid` its group, `epgId` its id in the guide |
| **`cred`** | The signed-in login in the browser, `{ u, p, sealed }`. `p` is a **pass**, not the password. For a playlist also `playlist` and `host` |
| **Pass** | The password encrypted with a key only this server has. It starts with `s1.` (`server/pass.mjs`) |
| **Xtream Codes (XC)** | The provider protocol: `player_api.php`, `xmltv.php`, `/live/…`, `/timeshift/…`. Dispatcharr speaks it too |
| **XC password / normal password** | A Dispatcharr user's password for players, and for its own website and API. Only the first signs in |
| **Catch-up / timeshift / replay** | Watching something already broadcast, from the provider's archive |
| **Local rewind** | Going back in live TV from what the browser kept in memory |
| **Stream / slot** | One open connection to the source. Accounts have a maximum |
| **DVR access** | What Dispatcharr lets a user do with recordings: `none`, `view` or `manage` |
| **Hero** | The large picture at the top of Home |

## Architecture

```mermaid
flowchart LR
    subgraph browser [Browser]
        page["src<br/>React page"]
    end
    subgraph node [This server, port 8080]
        app["server/app.mjs<br/>routes"]
    end
    page -->|one address for everything| app
    app -->|channels, guide, video, sign-in| dispatcharr[(Dispatcharr)]
    app -->|extras| companion[(Companion)]
    app -->|simple mode| provider[(Provider)]
```

### Why there is a server

- **One address.** Browsers block pages that mix sites or load `http` inside `https`. If everything comes from one place, none of that matters, and one HTTPS certificate covers it all.
- **Keeping sign-ins under control.** Dispatcharr allows 3 logins a minute per address. The server keeps the tokens and shares them, so reloading the page doesn't log in again.
- **Things a browser can't do:** read a playlist from another site, repackage HLS, convert recordings to MP4, and free a stream slot immediately.
- **Privacy.** The browser never contacts a provider or a picture site.

It has **no web framework and no database**. It writes nothing except the key for passes and temporary copies of recordings. Settings live in the browser, or in the companion.

### Why plain JavaScript

The project is JavaScript and JSX without TypeScript, a state library or a CSS framework, to keep it small and easy to read. Keep it that way: don't add a dependency for something a few lines can do.

## Principles

1. **Programmes first.** Pages show *what is on*, not channel numbers.
2. **Streams are scarce.** Check the limit before opening one, count running recordings, and close a stream as soon as it isn't needed.
3. **Only the XC password signs in, and a refused password is never tried again automatically.** Reloading the page must not cause a new login either.
4. **With Dispatcharr, contact only the viewer's own servers.** A picture nobody has is replaced by the channel logo.
5. **Open at once.** Show the saved copy first and refresh behind it. An empty or failed answer never replaces good data.
6. **Never log a login.** Stream addresses contain the username and password. The server masks them, and reports to copy are blanked.
7. **Say what happened, briefly.** Each message makes sense alone and doesn't mention earlier tries.
8. **The same product as the Android apps.** Same pages, same settings in the same groups, same words.
9. **Never pure white or black. Nothing drawn behind or around a channel logo.** On/off settings are switches.

## The server

| File | What it does |
|---|---|
| `server/server.mjs` | Starts it |
| `server/app.mjs` | Decides which part answers which address. **Start here** |
| `server/config.mjs`, `env.mjs` | Every setting, read once |
| `server/session.mjs` | Signing in, and what each viewer may do |
| `server/pass.mjs` | The pass a browser keeps instead of the password |
| `server/attempts.mjs` | Wrong passwords, counted |
| `server/outside.mjs` | Reading addresses that a viewer or a playlist names, never the home network |
| `server/dispatcharr.mjs` | Calls to Dispatcharr's API, tokens, refused passwords |
| `server/proxy.mjs` | Passes Dispatcharr's addresses on |
| `server/streams.mjs` | Which streams are open, and closing them |
| `server/transcode.mjs` | Deinterlacing with ffmpeg |
| `server/recordings/` | Recordings, and their MP4 copies |
| `server/m3u/` | Simple mode |
| `server/companion.mjs` | Talks to the companion |
| `server/streaminfo.mjs` | Dispatcharr's details about a running stream |
| `server/static.mjs`, `respond.mjs` | The built page and what it may load, JSON answers |

### Addresses

| Address | What it does |
|---|---|
| `/config.json` | What this server offers. The page reads it first |
| `/about.json` | Dispatcharr's version and the supported one |
| `POST /seal` | Gives the pass for a password. Doesn't say if it is right |
| `POST /session` | Signs in. Gives a token, access to recordings and account details |
| `/player_api.php`, `/xmltv.php`, `/live/…`, `/timeshift/…`, `/api/…` | Passed on to Dispatcharr, or answered from the playlist in Simple mode |
| `/tc/live/…`, `/tc/timeshift/…` | The same video, deinterlaced here |
| `/stream-close?vpid=` | Closes a stream now |
| `/stream-info`, `/ip.json` | Stream details, Dispatcharr's IP |
| `/recordings`, `/rec/…` | Recordings |
| `/profile`, `/thumbnail`, `/refresh` | Passed on to the companion. 404 without one |
| `/debug.json` | Only with `DEBUG=true` |
| Anything else | A file of the built page, or `index.html` |

### Signing in

The page sends the login once per page load, and stays covered until the answer is in (at most 10 seconds): what the viewer may use is known before anything shows. The server signs in to Dispatcharr and answers with a token that lasts 12 hours, in memory. A restart ends the sessions, and the page signs in again by itself.

**The browser never keeps the password.** On sign-in it sends it once to `/seal`, keeps the pass, and uses the pass wherever the password would go. `app.mjs` opens it before any other code reads the address, so the rest of the server only sees real passwords. The key is in `DATA_DIR/key` and survives a restart. Dispatcharr repeats the password in its account answer, so `proxy.mjs` takes it out. Never send the browser an answer with the password in it.

- The XC password is checked first. A wrong one never reaches Dispatcharr's own login, which has only 3 tries a minute for everybody. One that Dispatcharr refuses is asked about at most twice a minute.
- After 20 wrong passwords from one address, or 10 for one name, in 5 minutes, unknown logins get 429 for a while. A login that was right before still works, because behind a proxy everyone has the same address.
- `check: true` is sent only when the viewer signs in, or presses **Refresh** or **Try again**. Without it, a password that was refused before is **not** asked about again.
- `signedOut: true` means that this server can't open the pass (its key is gone, or it is another server's). The page goes back to signing in.
- `mismatch: true` means that the XC password is right but Dispatcharr's own login refuses it. The viewer gets in, without recordings and account details, and sees a warning.
- `retry: true` means that Dispatcharr was limiting logins or didn't answer. The page may ask again later.

### Closing streams

Closing a tab doesn't always end a stream at once, and the account's slot would stay taken. So each stream has an id (`vpid`), and the page calls `/stream-close` when it changes channel. The server also ends a live stream that has stood still for 20 seconds.

### Deinterlacing

Interlaced channels (1080i) look choppy in a browser. There are two answers:

- **In the browser** (`DeinterlaceCanvas.jsx`): the viewer turns it on in the player.
- **On the server** (`DEINTERLACE_SERVER=true`): ffmpeg on an Intel GPU, with one process per channel, shared by its viewers. There is no CPU fallback, because it would overload a small server. When the GPU can't be used, the browser does it.

  ffmpeg asks Dispatcharr as the viewer who started it. Anyone who joins must have the channel in their own list (`mayWatch`). If not, the answer is 503, and the player asks Dispatcharr directly.

### Recordings

Dispatcharr saves MKV files, which browsers can't always play. On the first Play the server converts the recording to MP4 once, keeps it while someone watches, and then deletes it. With a companion, the list, limits and storage come from there.

### Simple mode

`server/m3u/` answers the same addresses as Dispatcharr, from a playlist. **The page doesn't know the difference**, so features don't have to be written twice. HLS channels are repackaged with ffmpeg without converting. Whoever can open the page can make the server read a web address, so:

- Everything goes through `outside.mjs`. It refuses private addresses, also behind a public name or a redirect, unless `PRIVATE_SOURCES` is set. **Never use `fetch` for an address from a viewer or a playlist.**
- ffmpeg gets such addresses only through this server's own `/m3u/relay`, for the same reason. Those are signed, so nobody can write one.
- What comes back is never served as a page: only video, sound, pictures and plain text.
- Playlists are limited to 50 MB, guides to 200 MB, unpacked.
- Only `http` and `https` channels are read from a playlist.

## The page

| Folder | What is in it |
|---|---|
| `src/main.jsx` | Reads the settings, then sets language and theme before the first paint |
| `src/app` | `App.jsx` (signed in or not), `Shell.jsx` (everything signed in), `useViewing.js`, `useMultiview.js` |
| `src/features` | One folder per page or area |
| `src/components` | Cards, buttons, icons, dialogs |
| `src/hooks` | Data for the app: channels, guide, favourites, recordings |
| `src/lib` | No React: settings, storage, translation, Dispatcharr's API, times |
| `src/debug` | Error screen, debug panel, reports to copy |
| `src/styles` | Colours and sizes (`tokens.css`), motion |

### How it fits together

- **`Shell.jsx` keeps one player mounted** for the whole visit. Going to another page makes it a mini player, without stopping the video. Don't mount a second main player.
- **`useViewing.js` is the only place that decides what choosing a channel means**: PIN, limit, normal player or a Multiview screen. Every page calls it.
- **State is React state and hooks.** What must last is in `localStorage` (`lib/storage.js`), and the channel list and guide are in IndexedDB (`lib/cache.js`).
- **`lib/config.js`** is what the server offers. `applySource` turns off what a playlist can't do.

### Playback

`src/features/player/playback/` has the video logic:

| File | What it does |
|---|---|
| `session.js` | One running stream: engine, 3 retries, a watchdog after 10 seconds without movement |
| `engines/mpegts.js`, `hls.js`, `native.js` | Three ways to play. MPEG-TS is the default. Safari and AirPlay use the browser's own |
| `localRewind.js` | How much live TV to keep |
| `usePlayback.js` | Connects it to React |

Old streams get 3 seconds to end before a new one starts, because servers release a slot late. Catch-up (`hooks/useTimeshift.js`) and local rewind look the same on the bar.

### Multiview

Several channels at once: picture-in-picture, side by side, stacked or in a grid. The account's stream limit less running recordings decides how many, up to 9. The first screen is the normal player. Only one is heard.

### Language

The interface is **written in English**. `lib/i18n.js` replaces whole texts on the screen with the Portuguese in `lib/i18n.pt.js`. Channel and programme names are never touched, as only exact interface texts match.

- A new text needs its line in `i18n.pt.js`, with exactly the same English.
- A text with a number or a name in it needs a pattern in `ptPatterns`.
- Mark content from the source with `translate="no"` if it could match an interface text.
- Portuguese is **European Portuguese**, with the same words as the Android apps.

### Remote control and keyboard

The page also works in a TV's browser. `features/remote/useRemoteNav.js` moves the focus to the nearest control in the direction pressed. `features/shortcuts/shortcuts.js` has the keyboard shortcuts.

`src/styles/remote-hover.css` is **generated** from every `:hover` rule by `scripts/gen-remote-hover.cjs`, before each build. Never edit it.

## Features

| Feature | What it does | Where |
|---|---|---|
| **Sign-in** | Dispatcharr user, or an Xtream login or M3U link in Simple mode | `features/auth` |
| **Home** | Hero, On now, Coming up, by favourite categories and channels | `features/home` |
| **Explore** | A row per category for the next 3 hours | `features/explore/rows.js` |
| **TV guide** | A timeline with search, group and favourites filters | `features/guide` |
| **Search** | Channels, on now, coming up, earlier | `features/search` |
| **Favourites** | Channels, and categories in order. A category the guide no longer has turns grey; Settings clears those when the viewer asks | `hooks/useFavourites.js`, `features/home/CategoryPicker.jsx` |
| **Player and mini player** | Keeps playing while browsing | `features/player`, `app/Shell.jsx` |
| **Watch page** | The player with the channel list and schedule beside it | `features/watch`, `features/channels` |
| **Catch-up and rewind** | From the start, from a time, or a few steps back. The bar is as long as the programme; with no guide to go by, live is at its far right; LIVE is said only at the top, and the way back to it shows at the bottom only when behind; with nothing to go back in it only shows progress. A pause counts as behind live, also with local rewind off | `features/player/hooks/useTimeshift.js`, `playback/barSpan.js` |
| **Multiview** | Up to 9 screens | `app/useMultiview.js`, `features/multiview` |
| **Casting** | Chromecast and AirPlay, with Dispatcharr only | `features/player/hooks/useCast.js` |
| **Picture-in-picture, lock screen controls, screen kept awake** | The browser's own abilities | `features/player/hooks` |
| **Deinterlacing** | In the browser or on the server | `hooks/useDeinterlace.js`, `server/transcode.mjs` |
| **Recordings** | Now, scheduled, from a time, every episode, play, download | `features/recordings`, `hooks/useRecordings.js` |
| **Clash warnings** | Before a recording starts with no free stream | `features/recordings/useRecordingConflict.js` |
| **Parental lock** | A PIN and locked channels, in this browser. After 5 wrong PINs each try waits longer | `features/parental`, `lib/parental.js` |
| **Account** | Name, role, subscriptions, streams, Dispatcharr's IP | `features/account` |
| **Settings** | The Android apps' groups, with one Discard / Save bar | `features/settings` |
| **Synced settings** | With the companion only | `lib/profile.js`, `lib/profileDiff.js` |
| **User agent** | Who the server says it is, to Dispatcharr or to the provider in Simple mode. Each viewer's choice travels as a cookie; `USER_AGENT` on the server overrides it and hides the setting | `lib/agent.js`, `server/outside.mjs` |
| **What's new** | Once after an update, and from Settings. Write its lines and version again for each release | `lib/whatsNew.js` |
| **Themes** | Dark, light or the device's, five accents | `lib/themes.js` |
| **Install as an app** | Needs HTTPS | `public/manifest.webmanifest`, `public/sw.js` |
| **Problem reports** | Copied by the viewer, with logins and addresses blanked | `src/debug` |

There is no sleep timer in the browser, and no switch for the server or the companion: whoever runs the server decides those.

### What follows the viewer

With the companion: favourite channels, favourite categories, recently watched, last watched programme, recent searches, theme, accent, language, rewind step and stretched pictures. The rest stays in the browser.

`lib/profile.js` remembers what the server last said. What differs from it was changed here, and is sent, one second after the last change. For everything else, the server's copy wins. It is read when the page opens, and at most once a minute when the viewer returns to it.

## Server settings

All are read in `server/config.mjs`, described in `.env.example`, and optional. The README lists the main ones. To add one:

1. Read it in `config.mjs`, with a default.
2. Describe it in `.env.example`.
3. If the page needs it, add it to `CLIENT_CONFIG` and read it in `src/lib/config.js`. **Everything in `CLIENT_CONFIG` is public**, so never put a secret there.
4. Add it to the README if most people should know about it.

## Working on it

You need Node 20 or newer, and ffmpeg for deinterlacing, HLS playlists and recordings.

```sh
npm ci
DISPATCHARR_URL=http://192.168.1.10:9191 npm start    # the server, port 8080
npm run dev                                           # the page, port 5173, reloads as you edit

npm run lint
npm test                                              # server and lib tests
npm run build                                         # also creates remote-hover.css
npx playwright install --with-deps chromium           # once
npm run test:e2e                                      # after a build
```

`npm run dev` sends the server's addresses to `http://127.0.0.1:8080`, or to `SERVER_URL`. The list is in `vite.config.js`. **A new address that isn't in it answers with the page's HTML while developing.**

### Tests

- `test/*.test.mjs` use Node's own test runner. They start the real server against a fake Dispatcharr and companion (`test/fake.mjs`), and check answers and which requests were made. No test needs a real server.
- `e2e/app.spec.js` opens the built app in Chromium, with a fake Dispatcharr (`e2e/server.mjs`). Add one for anything a viewer clicks through.

## How to…

**Add a page:** a folder in `src/features`, an entry in `features/layout/NavRail.jsx`, and its place in `Shell.jsx`. Get data from the hooks that `Shell` already has.

**Add a setting for the viewer:** add it to `lib/prefs.js`, show it in `features/settings/SettingsPage.jsx` in the same group as on Android, and let it wait for Save.

**Make a setting follow the viewer:** add its name to `KEYS` in the companion's `src/features/profile/store.js` and publish the companion **first**. Then add it to `lib/profile.js` here and to the Android apps.

**Add an address to the server:** a handler, a line in `app.mjs`, a line in `vite.config.js`, and a test. If it is about a viewer, find them with `userOf(req)`.

**Change how video plays:** start in `session.js`, and test live, catch-up, a channel that fails, changing channels quickly, and Safari.

**Support a new Dispatcharr version:** change `"dispatcharr"` in `package.json` once it is tested, together with the companion, the Android apps and the READMEs.

## Branches and releases

`dev` collects finished work. `main` is what people run.

1. Start a branch from `dev`: `git switch -c short-name origin/dev`.
2. Make the change with its tests, texts and documentation.
3. Push the branch and open a pull request against **`dev`**.
4. A pull request from `dev` to `main` makes a release.

**Never commit, merge or push to `dev` or `main` yourself, also not on your own machine.** Your local `dev` is only a copy of GitHub's: update it with `git pull` and leave it alone. Every change, however small, goes in through a pull request.

| Workflow | When | What it does |
|---|---|---|
| `.github/workflows/ci.yml` | Pull requests | To `dev`: lint and the unit tests. To `main`: the page build, the browser tests and the Docker build too |
| `.github/workflows/dev.yml` | Code pushed to `dev` | Publishes the image as `:dev` and with its number, and replaces the **dev** pre-release, which says which one it is. `0.1.1-dev.4` is the fourth commit, on the way to 0.1.1 |
| `.github/workflows/release.yml` | Code pushed to `main` | Publishes the next version and `:latest`. It was tested in the pull request. **People who update get it** |

Changes to only `.md` files or `docs/` publish nothing.

Every image carries its version in the label `org.opencontainers.image.version`, which dashboards and update checkers read.

> The dev pre-release has a git **tag** called `dev`, the same name as the branch. Write `origin/dev` to start a branch, or Git may take the tag.

### Which tests run where

| Where | What runs |
|---|---|
| Your own branch, on your machine | Only the tests of what you changed: `node --test test/signin.test.mjs` |
| The pull request to `dev` | Lint and all unit tests |
| After the merge to `dev` | The image `:dev`, without tests |
| The pull request to `main` | Lint, all unit tests, the page build, the browser tests and the Docker build |
| After the merge to `main` | The release, without tests |

### Commit messages

Every commit, merges too, is written as `type: short description of what is done there`.

| Type | For |
|---|---|
| `feat` | Something new for the viewer |
| `fix` | A bug or a security problem |
| `refactor` | The same behaviour, better code |
| `perf` | The same behaviour, faster |
| `docs` | Only documentation |
| `test` | Only tests |
| `ci` | Workflows and publishing |
| `chore` | Anything else: dependencies, merges |

```
feat: add support for other processors
fix: bug on opening webpage on firefox
refactor: tailscale module
```

Lowercase, short and plain. One kind of change per commit. Pull request titles are written the same way: GitHub uses the title as the message of the merge.

## The other repositories

| Repository | What it is | What must stay the same |
|---|---|---|
| [receivarr-android](https://github.com/davidtvieira/receivarr-android) | TV and phone apps | Features, words, settings, error messages (`lib/errorText.js`) |
| [receivarr-companion](https://github.com/davidtvieira/receivarr-companion) | The optional server | Its routes, and the names of the synced settings |
| [project-receivarr](https://github.com/davidtvieira/project-receivarr) | The overview page | Its feature list |

## Easy to get wrong

- Editing `remote-hover.css`, or forgetting `vite.config.js`.
- Adding English text without its Portuguese.
- Making a page reload log in to Dispatcharr again.
- Logging a request's full address.
- Loading anything from another site. The only exception is Google's Cast script, and only where casting is possible. `static.mjs` tells the browser to block the rest, and inline scripts too, so something new has to be allowed there.
- Using features that need HTTPS (casting, installing, keeping the screen awake) without a path for plain `http`.
- Assuming the companion is there.

## Before you open a pull request

- [ ] It works in Simple mode, with Dispatcharr, and with the companion switched off
- [ ] It works with a mouse, on a phone, and with only the arrow keys
- [ ] English and Portuguese are there
- [ ] No login or address is logged or committed
- [ ] The tests of what you changed pass. GitHub runs the rest
- [ ] This file, `README.md` and `.env.example` are up to date
