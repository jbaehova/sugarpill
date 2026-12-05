import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useEffect, useState } from 'react';
import { emojiLine, encodeBallot, unsealMapping } from '../../core';
import type { Choice, Guess, Mapping, Side, Trial } from '../../core';
import { Note, Section } from '../components/Section';
import { useT, type Dict } from '../i18n';
import { navigate } from '../route';
import { nextStep, type Voter } from '../voter';

type Pick = 'treatment' | 'placebo' | 'tie' | 'neither' | 'skipped';

function outcome(choice: Choice | null, treatmentSide: Side | undefined): Pick {
  if (choice === null) return 'skipped';
  if (choice === 'tie' || choice === 'neither') return choice;
  return choice === treatmentSide ? 'treatment' : 'placebo';
}

/** The text a voter sends back: header, emoji line, caption, ballot code. */
export function buildBallotText(
  t: Dict,
  trial: Trial,
  choices: (Choice | null)[],
  code: string,
  mapping: Mapping | null,
): string {
  const lines = [`🍬 sugarpill · ${trial.title}`];
  if (mapping) {
    lines.push(emojiLine(choices, mapping));
    const picks = choices.map((c, i) => outcome(c, mapping.treatment[i]));
    const count = (p: Pick) => picks.filter((x) => x === p).length;
    lines.push(t.voter.ballotCaption({ t: count('treatment'), p: count('placebo'), tie: count('tie'), n: count('neither') }));
  } else {
    lines.push(emojiLine(choices));
    lines.push(t.voter.ballotSealedCaption);
  }
  lines.push(code);
  return lines.join('\n');
}

export function DoneScreen({ trial, voter }: { trial: Trial; voter: Voter }) {
  const { t } = useT();
  const step = nextStep(voter);
  const immediate = trial.reveal === 'immediate';
  const locked = !!voter.state.locked;
  const revealing = immediate && locked;

  useEffect(() => {
    if (step !== 'done') navigate(step);
  }, [step]);

  // Immediate mode: unseal only after the voter locked the ballot.
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [unsealed, setUnsealed] = useState(false);
  useEffect(() => {
    if (!revealing) return;
    let live = true;
    unsealMapping(trial)
      .then((m) => live && setMapping(m))
      .catch((e) => console.error('sugarpill: could not unseal', e))
      .finally(() => live && setUnsealed(true));
    return () => {
      live = false;
    };
  }, [trial, revealing]);

  if (!voter.ballot) return null;

  const editBallot = () => {
    voter.update({ ...voter.state, pos: 0 });
    navigate('vote');
  };

  // Immediate reveal: lock the ballot first. Seeing which answer was which and then
  // changing votes would make those votes unblinded.
  if (immediate && !locked) {
    return (
      <div data-testid="screen-done">
        <SpaceBetween size="xl">
          <Header variant="h1">{t.voter.doneTitle}</Header>
          <Section
            title={t.voter.lockTitle}
            description={t.voter.lockBody}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button data-testid="edit-ballot" onClick={editBallot}>
                  {t.voter.editBallot}
                </Button>
                <Button
                  variant="primary"
                  data-testid="lock-reveal"
                  onClick={() => voter.update({ ...voter.state, locked: true })}
                >
                  {t.voter.lockButton}
                </Button>
              </SpaceBetween>
            }
          />
        </SpaceBetween>
      </div>
    );
  }

  if (revealing && !unsealed) {
    return (
      <Box textAlign="center" padding="xxl" data-testid="screen-done">
        <Spinner size="large" />
      </Box>
    );
  }

  const code = encodeBallot(voter.ballot);
  const text = buildBallotText(t, trial, voter.ballot.choices, code, mapping);
  const n = trial.items.length;

  return (
    <div data-testid="screen-done">
      <SpaceBetween size="xl">
        <Header
          variant="h1"
          description={t.voter.doneSend}
          actions={
            !immediate ? (
              <Button data-testid="edit-ballot" onClick={editBallot}>
                {t.voter.editBallot}
              </Button>
            ) : undefined
          }
        >
          {t.voter.doneTitle}
        </Header>
        <SpaceBetween size="m">
          <div className="sp-wash">
            <Box variant="pre" margin="n" data-testid="ballot-text">
              {text}
            </Box>
          </div>
          <SpaceBetween direction="horizontal" size="s" alignItems="center">
            <div data-testid="copy-ballot">
              <CopyToClipboard
                variant="button"
                textToCopy={text}
                copyButtonText={t.voter.copyBallot}
                copySuccessText={t.voter.copySuccess}
                copyErrorText={t.voter.copyError}
              />
            </div>
            <Box color="text-body-secondary" fontSize="body-s">
              {t.voter.ballotCodeLabel}{' '}
              <Box variant="code" display="inline" data-testid="ballot-code">
                {code}
              </Box>
            </Box>
          </SpaceBetween>
        </SpaceBetween>

        {mapping ? (
          <Reveal trial={trial} mapping={mapping} choices={voter.ballot.choices} guesses={voter.ballot.guesses} n={n} />
        ) : !immediate ? (
          <Section data-testid="sealed-note">
            <Note type="info" header={t.voter.sealedNote} />
          </Section>
        ) : null}
      </SpaceBetween>
    </div>
  );
}

interface RevealRow {
  id: string;
  question: string;
  pick: Pick;
  guess: Guess | null;
  treatmentSide: Side;
}

function Reveal({
  trial,
  mapping,
  choices,
  guesses,
  n,
}: {
  trial: Trial;
  mapping: Mapping;
  choices: (Choice | null)[];
  guesses: (Guess | null)[] | undefined;
  n: number;
}) {
  const { t } = useT();
  const rows: RevealRow[] = trial.items.map((item, i) => ({
    id: item.id,
    question: item.question,
    pick: outcome(choices[i] ?? null, mapping.treatment[i]),
    guess: guesses?.[i] ?? null,
    treatmentSide: mapping.treatment[i]!,
  }));
  const count = (p: Pick) => rows.filter((r) => r.pick === p).length;
  const asked = rows.filter((r) => r.guess !== null);
  const right = asked.filter((r) => r.guess === r.treatmentSide).length;

  // The same four marks as in the ballot's emoji line.
  const pickCell = (r: RevealRow) => {
    switch (r.pick) {
      case 'treatment':
        return `💊 ${trial.treatment.label}`;
      case 'placebo':
        return `🍬 ${trial.placebo.label}`;
      case 'tie':
        return `⬜ ${t.voter.pickBoth}`;
      case 'neither':
        return `⬛ ${t.voter.pickNeither}`;
      default:
        return <Box color="text-status-inactive">{t.voter.pickSkipped}</Box>;
    }
  };
  const guessCell = (r: RevealRow) => {
    if (r.guess === null) return null;
    if (r.guess === 'unsure') return <Box color="text-status-inactive">{t.voter.guessNone}</Box>;
    return r.guess === r.treatmentSide ? (
      <StatusIndicator type="success">{t.voter.guessRight}</StatusIndicator>
    ) : (
      <StatusIndicator type="warning">{t.voter.guessWrong}</StatusIndicator>
    );
  };

  return (
    <section className="sp-section" data-testid="reveal-list">
      <Table<RevealRow>
        variant="embedded"
        wrapLines
        trackBy="id"
        items={rows}
        header={
          <Header
            variant="h2"
            description={
              <span data-testid="personal-line">
                {t.voter.personal(count('placebo'), n)} {t.voter.personalT(count('treatment'), n)}
                {asked.length > 0 ? ` ${t.voter.personalGuess(right, asked.length)}` : ''}
              </span>
            }
          >
            {t.voter.revealTitle}
          </Header>
        }
        columnDefinitions={[
          { id: 'question', header: t.voter.colQuestion, cell: (r) => r.question, width: '55%' },
          { id: 'pick', header: t.voter.colPick, cell: pickCell },
          { id: 'guess', header: t.voter.colGuess, cell: guessCell },
        ]}
      />
    </section>
  );
}
