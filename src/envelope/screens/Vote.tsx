import { useEffect, useRef } from 'preact/hooks';
import type { Choice, Side, Trial } from '../../core';
import { navigate } from '../app';
import { AnswerBody } from '../components';
import { useT } from '../i18n';
import type { Voter } from '../voter';

export function VoteScreen({ trial, voter }: { trial: Trial; voter: Voter }) {
  const { t } = useT();
  const { state, update } = voter;
  const n = trial.items.length;
  const pos = Math.min(Math.max(state.pos, 0), n - 1);
  const idx = state.order[pos]!;
  const item = trial.items[idx]!;
  const first: Side = state.flips[idx] ? 'B' : 'A';
  const second: Side = first === 'A' ? 'B' : 'A';
  const current = state.choices[idx] ?? null;

  const choose = (choice: Choice) => {
    if (state.locked) return;
    const choices = state.choices.slice();
    choices[idx] = choice;
    const nextPos = pos + 1;
    const allDone = choices.every((c) => c !== null);
    if (nextPos >= n) {
      update({ ...state, choices, pos: n - 1 });
      if (allDone) navigate('done');
      return;
    }
    update({ ...state, choices, pos: nextPos });
  };
  const back = () => {
    if (pos > 0) update({ ...state, pos: pos - 1 });
    else navigate('intro');
  };

  // Latest handlers for the key listener without re-binding every render.
  const handlers = useRef({ choose, back, first, second });
  handlers.current = { choose, back, first, second };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const h = handlers.current;
      if (e.key === '1' || e.key === 'ArrowLeft') h.choose(h.first);
      else if (e.key === '2' || e.key === 'ArrowRight') h.choose(h.second);
      else if (e.key === '3') h.choose('tie');
      else if (e.key === '4') h.choose('neither');
      else if (e.key === 'Backspace') h.back();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const answerCard = (side: Side, num: number) => (
    <article
      class={`answer${current === side ? ' picked' : ''}`}
      data-testid={`answer-${num}`}
      aria-label={t.answer(num)}
    >
      <div class="answer-head">
        <span class="answer-num">{num}</span>
        <span class="answer-title">{t.answer(num)}</span>
      </div>
      <AnswerBody text={item.answers[side]} />
      <button
        type="button"
        class="btn btn-pick"
        data-testid={`pick-${num}`}
        aria-pressed={current === side}
        onClick={() => choose(side)}
      >
        <kbd>{num}</kbd> {t.useThis}
      </button>
    </article>
  );

  // A locked ballot (answers already revealed) can't be changed.
  if (state.locked) {
    navigate('done');
    return null;
  }

  return (
    <section class="vote" data-testid="screen-vote" data-item-id={item.id}>
      <div class="vote-top">
        <button type="button" class="btn btn-ghost btn-sm" data-testid="vote-back" onClick={back}>
          ← {t.back}
        </button>
        <div class="progress" aria-label={t.progress(pos + 1, n)}>
          <div class="progress-bar" style={{ width: `${(voter.answered / n) * 100}%` }} />
        </div>
        <span class="progress-text mono" data-testid="vote-progress">
          {t.progress(pos + 1, n)}
        </span>
      </div>
      <div class="question-card">
        <div class="question-label">{t.question}</div>
        <div class="question-text" data-testid="vote-question">
          {item.question}
        </div>
      </div>
      <div class="answers" key={item.id}>
        {answerCard(first, 1)}
        {answerCard(second, 2)}
      </div>
      <div class="vote-alt">
        <button
          type="button"
          class={`btn btn-outline${current === 'tie' ? ' picked' : ''}`}
          data-testid="pick-same"
          aria-pressed={current === 'tie'}
          onClick={() => choose('tie')}
        >
          <kbd>3</kbd> {t.same}
        </button>
        <button
          type="button"
          class={`btn btn-outline${current === 'neither' ? ' picked' : ''}`}
          data-testid="pick-neither"
          aria-pressed={current === 'neither'}
          onClick={() => choose('neither')}
        >
          <kbd>4</kbd> {t.neither}
        </button>
      </div>
      <p class="hint">{t.keysHint}</p>
    </section>
  );
}
