import { applyTheme } from '@cloudscape-design/components/theming';

const INK = '#111111';
const INK_SOFT = '#33373d';
const WASH = '#f4f4f6';
const LINE = '#b4b4bb';

/**
 * Cloudscape in black ink on white paper, like the landing page: no blue. Buttons, links, checked
 * controls and focused fields are ink. Status colors (green, red, amber) stay, because they carry
 * meaning. The envelope is always light: it never follows the system's dark setting.
 */
export function applyInkTheme(): void {
  applyTheme({
    theme: {
      tokens: {
        colorBackgroundButtonPrimaryDefault: INK,
        colorBackgroundButtonPrimaryHover: INK_SOFT,
        colorBackgroundButtonPrimaryActive: '#000000',
        colorBorderButtonPrimaryDefault: INK,
        colorBorderButtonPrimaryHover: INK_SOFT,
        colorBorderButtonPrimaryActive: '#000000',
        colorTextButtonPrimaryDefault: '#ffffff',
        colorTextButtonPrimaryHover: '#ffffff',
        colorTextButtonPrimaryActive: '#ffffff',

        colorBackgroundButtonNormalDefault: '#ffffff',
        colorBackgroundButtonNormalHover: WASH,
        colorBackgroundButtonNormalActive: '#e9e9ed',
        colorBorderButtonNormalDefault: LINE,
        colorBorderButtonNormalHover: INK,
        colorBorderButtonNormalActive: INK,
        colorTextButtonNormalDefault: INK,
        colorTextButtonNormalHover: INK,
        colorTextButtonNormalActive: INK,

        colorBackgroundButtonLinkHover: WASH,
        colorBackgroundButtonLinkActive: '#e9e9ed',
        colorTextButtonLinkDefault: INK,
        colorTextButtonLinkHover: INK,
        colorTextButtonLinkActive: INK,
        colorTextLinkButtonNormalDefault: INK,
        colorTextLinkButtonNormalHover: INK,
        colorTextLinkButtonNormalActive: INK,
        colorTextButtonInlineIconDefault: INK,
        colorTextButtonInlineIconHover: INK_SOFT,
        colorTextButtonInlineLinkHover: INK_SOFT,

        colorTextLinkDefault: INK,
        colorTextLinkHover: INK_SOFT,
        colorTextLinkInfoDefault: INK,
        colorTextLinkInfoHover: INK_SOFT,
        colorTextLinkDecorationDefault: LINE,
        colorTextLinkDecorationHover: INK,
        colorTextAccent: INK,

        colorBackgroundControlChecked: INK,
        colorBorderInputFocused: INK,
        colorBorderItemFocused: INK,
        colorBorderItemSelected: INK,
        colorBackgroundItemSelected: WASH,
        colorBackgroundProgressBarValueDefault: INK,
      },
    },
  });
}
