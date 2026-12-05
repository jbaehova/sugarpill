import AppLayout from '@cloudscape-design/components/app-layout';
import Box from '@cloudscape-design/components/box';
import Flashbar, { type FlashbarProps } from '@cloudscape-design/components/flashbar';
import { I18nProvider } from '@cloudscape-design/components/i18n';
import enMessages from '@cloudscape-design/components/i18n/messages/all.en';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import TopNavigation from '@cloudscape-design/components/top-navigation';
import { useEffect, useState } from 'react';
import { sealTrial, verifyTrial } from '../core';
import type { Trial } from '../core';
import { demoDraft } from './demo';
import { dict, LangContext, useT } from './i18n';
import { useRoute, type Route } from './route';
import { CreateScreen } from './screens/Create';
import { DoneScreen } from './screens/Done';
import { GuessScreen } from './screens/Guess';
import { IntroScreen } from './screens/Intro';
import { TallyScreen } from './screens/Tally';
import { VoteScreen } from './screens/Vote';
import { MARK_SMALL } from './logo';
import { useVoter } from './voter';

const CTX = { t: dict };

interface AppProps {
  embedded: Trial | null;
  embeddedError: string | null;
  demo: boolean;
  getBlankTemplate: () => string;
}

export function App({ embedded, embeddedError, demo, getBlankTemplate }: AppProps) {
  const [trial, setTrial] = useState<Trial | null>(embedded);
  const [tampered, setTampered] = useState(false);
  const [isDemo, setIsDemo] = useState(false);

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
    if (trial) document.title = `${trial.title} · sugarpill`;
  }, [trial]);

  const hashRoute = useRoute();
  const route: Route = trial ? (hashRoute ?? 'intro') : hashRoute === 'create' || !demo ? 'create' : 'intro';

  return (
    <I18nProvider locale="en" messages={[enMessages]}>
      <LangContext.Provider value={CTX}>
        <div id="top-nav" style={{ position: 'sticky', top: 0, zIndex: 1002 }}>
          <TopNav hasTrial={!!trial} />
        </div>
        <AppLayout
          headerSelector="#top-nav"
          navigationHide
          toolsHide
          maxContentWidth={1120}
          notifications={<Notices tampered={tampered} error={embeddedError} />}
          content={
            <SpaceBetween size="l">
              {trial && route !== 'create' ? (
                <TrialRoutes trial={trial} route={route} />
              ) : demo && !trial && route !== 'create' ? (
                <Box textAlign="center" padding="xxl">
                  <Spinner size="large" />
                </Box>
              ) : (
                <CreateScreen getBlankTemplate={getBlankTemplate} canDemo={!embedded && !embeddedError} />
              )}
              <Footer trial={trial} isDemo={isDemo} />
            </SpaceBetween>
          }
        />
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

function TopNav({ hasTrial }: { hasTrial: boolean }) {
  const { t } = useT();
  const utilities = [
    ...(hasTrial
      ? [
          { type: 'button' as const, text: t.common.navVote, href: '#intro' },
          { type: 'button' as const, text: t.common.navTally, href: '#tally' },
        ]
      : []),
    { type: 'button' as const, text: t.common.navCreate, href: '#create' },
  ];
  return (
    <TopNavigation
      identity={{
        href: hasTrial ? '#intro' : '#create',
        title: t.common.brand,
        logo: { src: MARK_SMALL, alt: '' },
      }}
      utilities={utilities}
    />
  );
}

function Notices({ tampered, error }: { tampered: boolean; error: string | null }) {
  const { t } = useT();
  const items: FlashbarProps.MessageDefinition[] = [];
  if (tampered) {
    items.push({
      id: 'tamper',
      type: 'error',
      content: <span data-testid="tamper-banner">{t.common.tamper}</span>,
    });
  }
  if (error) {
    items.push({
      id: 'trial-error',
      type: 'error',
      content: <span data-testid="trial-error">{t.common.badTrial(error)}</span>,
    });
  }
  return items.length ? <Flashbar items={items} /> : null;
}

function Footer({ trial, isDemo }: { trial: Trial | null; isDemo: boolean }) {
  const { t } = useT();
  return (
    <Box padding={{ vertical: 'l' }} color="text-body-secondary" fontSize="body-s">
      <SpaceBetween direction="horizontal" size="m" alignItems="center">
        {trial && (
          <Popover content={t.common.fingerprintHelp} dismissButton={false} triggerType="text">
            <span data-testid="fingerprint" title={trial.fingerprint}>
              {t.common.fingerprint}{' '}
              <Box variant="code" display="inline">
                #{trial.fingerprint.slice(0, 8)}
              </Box>
              {isDemo ? ` · ${t.common.demoBadge}` : ''}
            </span>
          </Popover>
        )}
        <span>{t.common.footer}</span>
      </SpaceBetween>
    </Box>
  );
}
