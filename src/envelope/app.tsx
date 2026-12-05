import AppLayout from '@cloudscape-design/components/app-layout';
import Box from '@cloudscape-design/components/box';
import Flashbar, { type FlashbarProps } from '@cloudscape-design/components/flashbar';
import { I18nProvider } from '@cloudscape-design/components/i18n';
import enMessages from '@cloudscape-design/components/i18n/messages/all.en';
import koMessages from '@cloudscape-design/components/i18n/messages/all.ko';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import TopNavigation from '@cloudscape-design/components/top-navigation';
import { useEffect, useMemo, useState } from 'react';
import { sealTrial, verifyTrial } from '../core';
import type { Trial } from '../core';
import { demoDraft } from './demo';
import { detectLang, dicts, LangContext, saveLang, useT, type Lang } from './i18n';
import { useRoute, type Route } from './route';
import { CreateScreen } from './screens/Create';
import { DoneScreen } from './screens/Done';
import { GuessScreen } from './screens/Guess';
import { IntroScreen } from './screens/Intro';
import { TallyScreen } from './screens/Tally';
import { VoteScreen } from './screens/Vote';
import { useVoter } from './voter';

/**
 * Two-tone capsule: blue = the real AI, pink = the sugar pill. The SVG needs explicit
 * width/height: without an intrinsic size TopNavigation squeezes the title to "sug…".
 */
const LOGO =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><g transform="rotate(-45 16 16)"><clipPath id="c"><rect x="3" y="10" width="26" height="12" rx="6"/></clipPath><g clip-path="url(#c)"><rect x="3" y="10" width="13" height="12" fill="#0972d3"/><rect x="16" y="10" width="13" height="12" fill="#f472b6"/></g><rect x="3" y="10" width="26" height="12" rx="6" fill="none" stroke="#ffffff" stroke-opacity=".6" stroke-width="1.2"/></g></svg>`,
  );

interface AppProps {
  embedded: Trial | null;
  embeddedError: string | null;
  demo: boolean;
  getBlankTemplate: () => string;
}

export function App({ embedded, embeddedError, demo, getBlankTemplate }: AppProps) {
  const [lang, setLangState] = useState<Lang>(detectLang);
  const ctx = useMemo(
    () => ({
      lang,
      t: dicts[lang],
      setLang: (l: Lang) => {
        saveLang(l);
        setLangState(l);
      },
    }),
    [lang],
  );
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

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
    <I18nProvider locale={lang} messages={[enMessages, koMessages]}>
      <LangContext.Provider value={ctx}>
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
  const { t, lang, setLang } = useT();
  const utilities = [
    ...(hasTrial
      ? [
          { type: 'button' as const, text: t.common.navVote, href: '#intro' },
          { type: 'button' as const, text: t.common.navTally, href: '#tally' },
        ]
      : []),
    { type: 'button' as const, text: t.common.navCreate, href: '#create' },
    {
      type: 'button' as const,
      iconName: 'globe' as const,
      text: t.common.langToggle,
      ariaLabel: t.common.langToggleAria,
      onClick: () => setLang(lang === 'ko' ? 'en' : 'ko'),
    },
  ];
  return (
    <TopNavigation
      identity={{
        href: hasTrial ? '#intro' : '#create',
        title: t.common.brand,
        logo: { src: LOGO, alt: '' },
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
