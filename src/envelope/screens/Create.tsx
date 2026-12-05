import { useEffect, useState } from 'preact/hooks';
import { injectTrial, sealTrial } from '../../core';
import type { RevealMode, Trial, TrialDraft } from '../../core';
import { CopyButton, Field } from '../components';
import { useT } from '../i18n';
import type { Dict } from '../i18n';
import { storage } from '../storage';
import { downloadText, slugify } from '../util';

interface FormItem {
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
const emptyItem = (): FormItem => ({ question: '', treatment: '', placebo: '' });

function initialForm(t: Dict): FormState {
  const saved = storage.getJSON<FormState>(DRAFT_KEY);
  if (saved && Array.isArray(saved.items) && saved.items.length > 0) return saved;
  return {
    title: '',
    tLabel: t.defaultTreatment,
    tCost: '',
    pLabel: t.defaultPlacebo,
    pCost: '',
    currency: 'USD',
    reveal: 'immediate',
    prediction: '',
    items: [emptyItem(), emptyItem(), emptyItem()],
  };
}

function parseCost(s: string): number | undefined {
  const x = Number(s.replace(',', '.').trim());
  return s.trim() !== '' && Number.isFinite(x) && x >= 0 ? x : undefined;
}

function toDraft(f: FormState, items: FormItem[]): TrialDraft {
  const pred = f.prediction.trim() === '' ? undefined : Number.parseInt(f.prediction, 10);
  return {
    title: f.title.trim(),
    treatment: { label: f.tLabel.trim() || 'Treatment', costPerAnswer: parseCost(f.tCost) },
    placebo: { label: f.pLabel.trim() || 'Sugar pill', costPerAnswer: parseCost(f.pCost) },
    currency: f.currency.trim().toUpperCase() || 'USD',
    prediction: pred !== undefined && Number.isFinite(pred) ? Math.min(Math.max(pred, 0), items.length) : undefined,
    reveal: f.reveal,
    items: items.map((i) => ({ question: i.question.trim(), treatment: i.treatment.trim(), placebo: i.placebo.trim() })),
  };
}

export function CreateScreen({ getBlankTemplate, canDemo }: { getBlankTemplate: () => string; canDemo: boolean }) {
  const { t } = useT();
  const [form, setForm] = useState<FormState>(() => initialForm(t));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  useEffect(() => {
    storage.setJSON(DRAFT_KEY, form);
  }, [form]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setItem = (i: number, k: keyof FormItem, v: string) =>
    setForm((f) => ({ ...f, items: f.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));
  const addItem = () => setForm((f) => ({ ...f, items: [...f.items, emptyItem()] }));
  const removeItem = (i: number) =>
    setForm((f) => ({ ...f, items: f.items.length > 2 ? f.items.filter((_, j) => j !== i) : f.items }));

  const filled = form.items.filter((i) => i.question.trim() && i.treatment.trim() && i.placebo.trim());

  const doImport = () => {
    try {
      const data = JSON.parse(importText);
      const arr: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
      const items = arr
        .map((x) => x as Record<string, unknown>)
        .filter((x) => x && typeof x.question === 'string')
        .map((x) => ({
          question: String(x.question ?? ''),
          treatment: String(x.treatment ?? ''),
          placebo: String(x.placebo ?? ''),
        }));
      if (items.length === 0) throw new Error('empty');
      const kept = form.items.filter((i) => i.question.trim() || i.treatment.trim() || i.placebo.trim());
      setForm((f) => ({ ...f, items: [...kept, ...items] }));
      setImportText('');
      setImportOpen(false);
      setError(null);
    } catch {
      setError(t.importBad);
    }
  };

  const seal = async () => {
    setError(null);
    if (!form.title.trim()) return setError(t.needTitle);
    if (filled.length < 2) return setError(t.needItems);
    setBusy(true);
    try {
      const { trial, revealCode } = await sealTrial(toDraft(form, filled));
      const html = injectTrial(getBlankTemplate(), trial);
      const filename = `sugarpill-${slugify(trial.title)}.html`;
      downloadText(filename, html);
      setSealed({ trial, revealCode, html, filename });
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (sealed) {
    return (
      <section class="create" data-testid="screen-sealed">
        <div class="card sealed">
          <div class="kicker">🔏 {t.sealedTitle}</div>
          <h1 class="title">{sealed.trial.title}</h1>
          <div class="meta">
            <span class="mono" data-testid="sealed-fingerprint">
              #{sealed.trial.fingerprint.slice(0, 8)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{t.introItems(sealed.trial.items.length)}</span>
          </div>
          <p class="lead">{t.sealedDownloaded(sealed.filename)}</p>
          {sealed.revealCode && (
            <div class="reveal-code-box">
              <div class="field-label">🔑 {t.sealedRevealCode}</div>
              <div class="reveal-code mono" data-testid="sealed-reveal-code">
                {sealed.revealCode}
              </div>
              <p class="warn">{t.sealedRevealWarn}</p>
              <CopyButton text={sealed.revealCode} testid="copy-reveal-code" />
            </div>
          )}
          <p class="muted">{t.sealedNoVote}</p>
          <div class="actions">
            <button
              type="button"
              class="btn btn-primary"
              data-testid="download-again"
              onClick={() => downloadText(sealed.filename, sealed.html)}
            >
              ⬇ {t.downloadAgain}
            </button>
            <button
              type="button"
              class="btn btn-ghost"
              data-testid="new-draft"
              onClick={() => {
                setSealed(null);
                setForm({ ...initialForm(t), items: [emptyItem(), emptyItem(), emptyItem()], title: '' });
              }}
            >
              {t.newDraft}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section class="create" data-testid="screen-create">
      <div class="card">
        <h1 class="title">{t.createTitle}</h1>
        <p class="lead">{t.createIntro}</p>
        {canDemo && (
          <p>
            <a class="link" href="?demo#intro" data-testid="try-demo">
              ▶ {t.tryDemo}
            </a>
          </p>
        )}
        <Field label={t.fTitle}>
          <input
            class="input"
            value={form.title}
            placeholder={t.fTitlePh}
            data-testid="create-title"
            onInput={(e) => set('title', e.currentTarget.value)}
          />
        </Field>
        <div class="arms">
          <fieldset class="arm arm-treatment">
            <legend>{t.fTreatment}</legend>
            <Field label={t.fLabel}>
              <input
                class="input"
                value={form.tLabel}
                data-testid="create-treatment-label"
                onInput={(e) => set('tLabel', e.currentTarget.value)}
              />
            </Field>
            <Field label={t.fCost}>
              <input
                class="input"
                inputMode="decimal"
                value={form.tCost}
                placeholder="0.04"
                data-testid="create-treatment-cost"
                onInput={(e) => set('tCost', e.currentTarget.value)}
              />
            </Field>
          </fieldset>
          <fieldset class="arm arm-placebo">
            <legend>{t.fPlacebo}</legend>
            <Field label={t.fLabel}>
              <input
                class="input"
                value={form.pLabel}
                data-testid="create-placebo-label"
                onInput={(e) => set('pLabel', e.currentTarget.value)}
              />
            </Field>
            <Field label={t.fCost}>
              <input
                class="input"
                inputMode="decimal"
                value={form.pCost}
                placeholder="0.0003"
                data-testid="create-placebo-cost"
                onInput={(e) => set('pCost', e.currentTarget.value)}
              />
            </Field>
          </fieldset>
        </div>
        <div class="row">
          <Field label={t.fCurrency} class="narrow">
            <input
              class="input mono"
              value={form.currency}
              maxLength={6}
              data-testid="create-currency"
              onInput={(e) => set('currency', e.currentTarget.value)}
            />
          </Field>
          <Field label={t.fPrediction(Math.max(filled.length, form.items.length))}>
            <input
              class="input"
              type="number"
              min={0}
              max={form.items.length}
              value={form.prediction}
              data-testid="create-prediction"
              onInput={(e) => set('prediction', e.currentTarget.value)}
            />
          </Field>
        </div>
        <fieldset class="radio-group">
          <legend class="field-label">{t.fReveal}</legend>
          <label class="radio">
            <input
              type="radio"
              name="reveal"
              checked={form.reveal === 'immediate'}
              data-testid="create-reveal-immediate"
              onChange={() => set('reveal', 'immediate')}
            />
            {t.fRevealImmediate}
          </label>
          <label class="radio">
            <input
              type="radio"
              name="reveal"
              checked={form.reveal === 'creator'}
              data-testid="create-reveal-creator"
              onChange={() => set('reveal', 'creator')}
            />
            🔒 {t.fRevealCreator}
          </label>
        </fieldset>
      </div>

      <div class="items-head">
        <h2 class="subtitle">
          {t.fItems} <span class="muted">({filled.length})</span>
        </h2>
        <button type="button" class="btn btn-ghost btn-sm" data-testid="import-toggle" onClick={() => setImportOpen(!importOpen)}>
          {t.importJson}
        </button>
      </div>
      {importOpen && (
        <div class="card">
          <p class="field-hint">{t.importJsonHelp}</p>
          <textarea
            class="input textarea mono"
            rows={6}
            value={importText}
            data-testid="import-text"
            placeholder='[{"question": "…", "treatment": "…", "placebo": "…"}]'
            onInput={(e) => setImportText(e.currentTarget.value)}
          />
          <div class="actions">
            <button type="button" class="btn btn-outline" data-testid="import-apply" onClick={doImport}>
              {t.importApply}
            </button>
          </div>
        </div>
      )}
      {form.items.map((item, i) => (
        <div class="card item-editor" key={i} data-testid={`create-item-${i}`}>
          <div class="item-editor-head">
            <span class="item-num mono">Q{i + 1}</span>
            {form.items.length > 2 && (
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                data-testid={`create-item-remove-${i}`}
                onClick={() => removeItem(i)}
              >
                {t.removeItem}
              </button>
            )}
          </div>
          <Field label={t.fQuestion}>
            <textarea
              class="input textarea"
              rows={2}
              value={item.question}
              data-testid={`create-question-${i}`}
              onInput={(e) => setItem(i, 'question', e.currentTarget.value)}
            />
          </Field>
          <div class="arms">
            <Field label={t.fTreatmentAnswer}>
              <textarea
                class="input textarea"
                rows={5}
                value={item.treatment}
                data-testid={`create-treatment-${i}`}
                onInput={(e) => setItem(i, 'treatment', e.currentTarget.value)}
              />
            </Field>
            <Field label={t.fPlaceboAnswer}>
              <textarea
                class="input textarea"
                rows={5}
                value={item.placebo}
                data-testid={`create-placebo-${i}`}
                onInput={(e) => setItem(i, 'placebo', e.currentTarget.value)}
              />
            </Field>
          </div>
        </div>
      ))}
      <div class="actions">
        <button type="button" class="btn btn-outline" data-testid="create-add-item" onClick={addItem}>
          + {t.addItem}
        </button>
      </div>
      <div class="card seal-bar">
        {error && (
          <p class="error" role="alert" data-testid="create-error">
            {error}
          </p>
        )}
        <button
          type="button"
          class="btn btn-primary btn-lg"
          disabled={busy}
          data-testid="create-seal"
          onClick={seal}
        >
          🔏 {busy ? t.sealing : t.seal}
        </button>
      </div>
    </section>
  );
}
