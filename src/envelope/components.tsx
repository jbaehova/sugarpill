import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { useT } from './i18n';
import { renderMarkdown } from './markdown';
import { copyText } from './util';

export function CopyButton({ text, testid, label }: { text: string; testid?: string; label?: string }) {
  const { t } = useT();
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  return (
    <button
      type="button"
      class="btn btn-primary"
      data-testid={testid}
      onClick={async () => {
        const ok = await copyText(text);
        setState(ok ? 'ok' : 'fail');
        setTimeout(() => setState('idle'), 2000);
      }}
    >
      {state === 'ok' ? `✓ ${t.copied}` : state === 'fail' ? t.copyFailed : label ?? t.copy}
    </button>
  );
}

/** Renders an answer. Both answers on a card go through this exact component. */
export function AnswerBody({ text }: { text: string }) {
  const html = useMemo(() => renderMarkdown(text), [text]);
  return <div class="answer-body md" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Field(props: { label: string; hint?: string; children: ComponentChildren; class?: string }) {
  return (
    <label class={`field ${props.class ?? ''}`}>
      <span class="field-label">{props.label}</span>
      {props.children}
      {props.hint && <span class="field-hint">{props.hint}</span>}
    </label>
  );
}
