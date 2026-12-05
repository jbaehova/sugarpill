import { useEffect, useState } from 'preact/hooks';
import { emojiLine, encodeBallot, MIN_DECISIVE_VOTES, parseBallots, tally, unsealMapping } from '../../core';
import type { Trial, TrialResult } from '../../core';
import { CopyButton } from '../components';
import { useT } from '../i18n';
import type { Dict } from '../i18n';
import { storage } from '../storage';
import { fmtMultiple, pct, signedPts, truncate } from '../util';
import type { Voter } from '../voter';

interface Counted {
  result: TrialResult;
  rejected: number;
  duplicates: number;
}

function verdictText(t: Dict, trial: Trial, r: TrialResult): { head: string; sub: string } {
  const h = t.verdict[r.verdict]!;
  const s = t.verdictSub[r.verdict]!;
  return {
    head: typeof h === 'function' ? h(trial.treatment.label) : h,
    sub: typeof s === 'function' ? s(r.decisive, MIN_DECISIVE_VOTES) : s,
  };
}

const winnerEmoji = (w: 'treatment' | 'placebo' | 'tie') => (w === 'treatment' ? '💊' : w === 'placebo' ? '🍬' : '⬜');

export function buildShareText(t: Dict, trial: Trial, r: TrialResult): string {
  const v = verdictText(t, trial, r);
  const lines = [t.shareTitle(trial.title), `${t.shareVerdict}: ${v.head}`];
  lines.push(
    `💊 ${trial.treatment.label} ${r.votes.treatment} · 🍬 ${trial.placebo.label} ${r.votes.placebo} · ⬜ ${r.votes.tie} · ⬛ ${r.votes.neither} (${t.shareBallots(r.ballots)})`,
  );
  if (r.effectPts !== null && r.ci) lines.push(t.shareEffect(signedPts(r.effectPts, t.ptsUnit), pct(r.ci.low), pct(r.ci.high)));
  lines.push(`${t.shareItems}: ${r.items.map((i) => winnerEmoji(i.winner)).join('')}`);
  if (r.costMultiple !== null) lines.push(t.costMultiple(fmtMultiple(r.costMultiple)));
  if (r.prediction) lines.push(t.sharePred(r.prediction.predicted, r.prediction.of, r.prediction.actual));
  lines.push(`#${trial.fingerprint.slice(0, 8)} · ${t.shareFooter}`);
  return lines.join('\n');
}

export function TallyScreen({ trial, voter }: { trial: Trial; voter: Voter }) {
  const { t } = useT();
  const textKey = `sugarpill:tally:${trial.fingerprint}`;
  const [text, setText] = useState<string>(() => {
    const saved = storage.get(textKey);
    if (saved) return saved;
    // Seed with this browser's own finished ballot so a lone tester sees how it works.
    return voter.ballot ? `${emojiLine(voter.ballot.choices)}\n${encodeBallot(voter.ballot)}\n` : '';
  });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [counted, setCounted] = useState<Counted | null>(null);

  useEffect(() => {
    storage.set(textKey, text);
  }, [text]);

  const needsCode = trial.reveal === 'creator';

  const count = async () => {
    setError(null);
    setBusy(true);
    try {
      const parsed = parseBallots(text, { fp: trial.fingerprint.slice(0, 6), itemCount: trial.items.length });
      let mapping;
      try {
        mapping = await unsealMapping(trial, needsCode ? code.trim() : undefined);
      } catch {
        setCounted(null);
        setError(t.wrongCode);
        return;
      }
      if (parsed.ballots.length === 0) {
        setCounted(null);
        setError(
          t.noBallots +
            (parsed.rejected.length ? ` (${t.rejected(parsed.rejected.length)})` : ''),
        );
        return;
      }
      setCounted({
        result: tally(trial, mapping, parsed.ballots),
        rejected: parsed.rejected.length,
        duplicates: parsed.duplicates,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section class="tally" data-testid="screen-tally">
      <div class="card">
        <h1 class="title">{t.tallyTitle}</h1>
        <p class="lead">{t.tallyHelp}</p>
        <textarea
          class="input textarea mono"
          rows={8}
          placeholder={t.tallyPlaceholder}
          value={text}
          data-testid="tally-input"
          onInput={(e) => setText(e.currentTarget.value)}
        />
        {needsCode && (
          <label class="field">
            <span class="field-label">🔒 {t.revealCode}</span>
            <input
              class="input mono"
              value={code}
              placeholder="XXXX-XXXX-XXXX"
              autocomplete="off"
              spellcheck={false}
              data-testid="reveal-code-input"
              onInput={(e) => setCode(e.currentTarget.value)}
            />
            <span class="field-hint">{t.revealCodeHelp}</span>
          </label>
        )}
        <div class="actions">
          <button
            type="button"
            class="btn btn-primary"
            data-testid="tally-count"
            disabled={busy || !text.trim() || (needsCode && !code.trim())}
            onClick={count}
          >
            {t.count}
          </button>
        </div>
        {error && (
          <p class="error" role="alert" data-testid="tally-error">
            {error}
          </p>
        )}
      </div>
      {counted && <Results trial={trial} counted={counted} />}
    </section>
  );
}

function Results({ trial, counted }: { trial: Trial; counted: Counted }) {
  const { t } = useT();
  const r = counted.result;
  const v = verdictText(t, trial, r);
  const share = buildShareText(t, trial, r);
  return (
    <div class="results" data-testid="tally-results" data-verdict={r.verdict}>
      <div class={`card verdict verdict-${r.verdict}`}>
        <div class="verdict-emoji" aria-hidden="true">
          {r.verdict === 'treatment' ? '💊' : r.verdict === 'placebo' ? '🍬' : r.verdict === 'cant-tell' ? '🤷' : '⏳'}
        </div>
        <h2 class="verdict-head" data-testid="verdict">
          {v.head}
        </h2>
        <p class="verdict-sub">{v.sub}</p>
        {r.winRate !== null && r.effectPts !== null && (
          <div class="effect">
            <div class="effect-num" data-testid="effect">
              <span class="effect-label" title={t.effectHelp}>
                {t.effect}
              </span>
              <strong>{signedPts(r.effectPts, t.ptsUnit)}</strong>
              {r.ci && (
                <span class="effect-ci" data-testid="ci" data-method={r.ci.method}>
                  {t.ci(pct(r.ci.low), pct(r.ci.high))} · {t.ciMethod[r.ci.method] ?? r.ci.method}
                </span>
              )}
            </div>
            <CiBar winRate={r.winRate} low={r.ci?.low ?? r.winRate} high={r.ci?.high ?? r.winRate} />
          </div>
        )}
      </div>

      <div class="stats">
        <Stat label={t.ballots} value={String(r.ballots)} testid="stat-ballots" />
        <Stat label={t.decisive} value={String(r.decisive)} testid="stat-decisive" />
        <Stat label={`💊 ${trial.treatment.label}`} value={String(r.votes.treatment)} testid="stat-treatment" />
        <Stat label={`🍬 ${trial.placebo.label}`} value={String(r.votes.placebo)} testid="stat-placebo" />
        <Stat label={`⬜ ${t.ties}`} value={String(r.votes.tie)} />
        <Stat label={`⬛ ${t.neitherVotes}`} value={String(r.votes.neither)} />
        {r.pValue !== null && <Stat label={t.pValue} value={r.pValue < 0.001 ? '<0.001' : r.pValue.toFixed(3)} />}
      </div>

      {(r.costMultiple !== null || r.latencyMultiple !== null || r.prediction) && (
        <div class="card facts">
          {r.costMultiple !== null && <div data-testid="cost-multiple">💸 {t.costMultiple(fmtMultiple(r.costMultiple))}</div>}
          {r.latencyMultiple !== null && <div>⏱️ {t.latencyMultiple(fmtMultiple(r.latencyMultiple))}</div>}
          {r.prediction && (
            <div data-testid="prediction">
              🔮 {t.predicted(r.prediction.predicted, r.prediction.of, r.prediction.actual)}
            </div>
          )}
        </div>
      )}

      {(r.warnings.length > 0 || counted.rejected > 0 || counted.duplicates > 0) && (
        <ul class="warnings" data-testid="warnings">
          {r.warnings.map((w) => (
            <li key={w}>⚠️ {t.warnings[w] ?? w}</li>
          ))}
          {counted.rejected > 0 && <li>⚠️ {t.rejected(counted.rejected)}</li>}
          {counted.duplicates > 0 && <li>ℹ️ {t.duplicates(counted.duplicates)}</li>}
        </ul>
      )}

      <div class="card">
        <h3 class="subtitle">{t.itemsTitle}</h3>
        <div class="table-wrap">
          <table class="items-table" data-testid="items-table">
            <thead>
              <tr>
                <th>{t.colQuestion}</th>
                <th title={trial.treatment.label}>💊</th>
                <th title={trial.placebo.label}>🍬</th>
                <th title={t.ties}>⬜</th>
                <th title={t.neitherVotes}>⬛</th>
                <th>{t.colWinner}</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((it) => (
                <tr key={it.itemId}>
                  <td class="q" title={it.question}>
                    {truncate(it.question, 80)}
                  </td>
                  <td class="num">{it.treatment}</td>
                  <td class="num">{it.placebo}</td>
                  <td class="num">{it.tie}</td>
                  <td class="num">{it.neither}</td>
                  <td class={`winner winner-${it.winner}`}>
                    {it.winner === 'treatment'
                      ? `💊 ${trial.treatment.label}`
                      : it.winner === 'placebo'
                        ? `🍬 ${trial.placebo.label}`
                        : `⬜ ${t.winnerTie}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 class="subtitle">{t.share}</h3>
        <pre class="ballot" data-testid="share-text">
          {share}
        </pre>
        <div class="actions">
          <CopyButton text={share} testid="copy-share" />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, testid }: { label: string; value: string; testid?: string }) {
  return (
    <div class="stat" data-testid={testid}>
      <div class="stat-value">{value}</div>
      <div class="stat-label">{label}</div>
    </div>
  );
}

function CiBar({ winRate, low, high }: { winRate: number; low: number; high: number }) {
  const { t } = useT();
  const clamp = (x: number) => Math.min(1, Math.max(0, x)) * 100;
  return (
    <div class="ci" aria-hidden="true">
      <div class="ci-track">
        <div class="ci-mid" />
        <div class="ci-range" style={{ left: `${clamp(low)}%`, width: `${Math.max(clamp(high) - clamp(low), 0.8)}%` }} />
        <div class="ci-dot" style={{ left: `${clamp(winRate)}%` }} />
      </div>
      <div class="ci-labels">
        <span>{t.ciLeft}</span>
        <span>50%</span>
        <span>{t.ciRight}</span>
      </div>
    </div>
  );
}
