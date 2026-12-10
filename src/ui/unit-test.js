// Test out of a unit: 20 questions drawn from it (every lesson's grammar check plus words typed
// from memory), 85% to pass, like the unit exams in the education app. Passing marks every
// unfinished lesson in the unit done, its spoken line included: the test waives the say step,
// so this is the one place a lesson is completed without saying it.
//
// Passing doesn't skip review. What you got right is first reviewed in four days, what you missed
// comes back within the hour, and the words the test didn't ask are spread over the next week,
// so spaced repetition checks the whole unit without a pile-up on one day.
// Failing lists what was missed and sends the learner to the lessons.
import { allDayRows, dayRow, learnCard, learnWord, reviewCard, updateDay } from '../lib/store.js';
import { currentDay, isComplete, normalizeAnswer } from '../lib/plan.js';
import { KNEW_MIN } from '../lib/srs.js';
import { grammarId, shuffled, staggerMin } from '../lib/items.js';
import { PASS_RATIO, QUESTIONS, passMark, sampleUnitTest, scoreUnit } from '../lib/unit-test.js';
import { ctx, cheer } from './context.js';
import { button, h, mount, progressBar, sheet } from './dom.js';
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
    this.reset();
  }

  reset() {
    this.questions = sampleUnitTest(this.days);
    this.results = [];
    this.index = 0;
    this.phase = 'intro';
  }

  go(phase) {
    this.phase = phase;
    mount(this.build());
  }

  start() {
    return this.build();
  }

  build() {
    if (this.phase === 'question') return this.questionScreen();
    if (this.phase === 'result') return this.resultScreen();
    return this.introScreen();
  }

  title() {
    return `Test out · Unit ${this.unit.number}`;
  }

  introScreen() {
    const total = this.questions.length;
    return page(this.title(),
      h('section', { class: 'card' },
        h('h2', {}, this.unit.title),
        h('p', {}, `${total} questions from Lessons ${this.unit.firstDay} to ${this.unit.lastDay}: one grammar check per lesson, and words from the whole unit typed from memory.`),
        h('p', {}, `Pass with ${passMark(total)} of ${total} (${Math.round(PASS_RATIO * 100)}%).`),
        h('p', { class: 'muted' }, 'Passing marks every lesson in this unit done, including the spoken lines, and adds its words and rules to your reviews, spread over the next week.'),
        h('p', { class: 'muted small' }, 'Not sure? Take the lessons. Nothing is lost.'),
        button('Start the test', () => this.go('question'), 'primary wide'),
        button('Back to today', () => ctx.go('#/today'), 'ghost wide'),
      ),
    );
  }

  record(right, feedback, next, text) {
    this.results.push(right);
    feedback.className = `feedback ${right ? 'good' : 'bad'}`;
    feedback.textContent = text;
    feedback.hidden = false;
    next.hidden = false;
    next.focus();
  }

  questionScreen() {
    const q = this.questions[this.index];
    const last = this.index + 1 >= this.questions.length;
    const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
    const next = button(last ? 'See my result' : 'Next', () => {
      if (last) return this.finish();
      this.index += 1;
      mount(this.build());
    }, 'primary wide', { hidden: true });

    let body;
    if (q.kind === 'word') {
      const { word } = q;
      const input = h('input', { class: 'answer', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Your answer in Spanish' });
      const check = h('button', { class: 'btn btn-primary wide', type: 'submit' }, 'Check');
      body = [
        h('p', { class: 'prompt' }, 'What is ', h('strong', {}, `“${word.en}”`), ' in Spanish?'),
        h('form', {
          class: 'stack',
          onsubmit: e => {
            e.preventDefault();
            if (check.disabled) return;
            check.disabled = true;
            input.disabled = true;
            const right = acceptedAnswers(word).includes(normalizeAnswer(input.value));
            this.record(right, feedback, next, right ? `${cheer()} Got it.` : `Not quite. It’s “${word.es}”${word.colloquial ? ` (also: ${word.colloquial})` : ''}.`);
          },
        }, h('p', { class: 'muted small' }, 'Type it from memory.'), input, check),
      ];
    } else {
      const g = q.day.grammar;
      const answer = g.check.options[g.check.answer];
      let answered = false;
      const options = shuffled(g.check.options).map(opt => {
        const b = h('button', { class: 'choice', type: 'button' }, opt);
        b.addEventListener('click', () => {
          if (answered) return;
          answered = true;
          const right = opt === answer;
          b.classList.add(right ? 'right' : 'wrong');
          if (!right) options.filter(x => x.textContent === answer).forEach(x => x.classList.add('right'));
          this.record(right, feedback, next, right ? 'Right.' : `Not quite: “${answer}”.`);
        });
        return b;
      });
      body = [h('p', { class: 'prompt' }, g.check.question), h('div', { class: 'choices' }, options)];
    }

    return page(this.title(),
      h('p', { class: 'muted' }, `Question ${this.index + 1} of ${this.questions.length}${q.kind === 'grammar' ? ` · Lesson ${q.day.day} grammar` : ''}`),
      progressBar(this.index, this.questions.length),
      h('section', { class: 'card quiz' }, ...body, sheet(feedback, next)),
    );
  }

  finish() {
    this.score = scoreUnit(this.results);
    if (this.score.passed) this.applyPass(ctx.now());
    this.go('result');
  }

  /** Schedule the unit's cards from what the test showed, then mark the unfinished lessons done. */
  applyPass(now) {
    const asked = new Map(this.questions.map((q, i) => [q.kind === 'word' ? q.word.id : grammarId(q.day.day), this.results[i]]));
    const schedule = (id, day, spreadIndex) => {
      if (!asked.has(id)) return learnCard(id, day, now, staggerMin(spreadIndex, 7));
      if (asked.get(id)) return learnCard(id, day, now, KNEW_MIN, 2);
      learnWord(id, day, now);
      return reviewCard(id, 0, now);
    };
    let spread = 0;
    for (const day of this.days) {
      if (isComplete(dayRow(day.day))) continue;
      for (const w of day.words) schedule(w.id, day.day, spread++);
      schedule(grammarId(day.day), day.day, spread++);
      for (const p of day.practice ?? []) learnCard(p.id, day.day, now, staggerMin(spread++, 7));
      updateDay(day.day, { wordsDone: day.words.length, grammarDone: 1, sayDone: 1, testedOut: true }, now);
    }
    ctx.syncSoon();
  }

  resultScreen() {
    const { score } = this;
    if (score.passed) {
      return page(`${this.title()} · passed`,
        h('section', { class: 'card center' },
          h('h2', {}, `${cheer()} Unit passed.`),
          h('p', {}, `${score.right} of ${score.total} right.`),
          h('p', { class: 'muted' }, 'Every lesson in this unit is marked done. Its words and rules join your reviews over the next week, and anything you missed comes back first.'),
          button('Back to today', () => ctx.go('#/today'), 'primary wide'),
        ),
      );
    }
    const missed = this.questions.filter((_, i) => !this.results[i]);
    const missedWords = missed.filter(q => q.kind === 'word').map(q => q.word);
    const missedDays = missed.filter(q => q.kind === 'grammar').map(q => q.day);
    return page(`${this.title()} · not yet`,
      h('section', { class: 'card' },
        h('h2', {}, 'Not this time. Take the lessons.'),
        h('p', {}, `${score.right} of ${score.total} right; ${score.need} needed (${QUESTIONS} questions, ${Math.round(PASS_RATIO * 100)}%).`),
        missedWords.length ? h('p', { class: 'muted' }, 'Words to practise:') : null,
        missedWords.length ? h('ul', { class: 'word-list' }, missedWords.map(w => h('li', {},
          h('span', { class: 'es' }, w.colloquial ? w.colloquial.split(',')[0] : w.es),
          w.colloquial ? h('span', { class: 'std' }, ` (${w.es})`) : null,
          h('span', { class: 'en' }, ` — ${w.en}`),
        ))) : null,
        missedDays.length ? h('p', { class: 'muted' }, `Grammar to review: ${missedDays.map(d => `Lesson ${d.day}, ${d.grammar.title}`).join('; ')}.`) : null,
        button('Start the lessons', () => ctx.go('#/today'), 'primary wide'),
        button('Try a new test', () => { this.reset(); this.go('intro'); }, 'secondary wide'),
      ),
    );
  }
}
