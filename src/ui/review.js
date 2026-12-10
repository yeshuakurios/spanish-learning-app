// Review questions for every kind of card: words, grammar rules and practice questions.
// Words get harder as they get stronger: pick it, then type it, then hear it and type it
// (see wordMode). Grammar comes back as the lesson's check with the options reshuffled.
// Practice questions are typed answers or multiple choice.
import { cards, reviewCard } from '../lib/store.js';
import { dueCards } from '../lib/srs.js';
import { cardKind, interleave, shuffled, wordMode } from '../lib/items.js';
import { normalizeAnswer } from '../lib/plan.js';
import { canSpeak, speak } from '../lib/speech.js';
import { ctx, cheer } from './context.js';
import { button, h, mount, sheet, speakButton } from './dom.js';
import { page } from './shell.js';

export const MAX_REVIEW_PER_SESSION = 20;

/** Accepted answers: the standard word, plus any colloquial form listed for it. */
export function acceptedAnswers(word) {
  const forms = [word.es];
  if (word.colloquial) forms.push(...word.colloquial.split(',').map(s => s.trim()));
  return forms.map(normalizeAnswer).filter(Boolean);
}

function distractors(word, count = 3) {
  const pool = [...ctx.wordIndex.values()].filter(w => w.id !== word.id && w.es !== word.es);
  return shuffled(pool).slice(0, count).map(w => w.es);
}

/** Shared parts of a question card: feedback line and Next button. */
function questionFrame(onDone) {
  const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
  const next = h('button', { class: 'btn btn-primary wide', type: 'button', hidden: true, onclick: () => onDone(next.dataset.correct === 'yes') }, 'Next');
  const reveal = (correct, text) => {
    next.dataset.correct = correct ? 'yes' : 'no';
    feedback.className = `feedback ${correct ? 'good' : 'bad'}`;
    feedback.textContent = text;
    feedback.hidden = false;
    next.hidden = false;
    next.focus();
  };
  return { feedback, next, reveal };
}

/** A typed-answer form. check(value) returns true when right. */
function typedForm(hint, check) {
  const input = h('input', { class: 'answer', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Your answer in Spanish' });
  const submit = h('button', { class: 'btn btn-primary wide', type: 'submit' }, 'Check');
  const form = h('form', {
    class: 'stack',
    onsubmit: e => {
      e.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      input.disabled = true;
      check(input.value);
    },
  }, h('p', { class: 'muted small' }, hint), input, submit);
  return { form, input };
}

/** Multiple-choice buttons. Calls onPick(rightOrWrong) once. */
function choiceButtons(options, answer, onPick) {
  let answered = false;
  const buttons = options.map(opt => {
    const b = h('button', { class: 'choice', type: 'button' }, opt);
    b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const right = opt === answer;
      b.classList.add(right ? 'right' : 'wrong');
      if (!right) buttons.filter(x => x.textContent === answer).forEach(x => x.classList.add('right'));
      onPick(right);
    });
    return b;
  });
  return h('div', { class: 'choices' }, buttons);
}

function wordQuestion({ card, word, onDone }) {
  const mode = wordMode(card, canSpeak());
  const { feedback, next, reveal } = questionFrame(onDone);
  const answerText = `“${word.es}”${word.colloquial ? ` (colloquial: ${word.colloquial})` : ''}`;
  const result = right => reveal(right, right ? `${cheer()} Got it.` : `Not quite. It's ${answerText}.`);
  let prompt;
  let body;
  if (mode === 'pick') {
    prompt = h('p', { class: 'prompt' }, 'What is ', h('strong', {}, `“${word.en}”`), ' in Spanish?');
    body = choiceButtons(shuffled([word.es, ...distractors(word)]), word.es, result);
  } else if (mode === 'listen') {
    prompt = h('p', { class: 'prompt' }, 'Listen, then type what you hear.');
    const { form } = typedForm('Type the Spanish you heard.', value => {
      const right = acceptedAnswers(word).includes(normalizeAnswer(value));
      reveal(right, right ? `¡Eso! “${word.es}”: ${word.en}.` : `It was ${answerText}: ${word.en}.`);
    });
    body = h('div', { class: 'stack' }, speakButton(word.es, '🔊 Play again'), form);
    setTimeout(() => speak(word.es), 150);
  } else {
    prompt = h('p', { class: 'prompt' }, 'What is ', h('strong', {}, `“${word.en}”`), ' in Spanish?');
    ({ form: body } = typedForm('Type it from memory.', value => result(acceptedAnswers(word).includes(normalizeAnswer(value)))));
  }
  const label = { pick: 'Pick it', type: 'Type it', listen: 'Hear it' }[mode];
  return h('section', { class: 'card quiz' },
    h('div', { class: 'row between' }, h('span', { class: 'pill' }, label), mode === 'listen' ? null : speakButton(word.es)),
    prompt, body, sheet(feedback, next),
  );
}

function grammarQuestion({ day, onDone }) {
  const g = day.grammar;
  const answer = g.check.options[g.check.answer];
  const { feedback, next, reveal } = questionFrame(onDone);
  const example = g.examples[0];
  const body = choiceButtons(shuffled(g.check.options), answer, right => reveal(right,
    `${right ? 'Right.' : `Not quite: “${answer}”.`} ${g.title}.${example ? ` ${example.es} — ${example.en}.` : ''}`));
  return h('section', { class: 'card quiz' },
    h('div', { class: 'row between' }, h('span', { class: 'pill' }, `Grammar · Lesson ${day.day}`)),
    h('p', { class: 'prompt' }, g.check.question),
    body, sheet(feedback, next),
  );
}

function practiceQuestion({ item, day, onDone }) {
  const { feedback, next, reveal } = questionFrame(onDone);
  const why = item.why ? ` ${item.why}` : '';
  let body;
  if (item.kind === 'mc') {
    const answer = item.options[item.answer];
    body = choiceButtons(shuffled(item.options), answer, right => reveal(right, `${right ? 'Right.' : `Not quite: “${answer}”.`}${why}`));
  } else {
    // Sentences can be right in more than one way, so a miss offers "I was right": the learner judges.
    const accepted = item.answers.map(normalizeAnswer);
    const { form } = typedForm('Type it in Spanish.', value => {
      const right = accepted.includes(normalizeAnswer(value));
      reveal(right, right ? `¡Eso!${why}` : `Expected: “${item.answers[0]}”.${why}`);
      if (!right && normalizeAnswer(value)) {
        const mine = button('I was right', () => onDone(true), 'ghost wide');
        next.after(mine);
      }
    });
    body = form;
  }
  return h('section', { class: 'card quiz' },
    h('div', { class: 'row between' }, h('span', { class: 'pill' }, `Practice · Lesson ${day.day}`)),
    h('p', { class: 'prompt' }, item.q),
    body, sheet(feedback, next),
  );
}

/**
 * One review question for any card. Calls onDone(correct) after the learner moves on.
 * queueItem is what dueQueue returns: { card, kind, word | day [, item] }.
 */
export function reviewQuestion(queueItem) {
  if (queueItem.kind === 'grammar') return grammarQuestion(queueItem);
  if (queueItem.kind === 'practice') return practiceQuestion(queueItem);
  return wordQuestion(queueItem);
}

/** A due card with what's needed to ask it, or null when the course no longer has it. */
export function queueItem(card) {
  const kind = cardKind(card.id);
  if (kind === 'word') {
    const word = ctx.wordIndex.get(card.id);
    return word ? { card, kind, word } : null;
  }
  const found = ctx.itemIndex.get(card.id);
  return found ? { card, ...found } : null;
}

/** Runs a list of due cards one question at a time, then calls onFinished(count). */
export function runReviews(queue, { onFinished }) {
  let index = 0;
  let correctCount = 0;
  const step = () => {
    if (index >= queue.length) return onFinished(queue.length, correctCount);
    const item = queue[index];
    return page('Review',
      h('p', { class: 'muted' }, `Question ${index + 1} of ${queue.length}`),
      reviewQuestion({
        ...item,
        onDone: correct => {
          reviewCard(item.card.id, correct ? 2 : 0, ctx.now());
          if (correct) correctCount += 1;
          index += 1;
          if (index >= queue.length) onFinished(queue.length, correctCount);
          else mount(step());
        },
      }),
    );
  };
  return step;
}

/** Due cards of every kind, most overdue first, mixed so a sitting isn't all one kind. */
export function dueQueue(limit = MAX_REVIEW_PER_SESSION) {
  const due = dueCards(cards(), ctx.now()).map(queueItem).filter(Boolean).slice(0, limit);
  const byId = new Map(due.map(it => [it.card.id, it]));
  return interleave(due.map(it => it.card)).map(c => byId.get(c.id));
}

export function renderReview() {
  const queue = dueQueue();
  if (!queue.length) {
    return page('Review',
      h('section', { class: 'card center' },
        h('h2', {}, 'All caught up'),
        h('p', { class: 'muted' }, 'Nothing is due right now. Words, rules and practice questions come back the day after you learn them, then less often each time you get them right.'),
        button('Back to today', () => ctx.go('#/today')),
      ),
    );
  }
  const run = runReviews(queue, {
    onFinished: (total, correct) => {
      ctx.syncSoon();
      mount(page('Review',
        h('section', { class: 'card center' },
          h('h2', {}, `Done: ${correct} of ${total} right`),
          h('p', { class: 'muted' }, correct === total ? 'Everything in this batch is solid.' : 'The ones you missed come back soon.'),
          dueQueue().length ? button('Another round', () => mount(renderReview()), 'secondary wide') : null,
          button('Back to today', () => ctx.go('#/today')),
        ),
      ));
    },
  });
  return run();
}
