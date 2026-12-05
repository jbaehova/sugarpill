import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, { type StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';
import type { ReactNode } from 'react';

interface SectionProps {
  /** The section's heading. Leave it out for a section that needs none. */
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  info?: ReactNode;
  counter?: string;
  children?: ReactNode;
  /** Passed on to the section element: test ids and state for the browser tests. */
  [data: `data-${string}`]: string | undefined;
}

/**
 * One part of a screen: a hairline, a heading, the content. The envelope uses this where Cloudscape
 * would use a Container, so that a screen reads as one page and not as a stack of boxes.
 */
export function Section({ title, description, actions, info, counter, children, ...data }: SectionProps) {
  return (
    <section className="sp-section" {...data}>
      <SpaceBetween size="m">
        {title !== undefined && (
          <Header variant="h2" description={description} actions={actions} info={info} counter={counter}>
            {title}
          </Header>
        )}
        {children}
      </SpaceBetween>
    </section>
  );
}

/**
 * Something to know, said in a line: a status mark, the point, and under it what follows from it.
 * The envelope uses this where Cloudscape would use an Alert, and keeps the Alert's box for the
 * few things a person must not miss.
 */
export function Note({
  type,
  header,
  children,
  ...data
}: {
  type: StatusIndicatorProps.Type;
  header: ReactNode;
  children?: ReactNode;
  [data: `data-${string}`]: string | undefined;
}) {
  return (
    <div className="sp-note" {...data}>
      <StatusIndicator type={type} />
      <div>
        <Box>{header}</Box>
        {children !== undefined && <div className="sp-note-body">{children}</div>}
      </div>
    </div>
  );
}

/** The key that does the same as the button it is shown in. */
export function Key({ children }: { children: string }) {
  return (
    <span className="sp-key" aria-hidden="true">
      {children}
    </span>
  );
}
