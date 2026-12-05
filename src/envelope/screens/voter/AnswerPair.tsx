import Box from '@cloudscape-design/components/box';
import type { ReactNode } from 'react';
import type { Side, TrialItem } from '../../../core';
import { AnswerBody } from '../../components/AnswerBody';
import { useT } from '../../i18n';

/**
 * The two answers side by side (stacked on narrow screens), in the voter's own
 * left/right order. Both columns are identical apart from their number, so nothing
 * but the content can hint at the source.
 */
export function AnswerPair({
  item,
  first,
  footer,
  progress,
}: {
  item: TrialItem;
  /** Side shown as answer 1; the other side is answer 2. */
  first: Side;
  footer: (side: Side, num: 1 | 2) => ReactNode;
  /** How many questions are answered, drawn as a line above the answers. */
  progress?: { value: number; of: number; label: string };
}) {
  const { t } = useT();
  const second: Side = first === 'A' ? 'B' : 'A';
  const answer = (side: Side, num: 1 | 2) => (
    <div className="sp-answer" data-testid={`answer-${num}`}>
      <Box variant="h3" color="text-body-secondary">
        {t.voter.answer(num)}
      </Box>
      <AnswerBody text={item.answers[side]} />
      <div className="sp-answer-foot">{footer(side, num)}</div>
    </div>
  );
  return (
    <div>
      {progress && (
        <div
          className="sp-progress"
          role="progressbar"
          aria-label={progress.label}
          aria-valuemin={0}
          aria-valuemax={progress.of}
          aria-valuenow={progress.value}
        >
          <span style={{ width: `${(progress.value / progress.of) * 100}%` }} />
        </div>
      )}
      <div className="sp-pair">
        {answer(first, 1)}
        {answer(second, 2)}
      </div>
    </div>
  );
}
