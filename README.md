# Spanish at Home

A small installable app (PWA) with two courses, Mexican and Puerto Rican, and separate sign-ins with progress saved to Cloudflare. Each lesson is about five minutes: **a short review, ten new words, at least one grammar rule, and one line to say out loud at home**. The course has two parts: **at home** (lessons 1–281, all 2,810 home words from most to least frequent) and **at work** (lessons 282–291, the 100 work words). It blends the education app's vocabulary and grammar courses into one path: every lesson pairs ten words with one rule. Each course is colloquial from day one. Mexican: *primo*, *cuate* or *compa* before *amigo*; *ahorita*, *nomás*, *¿mande?*. Puerto Rican: *pana*, *nene*, *guagua*, *chévere*, *zafacón*.

The word pool comes from the Spanish courses in the `education` repo (`courses/mexican-spanish.md` and `courses/mexican-spanish-vocab.md`, copied into `content/source/`). Both courses use the same words in the same lessons and differ in the colloquial forms, the dialect lessons (Units 51–52), some examples and the homework lines.

## What is in the app

- **Sign in once, stay signed in.** The session lasts until you tap *Sign out*. An account either signs in with a name alone, or asks for a password after the name. Passwords are hashed with PBKDF2-SHA256; the session cookie is HttpOnly and Secure, and only a hash of it is stored.
- **Each person gets their own course.** The course is set on the account when it is created (`--course mexican` or `--course puerto-rican`). The app loads only that course.
- **Progress saved to Cloudflare D1.** Words, reviews and completed days sync across phones and browsers. If you are offline, progress is kept on the phone and synced when you reconnect. Conflicts resolve last-write-wins per word and per day.
- **Today screen.** The current lesson, its unit, its words, the rule, and the line to say tonight.
- **Every lesson, about five minutes, and built not to drag.** A warm-up of up to five due reviews, then ten new words as quick quizzes, then the lesson's rule and check, then one line to say out loud at home. A word you already know takes one tap (*I already knew it* skips a stage and waits four days). A missed word comes back once in the lesson; a second miss sends it to review rather than looping. Later lessons don't re-teach old material: the review schedule does that. Each step saves as you finish it.
- **Test out of a unit.** *Already know Unit N? Test out* on the Today screen gives 20 questions from the unit, like the unit exams in the education app: one grammar check per lesson and the rest words typed from memory, drawn at random each sitting. Pass with 17 of 20 (85%). A pass marks the unit's lessons done, including the spoken lines, which is the one shortcut in the course. It doesn't skip review: what you got right is first reviewed in four days, what you missed within the hour, and the words the test didn't ask are spread over the next week. Failing lists what to practise. Only the current unit can be tested, so you move through the course in order.
- **Spaced repetition for words, rules and practice questions.** Everything you learn comes back the day after, then less often each time you get it right (SM-2 style; mastered at a 21-day interval), and sooner when you miss it. Words get harder as they get stronger: pick the Spanish, then type it, then (once solid, on devices with a Spanish voice) hear it and type it. Each lesson's rule returns as its check with the options reshuffled. The Mexican course also has 108 practice questions imported from the education app (typed answers and multiple choice); they start after their lesson, a few a day. A review sitting mixes the kinds, about three words to each rule or practice question, 20 at a time.
- **Progress.** Every lesson as a tile, grouped by unit; tap a finished lesson to see it again.
- **Listening** uses the device's own Spanish voices (Mexican or Puerto Rican Spanish is preferred, so the device picks the closest one available). No network calls and no API keys.

## Content

    content/source/                       shared: the 2,910-word pool, word-order.tsv, units.txt, and days/*.md (lessons 101–291)
    content/courses/mexican/              colloquial.txt, days/*.md (lessons 1–100) and practice.md
    content/courses/puerto-rican/         colloquial.txt and days/*.md (lessons 1–100)

- `days/*.md`: the hand-written lessons. Each has a `Rule:`, a `Body:`, optional `Example:` lines, a `Check:` with one `+` (right) and `-` (wrong) options, a `Say:` homework line and an optional `Why:`. Files are named by lesson range (`01-25.md`, `101-130.md`, ...). Shared files in `content/source/days/` serve both courses; `# Day 251 [mexican]: ...` limits a whole lesson to one course, and a tagged line such as `Say@puerto-rican: ...` or `Body@mexican: ...` replaces the shared line for that course. A lesson number may be defined only once per course.
- `practice.md` (optional, per course): extra review questions under `## Lesson N` headings, as `Q:`/`A:` (alternatives separated by ` | `) or `MC:` with `+`/`-` options. The Mexican file was generated by `node tools/import-practice.mjs ../education/courses/mexican-spanish.md` (spoken homework cards and the study-method unit are skipped). Card ids are `p-<lesson>-<n>`, so add new questions at the end of a lesson.
- `colloquial.txt`: local alternatives, `standard :: colloquial forms | note`. These appear on the card next to the standard word. Keys match the word ids, so write them with articles and accents as the word appears in the course.

`npm run content` builds `src/generated/courses/mexican.json` and `src/generated/courses/puerto-rican.json`. The build fails if a day has no grammar rule, no check, no homework line, or if day numbers are not contiguous.

**Each course is 291 lessons in 58 units and teaches the whole 2,910-word pool.** Units 1–56 are at home (lessons 1–281; Unit 56 is a six-lesson review); Units 57–58 are at work (lessons 282–291). Every lesson has its own rule, a check and a homework line; no rule repeats. Unit titles and sizes are in `content/source/units.txt` (`number :: title :: part [:: lessons]`).

**Word order.** `content/source/word-order.tsv` sets the order the pool is taught in. Home words come first, from most to least frequent; then work words (jobs, offices, forms, office supplies), again most to least frequent. Frequency comes from the FrequencyWords Spanish list (OpenSubtitles, 2018). It is a film and TV subtitle corpus, so it is a proxy for everyday speech rather than a count of what is said at home. Verbs are ranked by the most common of their infinitive, 1st person and 3rd person forms. To rebuild the order, download the list and run:

    curl -LO https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_full.txt
    node tools/rank-pool.mjs es_full.txt

The course teaches every home word first, then the 100 work words (jobs, offices, forms), each list from most to least frequent.

**The Puerto Rican course needs a native-speaker review** before the boss relies on it. It was written without a Puerto Rican speaker checking the forms, so the colloquial list, the Puerto Rican lessons in Units 51–52 and the homework lines are the first things to correct. It has no imported practice questions: the education app's are Mexican Spanish.

**Existing progress.** Lessons 1–100 are unchanged, so finished lessons stay finished. Lessons 101–110 used to be the work lessons; they are now home lessons with different words. A learner past lesson 100 keeps the words they learned (they stay in review) and will meet the work words again in lessons 282–291. Grammar rules join review only for lessons finished from now on.

## Run it locally

    npm ci
    npm run build                                  # content + app into dist/
    npx wrangler d1 migrations apply spanish-learning --local
    CREATE_USER_PASSWORD='a-long-password' npm run create-user -- --username me --name "Me" --course mexican --target local
    npm run create-user -- --username boss --name "Boss" --course puerto-rican --no-password --target local
    npx wrangler dev --local --port 8787           # open http://127.0.0.1:8787

For development with hot reload, run `npm run dev` (Vite proxies `/api` to port 8787 while `wrangler dev` is running).

## Deploy to Cloudflare

**Merging to `main` deploys automatically.** The Deploy workflow (`.github/workflows/deploy.yml`) runs the tests, applies new D1 migrations, then deploys the Worker. If the tests fail, nothing ships. You can also start it by hand from the Actions tab. It needs the repository secrets `CLOUDFLARE_API_KEY` and `CLOUDFLARE_ACCOUNT_ID`. Migrations are append-only and run against the live database on every deploy, so write each one to be safe to apply while the old version is still serving.

To deploy from your own machine instead:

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

## Look and feel

The UI follows the Duolingo pattern (not its branding): a winding **lesson path** on the Learn tab with a node per lesson (finished, current with a progress ring, locked), a bottom **tab bar** (Learn, Review, Progress, Profile), chunky 3D buttons, and a **bottom answer sheet** that turns green or red after each answer. Lessons, reviews and tests hide the tab bar and show a close button. Colours and the Nunito font (bundled in `src/fonts`, OFL licence alongside) are set in `src/styles.css`. Light and dark follow the phone. There is no mascot, and no hearts or leaderboards.

**Updates.** The service worker downloads a new version in the background and waits. A blue *New version ready* banner appears (it checks hourly and whenever the app comes to the front); tapping **Update** activates it and reloads. Nothing reloads on its own, so a lesson in progress is safe.

## Tests

    npm test          # content build, unit tests, API tests against SQLite with the real migrations
    npm run e2e       # browser smoke test (needs a running app and a test account, see tests/e2e/smoke.mjs)

## Project layout

    content/        shared pool, per-course colloquial overrides and hand-written days
    tools/          build-content.mjs, course-lib.mjs (pure parser: days, units, word order, practice), rank-pool.mjs (word order), import-practice.mjs, create-user.mjs
    src/            the app (vanilla JS, no framework): ui/ views (incl. review, unit-test), lib/ store, srs, items (card kinds and exercise modes), plan, unit-test, api, speech
    worker/src/     Cloudflare Worker: api.js (login, logout, me, sync), password.js (PBKDF2)
    worker/migrations/  append-only SQL migrations (never edit an applied one); 0003 adds the unit test-out flag
    tests/          node:test unit and API tests, plus the Playwright smoke test

## Decisions and known gaps

- **Passwords, not passkeys, for accounts that use one.** The Repo Rules doc prefers WebAuthn passkeys for personal PWAs. Passkeys need a second round of work (registration flow, credential storage, recovery), so password accounts use a password with throttling. Name-only accounts have no password at all, which is a deliberate trade-off (see above).
- **No CI yet.** The Repo Rules doc asks for pinned GitHub Actions and Lighthouse CI on every PR. Pinning needs the action SHAs looked up with GitHub access, which was not available when this was built.
- **Time zone.** Progress is stored as epoch milliseconds. The streak counts calendar days in the device's own time zone.
- **Colloquial coverage.** The Mexican course has colloquial forms on 129 of its 2,910 words; the Puerto Rican course on 54. Most of the colloquial teaching for the later lessons lives in the lessons themselves (Units 46, 51–52 and the homework lines). The word forms are the first thing to check with a native speaker, and both lists are meant to grow.
- **Storage on iOS.** The server copy is the source of truth. The phone copy is a cache, so iOS evicting it loses nothing except unsynced changes, which are sent when the app next opens.
- The homework lines are written for a partner at home. Edit them in `content/courses/<course>/days/` if the boss's home practice is different.

Sources: `content/source/mexican-spanish.md` and `content/source/mexican-spanish-vocab.md` from the `education` repo (not modified there). The Puerto Rican colloquial forms and day text were written for this app and have not been checked by a native speaker.
