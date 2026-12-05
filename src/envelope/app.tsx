import { useEffect, useMemo, useState } from 'preact/hooks';
import { sealTrial, verifyTrial } from '../core';
import type { Trial } from '../core';
import { demoDraft } from './demo';
import { dicts, detectLang, LangContext, useT } from './i18n';
import type { Lang } from './i18n';
import { storage } from './storage';
import { useVoter } from './voter';
import { CreateScreen } from './screens/Create';
import { IntroScreen } from './screens/Intro';
import { VoteScreen } from './screens/Vote';
import { DoneScreen } from './screens/Done';
import { TallyScreen } from './screens/Tally';

export type Route = 'intro' | 'vote' | 'done' | 'tally' | 'create';
const ROUTES: Route[] = ['intro', 'vote', 'done', 'tally', 'create'];

function readRoute(): Route | null {
  const h = location.hash.replace(/^#\/?/, '');
  return (ROUTES as string[]).includes(h) ? (h as Route) : null;
}

export function navigate(route: Route) {
  if (readRoute() === route) return;
  location.hash = `#${route}`;
  window.scrollTo(0, 0);
}

function useRoute(): Route | null {
  const [route, setRoute] = useState<Route | null>(readRoute);
  useEffect(() => {
    const on = () => setRoute(readRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

interface AppProps {
  embedded: Trial | null;
  embeddedError: string | null;
  demo: boolean;
  getBlankTemplate: () => string;
}

export function App({ embedded, embeddedError, demo, getBlankTemplate }: AppProps) {
  const [lang, setLangState] = useState<Lang>(detectLang);
  const setLang = (l: Lang) => {
    storage.set('sugarpill:lang', l);
    setLangState(l);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const ctx = useMemo(() => ({ lang, t: dicts[lang], setLang }), [lang]);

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
    if (trial) document.title = `🍬 ${trial.title} · sugarpill`;
  }, [trial]);

  const hashRoute = useRoute();
  const route: Route = trial ? hashRoute ?? 'intro' : hashRoute === 'create' || !demo ? 'create' : 'intro';

  return (
    <LangContext.Provider value={ctx}>
      <div class="shell">
        <Header hasTrial={!!trial} route={route} />
        {tampered && (
          <div class="banner banner-danger" role="alert" data-testid="tamper-banner">
            {ctx.t.tamper}
          </div>
        )}
        {embeddedError && (
          <div class="banner banner-danger" role="alert" data-testid="trial-error">
            {ctx.t.badTrial(embeddedError)}
          </div>
        )}
        <main class="main">
          {trial && route !== 'create' ? (
            <TrialRoutes trial={trial} route={route} />
          ) : demo && !trial && route !== 'create' ? (
            <div class="loading">…</div>
          ) : (
            <CreateScreen getBlankTemplate={getBlankTemplate} canDemo={!embedded && !embeddedError} />
          )}
        </main>
        <Footer trial={trial} isDemo={isDemo} />
      </div>
    </LangContext.Provider>
  );
}

function TrialRoutes({ trial, route }: { trial: Trial; route: Route }) {
  const voter = useVoter(trial);
  switch (route) {
    case 'vote':
      return <VoteScreen trial={trial} voter={voter} />;
    case 'done':
      return <DoneScreen trial={trial} voter={voter} />;
    case 'tally':
      return <TallyScreen trial={trial} voter={voter} />;
    default:
      return <IntroScreen trial={trial} voter={voter} />;
  }
}

function Header({ hasTrial, route }: { hasTrial: boolean; route: Route }) {
  const { t, lang, setLang } = useT();
  const nav = (r: Route, label: string, testid: string) => (
    <a
      href={`#${r}`}
      class={`nav-link${route === r || (r === 'intro' && (route === 'vote' || route === 'done')) ? ' active' : ''}`}
      data-testid={testid}
    >
      {label}
    </a>
  );
  return (
    <header class="header">
      <a class="brand" href={hasTrial ? '#intro' : '#create'} aria-label="sugarpill">
        <span class="brand-pill" aria-hidden="true">
          <span>💊</span>
          <span>🍬</span>
        </span>
        <span class="brand-name">{t.brand}</span>
      </a>
      <nav class="nav">
        {hasTrial && nav('intro', t.navVote, 'nav-vote')}
        {hasTrial && nav('tally', t.navTally, 'nav-tally')}
        {nav('create', t.navCreate, 'nav-create')}
        <button
          type="button"
          class="lang-toggle"
          data-testid="lang-toggle"
          onClick={() => setLang(lang === 'ko' ? 'en' : 'ko')}
        >
          {t.langToggle}
        </button>
      </nav>
    </header>
  );
}

function Footer({ trial, isDemo }: { trial: Trial | null; isDemo: boolean }) {
  const { t } = useT();
  return (
    <footer class="footer">
      {trial && (
        <span class="chip mono" title={trial.fingerprint} data-testid="fingerprint">
          {t.fingerprint} #{trial.fingerprint.slice(0, 8)}
          {isDemo ? ' · demo' : ''}
        </span>
      )}
      <span>{t.footer}</span>
    </footer>
  );
}
