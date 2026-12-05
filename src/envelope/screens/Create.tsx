import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import { useEffect, useMemo, useState } from 'react';
import { detectTells, injectTrial, sealTrial } from '../../core';
import type { RevealMode, Tell, Trial, TrialDraft } from '../../core';
import { useT, type Dict } from '../i18n';
import { storage } from '../storage';
import { downloadText, slugify } from '../util';

interface FormItem {
  id: number;
  question: string;
  treatment: string;
  placebo: string;
}

interface FormState {
  title: string;
  tLabel: string;
  tCost: string;
  pLabel: string;
  pCost: string;
  currency: string;
  reveal: RevealMode;
  prediction: string;
  items: FormItem[];
}

interface Sealed {
  trial: Trial;
  revealCode?: string;
  html: string;
  filename: string;
}

const DRAFT_KEY = 'sugarpill:draft';
let nextId = 1;
const emptyItem = (): FormItem => ({ id: nextId++, question: '', treatment: '', placebo: '' });

function freshForm(t: Dict): FormState {
  return {
    title: '',
    tLabel: t.create.defaultTreatment,
    tCost: '',
    pLabel: t.create.defaultPlacebo,
    pCost: '',
    currency: 'USD',
    reveal: 'immediate',
    prediction: '',
    items: [emptyItem(), emptyItem(), emptyItem()],
  };
}

function initialForm(t: Dict): FormState {
  const saved = storage.getJSON<FormState>(DRAFT_KEY);
  if (saved && Array.isArray(saved.items) && saved.items.length > 0) {
    // Older drafts have no row ids; give every row a fresh one.
    return {
      ...freshForm(t),
      ...saved,
      items: saved.items.map((i) => ({
        id: nextId++,
        question: String(i.question ?? ''),
        treatment: String(i.treatment ?? ''),
        placebo: String(i.placebo ?? ''),
      })),
    };
  }
  return freshForm(t);
}

const isEmpty = (i: FormItem) => !i.question.trim() && !i.treatment.trim() && !i.placebo.trim();
const isFilled = (i: FormItem) => !!(i.question.trim() && i.treatment.trim() && i.placebo.trim());

function parseCost(s: string): number | undefined | null {
  if (s.trim() === '') return undefined;
  const x = Number(s.replace(',', '.').trim());
  return Number.isFinite(x) && x >= 0 ? x : null; // null = invalid
}

function parsePrediction(s: string, n: number): number | undefined | null {
  if (s.trim() === '') return undefined;
  const x = Number(s.trim());
  return Number.isInteger(x) && x >= 0 && x <= n ? x : null;
}

function toDraft(f: FormState, items: FormItem[]): TrialDraft {
  return {
    title: f.title.trim(),
    treatment: { label: f.tLabel.trim() || 'Treatment', costPerAnswer: parseCost(f.tCost) ?? undefined },
    placebo: { label: f.pLabel.trim() || 'Sugar pill', costPerAnswer: parseCost(f.pCost) ?? undefined },
    currency: f.currency.trim().toUpperCase() || 'USD',
    prediction: parsePrediction(f.prediction, items.length) ?? undefined,
    reveal: f.reveal,
    items: items.map((i) => ({ question: i.question.trim(), treatment: i.treatment.trim(), placebo: i.placebo.trim() })),
  };
}

/** Style differences that could unblind voters; empty until the core provides detectTells. */
function safeTells(items: FormItem[]): Tell[] {
  if (items.length < 2) return [];
  try {
    return detectTells(items.map((i) => ({ treatment: i.treatment.trim(), placebo: i.placebo.trim() })));
  } catch {
    return [];
  }
}

function tellText(t: Dict, tell: Tell, tName: string, pName: string): string {
  const c = t.create;
  switch (tell.code) {
    case 'length': {
      const a = Math.round(tell.treatment);
      const b = Math.round(tell.placebo);
      return a >= b
        ? c.tellLength(tName, pName, b > 0 ? a / b : a, a, b)
        : c.tellLength(pName, tName, a > 0 ? b / a : b, b, a);
    }
    case 'formatting':
      return c.tellFormatting(tName, pName, tell.treatment, tell.placebo);
    case 'citations':
      return c.tellCitations(tName, pName, tell.treatment, tell.placebo);
    case 'links':
      return c.tellLinks(tName, pName, tell.treatment, tell.placebo);
    case 'self-reference':
      return c.tellSelfReference(tName, pName, tell.treatment, tell.placebo);
    default:
      return String((tell as Tell).code);
  }
}

export function CreateScreen({ getBlankTemplate, canDemo }: { getBlankTemplate: () => string; canDemo: boolean }) {
  const { t } = useT();
  const c = t.create;
  const [form, setForm] = useState<FormState>(() => initialForm(t));
  const [submitted, setSubmitted] = useState(false);
  const [sealError, setSealError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importNote, setImportNote] = useState<string | null>(null);

  useEffect(() => {
    storage.setJSON(DRAFT_KEY, form);
  }, [form]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setItem = (id: number, k: 'question' | 'treatment' | 'placebo', v: string) =>
    setForm((f) => ({ ...f, items: f.items.map((it) => (it.id === id ? { ...it, [k]: v } : it)) }));
  const addItem = () => setForm((f) => ({ ...f, items: [...f.items, emptyItem()] }));
  const removeItem = (id: number) =>
    setForm((f) => ({ ...f, items: f.items.length > 2 ? f.items.filter((it) => it.id !== id) : f.items }));

  const filled = form.items.filter(isFilled);
  const partial = form.items.filter((i) => !isEmpty(i) && !isFilled(i));
  const tells = useMemo(() => safeTells(filled), [filled.map((i) => `${i.treatment}\u0000${i.placebo}`).join('\u0001')]);
  const tName = form.tLabel.trim() || c.defaultTreatment;
  const pName = form.pLabel.trim() || c.defaultPlacebo;
  const predictionMax = Math.max(filled.length, 2);

  const errors = {
    title: !form.title.trim() ? c.needTitle : null,
    tCost: parseCost(form.tCost) === null ? c.badCost : null,
    pCost: parseCost(form.pCost) === null ? c.badCost : null,
    prediction: parsePrediction(form.prediction, filled.length) === null ? c.badPrediction(filled.length) : null,
    items: filled.length < 2 ? c.needItems : null,
    partial: partial.length > 0,
  };
  const hasErrors = !!(errors.title || errors.tCost || errors.pCost || errors.prediction || errors.items || errors.partial);
  const onlyItemsMissing = !!errors.items && !(errors.title || errors.tCost || errors.pCost || errors.prediction || errors.partial);
  // Validation messages follow the form live once the user has tried to seal; they clear when fixed.
  const formError = submitted && hasErrors ? (onlyItemsMissing ? c.needItems : c.fixErrors) : sealError;
  const show = (msg: string | null) => (submitted ? (msg ?? undefined) : undefined);

  const doImport = () => {
    setImportError(null);
    setImportNote(null);
    try {
      const data = JSON.parse(importText);
      const arr: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
      const items = arr
        .map((x) => x as Record<string, unknown>)
        .filter((x) => x && typeof x.question === 'string')
        .map((x) => ({
          id: nextId++,
          question: String(x.question ?? ''),
          treatment: String(x.treatment ?? ''),
          placebo: String(x.placebo ?? ''),
        }));
      if (items.length === 0) throw new Error('empty');
      setForm((f) => ({ ...f, items: [...f.items.filter((i) => !isEmpty(i)), ...items] }));
      setImportText('');
      setImportNote(c.importDone(items.length));
    } catch {
      setImportError(c.importBad);
    }
  };

  const seal = async () => {
    setSubmitted(true);
    setSealError(null);
    if (hasErrors) return;
    setBusy(true);
    try {
      const { trial, revealCode } = await sealTrial(toDraft(form, filled));
      const html = injectTrial(getBlankTemplate(), trial);
      const filename = `sugarpill-${slugify(trial.title)}.html`;
      downloadText(filename, html);
      setSealed({ trial, revealCode, html, filename });
      window.scrollTo(0, 0);
    } catch (e) {
      setSealError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (sealed) {
    return (
      <SealedView
        sealed={sealed}
        onNew={() => {
          setSealed(null);
          setSubmitted(false);
          setSealError(null);
          setForm(freshForm(t));
        }}
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={c.intro}
          actions={
            canDemo ? (
              <Link href="?demo#intro" data-testid="try-demo">
                {c.tryDemo}
              </Link>
            ) : undefined
          }
        >
          {c.title}
        </Header>
      }
    >
      <div data-testid="screen-create">
        <Form
          actions={
            <Button variant="primary" iconName="lock-private" loading={busy} onClick={seal} data-testid="create-seal">
              {busy ? c.sealing : c.seal}
            </Button>
          }
          errorText={formError ? <span data-testid="create-error">{formError}</span> : undefined}
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2" description={c.trialSectionDesc}>{c.trialSection}</Header>}>
              <FormField label={c.fTitle} errorText={show(errors.title)} stretch>
                <Input
                  value={form.title}
                  placeholder={c.fTitlePh}
                  data-testid="create-title"
                  onChange={({ detail }) => set('title', detail.value)}
                />
              </FormField>
            </Container>

            <Container header={<Header variant="h2" description={c.armsSectionDesc}>{c.armsSection}</Header>}>
              <ColumnLayout columns={2} variant="text-grid">
                <SpaceBetween size="m">
                  <Header variant="h3" description={c.fTreatmentDesc}>
                    {c.fTreatment}
                  </Header>
                  <FormField label={c.fLabel}>
                    <Input
                      value={form.tLabel}
                      data-testid="create-treatment-label"
                      onChange={({ detail }) => set('tLabel', detail.value)}
                    />
                  </FormField>
                  <FormField
                    label={
                      <span>
                        {c.fCost} <i>- {c.optional}</i>
                      </span>
                    }
                    constraintText={c.fCostHint}
                    errorText={show(errors.tCost)}
                  >
                    <Input
                      value={form.tCost}
                      inputMode="decimal"
                      placeholder="0.04"
                      data-testid="create-treatment-cost"
                      onChange={({ detail }) => set('tCost', detail.value)}
                    />
                  </FormField>
                </SpaceBetween>
                <SpaceBetween size="m">
                  <Header variant="h3" description={c.fPlaceboDesc}>
                    {c.fPlacebo}
                  </Header>
                  <FormField label={c.fLabel}>
                    <Input
                      value={form.pLabel}
                      data-testid="create-placebo-label"
                      onChange={({ detail }) => set('pLabel', detail.value)}
                    />
                  </FormField>
                  <FormField
                    label={
                      <span>
                        {c.fCost} <i>- {c.optional}</i>
                      </span>
                    }
                    constraintText={c.fCostHint}
                    errorText={show(errors.pCost)}
                  >
                    <Input
                      value={form.pCost}
                      inputMode="decimal"
                      placeholder="0.0003"
                      data-testid="create-placebo-cost"
                      onChange={({ detail }) => set('pCost', detail.value)}
                    />
                  </FormField>
                </SpaceBetween>
              </ColumnLayout>
            </Container>

            <Container header={<Header variant="h2">{c.settingsSection}</Header>}>
              <SpaceBetween size="l">
                <ColumnLayout columns={2}>
                  <FormField label={c.fCurrency}>
                    <Input
                      value={form.currency}
                      data-testid="create-currency"
                      onChange={({ detail }) => set('currency', detail.value.slice(0, 6))}
                    />
                  </FormField>
                  <FormField
                    label={
                      <span>
                        {c.fPrediction} <i>- {c.optional}</i>
                      </span>
                    }
                    constraintText={c.fPredictionHint(predictionMax)}
                    errorText={show(errors.prediction)}
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={form.prediction}
                      data-testid="create-prediction"
                      onChange={({ detail }) => set('prediction', detail.value)}
                    />
                  </FormField>
                </ColumnLayout>
                <FormField label={c.fReveal} stretch>
                  <Tiles
                    value={form.reveal}
                    columns={2}
                    onChange={({ detail }) => set('reveal', detail.value as RevealMode)}
                    items={[
                      {
                        value: 'immediate',
                        controlId: 'create-reveal-immediate',
                        label: <span data-testid="create-reveal-immediate">{c.fRevealImmediate}</span>,
                        description: c.fRevealImmediateDesc,
                      },
                      {
                        value: 'creator',
                        controlId: 'create-reveal-creator',
                        label: <span data-testid="create-reveal-creator">{c.fRevealCreator}</span>,
                        description: c.fRevealCreatorDesc,
                      },
                    ]}
                  />
                </FormField>
              </SpaceBetween>
            </Container>

            <SpaceBetween size="s">
              <Header variant="h2" counter={`(${filled.length})`} description={c.itemsSectionDesc}>
                {c.itemsSection}
              </Header>
              <ExpandableSection
                variant="container"
                headerText={c.importJson}
                headerDescription={c.importJsonHelp}
                expanded={importOpen}
                onChange={({ detail }) => setImportOpen(detail.expanded)}
                data-testid="import-toggle"
              >
                <SpaceBetween size="s">
                  <FormField stretch errorText={importError ?? undefined}>
                    <Textarea
                      rows={6}
                      value={importText}
                      placeholder='[{"question": "…", "treatment": "…", "placebo": "…"}]'
                      data-testid="import-text"
                      onChange={({ detail }) => setImportText(detail.value)}
                    />
                  </FormField>
                  {importNote && (
                    <Alert type="success" dismissible onDismiss={() => setImportNote(null)}>
                      {importNote}
                    </Alert>
                  )}
                  <Button onClick={doImport} data-testid="import-apply">
                    {c.importApply}
                  </Button>
                </SpaceBetween>
              </ExpandableSection>

              {form.items.map((item, i) => {
                const incomplete = submitted && !isEmpty(item) && !isFilled(item);
                const req = (v: string) => (incomplete && !v.trim() ? c.required : undefined);
                return (
                  <Container
                    key={item.id}
                    data-testid={`create-item-${i}`}
                    header={
                      <Header
                        variant="h3"
                        actions={
                          form.items.length > 2 ? (
                            <Button
                              variant="normal"
                              iconName="remove"
                              data-testid={`create-item-remove-${i}`}
                              onClick={() => removeItem(item.id)}
                            >
                              {c.removeItem}
                            </Button>
                          ) : undefined
                        }
                      >
                        {c.itemHeader(i + 1)}
                      </Header>
                    }
                  >
                    <SpaceBetween size="m">
                      {incomplete && <Alert type="error">{c.needAll}</Alert>}
                      <FormField label={c.fQuestion} errorText={req(item.question)} stretch>
                        <Textarea
                          rows={2}
                          value={item.question}
                          data-testid={`create-question-${i}`}
                          onChange={({ detail }) => setItem(item.id, 'question', detail.value)}
                        />
                      </FormField>
                      <ColumnLayout columns={2}>
                        <FormField label={c.fTreatmentAnswer} errorText={req(item.treatment)} stretch>
                          <Textarea
                            rows={6}
                            value={item.treatment}
                            data-testid={`create-treatment-${i}`}
                            onChange={({ detail }) => setItem(item.id, 'treatment', detail.value)}
                          />
                        </FormField>
                        <FormField label={c.fPlaceboAnswer} errorText={req(item.placebo)} stretch>
                          <Textarea
                            rows={6}
                            value={item.placebo}
                            data-testid={`create-placebo-${i}`}
                            onChange={({ detail }) => setItem(item.id, 'placebo', detail.value)}
                          />
                        </FormField>
                      </ColumnLayout>
                    </SpaceBetween>
                  </Container>
                );
              })}

              <Button iconName="add-plus" onClick={addItem} data-testid="create-add-item">
                {c.addItem}
              </Button>
            </SpaceBetween>

            {tells.length > 0 && (
              <Alert type="warning" header={c.tellsHeader} data-testid="create-tells">
                <SpaceBetween size="xs">
                  <Box variant="p">{c.tellsIntro}</Box>
                  <ul>
                    {tells.map((tell) => (
                      <li key={tell.code}>{tellText(t, tell, tName, pName)}</li>
                    ))}
                  </ul>
                  <Box variant="p">{c.tellsHint}</Box>
                </SpaceBetween>
              </Alert>
            )}
          </SpaceBetween>
        </Form>
      </div>
    </ContentLayout>
  );
}

function SealedView({ sealed, onNew }: { sealed: Sealed; onNew: () => void }) {
  const { t } = useT();
  const c = t.create;
  const { trial, revealCode, filename, html } = sealed;
  return (
    <ContentLayout
      header={
        <Header variant="h1" description={c.sealedSuccess(filename)}>
          {c.sealedTitle}: {trial.title}
        </Header>
      }
    >
      <SpaceBetween size="l" data-testid="screen-sealed">
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={onNew} data-testid="new-draft">
                    {c.newDraft}
                  </Button>
                  <Button
                    variant="primary"
                    iconName="download"
                    onClick={() => downloadText(filename, html)}
                    data-testid="download-again"
                  >
                    {c.downloadAgain}
                  </Button>
                </SpaceBetween>
              }
            >
              {c.sealedSummary}
            </Header>
          }
        >
          <KeyValuePairs
            columns={4}
            items={[
              {
                label: c.kvFingerprint,
                value: (
                  <Box variant="code" data-testid="sealed-fingerprint">
                    #{trial.fingerprint.slice(0, 8)}
                  </Box>
                ),
              },
              { label: c.kvFile, value: filename },
              { label: c.kvQuestions, value: String(trial.items.length) },
              {
                label: c.kvReveal,
                value: trial.reveal === 'creator' ? c.revealCreatorShort : c.revealImmediateShort,
              },
            ]}
          />
        </Container>

        {revealCode && (
          <Container header={<Header variant="h2" description={c.sealedRevealCodeDesc}>{c.sealedRevealCode}</Header>}>
            <SpaceBetween size="m">
              <Alert type="warning" header={c.sealedRevealWarnHeader}>
                {c.sealedRevealWarn}
              </Alert>
              <Box fontSize="heading-l" fontWeight="bold">
                <CopyToClipboard
                  variant="inline"
                  data-testid="copy-reveal-code"
                  textToCopy={revealCode}
                  textToDisplay={
                    <Box variant="code" fontSize="heading-l" display="inline" data-testid="sealed-reveal-code">
                      {revealCode}
                    </Box>
                  }
                  copyButtonAriaLabel={t.common.copy}
                  copySuccessText={t.common.copied}
                  copyErrorText={t.common.copyFailed}
                />
              </Box>
            </SpaceBetween>
          </Container>
        )}

        <Alert type="info" header={c.sealedNoVoteHeader}>
          {c.sealedNoVote}
        </Alert>
      </SpaceBetween>
    </ContentLayout>
  );
}
