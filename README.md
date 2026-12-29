<p align="center"><img src="docs/logo.svg" alt="Receivarr logo" width="120"></p>

<h1 align="center">Receivarr for Web</h1>

<h3 align="center">IPTV player, done right</h3>

A very opinionated IPTV player for your TV, phone and browser. It puts programmes first: you tune in for the match, and the channel is just where it happens to be.

**This repository:** the browser app and its small server, in one Docker container.

> **Beta.** Expect bugs and changes. You bring your own channels: Receivarr provides none.

**Receivarr:** [Overview](https://github.com/davidtvieira/project-receivarr) · [Android](https://github.com/davidtvieira/receivarr-android) · **Web** · [Companion](https://github.com/davidtvieira/receivarr-companion)

[Screenshots](#screenshots) · [Features](#features) · [What you get](#what-you-get) · [Requirements](#requirements) · [Install](#install) · [Settings](#settings) · [Recommended setup](#recommended-setup) · [How it works](#how-it-works) · [Troubleshooting](#troubleshooting) · [Development](#development)

## Screenshots

| Home | Explore | Guide |
|---|---|---|
| ![Web home](docs/screens/browser-home.jpg) | ![Web Explore](docs/screens/browser-explore.jpg) | ![Web guide](docs/screens/browser-guide.jpg) |

> **Demo screenshots.** Receivarr provides no channels. The channel names, logos and programmes are shown only as examples and belong to their owners.

## Features

- **Programmes first.** Home shows what's on now and next, with your favourites at the top
- **Keeps playing while you browse,** in a mini player
- **Multiview.** Several channels at once, within your connection limit: side by side, stacked, in a grid or picture-in-picture
- **Rewind live TV,** even on channels without catch-up. Turn it on in Settings
- Explore, TV guide and search
- Favourite channels and favourite categories
- Catch-up and rewind, from the start or from a chosen time
- Recordings, now or scheduled, with clash warnings and storage in use
- Audio, subtitles, picture size, stream details and picture-in-picture
- Parental PIN and locked channels
- Bug reports with logins and addresses blanked
- Dark and light themes, accent colours, English and Portuguese

**Only in the browser:** keyboard shortcuts (press `?`), TV remote and game pad navigation, deinterlacing, and installing it as an app (needs HTTPS).

## What you get

Start with a plain list, add your own [Dispatcharr](https://github.com/Dispatcharr/Dispatcharr) server, and the optional [companion](https://github.com/davidtvieira/receivarr-companion) if you use more than one device or share with others.

| | Simple | With Dispatcharr | And the companion |
|---|---|---|---|
| Sources | One Xtream login or M3U link | All your providers in one channel list | Same |
| Sign in with | The provider's login or link | Each person's own login and permissions | Same |
| Catch-up | Xtream only | Where the provider keeps an archive | Same |
| Account page | No | Yes | Yes |
| Casting | No | Chromecast and AirPlay | Same |
| Recordings | No | One shared list | Each person's own |
| Favourites, history and look | On each device | On each device | The same on every device |
| Programme pictures | From the guide's site | Channel logos instead | Kept for every app |
| The web server connects to | Your provider | Your own server | Your own server |

## Requirements

- Docker, or Node 20 or newer with ffmpeg
- **Dispatcharr 0.35.x** and a user with an XC password for each viewer, or an **Xtream Codes** login or **M3U link**

**Which password?** Sign in with the user's **XC password**. Recordings, account details and Dispatcharr's IP also need the user's **normal password to be the same**; the app warns you when it isn't.

## Install

### Docker

**Image:** `ghcr.io/davidtvieira/receivarr-web:latest`

Use the [`docker-compose.yml`](docker-compose.yml) in this repository, with your own Dispatcharr address. It also lists the extra options:

```yaml
services:
  web:
    image: ghcr.io/davidtvieira/receivarr-web:latest
    # build: .    # or build it from this folder
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      DISPATCHARR_URL: http://192.168.1.10:9191
      # COMPANION_URL: http://192.168.1.10:8998    # with the companion
    volumes:
      - web-data:/data                             # keeps viewers signed in after an update

volumes:
  web-data:
```

```sh
docker compose up -d
```

For the [companion](https://github.com/davidtvieira/receivarr-companion#docker), we recommend adding it to Dispatcharr's compose file, not this one.

To build the image yourself, use `build: .` in place of `image` and run `docker compose up -d --build`.

Then open port 8080.

### Without Docker

```sh
cp .env.example .env    # set DISPATCHARR_URL
npm ci && npm run build
npm start
```

## Settings

Environment variables, or lines in `.env`. None is required; restart after changing them. These are the main ones, and [`.env.example`](.env.example) explains them all:

| Setting | What it does | Default |
|---|---|---|
| `DISPATCHARR_URL` | Where Dispatcharr is. Without it, the app runs in Simple mode | unset |
| `COMPANION_URL` | Where the companion is | none |
| `PORT` | The port it listens on | `8080` |
| `RECORDINGS`, `CATCHUP_ENABLED`, `EPG_ENABLED`, `CAST` | `false` switches that part off | `true` |
| `CAST_BASE_URL` | This app's LAN address, for casting | found automatically |
| `DEINTERLACE_SERVER` | Deinterlace on the server with ffmpeg | `false` |
| `PRIVATE_SOURCES` | Simple mode: allow playlists on your own network | `false` |
| `USER_AGENT` | Who the app says it is to servers, for every viewer | each viewer chooses |
| `FRAME_ANCESTORS` | Other sites that may show the app inside their page, such as a dashboard | none |

Each viewer's own choices are in the app's Settings.

**With the companion**, your favourites, history, recent searches, theme, accent colour, language, rewind step and stretched pictures follow you to every app. The rest stays in each browser.

**The guide** is fetched from Dispatcharr every 2 hours (`EPG_TTL_HOURS`), or at once with **Refresh now**. How often Dispatcharr updates it is set there, in **M3U & EPG Manager**. In Simple mode, choose how often in Settings.

**If a provider refuses the app,** Settings can make it say it is VLC, Firefox or a name of your own (**User agent**). With `USER_AGENT` set on the server, that is always used and the setting disappears.

**Away from home**, use a VPN such as Tailscale, or a reverse proxy with HTTPS. Never expose Dispatcharr on an open port.

## Recommended setup

Home and Explore are built from your guide, so tidy channels give better suggestions.

1. **One channel, several streams.** In Dispatcharr, put every source and quality of a channel together. No duplicates, and a spare if one fails.
2. **The right guide on each channel.** Pick one with categories and pictures where you can.
3. **Favourite categories.** Choose and order them in Explore. Home shows those first.
4. **The companion next to Dispatcharr.** If you use it, run it on the same server, in [Dispatcharr's compose file](https://github.com/davidtvieira/receivarr-companion#docker). They start together, and it can share Dispatcharr's VPN.

## How it works

```mermaid
flowchart LR
    browser[Browser] --> web[Receivarr web] --> dispatcharr[Your Dispatcharr] --> provider([Your IPTV provider])
    web -. extras .-> companion[Companion<br/>optional] --> dispatcharr
    web -- simple mode --> provider
```

The browser only talks to the web server, which signs viewers in and fetches everything for them. The browser doesn't keep the password: it keeps an encrypted pass that only this server can open. The server holds logins in memory only.

In **Simple mode**, viewers choose which address the server reads, so it refuses addresses on your own network. If your playlist is on one, set `PRIVATE_SOURCES=true`, and only do so if you trust everyone who can open the app.

Over plain `http`, others on the same network could read a password while someone signs in. The sign-in page says so. HTTPS or a VPN such as Tailscale avoids it.

## Troubleshooting

| Problem | What to check |
|---|---|
| Sign-in refused | Use the XC password. After many wrong ones, wait 5 minutes |
| "That address is on a private network" | Simple mode with a playlist at home: set `PRIVATE_SOURCES=true` |
| Everyone has to sign in after an update | Keep `/data` in a volume, as in the compose file |
| No recordings or account details | The normal password must be the same as the XC one |
| HTTP 403 on a stream | Dispatcharr's network access settings block this server |
| No sound, or unsupported format | The browser can't decode it. Use a Dispatcharr stream profile that converts the audio |
| Choppy motion on a 1080i channel | Deinterlace **On this device**, or set `DEINTERLACE_SERVER=true` |
| No Cast button | Needs Chrome, a Chromecast on your network and HTTPS |
| No Multiview button | Your stream limit is 1 |
| Empty guide rows | The channel has no guide in Dispatcharr |
| Can't install it on a phone | Needs HTTPS. On iPhone, use Safari: Share, then Add to Home Screen |

## Development

React and Vite, served by a small Node server.

| Folder | What is in it |
|---|---|
| `src/app`, `src/features` | The signed-in shell, and one folder per area |
| `src/components`, `src/hooks`, `src/lib` | Shared pieces, app data, Dispatcharr access |
| `server` | Sign-in, proxy, recordings, playlists, ffmpeg |
| `test`, `e2e` | Unit tests and browser tests |

```sh
DISPATCHARR_URL=http://192.168.1.10:9191 npm start   # the server
npm run dev                                          # the app, reloading as you edit
npm run lint && npm test && npm run build
npx playwright install --with-deps chromium          # once, for the browser tests
npm run test:e2e
```

New interface text needs its Portuguese in `src/lib/i18n.pt.js`.

## Disclaimer

Receivarr provides no channels, streams or content, and does not support piracy. Use it only with sources you have the right to watch. It is an independent project, not affiliated with Dispatcharr, and comes with no warranty.

## License

[MIT](LICENSE)
