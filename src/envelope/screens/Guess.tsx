import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useEffect } from 'react';
import type { Guess, Side, Trial } from '../../core';
import { Key } from '../components/Section';
import { useT } from '../i18n';
import { navigate } from '../route';
import type { Voter } from '../voter';
import { AnswerPair } from './voter/AnswerPair';
import { useKeys } from './voter/useKeys';

/**
 * Blinding check, after voting: on a few items the voter already judged, ask which
 * answer they think came from the real AI. Same left/right order as during voting.
 */
export function GuessScreen({ trial, voter }: { trial: Trial; voter: Voter }) {
  const { t } = useT();
  const { state, update } = voter;
  const k = state.guessItems.length;
  const locked = !!state.locked;
  const redirect = locked ? 'done' : !voter.votingDone ? 'vote' : k === 0 ? 'done' : null;

  useEffect(() => {
    if (redirect) navigate(redirect);
  }, [redirect]);

  const gpos = Math.min(Math.max(state.guessPos, 0), Math.max(k - 1, 0));
  const idx = state.guessItems[gpos];
  const item = idx === undefined ? undefined : trial.items[idx];
  const first: Side = idx !== undefined && state.flips[idx] ? 'B' : 'A';
  const second: Side = first === 'A' ? 'B' : 'A';
  const current = idx === undefined ? null : (state.guesses[idx] ?? null);

  const guess = (g: Guess) => {
    if (redirect || idx === undefined) return;
    const guesses = state.guesses.slice();
    guesses[idx] = g;
    if (gpos + 1 < k) {
      update({ ...state, guesses, guessPos: gpos + 1 });
      return;
    }
    const next = { ...state, guesses, guessPos: k - 1 };
    update(next);
    if (state.guessItems.every((i) => guesses[i] != null)) navigate('done');
  };
  const back = () => {
    if (gpos > 0) update({ ...state, guessPos: gpos - 1 });
    else navigate('vote');
  };

  useKeys((key) => {
    if (key === '1' || key === 'ArrowLeft') guess(first);
    else if (key === '2' || key === 'ArrowRight') guess(second);
    else if (key === '3') guess('unsure');
    else if (key === 'Backspace') back();
    else return false;
    return true;
  });

  if (redirect || !item) return null;
  const variant = (g: Guess) => (current === g ? 'primary' : 'normal');

  return (
    <div data-testid="screen-guess" data-item-id={item.id}>
      <SpaceBetween size="l">
        <Header
          variant="h1"
          counter={`(${gpos + 1}/${k})`}
          description={t.voter.guessWhy}
          actions={
            <Button data-testid="guess-back" iconName="angle-left" onClick={back}>
              {t.voter.back}
            </Button>
          }
        >
          {t.voter.guessTitle(trial.treatment.label)}
        </Header>
        <div className="sp-quote">
          <Box variant="awsui-key-label">{t.voter.questionLabel}</Box>
          <Box variant="h2" tagOverride="p" data-testid="guess-question">
            {item.question}
          </Box>
        </div>
        <AnswerPair
          key={item.id}
          item={item}
          first={first}
          footer={(side, num) => (
            <Button
              fullWidth
              variant={variant(side)}
              data-testid={`guess-${num}`}
              ariaLabel={`${t.voter.guessThis} (${t.voter.answer(num)})`}
              onClick={() => guess(side)}
            >
              {t.voter.guessThis}
              <Key>{String(num)}</Key>
            </Button>
          )}
        />
        <Box textAlign="center">
          <Button
            variant={variant('unsure')}
            data-testid="guess-unsure"
            ariaLabel={t.voter.guessUnsure}
            onClick={() => guess('unsure')}
          >
            {t.voter.guessUnsure}
            <Key>3</Key>
          </Button>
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
