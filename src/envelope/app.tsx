import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import { I18nProvider } from '@cloudscape-design/components/i18n';
import enMessages from '@cloudscape-design/components/i18n/messages/all.en';
import Link from '@cloudscape-design/components/link';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { useEffect, useState } from 'react';
import { sealTrial, verifyTrial } from '../core';
import type { Trial } from '../core';
import { demoDraft } from './demo';
import { dict, LangContext, useT } from './i18n';
import { LOGO } from './logo';
import { useRoute, type Route } from './route';
import { CreateScreen } from './screens/Create';
import { DoneScreen } from './screens/Done';
import { GuessScreen } from './screens/Guess';
import { IntroScreen } from './screens/Intro';
import { TallyScreen } from './screens/Tally';
import { VoteScreen } from './screens/Vote';
import { useVoter } from './voter';

const CTX = { t: dict };

interface AppProps {
  embedded: Trial | null;
  embeddedError: string | null;
  demo: boolean;
  getBlankTemplate: () => string;
  /** SHA-256 of this file's code (see envelopeCodeHash); null in the dev server. */
  codeHash: Promise<string | null>;
}

export function App({ embedded, embeddedError, demo, getBlankTemplate, codeHash }: AppProps) {
  const [trial, setTrial] = useState<Trial | null>(embedded);
  const [tampered, setTampered] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void codeHash.then((h) => live && setCode(h));
    return () => {
      live = false;
    };
  }, [codeHash]);

  useEffect(() => {
    if (!demo) return;
    sealTrial(demoDraft)
      .then(({ trial: t }) => {
        setTrial(t);
        setIsDemo(true);
      })
      .catch((e) => console.error('sugarpill demo failed', e));
  }, [demo]);

  useEffect(() => {
    if (!trial) return;
    let live = true;
    verifyTrial(trial)
      .then((ok) => live && setTampered(!ok))
      .catch(() => live && setTampered(true));
    return () => {
      live = false;
    };
  }, [trial]);

  useEffect(() => {
    if (trial) document.title = `${trial.title} | sugarpill`;
  }, [trial]);

  const hashRoute = useRoute();
  const route: Route = trial ? (hashRoute ?? 'intro') : hashRoute === 'create' || !demo ? 'create' : 'intro';
  const inTrial = !!trial && route !== 'create';
  // Two answers side by side need more room than a form or a table.
  const wide = inTrial && (route === 'vote' || route === 'guess');

  return (
    <I18nProvider locale="en" messages={[enMessages]}>
      <LangContext.Provider value={CTX}>
        <TopLine hasTrial={!!trial} />
        <main className="sp-page" data-wide={wide ? '' : undefined}>
          <SpaceBetween size="xxl">
            {(tampered || embeddedError) && <Notices tampered={tampered} error={embeddedError} />}
            {inTrial ? (
              <TrialRoutes trial={trial} route={route} />
            ) : demo && !trial && route !== 'create' ? (
              <Box textAlign="center" padding="xxl">
                <Spinner size="large" />
              </Box>
            ) : (
              <CreateScreen getBlankTemplate={getBlankTemplate} canDemo={!embedded && !embeddedError} />
            )}
            <Footer trial={trial} isDemo={isDemo} code={code} />
          </SpaceBetween>
        </main>
      </LangContext.Provider>
    </I18nProvider>
  );
}

function TrialRoutes({ trial, route }: { trial: Trial; route: Route }) {
  const voter = useVoter(trial);
  switch (route) {
    case 'vote':
      return <VoteScreen trial={trial} voter={voter} />;
    case 'guess':
      return <GuessScreen trial={trial} voter={voter} />;
    case 'done':
      return <DoneScreen trial={trial} voter={voter} />;
    case 'tally':
      return <TallyScreen trial={trial} voter={voter} />;
    default:
      return <IntroScreen trial={trial} voter={voter} />;
  }
}

/** The line at the top of every screen: the logo, and the three things a person can do here. */
function TopLine({ hasTrial }: { hasTrial: boolean }) {
  const { t } = useT();
  return (
    <header className="sp-top">
      <a className="sp-brand" href={hasTrial ? '#intro' : '#create'}>
        <img src={LOGO} alt="" width={30} height={30} />
        {t.common.brand}
      </a>
      <nav className="sp-nav">
        {hasTrial && (
          <Link variant="primary" href="#intro">
            {t.common.navVote}
          </Link>
        )}
        {hasTrial && (
          <Link variant="primary" href="#tally">
            {t.common.navTally}
          </Link>
        )}
        <Link variant="primary" href="#create">
          {t.common.navCreate}
        </Link>
      </nav>
    </header>
  );
}

function Notices({ tampered, error }: { tampered: boolean; error: string | null }) {
  const { t } = useT();
  return (
    <SpaceBetween size="s">
      {tampered && (
        <Alert type="error">
          <span data-testid="tamper-banner">{t.common.tamper}</span>
        </Alert>
      )}
      {error && (
        <Alert type="error">
          <span data-testid="trial-error">{t.common.badTrial(error)}</span>
        </Alert>
      )}
    </SpaceBetween>
  );
}

function Footer({ trial, isDemo, code }: { trial: Trial | null; isDemo: boolean; code: string | null }) {
  const { t } = useT();
  return (
    <footer className="sp-foot">
      <Box color="text-body-secondary" fontSize="body-s">
        <SpaceBetween direction="horizontal" size="m" alignItems="center">
          {trial && (
            <Popover content={t.common.fingerprintHelp} dismissButton={false} triggerType="text">
              <Box color="text-body-secondary" fontSize="body-s" data-testid="fingerprint">
                {t.common.fingerprint}{' '}
                <Box variant="code" fontSize="body-s" display="inline">
                  #{trial.fingerprint.slice(0, 8)}
                </Box>
              </Box>
            </Popover>
          )}
          {code && (
            <Popover content={t.common.codeHelp} dismissButton={false} triggerType="text">
              <Box color="text-body-secondary" fontSize="body-s" data-testid="code-hash" data-hash={code}>
                {t.common.code}{' '}
                <Box variant="code" fontSize="body-s" display="inline">
                  #{code.slice(0, 8)}
                </Box>
              </Box>
            </Popover>
          )}
          {isDemo && <span>{t.common.demoBadge}</span>}
          <span>{t.common.footer}</span>
        </SpaceBetween>
      </Box>
    </footer>
  );
}
