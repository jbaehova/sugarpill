import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, { type StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import type { BlindingStatus, ItemResult, Trial, TrialResult, Verdict, WarningCode } from '../../../core';
import { MIN_DECISIVE_VOTES, MIN_GUESSES, SIMILAR_MARGIN } from '../../../core';
import { Note, Section } from '../../components/Section';
import { useT } from '../../i18n';
import { fmtMultiple, pct } from '../../util';
import {
  buildShareText,
  effectText,
  formatP,
  isEarly,
  moneyRange,
  pctRange,
  ptsRange,
  tellLine,
  verdictText,
} from './format';

export interface Counted {
  result: TrialResult;
  /** Codes rejected for a reason other than 'unreadable' (checksum, other trial, length, malformed). */
  rejected: number;
  /** Lines that look like a ballot code but could not be read (broken while copying). */
  unreadable: number;
  duplicates: number;
}

const VERDICT_STATUS: Record<Verdict, StatusIndicatorProps.Type> = {
  treatment: 'success',
  placebo: 'error',
  similar: 'info',
  'cant-tell': 'warning',
  'not-enough': 'pending',
};

const BLINDING_STATUS: Record<BlindingStatus, StatusIndicatorProps.Type> = {
  broken: 'error',
  held: 'success',
  unclear: 'info',
  'too-few': 'pending',
};

/** Warnings that have their own section are not repeated in the notes list. */
const SHOWN_ELSEWHERE: WarningCode[] = ['style-tells'];

function Info({ children }: { children: string }) {
  const { t } = useT();
  return (
    <Popover content={children} dismissButton={false} position="top" size="medium">
      <Link variant="info">{t.tally.info}</Link>
    </Popover>
  );
}

export function Results({ trial, counted }: { trial: Trial; counted: Counted }) {
  const { t } = useT();
  const r = counted.result;
  const v = verdictText(t, trial, r);
  const share = buildShareText(t, trial, r);
  const T = trial.treatment.label;
  const P = trial.placebo.label;

  return (
    <SpaceBetween size="xl" data-testid="tally-results" data-verdict={r.verdict}>
      <VerdictPanel trial={trial} r={r} head={v.head} sub={v.sub} />
      <Notes r={r} rejected={counted.rejected} unreadable={counted.unreadable} duplicates={counted.duplicates} />
      <UsablePanel trial={trial} r={r} />

      {/* Top row: the two arms add up to the decisive votes. Bottom row: the rest. */}
      <Section title={t.tally.votesTitle}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: `💊 ${T}`, value: <Stat testid="stat-treatment" value={r.votes.treatment} /> },
            { label: `🍬 ${P}`, value: <Stat testid="stat-placebo" value={r.votes.placebo} /> },
            { label: t.tally.decisive, value: <Stat testid="stat-decisive" value={r.decisive} /> },
            { label: `⬜ ${t.tally.bothFine}`, value: <Stat testid="stat-tie" value={r.votes.tie} /> },
            { label: `⬛ ${t.tally.neither}`, value: <Stat testid="stat-neither" value={r.votes.neither} /> },
            { label: t.tally.ballots, value: <Stat testid="stat-ballots" value={r.ballots} /> },
          ]}
        />
      </Section>

      <BlindingPanel trial={trial} r={r} />
      <ItemsTable trial={trial} items={r.items} />

      <Section
        title={t.tally.shareTitle}
        description={t.tally.shareHelp}
        actions={
          <CopyToClipboard
            variant="button"
            copyButtonText={t.tally.copyShare}
            textToCopy={share}
            copySuccessText={t.common.copied}
            copyErrorText={t.common.copyFailed}
            data-testid="copy-share"
          />
        }
      >
        {/* Wrapped lines rather than a <pre>, so long lines never widen the page on phones. */}
        <div className="sp-wash">
          <Box variant="p" data-testid="share-text">
            {share.split('\n').flatMap((line, i) => (i === 0 ? [line] : [<br key={i} />, line]))}
          </Box>
        </div>
      </Section>
    </SpaceBetween>
  );
}

function Stat({ testid, value }: { testid: string; value: number | string }) {
  return (
    <Box variant="awsui-value-large" data-testid={testid}>
      <span className="stat-value">{value}</span>
    </Box>
  );
}

function VerdictPanel({ trial, r, head, sub }: { trial: Trial; r: TrialResult; head: string; sub: string }) {
  const { t } = useT();
  const eff = effectText(t, r);
  return (
    <Section>
      <SpaceBetween size="l">
        <SpaceBetween size="xxs">
          <Box variant="awsui-key-label">{t.tally.verdictTitle}</Box>
          <Box variant="h1" tagOverride="h2" data-testid="verdict">
            <StatusIndicator type={VERDICT_STATUS[r.verdict]} iconAriaLabel={t.tally.verdictTitle} /> {head}
          </Box>
          <Box color="text-body-secondary">{sub}</Box>
        </SpaceBetween>
        {eff !== null && r.winRate !== null && (
          <KeyValuePairs
            columns={3}
            minColumnWidth={180}
            items={[
              {
                label: t.tally.effect,
                info: <Info>{t.tally.effectHelp}</Info>,
                value: (
                  <Box variant="awsui-value-large" data-testid="effect">
                    {eff}
                  </Box>
                ),
              },
              {
                label: t.tally.range,
                value: r.ci ? (
                  <span data-testid="ci" data-method={r.ci.method}>
                    <Box fontSize="heading-l" fontWeight="bold">
                      {ptsRange(t, r.ci.low, r.ci.high)}
                    </Box>
                    <Box variant="small" color="text-body-secondary">
                      {t.tally.method[r.ci.method]}
                    </Box>
                  </span>
                ) : (
                  '—'
                ),
              },
              {
                label: t.tally.pValue,
                info: <Info>{t.tally.pValueHelp}</Info>,
                value: (
                  <Box fontSize="heading-l" fontWeight="bold" data-testid="p-value">
                    {r.pValue === null ? '—' : formatP(r.pValue)}
                  </Box>
                ),
              },
            ]}
          />
        )}
        {eff !== null && r.winRate !== null && (
          <WinRateLine trial={trial} winRate={r.winRate} low={r.ci?.low ?? r.winRate} high={r.ci?.high ?? r.winRate} />
        )}
        {r.votes.total > 0 && r.decisiveShare !== null && (
          <Box color="text-body-secondary" data-testid="decisive-share">
            {t.tally.decisiveLine(r.decisive, r.votes.total, pct(r.decisiveShare))}
          </Box>
        )}
      </SpaceBetween>
    </Section>
  );
}

/**
 * The real AI's share of decisive votes as a dot on a line from 0% to 100%, with its 95% range as
 * a band around it, a mark at 50%, where there is no difference, and a faint zone of 50% ± the
 * "similar" margin. A band entirely inside that zone means the two are about the same; a band that
 * crosses the mark and leaves the zone means voters can't tell yet.
 */
function WinRateLine({ trial, winRate, low, high }: { trial: Trial; winRate: number; low: number; high: number }) {
  const { t } = useT();
  const at = (x: number) => `${Math.min(100, Math.max(0, x * 100)).toFixed(1)}%`;
  const caption = t.tally.shareOfDecisive(trial.treatment.label, pct(winRate), pct(low), pct(high));
  return (
    <div className="sp-range" data-testid="win-rate-chart" role="img" aria-label={caption}>
      <Box variant="awsui-key-label">{caption}</Box>
      <div className="sp-range-track">
        <span
          className="sp-range-similar"
          style={{ left: at(0.5 - SIMILAR_MARGIN), width: at(2 * SIMILAR_MARGIN) }}
        />
        <span className="sp-range-band" style={{ left: at(low), width: at(Math.max(0, high - low)) }} />
        <span className="sp-range-half" />
        <span className="sp-range-dot" style={{ left: at(winRate) }} />
      </div>
      <div className="sp-range-scale">
        <span>0%</span>
        <span>{t.tally.chartNoDiff}</span>
        <span>100%</span>
      </div>
    </div>
  );
}

function Notes({
  r,
  rejected,
  unreadable,
  duplicates,
}: {
  r: TrialResult;
  rejected: number;
  unreadable: number;
  duplicates: number;
}) {
  const { t } = useT();
  const codes = r.warnings.filter((w) => !SHOWN_ELSEWHERE.includes(w));
  if (codes.length === 0 && rejected === 0 && unreadable === 0 && duplicates === 0) return null;
  return (
    <SpaceBetween size="xs" data-testid="warnings">
      {codes.map((w) => (
        <Note
          key={w}
          type={w === 'unblinded' ? 'error' : w === 'clustered' ? 'info' : 'warning'}
          header={t.tally.warnings[w]}
        />
      ))}
      {unreadable > 0 && <Note type="warning" header={t.tally.unreadable(unreadable)} data-testid="unreadable" />}
      {rejected > 0 && <Note type="warning" header={t.tally.rejected(rejected)} />}
      {duplicates > 0 && <Note type="info" header={t.tally.duplicates(duplicates)} />}
    </SpaceBetween>
  );
}

function UsablePanel({ trial, r }: { trial: Trial; r: TrialResult }) {
  const { t } = useT();
  if (!r.usable) return null;
  const T = trial.treatment.label;
  const P = trial.placebo.label;
  const c = r.costPerUsable;
  // Costs per usable answer and the prediction compare the arms: not shown before a verdict is possible.
  const early = isEarly(r);
  const tCost = c ? (early ? t.tally.tooEarlyShort : moneyRange(t, c.treatment.low, c.treatment.high, trial.currency)) : null;
  const pCost = c ? (early ? t.tally.tooEarlyShort : moneyRange(t, c.placebo.low, c.placebo.high, trial.currency)) : null;
  const facts = [
    ...(r.costMultiple !== null
      ? [
          {
            label: t.tally.priceLabel,
            value: <span data-testid="cost-multiple">{t.tally.costMultiple(fmtMultiple(r.costMultiple))}</span>,
          },
        ]
      : []),
    ...(r.latencyMultiple !== null
      ? [
          {
            label: t.tally.latencyLabel,
            value: <span data-testid="latency-multiple">{t.tally.latencyMultiple(fmtMultiple(r.latencyMultiple))}</span>,
          },
        ]
      : []),
    ...(r.prediction
      ? [
          {
            label: t.tally.predictionLabel,
            value: (
              <span data-testid="prediction">
                {early
                  ? t.tally.predictedEarly(r.prediction.predicted, r.prediction.of, MIN_DECISIVE_VOTES)
                  : t.tally.predicted(r.prediction.predicted, r.prediction.of, r.prediction.actual)}
              </span>
            ),
          },
        ]
      : []),
  ];
  const arm = (emoji: string, label: string, usable: { low: number; high: number }, cost: string | null) => (
    <SpaceBetween size="xxs">
      <Box variant="awsui-key-label">
        {emoji} {label}
      </Box>
      {cost !== null && (
        <Box fontSize="heading-xl" fontWeight="bold">
          {cost}
        </Box>
      )}
      <Box
        color={cost !== null ? 'text-body-secondary' : 'inherit'}
        variant={cost !== null ? 'small' : 'p'}
        fontSize={cost !== null ? undefined : 'heading-xl'}
        fontWeight={cost !== null ? undefined : 'bold'}
      >
        {cost !== null ? t.tally.usableShare(pctRange(usable.low, usable.high)) : pctRange(usable.low, usable.high)}
      </Box>
    </SpaceBetween>
  );
  return (
    <Section
      data-testid="usable"
      title={c ? t.tally.costPerUsableTitle : t.tally.usableTitle}
      info={<Info>{t.tally.usableHelp}</Info>}
      description={
        c && early ? (
          <span data-testid="cost-too-early">{t.tally.tooEarly(MIN_DECISIVE_VOTES)}</span>
        ) : c && tCost && pCost ? (
          <span data-testid="cost-per-usable">{t.tally.costPerUsableHeadline(T, tCost, P, pCost)}</span>
        ) : undefined
      }
    >
      <SpaceBetween size="l">
        <ColumnLayout columns={2} variant="text-grid" minColumnWidth={260}>
          {arm('💊', T, r.usable.treatment, tCost)}
          {arm('🍬', P, r.usable.placebo, pCost)}
        </ColumnLayout>
        {facts.length > 0 && <KeyValuePairs columns={3} minColumnWidth={180} items={facts} />}
      </SpaceBetween>
    </Section>
  );
}

function BlindingPanel({ trial, r }: { trial: Trial; r: TrialResult }) {
  const { t } = useT();
  const b = r.blinding;
  const T = trial.treatment.label;
  const asked = b.named + b.unsure;
  return (
    <Section
      data-testid="blinding"
      data-status={b.status}
      title={t.tally.blindingTitle}
      info={<Info>{t.tally.blindingHelp}</Info>}
    >
      <SpaceBetween size="l">
        <SpaceBetween size="xxs">
          <StatusIndicator type={BLINDING_STATUS[b.status]}>{t.tally.blindingStatus[b.status]}</StatusIndicator>
          <Box color="text-body-secondary">{asked === 0 ? t.tally.noGuesses : t.tally.blindingMeaning[b.status](T)}</Box>
        </SpaceBetween>
        {asked > 0 && (
          <KeyValuePairs
            columns={3}
            minColumnWidth={180}
            items={[
              {
                label: t.tally.guessedRight,
                value:
                  b.accuracy !== null ? (
                    <SpaceBetween size="xxs">
                      <span data-testid="blinding-accuracy">
                        {t.tally.guessedRightValue(b.correct, b.named, pct(b.accuracy))}
                      </span>
                      {b.accuracyCi && (
                        <Box variant="small" color="text-body-secondary">
                          {t.tally.range} {t.tally.rangeValue(pct(b.accuracyCi.low), pct(b.accuracyCi.high))}
                        </Box>
                      )}
                    </SpaceBetween>
                  ) : (
                    '—'
                  ),
              },
              {
                label: t.tally.blindingIndex,
                info: <Info>{t.tally.blindingIndexHelp}</Info>,
                value: <span data-testid="blinding-index">{b.index === null ? '—' : b.index.toFixed(2)}</span>,
              },
              { label: t.tally.guesses, value: t.tally.guessesValue(b.named, b.unsure, MIN_GUESSES) },
              ...(b.followsPick
                ? [
                    {
                      label: t.tally.followsPick,
                      info: <Info>{t.tally.followsPickHelp}</Info>,
                      value: (
                        <span data-testid="blinding-follows-pick">
                          {t.tally.followsPickValue(
                            b.followsPick.matched,
                            b.followsPick.of,
                            pct(b.followsPick.matched / b.followsPick.of),
                          )}
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
        {b.byQuality && b.followsPick && (
          <Note
            type="info"
            header={t.tally.byQuality(T, b.followsPick.matched, b.followsPick.of)}
            data-testid="blinding-by-quality"
          />
        )}
        {r.tells.length > 0 ? (
          <Note type="warning" header={t.tally.tellsTitle} data-testid="tells">
            <ul>
              {r.tells.map((tell) => (
                <li key={tell.code}>{tellLine(t, trial, tell)}</li>
              ))}
            </ul>
            {t.tally.tellsHint}
          </Note>
        ) : (
          <span data-testid="tells">
            <StatusIndicator type="success">{t.tally.tellsNone}</StatusIndicator>
          </span>
        )}
      </SpaceBetween>
    </Section>
  );
}

function ItemsTable({ trial, items }: { trial: Trial; items: ItemResult[] }) {
  const { t } = useT();
  const T = trial.treatment.label;
  const P = trial.placebo.label;
  const winnerCell = (it: ItemResult) => {
    if (it.treatment + it.placebo + it.tie + it.neither === 0) {
      return <Box color="text-status-inactive">{t.tally.noVotes}</Box>;
    }
    if (it.clear && it.winner === 'treatment') return <StatusIndicator type="success">💊 {T}</StatusIndicator>;
    if (it.clear && it.winner === 'placebo') return <StatusIndicator type="error">🍬 {P}</StatusIndicator>;
    const lean = it.winner === 'treatment' ? `💊 ${T}` : it.winner === 'placebo' ? `🍬 ${P}` : null;
    return (
      <Box color="text-status-inactive">
        {t.tally.tooClose}
        {lean ? `, ${t.tally.leans(lean)}` : ''}
      </Box>
    );
  };
  return (
    <section className="sp-section">
      <Table
        data-testid="items-table"
        variant="embedded"
        wrapLines
        trackBy="itemId"
        header={
          <Header variant="h2" counter={`(${items.length})`}>
            {t.tally.itemsTitle}
          </Header>
        }
        items={items}
        columnDefinitions={[
          { id: 'question', header: t.tally.colQuestion, cell: (it) => it.question, isRowHeader: true, minWidth: 200 },
          { id: 'treatment', header: <span title={T}>💊</span>, cell: (it) => it.treatment, width: 64 },
          { id: 'placebo', header: <span title={P}>🍬</span>, cell: (it) => it.placebo, width: 64 },
          { id: 'tie', header: <span title={t.tally.bothFine}>⬜</span>, cell: (it) => it.tie, width: 64 },
          { id: 'neither', header: <span title={t.tally.neither}>⬛</span>, cell: (it) => it.neither, width: 64 },
          { id: 'winner', header: t.tally.colWinner, cell: winnerCell, minWidth: 180 },
        ]}
      />
    </section>
  );
}
