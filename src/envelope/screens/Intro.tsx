import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TextContent from '@cloudscape-design/components/text-content';
import { GUESS_ITEMS } from '../../core';
import type { Trial } from '../../core';
import { useT } from '../i18n';
import { navigate } from '../route';
import { nextStep, type Voter } from '../voter';

export function IntroScreen({ trial, voter }: { trial: Trial; voter: Voter }) {
  const { t } = useT();
  const n = trial.items.length;
  // ~40 s per question plus ~15 s per blinding check.
  const minutes = Math.max(1, Math.round((n * 40 + Math.min(GUESS_ITEMS, n) * 15) / 60));
  const started = voter.answered > 0 && !voter.complete;

  const primary = voter.complete ? (
    <Button variant="primary" data-testid="see-ballot" onClick={() => navigate('done')}>
      {t.voter.seeMyBallot}
    </Button>
  ) : (
    <Button variant="primary" data-testid="start-vote" onClick={() => navigate(nextStep(voter))}>
      {voter.votingDone ? t.voter.resumeGuess : started ? t.voter.resume(voter.answered, n) : t.voter.start}
    </Button>
  );

  return (
    <div data-testid="screen-intro">
      <ContentLayout
        header={
          <Header
            variant="h1"
            description={t.voter.introKicker}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button href="#tally" data-testid="go-tally">
                  {t.common.navTally}
                </Button>
                {primary}
              </SpaceBetween>
            }
          >
            <span data-testid="trial-title">{trial.title}</span>
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Container>
            <KeyValuePairs
              columns={3}
              items={[
                { label: t.voter.introItems, value: t.voter.introItemsValue(n) },
                { label: t.voter.introTime, value: t.voter.introTimeValue(minutes) },
                {
                  label: t.voter.introFingerprint,
                  value: (
                    <Box variant="code" display="inline">
                      #{trial.fingerprint.slice(0, 8)}
                    </Box>
                  ),
                },
              ]}
            />
          </Container>
          <Container header={<Header variant="h2">{t.voter.introHowTitle}</Header>}>
            <TextContent>
              <ol>
                <li>{t.voter.introHow1(trial.treatment.label, trial.placebo.label)}</li>
                <li>{t.voter.introHow2}</li>
                <li>{t.voter.introHow3}</li>
              </ol>
            </TextContent>
          </Container>
        </SpaceBetween>
      </ContentLayout>
    </div>
  );
}
