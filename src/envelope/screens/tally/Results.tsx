import Alert from '@cloudscape-design/components/alert';
import BarChart from '@cloudscape-design/components/bar-chart';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, { type StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import type { BlindingResult, ItemResult, Trial, TrialResult, Verdict, WarningCode } from '../../../core';
import { MIN_GUESSES } from '../../../core';
import { useT } from '../../i18n';
import { fmtMultiple, pct } from '../../util';
import {
  buildShareText,
  effectText,
  formatP,
  moneyRange,
  pctRange,
  ptsRange,
  tellLine,
  verdictText,
} from './format';

export interface Counted {
  result: TrialResult;
  rejected: number;
  duplicates: number;
}

const VERDICT_STATUS: Record<Verdict, StatusIndicatorProps.Type> = {
  treatment: 'success',
  placebo: 'error',
  'cant-tell': 'warning',
  'not-enough': 'pending',
};

const BLINDING_STATUS: Record<BlindingResult['status'], StatusIndicatorProps.Type> = {
  broken: 'error',
  held: 'success',
  'too-few': 'info',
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
  const { t, lang } = useT();
  const r = counted.result;
  const v = verdictText(t, trial, r);
  const share = buildShareText(t, lang, trial, r);
  const T = trial.treatment.label;
  const P = trial.placebo.label;

  return (
    <SpaceBetween size="l" data-testid="tally-results" data-verdict={r.verdict}>
      <VerdictPanel trial={trial} r={r} head={v.head} sub={v.sub} />
      <Notes r={r} rejected={counted.rejected} duplicates={counted.duplicates} />
      <UsablePanel trial={trial} r={r} />

      <Container header={<Header variant="h2">{t.tally.votesTitle}</Header>}>
        <KeyValuePairs
          columns={4}
          items={[
            { label: t.tally.ballots, value: <Stat testid="stat-ballots" value={r.ballots} /> },
            { label: t.tally.decisive, value: <Stat testid="stat-decisive" value={r.decisive} /> },
            { label: `💊 ${T}`, value: <Stat testid="stat-treatment" value={r.votes.treatment} /> },
            { label: `🍬 ${P}`, value: <Stat testid="stat-placebo" value={r.votes.placebo} /> },
            { label: `⬜ ${t.tally.bothFine}`, value: <Stat testid="stat-tie" value={r.votes.tie} /> },
            { label: `⬛ ${t.tally.neither}`, value: <Stat testid="stat-neither" value={r.votes.neither} /> },
          ]}
        />
      </Container>

      <BlindingPanel trial={trial} r={r} />
      <ItemsTable trial={trial} items={r.items} />

      <Container
        header={
          <Header
            variant="h2"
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
            {t.tally.shareTitle}
          </Header>
        }
      >
        {/* Wrapped lines rather than a <pre>, so long lines never widen the page on phones. */}
        <Box variant="p" data-testid="share-text">
          {share.split('\n').flatMap((line, i) => (i === 0 ? [line] : [<br key={i} />, line]))}
        </Box>
      </Container>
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
    <Container
      header={
        <Header variant="h2" description={sub}>
          <span data-testid="verdict">
            <StatusIndicator type={VERDICT_STATUS[r.verdict]} iconAriaLabel={t.tally.verdictTitle} /> {head}
          </span>
        </Header>
      }
    >
      {eff !== null && r.winRate !== null && (
        <SpaceBetween size="l">
          <KeyValuePairs
            columns={3}
            minColumnWidth={200}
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
          <WinRateChart trial={trial} winRate={r.winRate} low={r.ci?.low ?? r.winRate} high={r.ci?.high ?? r.winRate} />
        </SpaceBetween>
      )}
    </Container>
  );
}

/**
 * The real AI's share of decisive votes as three bars (95% low end, estimate, 95% high end)
 * against a 50% "no difference" line: if the bars straddle the line, voters can't tell.
 */
function WinRateChart({ trial, winRate, low, high }: { trial: Trial; winRate: number; low: number; high: number }) {
  const { t } = useT();
  const est = `💊 ${trial.treatment.label}`;
  const domain = [t.tally.chartLow, est, t.tally.chartHigh];
  const fmt = (y: number) => `${Math.round(y)}%`;
  return (
    <BarChart
      ariaLabel={t.tally.chartLabel}
      series={[
        {
          title: t.tally.chartLabel,
          type: 'bar',
          valueFormatter: fmt,
          data: [
            { x: t.tally.chartLow, y: low * 100 },
            { x: est, y: winRate * 100 },
            { x: t.tally.chartHigh, y: high * 100 },
          ],
        },
        { title: t.tally.chartNoDiff, type: 'threshold', y: 50, valueFormatter: fmt },
      ]}
      xDomain={domain}
      yDomain={[0, 100]}
      xScaleType="categorical"
      horizontalBars
      hideFilter
      height={140}
      yTickFormatter={(y) => `${y}%`}
      data-testid="win-rate-chart"
    />
  );
}

function Notes({ r, rejected, duplicates }: { r: TrialResult; rejected: number; duplicates: number }) {
  const { t } = useT();
  const codes = r.warnings.filter((w) => !SHOWN_ELSEWHERE.includes(w));
  if (codes.length === 0 && rejected === 0 && duplicates === 0) return null;
  return (
    <SpaceBetween size="s" data-testid="warnings">
      {codes.map((w) => (
        <Alert key={w} type={w === 'unblinded' ? 'error' : w === 'clustered' ? 'info' : 'warning'}>
          {t.tally.warnings[w]}
        </Alert>
      ))}
      {rejected > 0 && <Alert type="warning">{t.tally.rejected(rejected)}</Alert>}
      {duplicates > 0 && <Alert type="info">{t.tally.duplicates(duplicates)}</Alert>}
    </SpaceBetween>
  );
}

function UsablePanel({ trial, r }: { trial: Trial; r: TrialResult }) {
  const { t, lang } = useT();
  if (!r.usable) return null;
  const T = trial.treatment.label;
  const P = trial.placebo.label;
  const c = r.costPerUsable;
  const tCost = c ? moneyRange(t, c.treatment.low, c.treatment.high, trial.currency, lang) : null;
  const pCost = c ? moneyRange(t, c.placebo.low, c.placebo.high, trial.currency, lang) : null;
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
                {t.tally.predicted(r.prediction.predicted, r.prediction.of, r.prediction.actual)}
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
      {cost !== null && <Box variant="awsui-value-large">{cost}</Box>}
      <Box color={cost !== null ? 'text-body-secondary' : 'inherit'} variant={cost !== null ? 'small' : 'awsui-value-large'}>
        {cost !== null ? t.tally.usableShare(pctRange(usable.low, usable.high)) : pctRange(usable.low, usable.high)}
      </Box>
    </SpaceBetween>
  );
  return (
    <Container
      data-testid="usable"
      header={
        <Header
          variant="h2"
          info={<Info>{t.tally.usableHelp}</Info>}
          description={
            c && tCost && pCost ? (
              <span data-testid="cost-per-usable">{t.tally.costPerUsableHeadline(T, tCost, P, pCost)}</span>
            ) : undefined
          }
        >
          {c ? t.tally.costPerUsableTitle : t.tally.usableTitle}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ColumnLayout columns={2} variant="text-grid" minColumnWidth={260}>
          {arm('💊', T, r.usable.treatment, tCost)}
          {arm('🍬', P, r.usable.placebo, pCost)}
        </ColumnLayout>
        {facts.length > 0 && <KeyValuePairs columns={3} minColumnWidth={200} items={facts} />}
      </SpaceBetween>
    </Container>
  );
}

function BlindingPanel({ trial, r }: { trial: Trial; r: TrialResult }) {
  const { t } = useT();
  const b = r.blinding;
  const T = trial.treatment.label;
  const asked = b.named + b.unsure;
  return (
    <Container
      data-testid="blinding"
      data-status={b.status}
      header={
        <Header variant="h2" info={<Info>{t.tally.blindingHelp}</Info>}>
          {t.tally.blindingTitle}
        </Header>
      }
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
            ]}
          />
        )}
        {r.tells.length > 0 ? (
          <Alert type="warning" header={t.tally.tellsTitle} data-testid="tells">
            <SpaceBetween size="xs">
              <ul>
                {r.tells.map((tell) => (
                  <li key={tell.code}>{tellLine(t, trial, tell)}</li>
                ))}
              </ul>
              <Box>{t.tally.tellsHint}</Box>
            </SpaceBetween>
          </Alert>
        ) : (
          <span data-testid="tells">
            <StatusIndicator type="success">{t.tally.tellsNone}</StatusIndicator>
          </span>
        )}
      </SpaceBetween>
    </Container>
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
        {lean ? ` · ${t.tally.leans(lean)}` : ''}
      </Box>
    );
  };
  return (
    <Table
      data-testid="items-table"
      variant="container"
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
  );
}
