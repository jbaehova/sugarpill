import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { ReactNode } from 'react';
import type { Side, TrialItem } from '../../../core';
import { AnswerBody } from '../../components/AnswerBody';
import { useT } from '../../i18n';

/**
 * The two answers side by side (stacked on narrow screens), in the voter's own
 * left/right order. Both cards are identical apart from their number, so nothing
 * but the content can hint at the source.
 */
export function AnswerPair({
  item,
  first,
  footer,
}: {
  item: TrialItem;
  /** Side shown as answer 1; the other side is answer 2. */
  first: Side;
  footer: (side: Side, num: 1 | 2) => ReactNode;
}) {
  const { t } = useT();
  const second: Side = first === 'A' ? 'B' : 'A';
  const card = (side: Side, num: 1 | 2) => (
    <div data-testid={`answer-${num}`} style={{ height: '100%' }}>
      <Container fitHeight header={<Header variant="h2">{t.voter.answer(num)}</Header>} footer={footer(side, num)}>
        <AnswerBody text={item.answers[side]} />
      </Container>
    </div>
  );
  return (
    <ColumnLayout columns={2} minColumnWidth={280}>
      {card(first, 1)}
      {card(second, 2)}
    </ColumnLayout>
  );
}
