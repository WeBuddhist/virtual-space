# WeBuddhist Space · virtual temples in English and Tibetan

A quiet, multiplayer 3D temple in the browser, in English and Tibetan.
Phase 1 (this MVP) is a clean-room reconstruction of the interaction model of
[sansatemple.com](https://sansatemple.com). See [docs/reverse-engineering.md](docs/reverse-engineering.md)
for what was observed on that site and how.

## Run

```bash
npm install
npm run dev        # Worker (wrangler dev) on :8787 + Vite on :5173
```

Open http://localhost:5173. Open a second tab to see another visitor.
`?room=room-07` picks a room, `?time=21:00` pins the temple clock (to preview night and prayer times).

### Sign in (optional)

Visitors can sign in from the top of Settings with their WeBuddhist account, the same one as on webuddhist.com: Google, Apple, or an email and password. A new account can be made here too, and a forgotten password reset (its link opens on webuddhist.com). The temple is the same without signing in.

It works as webuddhist.com does it, against the same WeBuddhist backend:

- **Email and password** go straight to the backend (`/api/v1/auth/login`, `/register`).
- **Google and Apple** go through Firebase only to prove who someone is. The Firebase ID token is traded at `/api/v1/auth/firebase/exchange` for the backend's own tokens, and Firebase is let go (it is kept in memory only).
- **The session** is the backend's tokens. The refresh token is kept in localStorage, so a visitor signs in once on a device. The access token it buys (`/api/v1/auth/refresh-token`) lives in memory and is renewed a minute before it expires. A refresh token the backend refuses (they last 30 days) signs the visitor out.
- **The Worker** passes `/api/...` on to the backend (`BACKEND_URL` in `wrangler.jsonc`), the way webuddhist.com's own server does. Only the calls the temple makes pass (`shared/api.ts`). Add a path there before calling a new one.
- **The name over a signed-in visitor:** once connected, the client sends its access token over the presence socket (`auth`, never in the URL). The room asks the backend whose it is (`/users/info`) and shows that name to everyone in the room: the account's display name, else first and last name, at most 40 characters. A token the backend turns down, or signing out, brings back the room's quiet name. At most one check per visitor every 3 s.
- **Using it:** `session` in `src/session.ts`: `session.person`, `await session.token()` (a current access token for `Authorization: Bearer …`), `session.api(method, path)`, `session.onChange(fn)`.

Setup:

- **Firebase (Google and Apple):** the `VITE_FIREBASE_*` values of webuddhist.com's own Firebase project (see `.env.example`), in `.env.local` for development and as build variables in Workers Builds for production. Without them only email sign-in is offered. In that project, add `space.webuddhist.com` to Authentication → Settings → Authorized domains.
- **Backend for local development:** `BACKEND_URL=https://test.api.webuddhist.com` in `.dev.vars` (production uses `https://api.webuddhist.com`).
- **Cost:** the Firebase SDK (about 30 kB gzipped) is fetched only when the sign-in sheet opens.

### What is on: the notice board

Each temple has a notice board of the events on WeBuddhist, standing on the way in (and marked on the map). It lists what is on now and coming up, the events held at that temple first; clicking it walks there and opens a sheet with each event's pamphlet (picture, when and where, what it is about, links) and its YouTube videos, played right there while the temple's sound goes quiet.

- **Where the events come from:** the backend's public `GET /api/v1/events`, asked without a sign-in. The Worker keeps that answer a minute and gives it to every visitor who asks (`SHARED_SECONDS` in `shared/api.ts`, `worker/recent.ts`), so a busy temple asks the backend once a minute.
- **Which temple an event belongs to:** one within 2.5 km of the event's map point, else one its place is named after (`where` in each temple's definition, `src/rooms/index.ts`). An event with no place at all may be matched by its title ("Bodhgaya 2026"). Everything else is listed after, as on elsewhere or online.
- **Where the board stands:** `board` in a site, else a few steps ahead and to the right of where a phone arrives, so it is inside the smaller area every visitor can reach.
- **Videos** play from YouTube's privacy-enhanced player (`youtube-nocookie.com`), with a link to YouTube for any that can't be played elsewhere. Descriptions are Markdown, rendered as text only (`src/kit/markdown.ts`).

### Phones

A touch screen whose short side is at most 900 px loads a lighter temple (`src/kit/area.ts`):

- **A smaller area** round each temple's heart (`AREA` in each site). Walking stops at its edge, scenery beyond it is not built, and the haze closes in. Every seat, offering spot, the burner and the circumambulation path stay inside and in place, so phone and desktop visitors in one room still see each other in the same seats.
- **Lighter parts at Bodh Gaya**: the whole site, from smaller pictures and about half the triangles. A device that loses its graphics twice over it gets the earlier temple instead (`src/rooms/sites/bodhgaya/which.ts`).

The statues are not made lighter: every device gets the same Gaussian-splat images (`src/kit/splat.ts`), with the sculpted stand-ins shown only while a splat loads.

`?area=small` or `?area=full` forces either on any device; `?site=before` opens the earlier Bodh Gaya (`?site=kimi` or `?site=hand` picks its architecture).

## Deploy (Cloudflare)

A single Worker (`worker/index.ts`, config in `wrangler.jsonc`) serves the built site, `/rooms`, the
`/presence` WebSocket, and `/api` (the sign-in calls, passed on to the WeBuddhist backend). Each room is a Durable Object with hibernating WebSockets, and a `Lobby` object keeps the room counts.

- **Production:** Cloudflare Workers Builds watches `main` on GitHub, runs `npm run build`, then `npx wrangler deploy`.
- **Domain:** `space.webuddhist.com` is declared as a custom domain in `wrangler.jsonc`, so deploying creates the DNS record.
- **Manual deploy:** `npx wrangler login`, then `npm run deploy`.

## What's in the MVP (parity with sansatemple)

| Feature | Status |
|---|---|
| Third-person child-monk avatar; click-to-walk, WASD/arrows, drag to orbit, wheel/pinch zoom | ✅ |
| Courtyard path → open-front hall with signboard, pillars, lanterns, painted altar wall | ✅ procedural |
| Central Buddha flanked by wisdom + compassion attendants (Manjushri, Avalokiteshvara) | ✅ procedural |
| Cushions to sit on; four resident practitioners kneeling | ✅ |
| Palms-together greeting, repeating prostrations (stop ends with a greeting) | ✅ |
| Wood fish overlay with tap + autoplay | ✅ |
| 108-bead mala overlay with bead/round counter | ✅ |
| Offer incense at the burner; smoke visible to everyone | ✅ (no queue yet) |
| 100 rooms × 100 visitors, room picker with live counts | ✅ |
| Presence: names, moves, poses and practices synced live; a signed-in visitor's own name over them | ✅ |
| Day/night by temple clock (06:00–18:00) | ✅ |
| Personal chanting + communal dawn (05:00) and evening (18:00) prayers | ✅ synthesized drone placeholder |
| Sound settings: ambient / effects / chanting volume, background playback | ✅ |
| Visitors list, exit screen, hidden-tab rest screen | ✅ |
| English ⇄ Tibetan UI | ✅ (Tibetan needs native review) |
| Dress panel (button at the left side): monk (default), man or woman; Tibetan, Theravada or Zen robes, jeans, Tibetan chuba or temple white; remembered and seen by everyone | ✅ |
| Incense queue, offering box/donations, visit-token resume, regional sharding | ⏳ not yet |

Keys: `WASD`/arrows walk · hold `Shift` run · hold `C` crouch · `Space` jump · hold `T` prostrate (hold again to stop; `1`/`E` toggle it at once) · `M` map (where to do what; tap a place to go) · first person: zoom all the way in or the eye button, the mouse looks, `Esc` leaves · `2` mala · `3` palms · `5` wood fish · `Esc` close.

## Layout

```
src/temple.ts    one temple definition: hall, statues, audio, service times, zone
src/world.ts     procedural scene + day/night
src/avatar.ts    avatar rig, poses and body (Look = who, dress and skin)
src/dress.ts     what the avatar can wear: each dress's pieces and colours
src/wardrobe.ts  the dress panel at the side
shared/looks.ts  the who and dress ids the client and Worker share
src/player.ts    input, camera, movement, collisions
src/net.ts       presence client
src/audio.ts     Web Audio synthesis (wind, birds, bowl, wood fish, mala, chant)
src/overlays.ts  mala and wood fish
src/i18n.ts      English / Tibetan strings
src/session.ts   the signed-in visitor: the WeBuddhist backend's tokens, kept and renewed
src/account.ts   the account row in Settings and the sign-in sheet
src/firebase.ts  Google and Apple through Firebase, traded for the backend's tokens
src/backend.ts   calls to the WeBuddhist backend at /api
shared/api.ts    the backend calls the Worker passes through, and which answers it shares
src/events.ts    what is on: events read, matched to temples and ordered for a board
src/events-ui.ts the notice board's sheet: the list, each event's pamphlet and videos
src/noticeboard.ts the notice board in the temple, and where it stands
worker/          Cloudflare Worker + Durable Objects (rooms, lobby)
```

## Phase 2: modular rooms and avatars

1. Turn `TEMPLE` into a registry: each room picks a temple definition (hall model, statues, soundscape).
2. Load hall/statue GLB models per temple, with the procedural ones as fallback.
3. Real chant recordings per temple (`audio.chantSrc`), plus per-room ambience.
4. Avatar picker: robe/shirt/skin colours, then models, saved per visitor and sent in `join`.
5. Server: persist the room ⇄ temple mapping in the Lobby object.

## Assets and content

No code, models, textures, fonts, wall art or audio from sansatemple.com are used.
Everything visible is generated in code; sounds are synthesized with Web Audio.
