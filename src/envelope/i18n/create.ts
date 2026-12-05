// Strings for the Create screen (making and sealing a new trial).
const fmtRatio = (x: number) => (x >= 10 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ''));
const fmtPct = (x: number) => `${Math.round(x * 100)}%`;

export const en = {
  title: 'Make a trial',
  intro:
    'Put real questions in, with the answer your AI gave and the answer a cheap plain model gave. sugarpill shuffles and seals them into one file you can send to anyone.',
  tryDemo: 'Try a demo trial',

  // Sections
  trialSection: 'Trial',
  trialSectionDesc: 'Voters see the title before they start.',
  armsSection: 'The two AIs',
  armsSectionDesc: 'Names are hidden while people vote and shown when the answers are revealed.',
  settingsSection: 'Settings',
  itemsSection: 'Questions and answers',
  itemsSectionDesc:
    'Use real questions people asked, picked before you saw the answers. Empty rows are ignored.',

  // Fields
  fTitle: 'Title',
  fTitlePh: 'Helpdesk assistant vs. sugar pill',
  fTreatment: '💊 Real AI',
  fTreatmentDesc: 'The system you are testing.',
  fPlacebo: '🍬 Sugar pill',
  fPlaceboDesc: 'A cheap plain model, asked the same questions with no setup.',
  fLabel: 'Name',
  fCost: 'Cost per answer',
  fCostHint: 'Used to compare the cost of one usable answer.',
  optional: 'optional',
  fCurrency: 'Currency',
  fPrediction: 'Your prediction',
  fPredictionHint: (n: number) =>
    `On how many of the ${n} questions will the real AI win? Sealed with the trial and shown next to the result.`,
  fReveal: 'When do voters see which answer was which?',
  fRevealImmediate: 'Right after they vote',
  fRevealImmediateDesc: 'Each voter locks in their answers, then sees which AI wrote what.',
  fRevealCreator: 'Only after I reveal it',
  fRevealCreatorDesc: 'Results stay sealed until you enter a reveal code you get now.',
  fQuestion: 'Question',
  fTreatmentAnswer: '💊 Real AI answer',
  fPlaceboAnswer: '🍬 Sugar pill answer',
  itemHeader: (i: number) => `Question ${i}`,
  addItem: 'Add question',
  removeItem: 'Remove',

  // Import
  importJson: 'Import JSON',
  importJsonHelp: 'An array of {"question", "treatment", "placebo"} objects. Imported rows are added after the filled ones.',
  importApply: 'Import',
  importBad: 'Could not read that JSON. Expected an array of {"question", "treatment", "placebo"} objects.',
  importDone: (n: number) => `Imported ${n} question${n === 1 ? '' : 's'}.`,

  // Validation
  needTitle: 'Give the trial a title.',
  needItems: 'Add at least 2 questions, each with both answers.',
  needAll: 'Fill in the question and both answers, or remove this question.',
  required: 'Required',
  badCost: 'Enter a number of 0 or more.',
  badPrediction: (n: number) => `Enter a whole number from 0 to ${n}.`,
  fixErrors: 'Fix the highlighted fields, then seal again.',

  // Blinding risks (tells)
  tellsHeader: 'Voters may be able to tell the two AIs apart',
  tellsIntro:
    'The answers differ in ways that can give away which AI wrote them. If voters recognize the real AI, the trial measures their expectations, not the answers.',
  tellsHint:
    'Consider editing the answers so they look alike, or ask the sugar pill to answer in the same style. The trial also asks voters to guess, so the result will show whether blinding held.',
  tellLength: (longer: string, shorter: string, ratio: number, a: number, b: number) =>
    `${longer} answers are ${fmtRatio(ratio)}× longer than ${shorter} answers (median ${a} vs ${b} characters).`,
  tellFormatting: (t: string, p: string, a: number, b: number) =>
    `Formatting (lists, bold, headings, tables): ${fmtPct(a)} of ${t} answers vs ${fmtPct(b)} of ${p} answers.`,
  tellCitations: (t: string, p: string, a: number, b: number) =>
    `Source references ("[1]", "section 5.1", "according to the handbook"): ${fmtPct(a)} of ${t} answers vs ${fmtPct(b)} of ${p} answers.`,
  tellLinks: (t: string, p: string, a: number, b: number) =>
    `Links: ${fmtPct(a)} of ${t} answers vs ${fmtPct(b)} of ${p} answers.`,
  tellSelfReference: (t: string, p: string, a: number, b: number) =>
    `Talking about itself or its documents ("as an AI", "in the documents I have"): ${fmtPct(a)} of ${t} answers vs ${fmtPct(b)} of ${p} answers.`,

  // Actions
  seal: 'Seal and download',
  sealing: 'Sealing…',
  defaultTreatment: 'Our AI',
  defaultPlacebo: 'Plain cheap model',

  // Sealed
  sealedTitle: 'Sealed',
  sealedSuccess: (name: string) => `Downloaded ${name}. Send that file to the people who will vote.`,
  sealedSummary: 'Trial file',
  kvFingerprint: 'Fingerprint',
  kvFile: 'File name',
  kvQuestions: 'Questions',
  kvReveal: 'Reveal',
  revealImmediateShort: 'Right after voting',
  revealCreatorShort: 'With your reveal code',
  downloadAgain: 'Download again',
  newDraft: 'Start over',
  sealedRevealCode: 'Reveal code',
  sealedRevealCodeDesc: 'Enter this in “Count votes” to open the results.',
  sealedRevealWarnHeader: 'Save this code now',
  sealedRevealWarn: 'It is not stored anywhere, not even in the file. Without it nobody can see the results.',
  sealedNoVoteHeader: 'Don’t vote on this one yourself',
  sealedNoVote:
    'You have seen the answers. Send the file to colleagues who know the work, then paste the ballots they send back into “Count votes” in the file.',
};

export const ko: typeof en = {
  title: '시험 만들기',
  intro:
    '실제 질문과, 그 질문에 우리 AI가 한 답과 싼 범용 모델이 한 답을 넣으세요. sugarpill이 섞고 봉인해서 누구에게나 보낼 수 있는 파일 하나로 만들어 줍니다.',
  tryDemo: '데모 시험 해보기',

  trialSection: '시험',
  trialSectionDesc: '투표자는 시작하기 전에 제목을 봅니다.',
  armsSection: '비교할 두 AI',
  armsSectionDesc: '투표하는 동안에는 이름이 가려지고, 답이 공개될 때 보입니다.',
  settingsSection: '설정',
  itemsSection: '질문과 답',
  itemsSectionDesc: '사람들이 실제로 물은 질문을, 답을 보기 전에 골라 넣으세요. 빈 줄은 무시됩니다.',

  fTitle: '제목',
  fTitlePh: '사내 헬프데스크 AI vs 설탕 알약',
  fTreatment: '💊 진짜 AI',
  fTreatmentDesc: '시험할 시스템입니다.',
  fPlacebo: '🍬 설탕 알약',
  fPlaceboDesc: '아무 설정 없이 같은 질문을 받은 싼 범용 모델입니다.',
  fLabel: '이름',
  fCost: '답 한 건당 비용',
  fCostHint: '쓸 수 있는 답 한 건당 비용을 비교할 때 씁니다.',
  optional: '선택',
  fCurrency: '통화',
  fPrediction: '내 예상',
  fPredictionHint: (n: number) =>
    `질문 ${n}개 중 몇 개에서 진짜 AI가 이길까요? 시험과 함께 봉인되고 결과 옆에 표시됩니다.`,
  fReveal: '투표자는 언제 어느 답이 어느 AI였는지 알게 되나요?',
  fRevealImmediate: '투표 직후 바로',
  fRevealImmediateDesc: '투표자가 답을 확정하면 어느 AI가 무엇을 썼는지 보여줍니다.',
  fRevealCreator: '내가 공개할 때만',
  fRevealCreatorDesc: '지금 받는 공개 코드를 넣기 전까지 결과가 봉인됩니다.',
  fQuestion: '질문',
  fTreatmentAnswer: '💊 진짜 AI의 답',
  fPlaceboAnswer: '🍬 설탕 알약의 답',
  itemHeader: (i: number) => `질문 ${i}`,
  addItem: '질문 추가',
  removeItem: '삭제',

  importJson: 'JSON 가져오기',
  importJsonHelp: '{"question", "treatment", "placebo"} 객체의 배열입니다. 가져온 질문은 채워진 질문 뒤에 붙습니다.',
  importApply: '가져오기',
  importBad: 'JSON을 읽을 수 없습니다. {"question", "treatment", "placebo"} 객체의 배열이어야 합니다.',
  importDone: (n: number) => `질문 ${n}개를 가져왔습니다.`,

  needTitle: '시험 제목을 넣으세요.',
  needItems: '질문을 2개 이상, 각각 두 답과 함께 넣으세요.',
  needAll: '질문과 두 답을 모두 채우거나, 이 질문을 삭제하세요.',
  required: '필수',
  badCost: '0 이상의 숫자를 넣으세요.',
  badPrediction: (n: number) => `0부터 ${n}까지의 정수를 넣으세요.`,
  fixErrors: '표시된 칸을 고친 뒤 다시 봉인하세요.',

  tellsHeader: '투표자가 두 AI를 구분할 수 있을지도 모릅니다',
  tellsIntro:
    '답의 생김새가 달라서 어느 AI가 썼는지 드러날 수 있습니다. 투표자가 진짜 AI를 알아보면 이 시험은 답이 아니라 기대를 재게 됩니다.',
  tellsHint:
    '답을 비슷한 모양으로 다듬거나, 설탕 알약도 같은 형식으로 답하게 해 보세요. 투표가 끝나면 투표자에게 어느 쪽인지 맞혀 보게 하므로, 결과에서 눈가림이 지켜졌는지 확인할 수 있습니다.',
  tellLength: (longer: string, shorter: string, ratio: number, a: number, b: number) =>
    `${longer}의 답이 ${shorter}의 답보다 ${fmtRatio(ratio)}배 깁니다 (중앙값 ${a}자 vs ${b}자).`,
  tellFormatting: (t: string, p: string, a: number, b: number) =>
    `서식(목록, 굵게, 제목, 표): ${t} 답의 ${fmtPct(a)}, ${p} 답의 ${fmtPct(b)}.`,
  tellCitations: (t: string, p: string, a: number, b: number) =>
    `출처 표기("[1]", "5.1절", "규정집에 따르면"): ${t} 답의 ${fmtPct(a)}, ${p} 답의 ${fmtPct(b)}.`,
  tellLinks: (t: string, p: string, a: number, b: number) => `링크: ${t} 답의 ${fmtPct(a)}, ${p} 답의 ${fmtPct(b)}.`,
  tellSelfReference: (t: string, p: string, a: number, b: number) =>
    `자기 자신이나 문서에 대한 언급("AI로서", "제가 볼 수 있는 문서에서"): ${t} 답의 ${fmtPct(a)}, ${p} 답의 ${fmtPct(b)}.`,

  seal: '봉인하고 내려받기',
  sealing: '봉인 중…',
  defaultTreatment: '우리 AI',
  defaultPlacebo: '싼 범용 모델',

  sealedTitle: '봉인 완료',
  sealedSuccess: (name: string) => `${name} 파일을 내려받았습니다. 투표할 사람들에게 이 파일을 보내세요.`,
  sealedSummary: '시험 파일',
  kvFingerprint: '지문',
  kvFile: '파일 이름',
  kvQuestions: '질문 수',
  kvReveal: '공개 방식',
  revealImmediateShort: '투표 직후',
  revealCreatorShort: '공개 코드로',
  downloadAgain: '다시 내려받기',
  newDraft: '처음부터',
  sealedRevealCode: '공개 코드',
  sealedRevealCodeDesc: '파일의 “개표”에 이 코드를 넣으면 결과가 열립니다.',
  sealedRevealWarnHeader: '지금 이 코드를 저장하세요',
  sealedRevealWarn: '어디에도, 파일 안에도 보관되지 않습니다. 이 코드 없이는 아무도 결과를 볼 수 없습니다.',
  sealedNoVoteHeader: '직접 투표하지는 마세요',
  sealedNoVote:
    '답을 이미 봤습니다. 업무를 아는 동료들에게 파일을 보내고, 돌려받은 투표 코드를 파일 안의 “개표”에 붙여넣으세요.',
};
