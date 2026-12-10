// Test out of today's lesson. Ten words typed from memory, then the grammar check.
// Passing marks the day's words and grammar done (and the day is tested out); the homework line is still
// said out loud, the same as any other day. Failing sends the learner to the lesson, with the missed words.
import { allDayRows, dayRow, learnWord, updateDay } from '../lib/store.js';
import { currentDay, isComplete, normalizeAnswer } from '../lib/plan.js';
import { scoreTest, TEST_WORDS, WORDS_TO_PASS } from '../lib/placement.js';
import { ctx } from './context.js';
import { button, h, mount, progressBar } from './dom.js';
import { page } from './shell.js';
import { acceptedAnswers } from './review.js';

export function renderTest(dayNum) {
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
  return new Test(day).start();
}

class Test {
  constructor(day) {
    this.day = day;
    this.phase = 'intro';
    this.index = 0;
    this.results = [];
    this.grammarCorrect = false;
  }

  go(phase) {
    this.phase = phase;
    mount(this.build());
  }

  build() {
    switch (this.phase) {
      case 'words': return this.wordScreen();
      case 'grammar': return this.grammarScreen();
      case 'result': return this.resultScreen();
      default: return this.introScreen();
    }
  }

  start() {
    return this.build();
  }

  introScreen() {
    return page(`Test out · Day ${this.day.day}`,
      h('section', { class: 'card' },
        h('h2', {}, this.day.title),
        h('p', {}, `${TEST_WORDS} words, typed from memory, then the grammar check. Get ${WORDS_TO_PASS} of ${TEST_WORDS} words and the grammar check right to pass.`),
        h('p', { class: 'muted' }, 'Passing counts this day’s words and grammar as done. You still say the homework line out loud at home.'),
        h('p', { class: 'muted small' }, 'Not sure? Take the lesson. Nothing is lost by taking it.'),
        button('Start the test', () => this.go('words'), 'primary wide'),
        button('Back to today', () => ctx.go('#/today'), 'ghost wide'),
      ),
    );
  }

  wordScreen() {
    const word = this.day.words[this.index];
    const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
    const next = button(this.index + 1 < TEST_WORDS ? 'Next word' : 'Grammar check', () => {
      if (this.index + 1 < TEST_WORDS) {
        this.index += 1;
        mount(this.build());
      } else {
        this.go('grammar');
      }
    }, 'primary wide', { hidden: true });

    const input = h('input', { class: 'answer', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Your answer in Spanish' });
    const check = h('button', { class: 'btn btn-primary wide', type: 'submit' }, 'Check');
    const form = h('form', {
      class: 'stack',
      onsubmit: e => {
        e.preventDefault();
        if (check.disabled) return;
        check.disabled = true;
        input.disabled = true;
        const right = acceptedAnswers(word).includes(normalizeAnswer(input.value));
        this.results.push(right);
        feedback.className = `feedback ${right ? 'good' : 'bad'}`;
        feedback.textContent = right
          ? '¡Qué padre! Got it.'
          : `Not quite. It’s “${word.es}”${word.colloquial ? ` (also: ${word.colloquial})` : ''}.`;
        feedback.hidden = false;
        next.hidden = false;
        next.focus();
      },
    }, h('p', { class: 'muted small' }, 'Type it from memory.'), input, check);

    return page(`Test out · Day ${this.day.day}`,
      h('p', { class: 'muted' }, `Word ${this.index + 1} of ${TEST_WORDS}`),
      progressBar(this.index, TEST_WORDS),
      h('section', { class: 'card quiz' },
        h('p', { class: 'prompt' }, 'What is ', h('strong', {}, `“${word.en}”`), ' in Spanish?'),
        form,
        feedback,
        next,
      ),
    );
  }

  grammarScreen() {
    const g = this.day.grammar;
    const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
    const cont = button('See my result', () => this.finish(), 'primary wide', { hidden: true });
    const options = g.check.options.map((opt, i) => {
      const b = h('button', { class: 'choice', type: 'button' }, opt);
      b.addEventListener('click', () => {
        if (!cont.hidden) return;
        const right = i === g.check.answer;
        this.grammarCorrect = right;
        b.classList.add(right ? 'right' : 'wrong');
        if (!right) options[g.check.answer].classList.add('right');
        feedback.className = `feedback ${right ? 'good' : 'bad'}`;
        feedback.textContent = right ? 'Right.' : `Not quite: “${g.check.options[g.check.answer]}”.`;
        feedback.hidden = false;
        cont.hidden = false;
      });
      return b;
    });
    return page(`Test out · Day ${this.day.day}`,
      h('section', { class: 'card' }, h('h2', {}, g.title)),
      h('section', { class: 'card quiz' },
        h('p', { class: 'prompt' }, g.check.question),
        h('div', { class: 'choices' }, options),
        feedback,
        cont,
      ),
    );
  }

  finish() {
    this.score = scoreTest(this.results, this.grammarCorrect);
    if (this.score.passed) {
      // Same effect as learning each word and doing the grammar step in the lesson.
      const now = ctx.now();
      for (const w of this.day.words) learnWord(w.id, this.day.day, now);
      updateDay(this.day.day, { wordsDone: TEST_WORDS, grammarDone: 1, testedOut: true }, now);
      ctx.syncSoon();
    }
    this.go('result');
  }

  resultScreen() {
    const { score } = this;
    const missed = this.day.words.filter((_, i) => !this.results[i]);
    if (score.passed) {
      return page(`Day ${this.day.day} · tested out`,
        h('section', { class: 'card center' },
          h('h2', {}, '¡Qué padre! You passed.'),
          h('p', {}, `${score.right} of ${score.total} words and the grammar check, right.`),
          h('p', { class: 'muted' }, 'One line is left: say the homework line out loud at home tonight.'),
          button('Say it now', () => ctx.go(`#/session/${this.day.day}`), 'primary wide'),
          button('Back to today', () => ctx.go('#/today'), 'ghost wide'),
        ),
      );
    }
    return page(`Day ${this.day.day} · not yet`,
      h('section', { class: 'card' },
        h('h2', {}, 'Not this time. Take the lesson.'),
        h('p', {}, `${score.right} of ${score.total} words right (you need ${WORDS_TO_PASS}).${score.grammarCorrect ? '' : ' The grammar check was not right.'}`),
        missed.length ? h('p', { class: 'muted' }, 'Missed:') : null,
        missed.length ? h('ul', { class: 'word-list' }, missed.map(w => h('li', {},
          h('span', { class: 'es' }, w.colloquial ? w.colloquial.split(',')[0] : w.es),
          w.colloquial ? h('span', { class: 'std' }, ` (${w.es})`) : null,
          h('span', { class: 'en' }, ` — ${w.en}`),
        ))) : null,
        button('Start the lesson', () => ctx.go(`#/session/${this.day.day}`), 'primary wide'),
        button('Try the test again', () => { this.index = 0; this.results = []; this.grammarCorrect = false; this.go('intro'); }, 'secondary wide'),
      ),
    );
  }
}
