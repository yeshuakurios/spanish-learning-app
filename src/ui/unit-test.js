// Test out of a whole unit (five lessons): every word of the unit typed from memory, then one grammar
// check per lesson. Passing marks every unfinished lesson in the unit done, its spoken line included:
// the test waives the say step, so this is the one place a lesson is completed without saying it.
// Failing lists the missed words and checks and sends the learner to the lessons.
import { allDayRows, dayRow, learnWord, updateDay } from '../lib/store.js';
import { currentDay, isComplete, normalizeAnswer } from '../lib/plan.js';
import { PASS_RATIO, passMark, scoreUnit } from '../lib/unit-test.js';
import { ctx } from './context.js';
import { button, h, mount, progressBar } from './dom.js';
import { page } from './shell.js';
import { acceptedAnswers } from './review.js';

/** The unit the learner is in now: the one holding the current lesson, if the course is not finished. */
export function unitOfCurrentLesson() {
  const day = currentDay(ctx.course.days, allDayRows());
  return day === null ? null : ctx.course.units.find(u => day >= u.firstDay && day <= u.lastDay);
}

export function unitDays(unit) {
  return ctx.course.days.filter(d => d.day >= unit.firstDay && d.day <= unit.lastDay);
}

export function renderUnitTest(unitNumber) {
  const unit = ctx.course.units.find(u => u.number === unitNumber);
  if (!unit) {
    ctx.go('#/today');
    return page('Today', h('p', {}, 'That unit is not in the course.'));
  }
  const current = unitOfCurrentLesson();
  if (!current) {
    ctx.go('#/today');
    return page('Today', h('p', {}, 'The course is finished.'));
  }
  if (current.number !== unit.number) {
    ctx.go('#/today');
    return page('Today', h('p', {}, 'Finish the earlier units first.'));
  }
  return new UnitTest(unit, unitDays(unit)).start();
}

class UnitTest {
  constructor(unit, days) {
    this.unit = unit;
    this.days = days;
    this.words = days.flatMap(d => d.words);
    this.wordResults = [];
    this.grammarResults = [];
    this.phase = 'intro';
    this.index = 0;
  }

  go(phase) {
    this.phase = phase;
    mount(this.build());
  }

  start() {
    return this.build();
  }

  build() {
    switch (this.phase) {
      case 'words': return this.wordScreen();
      case 'grammar': return this.grammarScreen();
      case 'result': return this.resultScreen();
      default: return this.introScreen();
    }
  }

  title() {
    return `Test out · Unit ${this.unit.number}`;
  }

  introScreen() {
    const wordNeed = passMark(this.words.length);
    const checkNeed = passMark(this.days.length);
    return page(this.title(),
      h('section', { class: 'card' },
        h('h2', {}, this.unit.title),
        h('p', {}, `${this.words.length} words typed from memory, then ${this.days.length} grammar checks, one for each lesson.`),
        h('p', {}, `Pass with ${wordNeed} of ${this.words.length} words and ${checkNeed} of ${this.days.length} checks (${Math.round(PASS_RATIO * 100)}%).`),
        h('p', { class: 'muted' }, 'Passing marks every lesson in this unit done, including the spoken lines. That is the one shortcut in the course, so use it when you know the material.'),
        h('p', { class: 'muted small' }, 'Not sure? Take the lessons. Nothing is lost.'),
        button('Start the test', () => this.go('words'), 'primary wide'),
        button('Back to today', () => ctx.go('#/today'), 'ghost wide'),
      ),
    );
  }

  wordScreen() {
    const word = this.words[this.index];
    const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
    const next = button(this.index + 1 < this.words.length ? 'Next word' : 'Grammar checks', () => {
      if (this.index + 1 < this.words.length) {
        this.index += 1;
        mount(this.build());
      } else {
        this.index = 0;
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
        this.wordResults.push(right);
        feedback.className = `feedback ${right ? 'good' : 'bad'}`;
        feedback.textContent = right
          ? '¡Qué padre! Got it.'
          : `Not quite. It’s “${word.es}”${word.colloquial ? ` (also: ${word.colloquial})` : ''}.`;
        feedback.hidden = false;
        next.hidden = false;
        next.focus();
      },
    }, h('p', { class: 'muted small' }, 'Type it from memory.'), input, check);

    return page(this.title(),
      h('p', { class: 'muted' }, `Word ${this.index + 1} of ${this.words.length}`),
      progressBar(this.index, this.words.length),
      h('section', { class: 'card quiz' },
        h('p', { class: 'prompt' }, 'What is ', h('strong', {}, `“${word.en}”`), ' in Spanish?'),
        form,
        feedback,
        next,
      ),
    );
  }

  grammarScreen() {
    const day = this.days[this.index];
    const g = day.grammar;
    const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
    const cont = button(this.index + 1 < this.days.length ? 'Next check' : 'See my result', () => {
      if (this.index + 1 < this.days.length) {
        this.index += 1;
        mount(this.build());
      } else {
        this.finish();
      }
    }, 'primary wide', { hidden: true });
    let answered = false;
    const options = g.check.options.map((opt, i) => {
      const b = h('button', { class: 'choice', type: 'button' }, opt);
      b.addEventListener('click', () => {
        if (answered) return;
        answered = true;
        const right = i === g.check.answer;
        this.grammarResults.push(right);
        b.classList.add(right ? 'right' : 'wrong');
        if (!right) options[g.check.answer].classList.add('right');
        feedback.className = `feedback ${right ? 'good' : 'bad'}`;
        feedback.textContent = right ? 'Right.' : `Not quite: “${g.check.options[g.check.answer]}”.`;
        feedback.hidden = false;
        cont.hidden = false;
      });
      return b;
    });
    return page(this.title(),
      h('p', { class: 'muted' }, `Check ${this.index + 1} of ${this.days.length} · Lesson ${day.day}`),
      progressBar(this.index, this.days.length),
      h('section', { class: 'card quiz' },
        h('p', { class: 'prompt' }, g.check.question),
        h('div', { class: 'choices' }, options),
        feedback,
        cont,
      ),
    );
  }

  finish() {
    this.score = scoreUnit(this.wordResults, this.grammarResults);
    if (this.score.passed) {
      const now = ctx.now();
      for (const day of this.days) {
        if (isComplete(dayRow(day.day))) continue;
        for (const w of day.words) learnWord(w.id, day.day, now);
        updateDay(day.day, { wordsDone: day.words.length, grammarDone: 1, sayDone: 1, testedOut: true }, now);
      }
      ctx.syncSoon();
    }
    this.go('result');
  }

  resultScreen() {
    const { score } = this;
    if (score.passed) {
      return page(`${this.title()} · passed`,
        h('section', { class: 'card center' },
          h('h2', {}, '¡Qué padre! Unit passed.'),
          h('p', {}, `${score.wordsRight} of ${score.words} words and ${score.grammarRight} of ${score.grammar} checks right.`),
          h('p', { class: 'muted' }, 'Every lesson in this unit is marked done. Your reviews will come back on schedule.'),
          button('Back to today', () => ctx.go('#/today'), 'primary wide'),
        ),
      );
    }
    const missedWords = this.words.filter((_, i) => !this.wordResults[i]);
    const missedDays = this.days.filter((_, i) => !this.grammarResults[i]);
    return page(`${this.title()} · not yet`,
      h('section', { class: 'card' },
        h('h2', {}, 'Not this time. Take the lessons.'),
        h('p', {}, `${score.wordsRight} of ${score.words} words right (need ${passMark(score.words)}), ${score.grammarRight} of ${score.grammar} checks right (need ${passMark(score.grammar)}).`),
        missedWords.length ? h('p', { class: 'muted' }, 'Words to practise:') : null,
        missedWords.length ? h('ul', { class: 'word-list' }, missedWords.map(w => h('li', {},
          h('span', { class: 'es' }, w.colloquial ? w.colloquial.split(',')[0] : w.es),
          w.colloquial ? h('span', { class: 'std' }, ` (${w.es})`) : null,
          h('span', { class: 'en' }, ` — ${w.en}`),
        ))) : null,
        missedDays.length ? h('p', { class: 'muted' }, `Grammar to review: ${missedDays.map(d => `Lesson ${d.day}, ${d.grammar.title}`).join('; ')}.`) : null,
        button('Start the lessons', () => ctx.go('#/today'), 'primary wide'),
        button('Try the test again', () => { this.wordResults = []; this.grammarResults = []; this.index = 0; this.go('intro'); }, 'secondary wide'),
      ),
    );
  }
}
