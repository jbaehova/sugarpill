import type { Tell, TellCode } from './types';

type FeatureCode = Exclude<TellCode, 'length'>;

/**
 * Patterns that make an answer recognizable. An answer "has" a feature if any pattern matches.
 * English and Korean. Korean patterns never use \b: JavaScript treats Hangul as a non-word
 * character, so \b next to Hangul does not mark a word edge. (English patterns still work next to
 * Hangul, as in "ChatGPT는", for the same reason.)
 */
const FEATURES: { code: FeatureCode; patterns: RegExp[] }[] = [
  {
    code: 'formatting',
    patterns: [
      /^\s{0,3}(?:[-*+]|\d{1,2}[.)])\s+\S/m, // list items
      /\*\*[^*\n]+\*\*|__[^_\n]+__/, // bold
      /^\s{0,3}#{1,6}\s+\S/m, // headings
      /`[^`\n]+`/, // inline code
      /^\s*\|.*\|\s*$/m, // table rows
    ],
  },
  {
    code: 'citations',
    patterns: [
      /\[\d{1,3}\]/, // [1]
      /\b(?:sources?|references?)\s*:/i,
      /\b(?:section|sec\.|article|clause|chapter|policy)\s*\d+(?:\.\d+)*/i,
      /§\s*\d/,
      /\baccording to (?:the|our|your)\b/i,
      /(?:출처|참고|참조|근거)\s*[:：]/, // 출처: 인사 규정
      /제\s*\d+\s*(?:조|항|장|절)/, // 제5조, 제 3 항
      /\d+\s*항(?!목|공)/, // 3항 (not 항목 "item" or 항공 "aviation")
      /에\s*(?:따르면|의하면)/, // 규정에 따르면, 핸드북에 의하면
    ],
  },
  {
    code: 'links',
    patterns: [/\bhttps?:\/\/\S+/i, /\bwww\.\S+/i],
  },
  {
    code: 'self-reference',
    patterns: [
      /\bas an ai\b/i,
      /\b(?:large )?language model\b/i,
      /\bI (?:don't|do not|can't|cannot|couldn't|could not) (?:have access|access|find)\b/i,
      /\b(?:documents?|knowledge base|sources?|files?) (?:I have|I can|available to me|you provided|provided to me)\b/i,
      /\b(?:ChatGPT|GPT-\d|Claude|Gemini|Llama|Copilot|Mistral)\b/,
      /(?:AI|인공지능|언어\s*모델)\s*(?:으로서|로서)/i, // AI로서, 인공지능으로서
      /저는\s*(?:AI|인공지능|언어\s*모델|챗봇)/i, // 저는 AI 어시스턴트라서
      /언어\s*모델/, // 대규모 언어 모델
      /(?:찾을|접근할|확인할)\s*수\s*(?:가\s*)?없/, // 찾을 수 없습니다, 접근할 수가 없어요
      /접근\s*권한이\s*없/, // 접근 권한이 없습니다
      /제공(?:된|하신|해\s*주신)\s*(?:문서|자료|파일|정보)/, // 제공된 문서에는
      /제가\s*(?:가진|가지고\s*있는|보유한|참고한|학습한|접근할\s*수\s*있는)\s*(?:자료|문서|정보|데이터|파일)/, // 제가 가진 자료로는
    ],
  },
];

/** Median-length ratio at or above which length is a tell. */
const LENGTH_RATIO = 1.5;
/** Difference in feature share at or above which a feature is a tell: 2/5 = 0.4, compared in integers. */
const SHARE_GAP = { num: 2, den: 5 };

/**
 * Compare the style of the two arms' answers and return the differences that could
 * let voters tell them apart (blinding risks). Flags:
 *   length:   median length ratio >= 1.5 (either direction)
 *   others:   share of answers with the feature differs by >= 0.4
 * Works on a draft (before sealing) or on a trial + mapping.
 */
export function detectTells(pairs: { treatment: string; placebo: string }[]): Tell[] {
  if (pairs.length === 0) return [];
  const tells: Tell[] = [];

  const tLen = median(pairs.map((p) => p.treatment.trim().length));
  const pLen = median(pairs.map((p) => p.placebo.trim().length));
  if (tLen > 0 && pLen > 0 && Math.max(tLen, pLen) / Math.min(tLen, pLen) >= LENGTH_RATIO) {
    tells.push({ code: 'length', treatment: tLen, placebo: pLen });
  }

  for (const { code, patterns } of FEATURES) {
    const has = (text: string) => patterns.some((re) => re.test(text));
    const tCount = pairs.filter((p) => has(p.treatment)).length;
    const pCount = pairs.filter((p) => has(p.placebo)).length;
    // |t/n - p/n| >= 2/5  <=>  5·|t - p| >= 2·n, exact in integers (no 0.39999999999999997).
    if (Math.abs(tCount - pCount) * SHARE_GAP.den >= pairs.length * SHARE_GAP.num) {
      tells.push({ code, treatment: tCount / pairs.length, placebo: pCount / pairs.length });
    }
  }
  return tells;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
