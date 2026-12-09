# Mexican Spanish at Home

A small installable app (PWA) for two learners, with separate sign-ins and progress saved to Cloudflare. Each day is about five minutes: **ten new words, one grammar rule, and one line to say out loud at home**. The Spanish is colloquial Mexican from day one (*primo*, *cuate* or *compa* before *amigo*; *ahorita*, *nomás*, *¿mande?*).

Built from the Spanish courses in the `education` repo (`courses/mexican-spanish.md` and `courses/mexican-spanish-vocab.md`, copied into `content/source/`).

## What is in the app

- **Sign in once, stay signed in.** Each person has their own username and password. The session lasts until you tap *Sign out*. Passwords are hashed with PBKDF2-SHA256; the session cookie is HttpOnly and Secure, and only a hash of it is stored.
- **Progress saved to Cloudflare D1.** Words, reviews and completed days sync across phones and browsers. If you are offline, progress is kept on the phone and synced when you reconnect. Conflicts resolve last-write-wins per word and per day.
- **Today screen.** The current day, its words, the rule, and the line to say tonight.
- **The five-minute session.** Up to three words due for review, then the day's new words (listen, reveal, *Got it* or *Again later*), then one grammar check, then the homework line. Each step saves as you finish it.
- **Review.** Words come back the day after you learn them, and more often when you miss them. A word moves from multiple choice to typed recall once you have recalled it twice, so production gets practised, not only recognition.
- **Progress.** Every day as a tile; tap a finished day to see it again.
- **Listening** uses the device's own Spanish voices (Mexican Spanish is preferred). No network calls and no API keys.

## Content

- `content/days/*.md`: the hand-written days. Each day has a `Rule:`, a `Body:`, optional `Example:` lines, a `Check:` with one `+` (right) and `-` (wrong) options, a `Say:` homework line and an optional `Why:`.
- `content/source/colloquial.txt`: colloquial Mexican alternatives, `standard :: colloquial forms | note`. These appear on the card next to the standard word.
- `content/source/*.md`: the two source courses. Their `Term :: definition` lines form the word pool, filled in order.

`npm run content` builds `src/generated/course.json`. The build fails if a day has no grammar rule, no check, no homework line, or if day numbers are not contiguous.

**Phase 1 is 100 days.** That uses 1,000 of the 2,910 pool words. Each day is fully written (rule, check and homework). The rest of the pool is not scheduled yet; adding days means writing the rule, check and homework for each one.

## Run it locally

    npm ci
    npm run build                                  # content + app into dist/
    npx wrangler d1 migrations apply spanish-learning --local
    CREATE_USER_PASSWORD='a-long-password' npm run create-user -- --username me --name "Me" --target local
    npx wrangler dev --local --port 8787           # open http://127.0.0.1:8787

For development with hot reload, run `npm run dev` (Vite proxies `/api` to port 8787 while `wrangler dev` is running).

## Deploy to Cloudflare

The D1 database `spanish-learning` already exists in the Cloudflare account (its id is in `wrangler.jsonc`). From a machine with Wrangler logged in:

    npx wrangler login                                  # once, in a browser
    npm ci
    npm run db:migrate                                  # applies worker/migrations to the remote database
    npm run create-user -- --username me    --name "Your Name"  --target remote
    npm run create-user -- --username boss  --name "Boss Name"  --target remote
    npm run deploy                                      # builds, then wrangler deploy

`create-user` asks for the password at a hidden prompt, stores only its hash, and signs out any existing sessions for that account. Run it again with the same username to reset a password.

## Tests

    npm test          # content build, unit tests, API tests against SQLite with the real migration
    npm run e2e       # browser smoke test (needs a running app and a test account, see tests/e2e/smoke.mjs)

## Project layout

    content/        source courses, colloquial overrides, hand-written days
    tools/          build-content.mjs, course-lib.mjs (pure parser), create-user.mjs
    src/            the app (vanilla JS, no framework): ui/ views, lib/ store, srs, plan, api, speech
    worker/src/     Cloudflare Worker: api.js (login, logout, me, sync), password.js (PBKDF2)
    worker/migrations/  append-only SQL migrations (never edit an applied one)
    tests/          node:test unit and API tests, plus the Playwright smoke test

## Decisions and known gaps

- **Passwords, not passkeys.** The Repo Rules doc prefers WebAuthn passkeys for personal PWAs. Passkeys need a second round of work (registration flow, credential storage, recovery), so this version uses username and password with throttling. Passkeys are the next step.
- **No CI yet.** The Repo Rules doc asks for pinned GitHub Actions and Lighthouse CI on every PR. Pinning needs the action SHAs looked up with GitHub access, which was not available when this was built.
- **Time zone.** Progress is stored as epoch milliseconds. The streak counts calendar days in the device's own time zone.
- **Colloquial coverage.** 82 of the 1,000 Phase 1 words have colloquial alternatives. The list in `content/source/colloquial.txt` is meant to grow.
- **Storage on iOS.** The server copy is the source of truth. The phone copy is a cache, so iOS evicting it loses nothing except unsynced changes, which are sent when the app next opens.
- The homework lines are written for a partner at home. Edit them in `content/days/` if the boss's home practice is different.

Sources: `content/source/mexican-spanish.md` and `content/source/mexican-spanish-vocab.md` from the `education` repo (not modified there).
