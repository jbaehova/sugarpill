import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useEffect, useState } from 'react';
import { emojiLine, encodeBallot, parseBallots, tally, unsealMapping } from '../../core';
import type { Mapping, Trial } from '../../core';
import { useT } from '../i18n';
import { storage } from '../storage';
import type { Voter } from '../voter';
import { Results, type Counted } from './tally/Results';

type FieldError = { field: 'ballots' | 'code'; message: string } | null;

export function TallyScreen({ trial, voter }: { trial: Trial; voter: Voter }) {
  const { t } = useT();
  const textKey = `sugarpill:tally:${trial.fingerprint}`;
  const [text, setText] = useState<string>(() => {
    const saved = storage.get(textKey);
    if (saved) return saved;
    // Seed with this browser's own finished ballot so a lone tester sees how counting works.
    return voter.ballot ? `${emojiLine(voter.ballot.choices)}\n${encodeBallot(voter.ballot)}\n` : '';
  });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FieldError>(null);
  const [counted, setCounted] = useState<Counted | null>(null);

  useEffect(() => {
    storage.set(textKey, text);
  }, [text, textKey]);

  const needsCode = trial.reveal === 'creator';

  const count = async () => {
    setError(null);
    if (!text.trim()) {
      setCounted(null);
      setError({ field: 'ballots', message: t.tally.noBallots });
      return;
    }
    if (needsCode && !code.trim()) {
      setCounted(null);
      setError({ field: 'code', message: t.tally.needCode });
      return;
    }
    setBusy(true);
    try {
      const parsed = parseBallots(text, { fp: trial.fingerprint.slice(0, 6), itemCount: trial.items.length });
      // Lines that look like a code but broke while being copied are reported apart from codes for
      // other trials or with a wrong length: the fix (copy the code again) is different.
      const unreadable = parsed.rejected.filter((r) => r.reason === 'unreadable').length;
      const rejected = parsed.rejected.length - unreadable;
      let mapping: Mapping;
      try {
        mapping = await unsealMapping(trial, needsCode ? code.trim() : undefined);
      } catch {
        setCounted(null);
        setError({ field: 'code', message: t.tally.wrongCode });
        return;
      }
      if (parsed.ballots.length === 0) {
        setCounted(null);
        setError({
          field: 'ballots',
          message: [
            t.tally.noBallots,
            ...(rejected ? [`(${t.tally.rejected(rejected)})`] : []),
            ...(unreadable ? [t.tally.unreadable(unreadable)] : []),
          ].join(' '),
        });
        return;
      }
      setCounted({
        result: tally(trial, mapping, parsed.ballots),
        rejected,
        unreadable,
        duplicates: parsed.duplicates,
      });
    } catch (e) {
      setCounted(null);
      setError({ field: 'ballots', message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const errorFor = (field: 'ballots' | 'code') =>
    error?.field === field ? <span data-testid="tally-error">{error.message}</span> : undefined;

  return (
    <div data-testid="screen-tally">
      <SpaceBetween size="xl">
        <Header variant="h1" description={t.tally.help}>
          {t.tally.title}
        </Header>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void count();
          }}
        >
          <Form
            actions={
              <Button variant="primary" formAction="submit" loading={busy} data-testid="tally-count">
                {t.tally.count}
              </Button>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label={t.tally.ballotsLabel}
                description={t.tally.ballotsHint}
                errorText={errorFor('ballots')}
                stretch
              >
                <Textarea
                  value={text}
                  onChange={({ detail }) => setText(detail.value)}
                  rows={8}
                  placeholder={t.tally.placeholder}
                  disableBrowserSpellcheck
                  nativeTextareaAttributes={{ 'data-testid': 'tally-input' }}
                />
              </FormField>
              {needsCode && (
                <FormField label={t.tally.revealCode} description={t.tally.revealCodeHelp} errorText={errorFor('code')}>
                  <Input
                    value={code}
                    onChange={({ detail }) => setCode(detail.value)}
                    placeholder="XXXX-XXXX-XXXX"
                    autoComplete={false}
                    spellcheck={false}
                    nativeInputAttributes={{ 'data-testid': 'reveal-code-input' }}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Form>
        </form>
        {counted && <Results trial={trial} counted={counted} />}
      </SpaceBetween>
    </div>
  );
}
