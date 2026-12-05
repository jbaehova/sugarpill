import { useEffect, useState } from 'preact/hooks';
import { emojiLine, encodeBallot, unsealMapping } from '../../core';
import type { Choice, Mapping, Trial } from '../../core';
import { navigate } from '../app';
import { CopyButton } from '../components';
import { useT } from '../i18n';
import type { Dict } from '../i18n';
import { truncate } from '../util';
import type { Voter } from '../voter';

type Pick = 'treatment' | 'placebo' | 'tie' | 'neither' | 'skipped';

function outcome(choice: Choice | null, treatmentSide: string | undefined): Pick {
  if (choice === null) return 'skipped';
  if (choice === 'tie' || choice === 'neither') return choice;
  return choice === treatmentSide ? 'treatment' : 'placebo';
}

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
    lines.push(
      t.ballotCaption({
        t: picks.filter((p) => p === 'treatment').length,
        p: picks.filter((p) => p === 'placebo').length,
        tie: picks.filter((p) => p === 'tie').length,
        n: picks.filter((p) => p === 'neither').length,
      }),
    );
  } else {
    lines.push(emojiLine(choices));
    lines.push(t.ballotSealedCaption);
  }
  lines.push(code);
  return lines.join('\n');
}

export function DoneScreen({ trial, voter }: { trial: Trial; voter: Voter }) {
  const { t } = useT();
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [mappingReady, setMappingReady] = useState(trial.reveal !== 'immediate');

  useEffect(() => {
    if (!voter.complete) navigate('vote');
  }, [voter.complete]);

  useEffect(() => {
    if (trial.reveal !== 'immediate') return;
    let live = true;
    unsealMapping(trial)
      .then((m) => live && setMapping(m))
      .catch((e) => console.error('sugarpill: could not unseal', e))
      .finally(() => live && setMappingReady(true));
    return () => {
      live = false;
    };
  }, [trial]);

  if (!voter.ballot) return null;
  const editBallot = () => {
    voter.update({ ...voter.state, pos: 0 });
    navigate('vote');
  };

  // Immediate reveal: lock the ballot first. Seeing which answer was which and then
  // changing votes would make those votes unblinded.
  if (trial.reveal === 'immediate' && !voter.state.locked) {
    return (
      <section class="done" data-testid="screen-done">
        <div class="card">
          <h1 class="title">{t.lockTitle}</h1>
          <p class="lead">{t.lockBody}</p>
          <div class="actions">
            <button
              type="button"
              class="btn btn-primary btn-lg"
              data-testid="lock-reveal"
              onClick={() => voter.update({ ...voter.state, locked: true })}
            >
              {t.lockButton}
            </button>
            <button type="button" class="btn btn-ghost" data-testid="edit-ballot" onClick={editBallot}>
              {t.editBallot}
            </button>
          </div>
        </div>
      </section>
    );
  }
  const code = encodeBallot(voter.ballot);
  const text = buildBallotText(t, trial, voter.ballot.choices, code, mapping);
  const picks = mapping ? voter.ballot.choices.map((c, i) => outcome(c, mapping.treatment[i])) : null;
  const n = trial.items.length;

  return (
    <section class="done" data-testid="screen-done">
      <div class="card">
        <h1 class="title">{t.doneTitle}</h1>
        <p class="lead">{t.doneSend}</p>
        {mappingReady && (
          <pre class="ballot" data-testid="ballot-text">
            {text}
          </pre>
        )}
        <div class="actions">
          <CopyButton text={text} testid="copy-ballot" />
          <span class="mono code-chip" data-testid="ballot-code">
            {code}
          </span>
        </div>
      </div>

      {picks && mapping ? (
        <div class="card">
          <h2 class="subtitle">{t.revealTitle}</h2>
          <p class="personal" data-testid="personal-line">
            <strong>{t.personal(picks.filter((p) => p === 'placebo').length, n)}</strong>{' '}
            {t.personalT(picks.filter((p) => p === 'treatment').length, n)}
          </p>
          <ol class="reveal-list" data-testid="reveal-list">
            {trial.items.map((item, i) => {
              const p = picks[i]!;
              return (
                <li key={item.id} class={`reveal-row pick-${p}`}>
                  <span class="reveal-q">{truncate(item.question, 90)}</span>
                  <span class="reveal-pick">
                    {p === 'treatment'
                      ? `💊 ${trial.treatment.label}`
                      : p === 'placebo'
                        ? `🍬 ${trial.placebo.label}`
                        : p === 'tie'
                          ? `⬜ ${t.pickTie}`
                          : p === 'neither'
                            ? `⬛ ${t.pickNeither}`
                            : `▫️ ${t.pickSkipped}`}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      ) : trial.reveal === 'creator' ? (
        <div class="card muted" data-testid="sealed-note">
          🔒 {t.sealedNote}
        </div>
      ) : null}

      <div class="actions">
        {trial.reveal !== 'immediate' && (
          <button type="button" class="btn btn-ghost" data-testid="edit-ballot" onClick={editBallot}>
            {t.editBallot}
          </button>
        )}
        <a class="btn btn-ghost" href="#tally">
          {t.navTally}
        </a>
        <a class="btn btn-ghost" href="#create">
          {t.navCreate}
        </a>
      </div>
    </section>
  );
}
