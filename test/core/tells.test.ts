import { describe, expect, it } from 'vitest';
import { detectTells } from '../../src/core';
import type { TellCode } from '../../src/core';

/** Codes flagged when only the treatment answer has the text and both answers are the same length. */
const tellsFor = (text: string): TellCode[] =>
  detectTells([{ treatment: text, placebo: '가'.repeat(Math.max(1, text.trim().length)) }])
    .map((t) => t.code)
    .filter((c) => c !== 'length');

describe('detectTells: Korean answers', () => {
  const citations = [
    '출처: 인사 규정 4.2',
    '참고 : 사내 위키',
    '근거：복리후생 지침',
    '취업규칙 제5조에 따라 연차는 15일입니다.',
    '제 3 항을 보세요.',
    '같은 조 2항에서 정합니다.',
    '규정에 따르면 30일 안에 제출해야 합니다.',
    '핸드북에 의하면 가능합니다.',
  ];
  for (const text of citations) {
    it(`citation: ${text}`, () => expect(tellsFor(text)).toContain('citations'));
  }

  const selfReference = [
    'AI로서 확답드리기 어렵습니다.',
    '인공지능으로서 말씀드리면',
    '저는 AI 어시스턴트라서 회사 규정을 모릅니다.',
    '저는 대규모 언어 모델입니다.',
    '해당 내용을 찾을 수 없습니다.',
    '사내 시스템에 접근할 수가 없어요.',
    '접근 권한이 없습니다.',
    '제공된 문서에는 그 내용이 없습니다.',
    '제공해 주신 자료로는 알 수 없습니다.',
    '제가 가진 자료로는 확인이 어렵습니다.',
    'ChatGPT는 이렇게 답합니다.',
  ];
  for (const text of selfReference) {
    it(`self-reference: ${text}`, () => expect(tellsFor(text)).toContain('self-reference'));
  }

  const plain = [
    '연차는 입사 첫해에 15일입니다.',
    '매출은 5조 원으로 늘었습니다.',
    '체크리스트 3항목을 확인하세요.',
    '항공권은 회사 카드로 결제합니다.',
    '팀장님께 먼저 물어보세요.',
  ];
  for (const text of plain) {
    it(`no tell: ${text}`, () => expect(tellsFor(text)).toEqual([]));
  }

  it('flags a Korean arm that cites its sources against one that does not', () => {
    const pairs = Array.from({ length: 5 }, (_, i) => ({
      treatment: `취업규칙 제${i + 1}조에 따르면 신청서를 내야 합니다.`,
      placebo: '보통은 담당 부서에 신청서를 내면 됩니다. 확인해 보세요.',
    }));
    expect(detectTells(pairs).map((t) => t.code)).toEqual(['citations']);
  });

  it('English patterns still work next to Hangul', () => {
    expect(tellsFor('자세한 내용은 https://intranet.example 참조')).toContain('links');
    expect(tellsFor('according to the 인사 규정, yes')).toContain('citations');
  });
});
