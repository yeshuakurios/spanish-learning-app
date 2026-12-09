// Review questions. Words move from multiple choice to typed recall as they get stronger,
// the same escalation the recognition-to-production path needs.
import { cards, reviewWord } from '../lib/store.js';
import { dueCards } from '../lib/srs.js';
import { normalizeAnswer } from '../lib/plan.js';
import { ctx } from './context.js';
import { button, h, mount, speakButton } from './dom.js';
import { page } from './shell.js';

export const MAX_REVIEW_PER_SESSION = 20;

/** Accepted answers: the standard word, plus any colloquial form listed for it. */
export function acceptedAnswers(word) {
  const forms = [word.es];
  if (word.colloquial) forms.push(...word.colloquial.split(',').map(s => s.trim()));
  return forms.map(normalizeAnswer).filter(Boolean);
}

function distractors(word, count = 3) {
  const pool = [...ctx.wordIndex.values()].filter(w => w.id !== word.id);
  const picked = [];
  while (picked.length < count && pool.length) {
    const i = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(i, 1)[0].es);
  }
  return picked;
}

/**
 * One review question. Calls onDone(correct) after the learner moves on.
 * Mode depends on how many times the word has been recalled successfully.
 */
export function reviewQuestion({ card, word, onDone }) {
  const typed = card.reps >= 2;
  const feedback = h('p', { class: 'feedback', role: 'status', hidden: true });
  const next = h('button', { class: 'btn btn-primary wide', type: 'button', hidden: true, onclick: () => onDone(next.dataset.correct === 'yes') }, 'Next');

  const reveal = correct => {
    next.dataset.correct = correct ? 'yes' : 'no';
    feedback.className = `feedback ${correct ? 'good' : 'bad'}`;
    feedback.textContent = correct
      ? '¡Qué padre! Got it.'
      : `Not quite. It's “${word.es}”${word.colloquial ? ` (colloquial: ${word.colloquial})` : ''}.`;
    feedback.hidden = false;
    next.hidden = false;
    next.focus();
  };

  const prompt = h('p', { class: 'prompt' }, 'What is ', h('strong', {}, `“${word.en}”`), ' in Spanish?');
  let body;
  if (typed) {
    const input = h('input', { class: 'answer', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Your answer in Spanish' });
    const check = h('button', { class: 'btn btn-primary wide', type: 'submit' }, 'Check');
    body = h('form', {
      class: 'stack',
      onsubmit: e => {
        e.preventDefault();
        if (check.disabled) return;
        check.disabled = true;
        input.disabled = true;
        reveal(acceptedAnswers(word).includes(normalizeAnswer(input.value)));
      },
    }, h('p', { class: 'muted small' }, 'Type it from memory.'), input, check);
  } else {
    const options = [word.es, ...distractors(word)].sort(() => Math.random() - 0.5);
    body = h('div', { class: 'choices' }, options.map(opt => {
      const b = h('button', { class: 'choice', type: 'button' }, opt);
      b.addEventListener('click', () => {
        if (next.hidden === false) return;
        const correct = opt === word.es;
        b.classList.add(correct ? 'right' : 'wrong');
        if (!correct) [...b.parentElement.children].filter(x => x.textContent === word.es).forEach(x => x.classList.add('right'));
        reveal(correct);
      });
      return b;
    }));
  }

  return h('section', { class: 'card quiz' },
    h('div', { class: 'row between' },
      h('span', { class: 'pill' }, typed ? 'Type it' : 'Pick it'),
      speakButton(word.es),
    ),
    prompt,
    body,
    feedback,
    next,
  );
}

/** Runs a list of due cards one question at a time, then calls onFinished(count). */
export function runReviews(queue, { onFinished }) {
  let index = 0;
  let correctCount = 0;
  const step = () => {
    if (index >= queue.length) return onFinished(queue.length, correctCount);
    const { card, word } = queue[index];
    const screen = page('Review',
      h('p', { class: 'muted' }, `Question ${index + 1} of ${queue.length}`),
      reviewQuestion({
        card,
        word,
        onDone: correct => {
          reviewWord(card.id, correct ? 2 : 0, ctx.now());
          if (correct) correctCount += 1;
          index += 1;
          mount(step());
        },
      }),
    );
    return screen;
  };
  return step;
}

export function dueQueue(limit = MAX_REVIEW_PER_SESSION) {
  return dueCards(cards(), ctx.now(), limit)
    .map(card => ({ card, word: ctx.wordIndex.get(card.id) }))
    .filter(item => item.word);
}

export function renderReview() {
  const queue = dueQueue();
  if (!queue.length) {
    return page('Review',
      h('section', { class: 'card center' },
        h('h2', {}, 'All caught up'),
        h('p', { class: 'muted' }, 'Nothing is due right now. Words come back the day after you learn them, and more often when you miss them.'),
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
          h('p', { class: 'muted' }, correct === total ? 'Every word in this batch is solid.' : 'The ones you missed come back soon.'),
          button('Back to today', () => ctx.go('#/today')),
        ),
      ));
    },
  });
  return run();
}
