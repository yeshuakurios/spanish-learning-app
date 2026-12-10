// The five-minute session: due reviews (up to 3), new words, one grammar check, and one
// line to say out loud at home. Each step is saved as it finishes, so a session can be
// closed and resumed without losing anything.
import { allDayRows, cards, dayRow, learnWord, reviewWord, updateDay } from '../lib/store.js';
import { currentDay, isComplete, streak, unlearnedWords } from '../lib/plan.js';
import { ctx } from './context.js';
import { button, h, mount, progressBar, speakButton } from './dom.js';
import { page } from './shell.js';
import { dueQueue, reviewQuestion } from './review.js';

const REVIEWS_IN_SESSION = 3;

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
    const row = dayRow(day.day);
    // A day passed by the test-out is already learned and checked: only the spoken line is left.
    const testedOut = row.testedOut && row.wordsDone >= day.words.length && row.grammarDone > 0;
    this.reviews = testedOut ? [] : dueQueue(REVIEWS_IN_SESSION);
    this.queue = unlearnedWords(day, cards());
    this.reviewIndex = 0;
    this.correctReviews = 0;
    this.phase = testedOut ? 'say' : this.reviews.length ? 'review' : this.queue.length ? 'words' : 'grammar';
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
    return `Day ${this.day.day} · ${['review', 'words', 'grammar', 'say', 'done'].includes(this.phase) ? this.phaseName() : ''}`;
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
        card: item.card,
        word: item.word,
        onDone: correct => {
          reviewWord(item.card.id, correct ? 2 : 0, ctx.now());
          if (correct) this.correctReviews += 1;
          this.reviewIndex += 1;
          if (this.reviewIndex >= this.reviews.length) this.go(this.queue.length ? 'words' : 'grammar');
          else mount(this.build());
        },
      }),
    );
  }

  wordScreen() {
    const w = this.queue[0];
    if (!w) {
      this.go('grammar');
      return h('p', {});
    }
    const shown = w.colloquial ? w.colloquial.split(',')[0].trim() : w.es;
    const meaning = h('div', { class: 'meaning', hidden: true },
      h('p', { class: 'en-big' }, w.en),
      w.colloquial ? h('p', { class: 'muted small' }, `Standard: ${w.es}. ${w.note ?? ''}`) : null,
    );
    const actions = h('div', { class: 'row', hidden: true },
      button('Again later', () => { this.queue.push(this.queue.shift()); mount(this.build()); }, 'ghost'),
      button('Got it', () => {
        learnWord(w.id, this.day.day, ctx.now());
        this.queue.shift();
        updateDay(this.day.day, { wordsDone: this.learnedToday() }, ctx.now());
        if (this.queue.length) mount(this.build());
        else this.go('grammar');
        ctx.syncSoon();
      }, 'primary'),
    );
    const reveal = button('Show meaning', () => {
      meaning.hidden = false;
      reveal.hidden = true;
      actions.hidden = false;
    }, 'secondary wide');

    return page(this.title(),
      this.stepLabel(),
      h('p', { class: 'muted' }, `Word ${this.learnedToday() + 1} of ${this.day.words.length}`),
      progressBar(this.learnedToday(), this.day.words.length),
      h('section', { class: 'card flash' },
        h('p', { class: 'say-line' }, shown),
        w.colloquial ? h('p', { class: 'muted' }, `Also say: ${w.colloquial}`) : null,
        speakButton(shown),
        reveal,
        meaning,
      ),
      actions,
    );
  }

  grammarScreen() {
    const { day } = this;
    const g = day.grammar;
    const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
    const cont = button('Continue', () => this.go('say'), 'primary wide', { hidden: true });
    const options = g.check.options.map((opt, i) => {
      const b = h('button', { class: 'choice', type: 'button' }, opt);
      b.addEventListener('click', () => {
        if (!cont.hidden) return;
        const right = i === g.check.answer;
        b.classList.add(right ? 'right' : 'wrong');
        if (!right) options[g.check.answer].classList.add('right');
        feedback.className = `feedback ${right ? 'good' : 'bad'}`;
        feedback.textContent = (right ? 'Right. ' : `Not quite: “${g.check.options[g.check.answer]}”. `) + (day.why ?? '');
        feedback.hidden = false;
        cont.hidden = false;
        updateDay(day.day, { grammarDone: 1 }, ctx.now());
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
          updateDay(this.day.day, { sayDone: 1 }, ctx.now());
          this.go('done');
          ctx.syncSoon();
        }, 'primary wide'),
      ),
    );
  }

  doneScreen() {
    const row = dayRow(this.day.day);
    const days = streak(allDayRows(), ctx.now(), ctx.offsetMin);
    return page(`Day ${this.day.day} done`,
      h('section', { class: 'card center' },
        h('h2', {}, '¡Qué padre! Day done.'),
        h('p', {}, `${this.learnedToday()} new words, one grammar rule and one line said out loud.`),
        this.reviews.length ? h('p', { class: 'muted' }, `Warm-up: ${this.correctReviews} of ${this.reviews.length} right.`) : null,
        days ? h('p', { class: 'muted' }, `🔥 ${days}-day streak`) : null,
        row.completed ? null : h('p', { class: 'muted' }, 'Not saved yet. Finish the last step.'),
        button('Back to today', () => ctx.go('#/today'), 'primary wide'),
      ),
    );
  }
}
