import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useEffect } from 'react';
import type { Choice, Side, Trial } from '../../core';
import { Key } from '../components/Section';
import { useT } from '../i18n';
import { navigate } from '../route';
import type { Voter } from '../voter';
import { AnswerPair } from './voter/AnswerPair';
import { useKeys } from './voter/useKeys';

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
  const locked = !!state.locked;

  // A locked ballot (answers already revealed) can't be changed.
  useEffect(() => {
    if (locked) navigate('done');
  }, [locked]);

  const choose = (choice: Choice) => {
    if (locked) return;
    const choices = state.choices.slice();
    choices[idx] = choice;
    if (pos + 1 < n) {
      update({ ...state, choices, pos: pos + 1 });
      return;
    }
    update({ ...state, choices, pos: n - 1 });
    if (choices.every((c) => c !== null)) {
      const guessed = state.guessItems.every((i) => state.guesses[i] != null);
      navigate(guessed ? 'done' : 'guess');
    }
  };
  const back = () => {
    if (pos > 0) update({ ...state, pos: pos - 1 });
    else navigate('intro');
  };

  useKeys((key) => {
    if (key === '1' || key === 'ArrowLeft') choose(first);
    else if (key === '2' || key === 'ArrowRight') choose(second);
    else if (key === '3') choose('tie');
    else if (key === '4') choose('neither');
    else if (key === 'Backspace') back();
    else return false;
    return true;
  });

  if (locked) return null;

  const pick = (choice: Choice) => (current === choice ? 'primary' : 'normal');

  return (
    <div data-testid="screen-vote" data-item-id={item.id}>
      <SpaceBetween size="l">
        <Header
          variant="h1"
          description={<span data-testid="vote-progress">{t.voter.questionOf(pos + 1, n)}</span>}
          actions={
            <Button data-testid="vote-back" iconName="angle-left" onClick={back}>
              {t.voter.back}
            </Button>
          }
        >
          <span data-testid="vote-question">{item.question}</span>
        </Header>
        {/* key: remount per item so each question starts scrolled and unpicked-looking */}
        <AnswerPair
          progress={{ value: voter.answered, of: n, label: t.voter.progressLabel }}
          key={item.id}
          item={item}
          first={first}
          footer={(side, num) => (
            <Button
              fullWidth
              variant={pick(side)}
              data-testid={`pick-${num}`}
              ariaLabel={`${t.voter.useThis} (${t.voter.answer(num)})`}
              onClick={() => choose(side)}
            >
              {t.voter.useThis}
              <Key>{String(num)}</Key>
            </Button>
          )}
        />
        <Box textAlign="center">
          <Box display="inline-block">
            <SpaceBetween direction="horizontal" size="s" alignItems="center">
              <Button
                variant={pick('tie')}
                data-testid="pick-same"
                ariaLabel={t.voter.bothFine}
                onClick={() => choose('tie')}
              >
                {t.voter.bothFine}
                <Key>3</Key>
              </Button>
              <Button
                variant={pick('neither')}
                data-testid="pick-neither"
                ariaLabel={t.voter.neither}
                onClick={() => choose('neither')}
              >
                {t.voter.neither}
                <Key>4</Key>
              </Button>
            </SpaceBetween>
          </Box>
        </Box>
        <div className="sp-keys">
          <Box textAlign="center" color="text-body-secondary" fontSize="body-s">
            {t.voter.keysHint}
          </Box>
        </div>
      </SpaceBetween>
    </div>
  );
}
