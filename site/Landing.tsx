import AppLayout from '@cloudscape-design/components/app-layout';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import { I18nProvider } from '@cloudscape-design/components/i18n';
import enMessages from '@cloudscape-design/components/i18n/messages/all.en';
import koMessages from '@cloudscape-design/components/i18n/messages/all.ko';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TextContent from '@cloudscape-design/components/text-content';
import TopNavigation from '@cloudscape-design/components/top-navigation';
import { useEffect, useState } from 'react';
import { detectLang, money, prefillTally, saveLang, type Demo, type DemoTrial, type Lang } from './demo';
import { dicts, type Strings } from './i18n';

/** Same two-tone capsule as the envelope: blue = the real AI, pink = the sugar pill. */
const LOGO =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><g transform="rotate(-45 16 16)"><clipPath id="c"><rect x="3" y="10" width="26" height="12" rx="6"/></clipPath><g clip-path="url(#c)"><rect x="3" y="10" width="13" height="12" fill="#0972d3"/><rect x="16" y="10" width="13" height="12" fill="#f472b6"/></g><rect x="3" y="10" width="26" height="12" rx="6" fill="none" stroke="#ffffff" stroke-opacity=".6" stroke-width="1.2"/></g></svg>`,
  );

export function Landing({ demo }: { demo: Demo }) {
  const [lang, setLangState] = useState<Lang>(detectLang);
  const t = dicts[lang];
  const setLang = (next: Lang) => {
    saveLang(next); // the envelope reads the same key, so it opens in this language too
    setLangState(next);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `sugarpill · ${t.heroTitle}`;
  }, [lang, t]);

  const trial = demo.trials[lang];
  const otherTrial = demo.trials[lang === 'ko' ? 'en' : 'ko'];

  return (
    <I18nProvider locale={lang} messages={[enMessages, koMessages]}>
      <div id="top-nav" style={{ position: 'sticky', top: 0, zIndex: 1002 }}>
        <TopNavigation
          identity={{ href: './', title: 'sugarpill', logo: { src: LOGO, alt: '' } }}
          utilities={[
            { type: 'button', text: t.github, href: demo.repo, external: true },
            {
              type: 'button',
              iconName: 'globe',
              text: t.langToggle,
              ariaLabel: t.langToggleAria,
              onClick: () => setLang(lang === 'ko' ? 'en' : 'ko'),
            },
          ]}
        />
      </div>
      <AppLayout
        headerSelector="#top-nav"
        navigationHide
        toolsHide
        maxContentWidth={1120}
        headerVariant="high-contrast"
        content={
          <ContentLayout
            headerVariant="high-contrast"
            header={
              <Header
                variant="h1"
                description={<span data-testid="hero-lead">{t.heroLead}</span>}
                actions={
                  <SpaceBetween direction="horizontal" size="xs">
                    <TallyButton trial={trial} t={t} variant="normal" label={t.heroTally} />
                    <Button variant="primary" href={trial.file} target="_blank" data-testid="hero-vote">
                      {t.heroVote}
                    </Button>
                  </SpaceBetween>
                }
              >
                <span data-testid="hero-title">{t.heroTitle}</span>
              </Header>
            }
          >
            <SpaceBetween size="l">
              <Scenario trial={trial} t={t} lang={lang} />
              <TryIt demo={demo} trial={trial} otherTrial={otherTrial} t={t} />
              <Flow t={t} />
              <ForDevelopers demo={demo} trial={trial} t={t} />
              <Footer demo={demo} t={t} />
            </SpaceBetween>
          </ContentLayout>
        }
      />
    </I18nProvider>
  );
}

function Scenario({ trial, t, lang }: { trial: DemoTrial; t: Strings; lang: Lang }) {
  const tc = money(trial.treatment.cost, trial.currency, lang);
  const pc = money(trial.placebo.cost, trial.currency, lang);
  const times = Math.round(trial.treatment.cost / trial.placebo.cost);
  return (
    <Container header={<Header variant="h2">{t.scenarioTitle}</Header>} data-testid="scenario">
      <SpaceBetween size="l">
        <TextContent>
          <p>{t.scenario1(trial.treatment.label, tc, trial.placebo.label, pc, times)}</p>
          <p>{t.scenario2(trial.questions, trial.voters)}</p>
        </TextContent>
        <KeyValuePairs
          columns={4}
          items={[
            { label: t.kvTreatment, value: `${trial.treatment.label} · ${t.perAnswer(tc)}` },
            { label: t.kvPlacebo, value: `${trial.placebo.label} · ${t.perAnswer(pc)}` },
            { label: t.kvQuestions, value: t.questionsValue(trial.questions) },
            { label: t.kvVoters, value: t.votersValue(trial.voters) },
          ]}
        />
      </SpaceBetween>
    </Container>
  );
}

function TryIt({ demo, trial, otherTrial, t }: { demo: Demo; trial: DemoTrial; otherTrial: DemoTrial; t: Strings }) {
  return (
    <SpaceBetween size="m">
      <Header variant="h2" description={t.tryDesc}>
        {t.tryTitle}
      </Header>
      <ColumnLayout columns={3} minColumnWidth={260}>
        <Container
          fitHeight
          data-testid="card-vote"
          header={
            <Header variant="h3" description={t.voteDesc}>
              {t.voteTitle}
            </Header>
          }
          footer={
            <SpaceBetween size="s">
              <SpaceBetween direction="horizontal" size="xs">
                <Button variant="primary" href={trial.file} target="_blank" data-testid="open-trial">
                  {t.voteOpen}
                </Button>
                <Button iconName="download" href={trial.file} download={trial.file} data-testid="download-trial">
                  {t.download(trial.sizeMb)}
                </Button>
              </SpaceBetween>
              <Link href={otherTrial.file} target="_blank" fontSize="body-s" data-testid="other-trial">
                {t.otherLang}
              </Link>
            </SpaceBetween>
          }
        >
          <TextContent>
            <ol>
              {t.voteSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </TextContent>
        </Container>

        <Container
          fitHeight
          data-testid="card-tally"
          header={
            <Header variant="h3" description={t.tallyDesc(trial.voters)}>
              {t.tallyTitle}
            </Header>
          }
          footer={<TallyButton trial={trial} t={t} variant="primary" label={t.tallyOpen} testId="open-tally" />}
        >
          <SpaceBetween size="m">
            <Box variant="p">{t.tallyBody}</Box>
            <ExpandableSection headerText={t.logToggle(trial.voters)} data-testid="chat-log-toggle">
              <SpaceBetween size="s">
                <div className="chat-log">
                  <Box variant="pre" fontSize="body-s" data-testid="chat-log">
                    {trial.ballotsText}
                  </Box>
                </div>
                <SpaceBetween direction="horizontal" size="xs">
                  <CopyToClipboard
                    variant="button"
                    textToCopy={trial.ballotsText}
                    copyButtonText={t.copy}
                    copySuccessText={t.copied}
                    copyErrorText={t.copyFailed}
                  />
                  <Button iconName="download" href={trial.ballotsFile} download={trial.ballotsFile.split('/').pop()}>
                    {t.logDownload}
                  </Button>
                </SpaceBetween>
              </SpaceBetween>
            </ExpandableSection>
          </SpaceBetween>
        </Container>

        <Container
          fitHeight
          data-testid="card-create"
          header={
            <Header variant="h3" description={t.createDesc}>
              {t.createTitle}
            </Header>
          }
          footer={
            <SpaceBetween direction="horizontal" size="xs">
              <Button href={`${demo.blank.file}#create`} target="_blank" data-testid="open-blank">
                {t.createOpen}
              </Button>
              <Button
                iconName="download"
                href={demo.blank.file}
                download={demo.blank.file}
                data-testid="download-blank"
              >
                {t.download(demo.blank.sizeMb)}
              </Button>
            </SpaceBetween>
          }
        >
          <Box variant="p">{t.createBody}</Box>
        </Container>
      </ColumnLayout>
    </SpaceBetween>
  );
}

/** Opens the trial's count screen in a new tab with the sample chat log already pasted in. */
function TallyButton({
  trial,
  t,
  variant,
  label,
  testId = 'hero-tally',
}: {
  trial: DemoTrial;
  t: Strings;
  variant: 'primary' | 'normal';
  label: string;
  testId?: string;
}) {
  return (
    <Button
      variant={variant}
      href={`${trial.file}#tally`}
      target="_blank"
      onFollow={() => prefillTally(trial, t.ownLabel)}
      data-testid={testId}
    >
      {label}
    </Button>
  );
}

function Flow({ t }: { t: Strings }) {
  return (
    <Container header={<Header variant="h2">{t.flowTitle}</Header>} data-testid="flow">
      <ColumnLayout columns={3} variant="text-grid" minColumnWidth={220}>
        {t.flow.map(([header, details], i) => (
          <SpaceBetween size="xxs" key={header}>
            <Box variant="awsui-key-label">{`${i + 1}. ${header}`}</Box>
            <Box color="text-body-secondary">{details}</Box>
          </SpaceBetween>
        ))}
      </ColumnLayout>
    </Container>
  );
}

function ForDevelopers({ demo, trial, t }: { demo: Demo; trial: DemoTrial; t: Strings }) {
  const commands = [
    `# ${t.devSealComment}`,
    `git clone ${demo.repo}.git && cd sugarpill`,
    'npm install && npm run build',
    trial.sealCommand,
    '',
    `# ${t.devTallyComment}`,
    `node dist/cli.js tally ${trial.file} ${trial.ballotsFile.split('/').pop()}`,
  ].join('\n');
  return (
    <Container
      data-testid="developers"
      header={
        <Header variant="h2" description={t.devDesc}>
          {t.devTitle}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <div className="command">
          <Box variant="pre" fontSize="body-s">
            {commands}
          </Box>
        </div>
        <Box variant="p" color="text-body-secondary">
          {t.devMore}{' '}
          <Link href={`${demo.repo}#readme`} external>
            {t.devReadme}
          </Link>
        </Box>
      </SpaceBetween>
    </Container>
  );
}

function Footer({ demo, t }: { demo: Demo; t: Strings }) {
  return (
    <Box padding={{ vertical: 'l' }} color="text-body-secondary" fontSize="body-s" data-testid="footer">
      <SpaceBetween size="xxs">
        <span>{t.footerFiction}</span>
        {demo.commit && (
          <span>
            {t.footerBuilt}{' '}
            <Link href={`${demo.repo}/commit/${demo.commit}`} external fontSize="body-s">
              {demo.commit}
            </Link>
          </span>
        )}
      </SpaceBetween>
    </Box>
  );
}
