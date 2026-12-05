// Strings for the voter flow: Intro, Vote, Guess (blinding check) and Done.
export const en = {
  // Intro
  introKicker: 'Blind trial',
  introItems: 'Questions',
  introItemsValue: (n: number) => `${n}`,
  introTime: 'Time',
  introTimeValue: (min: number) => `About ${min} min`,
  introFingerprint: 'Fingerprint',
  introHowTitle: 'How it works',
  introHow1: (t: string, p: string) =>
    `Each question was answered twice: once by ${t}, once by ${p}, a cheap plain model.`,
  introHow2:
    'Names are hidden and the sides are shuffled for you. Nobody, including you, knows which is which until the end.',
  introHow3: 'Pick the answer you would actually use. At the end you get a short code to send back.',
  start: 'Start',
  resume: (n: number, total: number) => `Resume (${n}/${total})`,
  resumeGuess: 'Continue',
  seeMyBallot: 'See my ballot',

  // Vote
  questionOf: (i: number, n: number) => `Question ${i} of ${n}`,
  progress: (i: number, n: number) => `${i} / ${n}`,
  progressLabel: 'Progress',
  questionLabel: 'Question',
  answer: (n: number) => `Answer ${n}`,
  useThis: 'Use this one',
  bothFine: 'Both are fine',
  neither: 'Neither is usable',
  back: 'Back',
  keysHint: 'Keys: 1 or ← first · 2 or → second · 3 both fine · 4 neither · Backspace back',
  pickedNow: 'Your current pick',

  // Guess (blinding check)
  guessTitle: (label: string) => `Which answer do you think came from ${label}?`,
  guessWhy:
    'A quick check that the test was really blind. If people can tell the answers apart by style, preferences may reflect expectations instead of quality.',
  guessThis: 'This one',
  guessUnsure: "Can't tell",
  guessKeysHint: 'Keys: 1 or ← answer 1 · 2 or → answer 2 · 3 can’t tell · Backspace back',

  // Done
  lockTitle: 'All done. Lock in your answers?',
  lockBody:
    'Next you will see which answer came from which AI. After that your answers can no longer change, so check them now if you want to.',
  lockButton: 'Lock in and reveal',
  doneTitle: 'Your ballot',
  doneSend: 'Copy this and send it to whoever sent you the file. Pasting it into a group chat is fine.',
  copyBallot: 'Copy ballot',
  copySuccess: 'Ballot copied',
  copyError: 'Copy failed. Select the text and copy it yourself.',
  ballotCodeLabel: 'Ballot code',
  ballotCaption: (picked: { t: number; p: number; tie: number; n: number }) =>
    `I picked the real AI ${picked.t}×, the sugar pill ${picked.p}×` +
    (picked.tie ? `, both fine ${picked.tie}×` : '') +
    (picked.n ? `, neither ${picked.n}×` : ''),
  ballotSealedCaption: 'Results stay sealed until the creator reveals them.',
  revealTitle: 'What you picked',
  personal: (p: number, n: number) => `You picked the sugar pill on ${p} of ${n} questions.`,
  personalT: (t: number, n: number) => `You picked the real AI on ${t} of ${n}.`,
  personalGuess: (right: number, asked: number) =>
    `You guessed which answer was the real AI correctly on ${right} of ${asked}.`,
  sealedNote:
    'This trial is sealed: which answer was which stays hidden until the creator enters the reveal code.',
  colQuestion: 'Question',
  colPick: 'You picked',
  colGuess: 'Your guess',
  pickBoth: 'both fine',
  pickNeither: 'neither usable',
  pickSkipped: 'skipped',
  guessRight: 'right',
  guessWrong: 'wrong',
  guessNone: 'can’t tell',
  editBallot: 'Change my answers',
};

export const ko: typeof en = {
  introKicker: '눈가림 시험',
  introItems: '질문',
  introItemsValue: (n: number) => `${n}개`,
  introTime: '소요 시간',
  introTimeValue: (min: number) => `약 ${min}분`,
  introFingerprint: '지문',
  introHowTitle: '진행 방법',
  introHow1: (t: string, p: string) => `각 질문에는 답이 두 개 있습니다. 하나는 ${t}, 하나는 싼 범용 모델인 ${p}의 답입니다.`,
  introHow2: '이름은 가려져 있고 좌우도 사람마다 섞입니다. 끝날 때까지 누구도 어느 쪽인지 모릅니다.',
  introHow3: '실제로 쓸 답을 고르세요. 끝나면 돌려보낼 짧은 코드가 나옵니다.',
  start: '시작',
  resume: (n: number, total: number) => `이어서 하기 (${n}/${total})`,
  resumeGuess: '계속하기',
  seeMyBallot: '내 투표 보기',

  questionOf: (i: number, n: number) => `질문 ${i} / ${n}`,
  progress: (i: number, n: number) => `${i} / ${n}`,
  progressLabel: '진행',
  questionLabel: '질문',
  answer: (n: number) => `답 ${n}`,
  useThis: '이 답을 쓰겠음',
  bothFine: '둘 다 괜찮음',
  neither: '둘 다 못 씀',
  back: '이전',
  keysHint: '키: 1 또는 ← 첫째 · 2 또는 → 둘째 · 3 둘 다 괜찮음 · 4 둘 다 못 씀 · Backspace 이전',
  pickedNow: '지금 고른 답',

  guessTitle: (label: string) => `어느 답이 ${label}의 답이었을 것 같나요?`,
  guessWhy:
    '시험이 정말 눈가림이었는지 확인하는 질문입니다. 말투만 보고 어느 쪽인지 알 수 있다면, 선택이 품질이 아니라 기대를 반영했을 수 있습니다.',
  guessThis: '이 답',
  guessUnsure: '모르겠음',
  guessKeysHint: '키: 1 또는 ← 답 1 · 2 또는 → 답 2 · 3 모르겠음 · Backspace 이전',

  lockTitle: '다 골랐습니다. 답을 확정할까요?',
  lockBody:
    '다음 화면에서 어느 답이 어느 AI였는지 공개됩니다. 공개된 뒤에는 답을 바꿀 수 없으니, 고칠 게 있다면 지금 고치세요.',
  lockButton: '확정하고 공개 보기',
  doneTitle: '내 투표',
  doneSend: '이걸 복사해서 파일을 보낸 사람에게 보내세요. 단톡방에 붙여넣어도 됩니다.',
  copyBallot: '투표 복사',
  copySuccess: '투표를 복사했습니다',
  copyError: '복사하지 못했습니다. 텍스트를 선택해 직접 복사하세요.',
  ballotCodeLabel: '투표 코드',
  ballotCaption: (picked: { t: number; p: number; tie: number; n: number }) =>
    `진짜 AI ${picked.t}번, 설탕 알약 ${picked.p}번 골랐음` +
    (picked.tie ? `, 둘 다 괜찮음 ${picked.tie}번` : '') +
    (picked.n ? `, 둘 다 못 씀 ${picked.n}번` : ''),
  ballotSealedCaption: '결과는 만든 사람이 공개할 때까지 봉인됩니다.',
  revealTitle: '내가 고른 것',
  personal: (p: number, n: number) => `${n}개 질문 중 ${p}번 설탕 알약을 골랐습니다.`,
  personalT: (t: number, n: number) => `진짜 AI는 ${n}개 중 ${t}번 골랐습니다.`,
  personalGuess: (right: number, asked: number) => `어느 쪽이 진짜 AI인지 ${asked}번 중 ${right}번 맞혔습니다.`,
  sealedNote: '봉인된 시험입니다. 만든 사람이 공개 코드를 넣기 전까지 어느 답이 어느 쪽인지 알 수 없습니다.',
  colQuestion: '질문',
  colPick: '내 선택',
  colGuess: '내 추측',
  pickBoth: '둘 다 괜찮음',
  pickNeither: '둘 다 못 씀',
  pickSkipped: '건너뜀',
  guessRight: '맞힘',
  guessWrong: '틀림',
  guessNone: '모르겠음',
  editBallot: '답 고치기',
};
