// Landing-page strings. Everything about Acme is made up.
export const en = {
  langToggle: '한국어',
  langToggleAria: 'Switch language to Korean',
  github: 'GitHub',
  heroTitle: 'Does your company AI beat a sugar pill?',
  heroLead:
    'A worked example of sugarpill, built around a made-up company called Acme. Vote blind in the same file Acme’s staff got, lock your ballot to see which answer was which, then count the codes that came back in the team chat.',
  heroVote: 'Vote in the trial',
  heroTally: 'Count sample votes',

  scenarioTitle: 'The scenario: Acme’s internal assistant',
  scenario1: (t: string, tc: string, p: string, pc: string, x: number) =>
    `This year Acme rolled out ${t}, an AI that answers staff questions from the company handbook. Each answer costs ${tc}. The same question sent to ${p}, a cheap model that knows nothing about Acme, costs ${pc}: about ${x}× less.`,
  scenario2: (n: number, v: number) =>
    `So People Ops picked ${n} questions employees really ask, got both systems’ answers, and sealed them with sugarpill into a single HTML file they dropped into the team chat. ${v} colleagues picked the answer they would actually use without knowing which system wrote it. You are the next colleague.`,
  kvTreatment: 'On trial (the real pill)',
  kvPlacebo: 'Sugar pill',
  kvQuestions: 'Questions',
  kvVoters: 'Voters',
  perAnswer: (cost: string) => `${cost} per answer`,
  questionsValue: (n: number) => `${n} questions staff really ask`,
  votersValue: (v: number) => `${v} colleagues + you`,

  tryTitle: 'Try it yourself',
  tryDesc: 'Each step is a file on this site that runs in your browser. No server, no account, nothing is uploaded.',

  voteTitle: '1. Vote',
  voteDesc: 'The same sealed file Acme’s staff got. About 8 minutes.',
  voteSteps: [
    'For each question, pick the answer you would actually use, or say both are fine or neither is usable.',
    'Then guess which answer was the company AI’s on 3 questions: the blinding check.',
    'Lock your ballot to see which answer was which and get a ballot code to paste into the chat.',
  ],
  voteOpen: 'Open in a new tab',
  download: (mb: number) => `Download (${mb} MB)`,
  otherLang: '한국어 버전 (Korean trial)',

  tallyTitle: '2. Count the votes',
  tallyDesc: (v: number) => `Count the ballot codes ${v} colleagues pasted into the team chat (sample data).`,
  tallyBody:
    'The button opens the count screen with the chat log already pasted in. Press Count there. If you voted first, your ballot is counted too.',
  tallyOpen: 'Count sample votes',
  logToggle: (v: number) => `See the sample chat log (${v} ballots)`,
  logDownload: 'Download as .txt',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Copy failed. Select the text and copy it yourself.',
  ownLabel: 'Me (this browser)',

  createTitle: '3. Make your own',
  createDesc: 'Start from a blank envelope and test your own company AI.',
  createBody:
    'Paste your questions and both systems’ answers, then seal. You get a new file: send that one file to colleagues. Nothing to install, no account.',
  createOpen: 'Open a blank envelope',

  flowTitle: 'How sugarpill works',
  flow: [
    ['Seal', 'Put in real questions and two sets of answers: your AI and a cheap plain model. Which answer is which gets encrypted inside the file.'],
    ['Send one file', 'Share a single HTML file in chat or email. There is no server.'],
    ['Vote blind', 'Each voter picks the answer they would use. Question order and left/right sides are shuffled per person.'],
    ['Check the blind', 'Voters guess which answer was your AI’s on 3 questions. Guessing right too often means the blind was broken.'],
    ['Lock, then reveal', 'Locking shows which answer was which. A locked ballot can’t be changed, so nobody re-votes after seeing the answers.'],
    ['Collect and count', 'Paste the whole chat log. You get the verdict, each system’s usable-answer share, cost per usable answer, and whether the blind held.'],
  ] as [string, string][],

  devTitle: 'For AX teams and developers',
  devDesc:
    'The same trial, sealed and counted from the command line. GitHub Actions rebuilds every file on this site with these commands on each push to main.',
  devSealComment: 'Seal the same trial yourself (every seal gets a new fingerprint)',
  devTallyComment: 'Count this page’s sample ballots: download the trial file and the chat log above first',
  devMore: 'The README shows how to point it at a real system (HTTP endpoint, OpenAI-compatible API or any command) and how to use a model as a judge.',
  devReadme: 'Read the README',

  footerFiction:
    'Acme and everyone, every policy and every amount on this site are made up. Votes and counting happen in your browser; nothing is uploaded.',
  footerBuilt: 'Built from main at',
};

export const ko: typeof en = {
  langToggle: 'English',
  langToggleAria: '영어로 바꾸기',
  github: 'GitHub',
  heroTitle: '회사 AI, 설탕 알약보다 나을까요?',
  heroLead:
    '지어낸 회사 Acme의 도입 사례로 sugarpill을 처음부터 끝까지 해 보는 예시 사이트입니다. Acme 직원들이 받은 것과 똑같은 파일로 눈가림 투표를 하고, 답을 확정해 어느 답이 어느 쪽이었는지 확인한 뒤, 단톡방에 모인 투표 코드로 개표해 보세요.',
  heroVote: '투표해 보기',
  heroTally: '샘플 투표로 개표하기',

  scenarioTitle: '시나리오: Acme 사내 어시스턴트',
  scenario1: (t, tc, p, pc, x) =>
    `Acme는 올해 사내 규정 문서를 읽고 직원 질문에 답하는 AI, ${t}를 도입했습니다. 답변 하나에 ${tc}이 듭니다. 같은 질문을 Acme에 대해 아무것도 모르는 싼 ${p}에 물으면 ${pc}, 약 ${x}분의 1입니다.`,
  scenario2: (n, v) =>
    `그래서 피플팀은 직원들이 실제로 묻는 질문 ${n}개를 골라 두 시스템의 답을 받고, sugarpill로 봉인한 HTML 파일 하나를 팀 단톡방에 올렸습니다. 동료 ${v}명이 어느 시스템이 쓴 답인지 모르는 채로 실제로 쓸 답을 골랐습니다. 이제 여러분이 다음 동료입니다.`,
  kvTreatment: '시험 대상 (진짜 약)',
  kvPlacebo: '설탕 알약',
  kvQuestions: '질문',
  kvVoters: '투표',
  perAnswer: (cost) => `답변당 ${cost}`,
  questionsValue: (n) => `직원들이 실제로 묻는 질문 ${n}개`,
  votersValue: (v) => `동료 ${v}명 + 여러분`,

  tryTitle: '직접 해 보기',
  tryDesc: '모두 이 사이트에 있는 파일이고 브라우저 안에서만 돌아갑니다. 서버도, 계정도, 업로드도 없습니다.',

  voteTitle: '1. 투표하기',
  voteDesc: 'Acme 직원들이 받은 것과 똑같은 봉인 파일입니다. 약 8분 걸립니다.',
  voteSteps: [
    '질문마다 실제로 쓸 답을 고릅니다. 둘 다 괜찮음, 둘 다 못 씀도 고를 수 있습니다.',
    '이어서 3문항에서 어느 답이 회사 AI의 것이었는지 추측합니다(눈가림 확인).',
    '답을 확정하면 어느 답이 어느 쪽이었는지 공개되고, 채팅에 붙여 넣을 투표 코드가 나옵니다.',
  ],
  voteOpen: '새 탭에서 열기',
  download: (mb) => `파일 받기 (${mb}MB)`,
  otherLang: 'English version (영어 시험)',

  tallyTitle: '2. 개표하기',
  tallyDesc: (v) => `동료 ${v}명이 단톡방에 올린 투표 코드(샘플)로 개표해 봅니다.`,
  tallyBody:
    '버튼을 누르면 채팅 로그가 붙여 넣어진 개표 화면이 열립니다. 거기서 개표하기 버튼만 누르세요. 먼저 투표했다면 여러분 표도 함께 개표됩니다.',
  tallyOpen: '샘플 투표로 개표하기',
  logToggle: (v) => `샘플 채팅 로그 보기 (투표 ${v}개)`,
  logDownload: '텍스트 파일로 받기',
  copy: '복사',
  copied: '복사됨',
  copyFailed: '복사하지 못했습니다. 텍스트를 선택해 직접 복사하세요.',
  ownLabel: '나 (이 브라우저)',

  createTitle: '3. 직접 만들기',
  createDesc: '빈 봉투 파일로 우리 회사 AI를 시험합니다.',
  createBody:
    '질문과 두 시스템의 답을 붙여 넣고 봉인하면 새 파일이 저장됩니다. 그 파일 하나를 동료들에게 보내면 됩니다. 설치도 계정도 필요 없습니다.',
  createOpen: '빈 봉투 열기',

  flowTitle: 'sugarpill은 이렇게 돌아갑니다',
  flow: [
    ['봉인', '실제 질문과 두 시스템(회사 AI, 싼 일반 모델)의 답을 넣습니다. 어느 답이 어느 쪽인지는 파일 안에 암호화되어 들어갑니다.'],
    ['파일 하나 보내기', 'HTML 파일 하나를 메신저나 메일로 보냅니다. 서버가 없습니다.'],
    ['눈가림 투표', '받은 사람은 실제로 쓸 답을 고릅니다. 질문 순서와 좌우 배치는 사람마다 섞입니다.'],
    ['눈가림 확인', '3문항에서 어느 답이 회사 AI의 것인지 추측합니다. 너무 잘 맞히면 눈가림이 깨졌다는 뜻입니다.'],
    ['확정 후 공개', '답을 확정하면 정답이 공개됩니다. 확정한 표는 고칠 수 없어서, 정답을 보고 다시 투표할 수 없습니다.'],
    ['회수와 개표', '채팅 로그를 통째로 붙여 넣으면 판정, 쓸 만한 답변 비율, 쓸 만한 답변당 비용, 눈가림 유지 여부가 나옵니다.'],
  ],

  devTitle: 'AX팀과 개발자라면',
  devDesc:
    '같은 시험을 명령줄에서 봉인하고 개표할 수 있습니다. main에 푸시할 때마다 GitHub Actions가 이 명령으로 이 사이트의 파일을 모두 다시 만듭니다.',
  devSealComment: '같은 시험을 직접 봉인하기 (봉인할 때마다 지문이 새로 생깁니다)',
  devTallyComment: '이 페이지의 샘플 투표 개표하기: 위에서 시험 파일과 채팅 로그를 먼저 받으세요',
  devMore: 'README에는 실제 시스템(HTTP 엔드포인트, OpenAI 호환 API, 임의의 명령)에 질문하는 방법과 모델 판정자 사용법이 있습니다.',
  devReadme: 'README 보기',

  footerFiction:
    'Acme와 이 사이트의 사람, 규정, 금액은 모두 지어낸 예시입니다. 투표와 개표는 브라우저 안에서만 이루어지고 아무것도 업로드되지 않습니다.',
  footerBuilt: '빌드 기준 커밋: main',
};

export type Strings = typeof en;
export const dicts = { en, ko };
