// One lesson: a warm-up of due reviews (up to 5), ten new words, one grammar rule, and one
// line to say out loud at home. Each step is saved as it finishes, so a lesson can be
// closed and resumed without losing anything.
//
// Built to move fast: a word you already know is one tap ("I knew it" pushes its first review
// out to four days), a missed word comes back once in the lesson and then goes to review
// instead of looping, and the grammar rule and the lesson's practice questions join the
// spaced-repetition schedule instead of being repeated in later lessons.
import { allDayRows, cards, dayRow, learnCard, learnWord, reviewCard, updateDay } from '../lib/store.js';
import { KNEW_MIN } from '../lib/srs.js';
import { grammarId, shuffled, staggerMin } from '../lib/items.js';
import { currentDay, isComplete, streak, unlearnedWords } from '../lib/plan.js';
import { ctx } from './context.js';
import { button, h, mount, progressBar, speakButton } from './dom.js';
import { page } from './shell.js';
import { dueQueue, reviewQuestion } from './review.js';

const REVIEWS_IN_SESSION = 5;

/** The short English meaning used for a word on a quiz card: "it, her (object pronoun)" -> "it". */
export const gloss = w => w.en.split(/[,/(;]/)[0].trim();

/** Three other glosses from the course, none equal to the answer. */
function distractors(word, count = 3) {
  const answer = gloss(word);
  const pool = [...new Set([...ctx.wordIndex.values()].map(gloss).filter(g => g && g !== answer))];
  const picked = [];
  while (picked.length < count && pool.length) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return picked;
}

export function renderSession(dayNum) {
  const day = ctx.dayIndex.get(dayNum);
  if (!day) {
    ctx.go('#/today');
    return page('Today', h('p', {}, 'That day is not in the course.'));
  }
  if (isComplete(dayRow(dayNum))) {
    ctx.go(`#/day/${dayNum}`);
    return page('Day', h('p', {}, 'Opening that day…'));
  }
  if (dayNum !== currentDay(ctx.course.days, allDayRows())) {
    ctx.go('#/today');
    return page('Today', h('p', {}, 'Finish the earlier days first.'));
  }
  return new Session(day).start();
}

class Session {
  constructor(day) {
    this.day = day;
    this.reviews = dueQueue(REVIEWS_IN_SESSION);
    this.queue = unlearnedWords(day, cards());
    this.misses = new Map();
    this.reviewIndex = 0;
    this.correctReviews = 0;
    this.phase = this.reviews.length ? 'review' : this.queue.length ? 'words' : 'grammar';
  }

  start() {
    return this.build();
  }

  /** Move to the next phase and redraw. */
  go(phase) {
    this.phase = phase;
    mount(this.build());
  }

  get stepNumber() {
    const base = this.reviews.length ? 1 : 0;
    return { review: 1, words: 1 + base, grammar: 2 + base, say: 3 + base, done: 4 + base }[this.phase];
  }

  learnedToday() {
    return this.day.words.filter(w => cards()[w.id]).length;
  }

  build() {
    switch (this.phase) {
      case 'review': return this.reviewScreen();
      case 'words': return this.wordScreen();
      case 'grammar': return this.grammarScreen();
      case 'say': return this.sayScreen();
      default: return this.doneScreen();
    }
  }

  title() {
    return `Lesson ${this.day.day} · ${['review', 'words', 'grammar', 'say', 'done'].includes(this.phase) ? this.phaseName() : ''}`;
  }

  phaseName() {
    return { review: 'warm-up', words: 'new words', grammar: 'grammar', say: 'say it tonight', done: 'done' }[this.phase];
  }

  stepLabel() {
    return h('p', { class: 'steps-label muted small' }, `Step ${this.stepNumber} of ${this.reviews.length ? 5 : 4}`);
  }

  reviewScreen() {
    const item = this.reviews[this.reviewIndex];
    return page(this.title(),
      this.stepLabel(),
      h('p', { class: 'muted' }, `Quick review: ${this.reviewIndex + 1} of ${this.reviews.length}`),
      reviewQuestion({
        ...item,
        onDone: correct => {
          reviewCard(item.card.id, correct ? 2 : 0, ctx.now());
          if (correct) this.correctReviews += 1;
          this.reviewIndex += 1;
          if (this.reviewIndex >= this.reviews.length) this.go(this.queue.length ? 'words' : 'grammar');
          else mount(this.build());
        },
      }),
    );
  }

  /**
   * One new word, as a quick quiz: hear or see the Spanish, pick the meaning. A right answer teaches the word;
   * a wrong one sends it to the back of the queue so it comes round again.
   */
  wordScreen() {
    const w = this.queue[0];
    if (!w) {
      this.go('grammar');
      return h('p', {});
    }
    const shown = w.colloquial ? w.colloquial.split(',')[0].trim() : w.es;
    const answer = gloss(w);
    let answered = false;
    let right = false;
    const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
    // Right: learn it (tomorrow), or "I knew it" (four days, and straight to typing next time).
    // Wrong once: back of the queue. Wrong twice: learn it as missed, so review brings it back soon.
    const advance = () => {
      if (this.queue.length) mount(this.build());
      else this.go('grammar');
    };
    const accept = knew => {
      const now = ctx.now();
      if (knew) learnCard(w.id, this.day.day, now, KNEW_MIN, 2);
      else learnWord(w.id, this.day.day, now);
      this.queue.shift();
      updateDay(this.day.day, { wordsDone: this.learnedToday() }, now);
      ctx.syncSoon();
      advance();
    };
    const cont = button('Continue', () => {
      if (right) return accept(false);
      const missed = (this.misses.get(w.id) ?? 0) + 1;
      this.misses.set(w.id, missed);
      if (missed >= 2) {
        const now = ctx.now();
        learnWord(w.id, this.day.day, now);
        reviewCard(w.id, 0, now);
        this.queue.shift();
        updateDay(this.day.day, { wordsDone: this.learnedToday() }, now);
        ctx.syncSoon();
        return advance();
      }
      this.queue.push(this.queue.shift());
      advance();
    }, 'primary wide', { hidden: true });
    const knew = button('I already knew it', () => accept(true), 'ghost wide', { hidden: true });
    const options = shuffled([answer, ...distractors(w)]);
    const choices = options.map(opt => {
      const b = h('button', { class: 'choice', type: 'button' }, opt);
      b.addEventListener('click', () => {
        if (answered) return;
        answered = true;
        right = opt === answer;
        b.classList.add(right ? 'right' : 'wrong');
        if (!right) [...choices].filter(c => c.textContent === answer).forEach(c => c.classList.add('right'));
        feedback.className = `feedback ${right ? 'good' : 'bad'}`;
        const again = (this.misses.get(w.id) ?? 0) >= 1;
        feedback.textContent = right
          ? '¡Qué padre!'
          : `It’s “${answer}”. ${again ? `“${shown}” goes to your reviews.` : `You will see “${shown}” again in a moment.`}`;
        feedback.hidden = false;
        cont.hidden = false;
        knew.hidden = !right || (this.misses.get(w.id) ?? 0) > 0;
        cont.focus();
      });
      return b;
    });

    return page(this.title(),
      this.stepLabel(),
      h('p', { class: 'muted' }, `Word ${this.learnedToday() + 1} of ${this.day.words.length}`),
      progressBar(this.learnedToday(), this.day.words.length),
      h('section', { class: 'card quiz' },
        h('p', { class: 'say-line' }, shown),
        w.colloquial ? h('p', { class: 'muted small' }, `Standard: ${w.es}`) : null,
        speakButton(shown),
        h('p', { class: 'prompt' }, 'What does it mean?'),
        h('div', { class: 'choices' }, choices),
        feedback,
        cont,
        knew,
      ),
    );
  }

  grammarScreen() {
    const { day } = this;
    const g = day.grammar;
    const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
    const cont = button('Continue', () => this.go('say'), 'primary wide', { hidden: true });
    // Shuffled on screen: the lesson files list the right option first.
    const answer = g.check.options[g.check.answer];
    const options = shuffled(g.check.options).map(opt => {
      const b = h('button', { class: 'choice', type: 'button' }, opt);
      b.addEventListener('click', () => {
        if (!cont.hidden) return;
        const right = opt === answer;
        b.classList.add(right ? 'right' : 'wrong');
        if (!right) options.filter(x => x.textContent === answer).forEach(x => x.classList.add('right'));
        feedback.className = `feedback ${right ? 'good' : 'bad'}`;
        feedback.textContent = (right ? 'Right. ' : `Not quite: “${g.check.options[g.check.answer]}”. `) + (day.why ?? '');
        feedback.hidden = false;
        cont.hidden = false;
        // The rule joins the review schedule; a miss brings it back within the hour.
        const now = ctx.now();
        if (!cards()[grammarId(day.day)]) {
          learnCard(grammarId(day.day), day.day, now);
          if (!right) reviewCard(grammarId(day.day), 0, now);
        }
        updateDay(day.day, { grammarDone: 1 }, now);
      });
      return b;
    });
    return page(this.title(),
      this.stepLabel(),
      h('section', { class: 'card' },
        h('h2', {}, g.title),
        h('p', { class: 'body' }, g.body),
        g.examples.length ? h('ul', { class: 'examples' }, g.examples.map(ex => h('li', {},
          h('span', { class: 'es' }, ex.es),
          h('span', { class: 'en' }, ` — ${ex.en}`),
          speakButton(ex.es, '🔊'),
        ))) : null,
      ),
      h('section', { class: 'card quiz' },
        h('p', { class: 'prompt' }, g.check.question),
        h('div', { class: 'choices' }, options),
        feedback,
        cont,
      ),
    );
  }

  sayScreen() {
    const line = this.day.say[0];
    return page(this.title(),
      this.stepLabel(),
      h('section', { class: 'card center' },
        h('p', { class: 'eyebrow' }, 'Say this out loud at home tonight'),
        h('p', { class: 'say-big' }, line.es),
        h('p', { class: 'muted' }, line.en),
        speakButton(line.es, '🔊 Hear it'),
        h('p', { class: 'small muted' }, 'Say it to your partner or family. Speaking it out loud counts more than tapping it here.'),
        button('I said it out loud', () => {
          const now = ctx.now();
          // Practice questions start after the lesson, a few a day, instead of all at once.
          (this.day.practice ?? []).forEach((p, i) => learnCard(p.id, this.day.day, now, staggerMin(i, 3)));
          updateDay(this.day.day, { sayDone: 1 }, now);
          this.go('done');
          ctx.syncSoon();
        }, 'primary wide'),
      ),
    );
  }

  doneScreen() {
    const row = dayRow(this.day.day);
    const days = streak(allDayRows(), ctx.now(), ctx.offsetMin);
    return page(`Lesson ${this.day.day} done`,
      h('section', { class: 'card center' },
        h('h2', {}, '¡Qué padre! Lesson done.'),
        h('p', {}, `${this.learnedToday()} new words, one grammar rule and one line said out loud.`),
        this.day.practice?.length ? h('p', { class: 'muted' }, `${this.day.practice.length} practice question${this.day.practice.length === 1 ? '' : 's'} from this lesson will show up in your reviews over the next few days.`) : null,
        this.reviews.length ? h('p', { class: 'muted' }, `Warm-up: ${this.correctReviews} of ${this.reviews.length} right.`) : null,
        days ? h('p', { class: 'muted' }, `🔥 ${days}-day streak`) : null,
        row.completed ? null : h('p', { class: 'muted' }, 'Not saved yet. Finish the last step.'),
        button('Back to today', () => ctx.go('#/today'), 'primary wide'),
      ),
    );
  }
}
