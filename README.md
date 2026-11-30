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

Visitors can sign in from the top of Settings with Firebase Authentication (Google, or an email and password). The temple is the same without signing in.

- **Turn it on:** copy `.env.example` to `.env.local` and fill in the Firebase web app's config. For production, set the same `VITE_FIREBASE_*` names as build variables in Workers Builds. With no config, no sign-in is offered.
- **In the Firebase console:** enable the Google and Email/Password providers, and add `space.webuddhist.com` to the authorized domains.
- **Staying signed in:** Firebase keeps the session on the device (IndexedDB) and renews the ID token as it expires, so a visitor signs in once.
- **Using it:** `account` in `src/account.ts`: `account.person`, `await account.token()` (a current ID token for `Authorization: Bearer …`), `account.onChange(fn)`.
- **Cost:** the Firebase SDK (about 34 kB gzipped) is fetched only by visitors who open the sign-in sheet or were signed in last time.

### Phones

A touch screen whose short side is at most 900 px loads a lighter temple (`src/kit/area.ts`):

- **A smaller area** round each temple's heart (`AREA` in each site). Walking stops at its edge, scenery beyond it is not built, and the haze closes in. Every seat, offering spot, the burner and the circumambulation path stay inside and in place, so phone and desktop visitors in one room still see each other in the same seats.
- **The sculpted statues** instead of the Gaussian splats: the splat library (2.8 MB) and the splats (up to 5 MB each) are never downloaded (`src/kit/splat.ts`). At Wat Yai the small splat-only images become plain gilded figures.
- **Bodh Gaya's hand-made architecture**, about half the triangles of the Kimi one.

`?area=small` or `?area=full` forces either on any device; `?site=kimi` or `?site=hand` picks Bodh Gaya's architecture.

## Deploy (Cloudflare)

A single Worker (`worker/index.ts`, config in `wrangler.jsonc`) serves the built site, `/rooms`, and the
`/presence` WebSocket. Each room is a Durable Object with hibernating WebSockets, and a `Lobby` object keeps the room counts.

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
| Presence: names, moves, poses and practices synced live | ✅ |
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
src/account.ts   optional sign-in: the Settings row, the sign-in sheet, account.token()
src/auth.ts      Firebase Authentication, loaded only when needed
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
