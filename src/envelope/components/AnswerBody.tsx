import TextContent from '@cloudscape-design/components/text-content';
import { useMemo } from 'react';
import { renderMarkdown } from '../markdown';

/**
 * Renders an answer's markdown through the one shared renderer (raw HTML escaped,
 * unsafe links blocked, images replaced by alt text), styled by Cloudscape TextContent.
 * Both arms go through this exact component so formatting never hints at the source.
 */
export function AnswerBody({ text }: { text: string }) {
  const html = useMemo(() => renderMarkdown(text), [text]);
  return (
    <TextContent>
      <div className="answer-body" dangerouslySetInnerHTML={{ __html: html }} />
    </TextContent>
  );
}
