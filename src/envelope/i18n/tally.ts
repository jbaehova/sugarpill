// Strings for the Count votes (tally) screen. Accessed as t.tally.*.
import type { TellCode, Verdict, WarningCode } from '../../core';

/** Arguments for verdict sub-lines. */
export interface VerdictArgs {
  /** Treatment (real AI) label. */
  T: string;
  /** Placebo (sugar pill) label. */
  P: string;
  /** Decisive votes so far. */
  have: number;
  /** Decisive votes needed for a verdict. */
  need: number;
}

export const en = {
  // Input
  title: 'Count votes',
  help: 'Paste everything people sent back. Whole chat logs are fine: only ballot codes are read.',
  ballotsLabel: 'Ballots',
  ballotsHint: 'Each ballot is a line starting with SP1. or SP2. Duplicates and other trials are skipped.',
  placeholder: 'Paste ballots or a whole chat here…\nSP2.3f9a2c.k7xq.abtnab.a-u---.x4',
  revealCode: 'Reveal code',
  revealCodeHelp: 'This trial is sealed. Enter the code the creator saved when sealing it.',
  count: 'Count',
  wrongCode: 'That reveal code does not open this trial.',
  needCode: 'Enter the reveal code you got when you sealed this trial.',
  noBallots: 'No ballot codes for this trial were found in the text.',
  rejected: (n: number) => `${n} code(s) rejected`,
  duplicates: (n: number) => `${n} duplicate(s) ignored`,

  info: 'Info',

  // Verdict
  verdictTitle: 'Verdict',
  verdictHead: {
    treatment: (T: string) => `${T} beats the sugar pill`,
    placebo: (_T: string) => 'The sugar pill wins',
    'cant-tell': (_T: string) => 'Can’t tell them apart',
    'not-enough': (_T: string) => 'Not enough votes yet',
  } satisfies Record<Verdict, (T: string) => string>,
  verdictSub: {
    treatment: (a: VerdictArgs) => `Voters preferred ${a.T} over ${a.P} by more than chance would explain.`,
    placebo: (a: VerdictArgs) => `Voters preferred the cheap plain model (${a.P}) by more than chance would explain.`,
    'cant-tell': (_a: VerdictArgs) => 'The difference is within what chance alone could produce.',
    'not-enough': (a: VerdictArgs) => `A verdict needs at least ${a.need} decisive votes; there are ${a.have}.`,
  } satisfies Record<Verdict, (a: VerdictArgs) => string>,
  effect: 'Effect',
  effectHelp: 'Share of decisive votes that went to the real AI, minus 50%. 0 means no preference.',
  range: '95% range',
  rangeValue: (lo: string, hi: string) => `${lo} to ${hi}`,
  method: {
    anytime: 'anytime-valid: stays correct however often you count',
    'two-way-bootstrap': 'resampling questions and voters',
  } satisfies Record<'anytime' | 'two-way-bootstrap', string>,
  pValue: 'p-value',
  pValueHelp: 'Anytime-valid: you can count as often as you like without inflating it.',
  chartLabel: 'Real AI share of decisive votes, with its 95% range',
  chartCategory: 'Decisive votes',
  chartNoDiff: '50% = no difference',
  chartLow: '95% range, low end',
  chartHigh: '95% range, high end',

  // Vote counts
  votesTitle: 'Votes',
  ballots: 'Ballots',
  decisive: 'Decisive votes',
  bothFine: 'Both fine',
  neither: 'Neither usable',

  // Usable answers and cost
  usableTitle: 'Usable answers',
  usableHelp:
    'Picking an answer counts it as usable, "both fine" counts both and "neither usable" counts neither. The answer that lost a pick may or may not be usable, so each share is a range.',
  costPerUsableTitle: 'Cost per usable answer',
  costPerUsableHeadline: (T: string, tCost: string, P: string, pCost: string) =>
    `1 usable answer costs ${tCost} with ${T} vs ${pCost} with ${P}`,
  orMore: (x: string) => `${x} or more`,
  usableShare: (range: string) => `${range} of answers usable`,
  costMultiple: (x: string) => `${x}× the price per answer of the sugar pill`,
  latencyMultiple: (x: string) => `${x}× the response time of the sugar pill`,
  priceLabel: 'Price per answer',
  latencyLabel: 'Response time',
  predictionLabel: 'Prediction',
  predicted: (p: number, n: number, a: number) => `Creator predicted ${p} of ${n} wins · actual ${a}`,

  // Blinding
  blindingTitle: 'Blinding check',
  blindingHelp:
    'After voting, each voter guessed which answer came from the real AI on a few questions. If they can tell, their picks may reflect expectations rather than quality.',
  blindingStatus: {
    broken: 'Blinding broken',
    held: 'Blinding held',
    'too-few': 'Blinding unclear: too few guesses',
  } satisfies Record<'broken' | 'held' | 'too-few', string>,
  blindingMeaning: {
    broken: (T: string) =>
      `Voters guessed which answer came from ${T} more often than chance. Treat the verdict with caution.`,
    held: (_T: string) => 'Voters could not reliably tell which answer was which.',
    'too-few': (_T: string) => 'Not enough guesses to judge whether voters could tell the answers apart.',
  } satisfies Record<'broken' | 'held' | 'too-few', (T: string) => string>,
  guessedRight: 'Guessed right',
  guessedRightValue: (c: number, n: number, p: string) => `${c} of ${n} (${p})`,
  blindingIndex: 'Blinding index',
  blindingIndexHelp: '0 = voters could not tell, 1 = they always knew, below 0 = they guessed the opposite.',
  guesses: 'Guesses',
  guessesValue: (named: number, unsure: number, need: number) =>
    `${named} named · ${unsure} unsure (judged from ${need})`,
  noGuesses: 'No guesses yet. Ballots from older envelopes (SP1.) carry no guesses.',

  // Style tells
  tellsTitle: 'Style differences can give the answers away',
  tellsNone: 'No obvious style differences between the two systems’ answers.',
  tellsHint: 'Voters may recognize the real AI by its style. Consider asking the sugar pill to answer in the same format.',
  tellLength: (T: string, ratio: string, longer: boolean, tLen: number, pLen: number) =>
    `Length: ${T} answers are ${ratio}× ${longer ? 'longer' : 'shorter'} (median ${tLen} vs ${pLen} characters)`,
  tellName: {
    length: 'Length',
    formatting: 'Formatting (lists, bold, headings, tables)',
    citations: 'Source references ("[1]", "section 5.1")',
    links: 'Links',
    'self-reference': 'Talks about itself or its documents',
  } satisfies Record<TellCode, string>,
  tellShares: (name: string, tShare: string, T: string, pShare: string, P: string) =>
    `${name}: ${tShare} of ${T} answers vs ${pShare} of ${P}`,

  // Warnings
  warningsTitle: 'Notes',
  warnings: {
    unblinded:
      'Voters could often tell which answer came from which system, so their picks may reflect expectations rather than quality.',
    'style-tells': 'The two systems answer in noticeably different styles, which can give them away.',
    'few-votes': 'Few decisive votes: a few more ballots can change the result a lot.',
    clustered:
      'Several people judged the same questions. The range also resamples questions and voters and keeps the wider result.',
    'many-neither': 'Many votes said neither answer was usable.',
    'few-items': 'Fewer than 5 questions: this says little about the system in general.',
  } satisfies Record<WarningCode, string>,

  // Per question
  itemsTitle: 'Question by question',
  colQuestion: 'Question',
  colWinner: 'Winner',
  tooClose: 'Too close',
  leans: (who: string) => `leans ${who}`,
  noVotes: 'No votes',

  // Share
  shareTitle: 'Share',
  shareHelp: 'A plain-text summary you can paste into chat or email.',
  shareHeading: (title: string) => `🍬 sugarpill result: "${title}"`,
  shareVerdict: 'Verdict',
  shareBallots: (n: number) => `${n} ballots`,
  shareEffect: (eff: string, range: string, method: string) => `Effect: ${eff} (95% range ${range}, ${method})`,
  shareMethod: {
    anytime: 'anytime-valid',
    'two-way-bootstrap': 'resampling questions and voters',
  } satisfies Record<'anytime' | 'two-way-bootstrap', string>,
  shareUsable: (t: string, p: string) => `Usable answers: 💊 ${t} · 🍬 ${p}`,
  shareCostPerUsable: (t: string, p: string) => `1 usable answer: 💊 ${t} · 🍬 ${p}`,
  shareBlinding: (status: string, detail: string) => `🙈 ${status}${detail ? ` (${detail})` : ''}`,
  shareGuessed: (p: string) => `voters guessed right ${p}`,
  shareItems: 'Per question',
  shareItemsLegend: '(▫️ = too close)',
  sharePred: (p: number, n: number, a: number) => `Predicted ${p}/${n} wins · actual ${a}`,
  shareFooter: 'Run your own blind trial: sugarpill',
  copyShare: 'Copy summary',
};

export const ko: typeof en = {
  title: '개표',
  help: '사람들이 보낸 걸 전부 붙여넣으세요. 대화방 내용을 통째로 넣어도 투표 코드만 읽습니다.',
  ballotsLabel: '투표',
  ballotsHint: '투표 코드는 SP1. 또는 SP2.로 시작합니다. 중복과 다른 시험의 코드는 건너뜁니다.',
  placeholder: '여기에 투표나 대화 내용을 붙여넣기…\nSP2.3f9a2c.k7xq.abtnab.a-u---.x4',
  revealCode: '공개 코드',
  revealCodeHelp: '봉인된 시험입니다. 만든 사람이 봉인할 때 저장한 코드를 넣으세요.',
  count: '개표하기',
  wrongCode: '이 시험의 공개 코드가 아닙니다.',
  needCode: '시험을 봉인할 때 받은 공개 코드를 입력하세요.',
  noBallots: '이 시험의 투표 코드를 찾지 못했습니다.',
  rejected: (n: number) => `코드 ${n}개 거부됨`,
  duplicates: (n: number) => `중복 ${n}개 무시됨`,

  info: '정보',

  verdictTitle: '판정',
  verdictHead: {
    treatment: (T: string) => `${T}, 설탕 알약보다 낫다`,
    placebo: (_T: string) => '설탕 알약이 이겼다',
    'cant-tell': (_T: string) => '구분이 안 된다',
    'not-enough': (_T: string) => '아직 표가 부족하다',
  },
  verdictSub: {
    treatment: (a: VerdictArgs) => `투표자들이 ${a.P}보다 ${a.T}를 더 골랐고, 그 차이는 우연으로 설명되는 수준보다 큽니다.`,
    placebo: (a: VerdictArgs) => `투표자들이 싼 범용 모델(${a.P})을 더 골랐고, 그 차이는 우연으로 설명되는 수준보다 큽니다.`,
    'cant-tell': (_a: VerdictArgs) => '차이가 우연으로도 나올 수 있는 범위 안입니다.',
    'not-enough': (a: VerdictArgs) => `판정하려면 승부가 갈린 표가 최소 ${a.need}표 필요합니다. 지금 ${a.have}표입니다.`,
  },
  effect: '효과',
  effectHelp: '승부가 갈린 표 중 진짜 AI가 받은 비율에서 50%를 뺀 값입니다. 0이면 선호 차이가 없다는 뜻입니다.',
  range: '95% 범위',
  rangeValue: (lo: string, hi: string) => `${lo} ~ ${hi}`,
  method: {
    anytime: '언제 봐도 유효: 몇 번을 개표해도 틀어지지 않음',
    'two-way-bootstrap': '질문과 투표자를 함께 재표본',
  },
  pValue: 'p값',
  pValueHelp: '언제 봐도 유효한 p값입니다. 몇 번을 개표해도 부풀려지지 않습니다.',
  chartLabel: '승부가 갈린 표 중 진짜 AI 비율과 95% 범위',
  chartCategory: '승부가 갈린 표',
  chartNoDiff: '50% = 차이 없음',
  chartLow: '95% 범위 아래쪽',
  chartHigh: '95% 범위 위쪽',

  votesTitle: '표',
  ballots: '투표 수',
  decisive: '승부가 갈린 표',
  bothFine: '둘 다 괜찮음',
  neither: '둘 다 못 씀',

  usableTitle: '쓸 수 있는 답',
  usableHelp:
    '한쪽을 고르면 그 답은 쓸 수 있는 것으로, "둘 다 괜찮음"은 둘 다, "둘 다 못 씀"은 둘 다 못 쓰는 것으로 셉니다. 선택받지 못한 답은 쓸 수 있는지 알 수 없어서 비율을 범위로 보여줍니다.',
  costPerUsableTitle: '쓸 수 있는 답 한 건당 비용',
  costPerUsableHeadline: (T: string, tCost: string, P: string, pCost: string) =>
    `쓸 수 있는 답 한 건에 ${T}는 ${tCost}, ${P}는 ${pCost}`,
  orMore: (x: string) => `${x} 이상`,
  usableShare: (range: string) => `답의 ${range} 사용 가능`,
  costMultiple: (x: string) => `답 한 건 가격이 설탕 알약의 ${x}배`,
  latencyMultiple: (x: string) => `응답 시간이 설탕 알약의 ${x}배`,
  priceLabel: '답 한 건 가격',
  latencyLabel: '응답 시간',
  predictionLabel: '예상',
  predicted: (p: number, n: number, a: number) => `만든 사람의 예상: ${n}개 중 ${p}승 · 실제 ${a}승`,

  blindingTitle: '눈가림 확인',
  blindingHelp:
    '투표가 끝난 뒤 투표자에게 몇 문항에서 어느 답이 진짜 AI였을지 맞혀 보게 했습니다. 맞힐 수 있다면 선택이 품질이 아니라 기대를 반영했을 수 있습니다.',
  blindingStatus: {
    broken: '눈가림 깨짐',
    held: '눈가림 유지',
    'too-few': '눈가림 판단 불가: 추측이 부족함',
  },
  blindingMeaning: {
    broken: (T: string) => `투표자들이 어느 답이 ${T}인지 우연보다 자주 맞혔습니다. 판정을 조심해서 해석하세요.`,
    held: (_T: string) => '투표자들은 어느 답이 어느 쪽인지 확실히 구분하지 못했습니다.',
    'too-few': (_T: string) => '투표자들이 답을 구분할 수 있었는지 판단하기에는 추측이 부족합니다.',
  },
  guessedRight: '맞힌 비율',
  guessedRightValue: (c: number, n: number, p: string) => `${n}번 중 ${c}번 (${p})`,
  blindingIndex: '눈가림 지수',
  blindingIndexHelp: '0이면 구분하지 못함, 1이면 항상 알아봄, 0보다 작으면 반대로 짐작함을 뜻합니다.',
  guesses: '추측',
  guessesValue: (named: number, unsure: number, need: number) =>
    `지목 ${named}번 · 모르겠음 ${unsure}번 (${need}번부터 판단)`,
  noGuesses: '아직 추측이 없습니다. 이전 봉투의 투표 코드(SP1.)에는 추측이 들어 있지 않습니다.',

  tellsTitle: '답의 스타일 차이로 어느 쪽인지 드러날 수 있습니다',
  tellsNone: '두 시스템의 답 사이에 눈에 띄는 스타일 차이는 없습니다.',
  tellsHint: '투표자가 스타일만 보고 진짜 AI를 알아볼 수 있습니다. 설탕 알약에게도 같은 형식으로 답하게 하는 것을 검토하세요.',
  tellLength: (T: string, ratio: string, longer: boolean, tLen: number, pLen: number) =>
    `길이: ${T}의 답이 ${ratio}배 ${longer ? '깁니다' : '짧습니다'} (중앙값 ${tLen}자 대 ${pLen}자)`,
  tellName: {
    length: '길이',
    formatting: '서식 (목록, 굵은 글씨, 제목, 표)',
    citations: '출처 표기 ("[1]", "5.1항")',
    links: '링크',
    'self-reference': '자기 자신이나 문서를 언급함',
  },
  tellShares: (name: string, tShare: string, T: string, pShare: string, P: string) =>
    `${name}: ${T} 답의 ${tShare}, ${P} 답의 ${pShare}`,

  warningsTitle: '참고',
  warnings: {
    unblinded: '투표자들이 어느 답이 어느 시스템인지 자주 알아봤습니다. 선택이 품질이 아니라 기대를 반영했을 수 있습니다.',
    'style-tells': '두 시스템의 답 스타일이 눈에 띄게 달라서 어느 쪽인지 드러날 수 있습니다.',
    'few-votes': '승부가 갈린 표가 적습니다. 몇 표만 더 들어와도 결과가 크게 바뀔 수 있습니다.',
    clustered: '여러 사람이 같은 질문을 채점했습니다. 범위는 질문과 투표자를 함께 재표본한 결과와 비교해 더 넓은 쪽을 씁니다.',
    'many-neither': '둘 다 못 쓴다는 표가 많습니다.',
    'few-items': '질문이 5개 미만이라 시스템 전체에 대해서는 말해주는 게 적습니다.',
  },

  itemsTitle: '질문별 결과',
  colQuestion: '질문',
  colWinner: '승자',
  tooClose: '판단 보류',
  leans: (who: string) => `${who} 쪽으로 기울어짐`,
  noVotes: '표 없음',

  shareTitle: '공유',
  shareHelp: '대화방이나 메일에 붙여넣을 수 있는 요약입니다.',
  shareHeading: (title: string) => `🍬 sugarpill 결과: "${title}"`,
  shareVerdict: '판정',
  shareBallots: (n: number) => `${n}명 투표`,
  shareEffect: (eff: string, range: string, method: string) => `효과: ${eff} (95% 범위 ${range}, ${method})`,
  shareMethod: {
    anytime: '언제 봐도 유효',
    'two-way-bootstrap': '질문·투표자 재표본',
  },
  shareUsable: (t: string, p: string) => `쓸 수 있는 답: 💊 ${t} · 🍬 ${p}`,
  shareCostPerUsable: (t: string, p: string) => `쓸 수 있는 답 한 건: 💊 ${t} · 🍬 ${p}`,
  shareBlinding: (status: string, detail: string) => `🙈 ${status}${detail ? ` (${detail})` : ''}`,
  shareGuessed: (p: string) => `투표자 정답률 ${p}`,
  shareItems: '질문별',
  shareItemsLegend: '(▫️ = 판단 보류)',
  sharePred: (p: number, n: number, a: number) => `예상 ${n}개 중 ${p}승 · 실제 ${a}승`,
  shareFooter: '직접 눈가림 시험 해보기: sugarpill',
  copyShare: '요약 복사',
};
