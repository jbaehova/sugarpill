import type { Trial } from '../../core';
import { navigate } from '../app';
import { useT } from '../i18n';
import type { Voter } from '../voter';

export function IntroScreen({ trial, voter }: { trial: Trial; voter: Voter }) {
  const { t } = useT();
  const n = trial.items.length;
  const minutes = Math.max(1, Math.round((n * 40) / 60));
  const started = voter.answered > 0 && !voter.complete;
  return (
    <section class="card intro" data-testid="screen-intro">
      <div class="kicker">
        <span class="pill-tag">💊 vs 🍬</span> {t.introKicker}
      </div>
      <h1 class="title" data-testid="trial-title">
        {trial.title}
      </h1>
      <div class="meta">
        <span>{t.introItems(n)}</span>
        <span aria-hidden="true">·</span>
        <span>{t.introTime(minutes)}</span>
        <span aria-hidden="true">·</span>
        <span class="mono">#{trial.fingerprint.slice(0, 8)}</span>
      </div>
      <ol class="how">
        <li>{t.introHow1(trial.treatment.label, trial.placebo.label)}</li>
        <li>{t.introHow2}</li>
        <li>{t.introHow3}</li>
      </ol>
      <div class="actions">
        {voter.complete ? (
          <button type="button" class="btn btn-primary btn-lg" data-testid="see-ballot" onClick={() => navigate('done')}>
            {t.seeMyBallot}
          </button>
        ) : (
          <button type="button" class="btn btn-primary btn-lg" data-testid="start-vote" onClick={() => navigate('vote')}>
            {started ? t.resume(voter.answered, n) : t.start}
          </button>
        )}
        <a class="btn btn-ghost" href="#tally" data-testid="go-tally">
          {t.navTally}
        </a>
      </div>
    </section>
  );
}
