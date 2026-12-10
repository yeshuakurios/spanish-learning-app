# Spanish at Home

A small installable app (PWA) with two courses, Mexican and Puerto Rican, and separate sign-ins with progress saved to Cloudflare. Each lesson is about five minutes: **a short review, ten new words, at least one grammar rule, and one line to say out loud at home**. The course has two parts: **at home** (lessons 1–100, the most frequent everyday words first) and **at work** (lessons 101–110). Each course is colloquial from day one. Mexican: *primo*, *cuate* or *compa* before *amigo*; *ahorita*, *nomás*, *¿mande?*. Puerto Rican: *pana*, *nene*, *guagua*, *chévere*, *zafacón*.

The word pool comes from the Spanish courses in the `education` repo (`courses/mexican-spanish.md` and `courses/mexican-spanish-vocab.md`, copied into `content/source/`). Both courses use the same words on the same days and differ in the colloquial forms, the examples and the homework lines.

## What is in the app

- **Sign in once, stay signed in.** The session lasts until you tap *Sign out*. An account either signs in with a name alone, or asks for a password after the name. Passwords are hashed with PBKDF2-SHA256; the session cookie is HttpOnly and Secure, and only a hash of it is stored.
- **Each person gets their own course.** The course is set on the account when it is created (`--course mexican` or `--course puerto-rican`). The app loads only that course.
- **Progress saved to Cloudflare D1.** Words, reviews and completed days sync across phones and browsers. If you are offline, progress is kept on the phone and synced when you reconnect. Conflicts resolve last-write-wins per word and per day.
- **Today screen.** The current lesson, its unit, its words, the rule, and the line to say tonight.
- **Every lesson, about five minutes.** A warm-up of up to five words due for review (spaced repetition), then ten new words as quick quizzes (pick the meaning, wrong answers come back), then the lesson's grammar check, then one line to say out loud at home. Each step saves as you finish it.
- **Test out of a unit.** Each unit is five lessons (50 words). *Already know Unit N? Test out* on the Today screen gives every word of the unit typed from memory, then one grammar check per lesson. Pass with 80% of each (40 of 50 words, 4 of 5 checks). A pass marks the unit's lessons done, including the spoken lines. That is the one shortcut in the course. Failing lists what to practise. Only the current unit can be tested, so you move through the course in order.
- **Spaced repetition.** Words come back the day after you learn them, and more often when you miss them. The warm-up of every lesson draws on them, and the Review tab does the rest. A word moves from multiple choice to typed recall once you have recalled it twice, so production gets practised, not only recognition.
- **Progress.** Every lesson as a tile, grouped by unit; tap a finished lesson to see it again.
- **Listening** uses the device's own Spanish voices (Mexican or Puerto Rican Spanish is preferred, so the device picks the closest one available). No network calls and no API keys.

## Content

    content/source/                       shared: the 2,910-word pool (Term :: definition lines, filled in order)
    content/courses/mexican/              colloquial.txt and days/*.md for the Mexican course
    content/courses/puerto-rican/         colloquial.txt and days/*.md for the Puerto Rican course

- `days/*.md`: the hand-written lessons. Each has a `Rule:`, a `Body:`, optional `Example:` lines, a `Check:` with one `+` (right) and `-` (wrong) options, a `Say:` homework line and an optional `Why:`. Files are numbered by lesson (`01-25.md`, `101-110.md`, ...).
- `colloquial.txt`: local alternatives, `standard :: colloquial forms | note`. These appear on the card next to the standard word. Keys match the word ids, so write them with articles and accents as the word appears in the course.

`npm run content` builds `src/generated/courses/mexican.json` and `src/generated/courses/puerto-rican.json`. The build fails if a day has no grammar rule, no check, no homework line, or if day numbers are not contiguous.

**Each course is 110 lessons in 22 units of five.** Lessons 1–100 are at home (1,000 words); lessons 101–110 are at work (100 words). Every lesson is fully written: a rule, a check and a homework line. The rest of the 2,910-word pool is not scheduled yet. Unit titles are in `content/source/units.txt`.

**Word order.** `content/source/word-order.tsv` sets the order the pool is taught in. Home words come first, from most to least frequent; then work words (jobs, offices, forms, office supplies), again most to least frequent. Frequency comes from the FrequencyWords Spanish list (OpenSubtitles, 2018). It is a film and TV subtitle corpus, so it is a proxy for everyday speech rather than a count of what is said at home. Verbs are ranked by the most common of their infinitive, 1st person and 3rd person forms. To rebuild the order, download the list and run:

    curl -LO https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_full.txt
    node tools/rank-pool.mjs es_full.txt

The course teaches the 1,000 most frequent home words first, then the 100 work words (jobs, offices, forms), each list from most to least frequent.

**The Puerto Rican course needs a native-speaker review** before the boss relies on it. It was written without a Puerto Rican speaker checking the forms, so the colloquial list and homework lines are the first things to correct.

## Run it locally

    npm ci
    npm run build                                  # content + app into dist/
    npx wrangler d1 migrations apply spanish-learning --local
    CREATE_USER_PASSWORD='a-long-password' npm run create-user -- --username me --name "Me" --course mexican --target local
    npm run create-user -- --username boss --name "Boss" --course puerto-rican --no-password --target local
    npx wrangler dev --local --port 8787           # open http://127.0.0.1:8787

For development with hot reload, run `npm run dev` (Vite proxies `/api` to port 8787 while `wrangler dev` is running).

## Deploy to Cloudflare

The D1 database `spanish-learning` already exists in the Cloudflare account (its id is in `wrangler.jsonc`). From a machine with Wrangler logged in:

    npx wrangler login                                  # once, in a browser
    npm ci
    npm run db:migrate                                  # applies worker/migrations to the remote database
    npm run create-user -- --username me   --name "Your Name" --course mexican --target remote
    npm run create-user -- --username boss --name "Boss Name" --course puerto-rican --no-password --target remote
    npm run deploy                                      # builds, then wrangler deploy

`create-user` writes the account to D1, stores only the password hash, and signs out any existing sessions for that account. Run it again with the same username to change the name, course or password setting.

- Without `--no-password`, it asks for a password at a hidden prompt (or reads `CREATE_USER_PASSWORD`).
- With `--no-password`, the account signs in with its name alone. **Anyone who knows that name can open the account and see or change its progress.** Pick a name that is not guessable, and only use this where that is acceptable.

## Tests

    npm test          # content build, unit tests, API tests against SQLite with the real migrations
    npm run e2e       # browser smoke test (needs a running app and a test account, see tests/e2e/smoke.mjs)

## Project layout

    content/        shared pool, per-course colloquial overrides and hand-written days
    tools/          build-content.mjs, course-lib.mjs (pure parser: days, units, word order), rank-pool.mjs (word order), create-user.mjs
    src/            the app (vanilla JS, no framework): ui/ views (incl. unit-test), lib/ store, srs, plan, unit-test, api, speech
    worker/src/     Cloudflare Worker: api.js (login, logout, me, sync), password.js (PBKDF2)
    worker/migrations/  append-only SQL migrations (never edit an applied one); 0003 adds the unit test-out flag
    tests/          node:test unit and API tests, plus the Playwright smoke test

## Decisions and known gaps

- **Passwords, not passkeys, for accounts that use one.** The Repo Rules doc prefers WebAuthn passkeys for personal PWAs. Passkeys need a second round of work (registration flow, credential storage, recovery), so password accounts use a password with throttling. Name-only accounts have no password at all, which is a deliberate trade-off (see above).
- **No CI yet.** The Repo Rules doc asks for pinned GitHub Actions and Lighthouse CI on every PR. Pinning needs the action SHAs looked up with GitHub access, which was not available when this was built.
- **Time zone.** Progress is stored as epoch milliseconds. The streak counts calendar days in the device's own time zone.
- **Colloquial coverage.** The Mexican course has colloquial forms on 99 of its 1,100 words; the Puerto Rican course on 31. The word order moved the course to new words, so coverage was rebuilt for them; the forms are the first to check with a native speaker. Both lists are meant to grow.
- **Storage on iOS.** The server copy is the source of truth. The phone copy is a cache, so iOS evicting it loses nothing except unsynced changes, which are sent when the app next opens.
- The homework lines are written for a partner at home. Edit them in `content/courses/<course>/days/` if the boss's home practice is different.

Sources: `content/source/mexican-spanish.md` and `content/source/mexican-spanish-vocab.md` from the `education` repo (not modified there). The Puerto Rican colloquial forms and day text were written for this app and have not been checked by a native speaker.
