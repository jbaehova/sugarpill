// Shared strings used by the app shell and several screens.
export const en = {
  brand: 'sugarpill',
  tagline: 'Does your AI beat a sugar pill?',
  navVote: 'Vote',
  navTally: 'Count votes',
  navCreate: 'Make your own',
  /** Label of the language switch: the language you would switch TO. */
  langToggle: '한국어',
  langToggleAria: 'Switch language to Korean',
  tamper:
    'This file was changed after it was sealed. Its fingerprint does not match its content, so do not trust votes or results from it.',
  badTrial: (msg: string) => `This file holds a trial that could not be read: ${msg}`,
  fingerprint: 'Trial',
  fingerprintHelp: 'The fingerprint changes if anyone edits the trial. Ballots carry part of it.',
  demoBadge: 'demo',
  footer: 'Everything runs in this file. Nothing is uploaded.',
  loading: 'Loading…',
  /** Arm names used when talking about the two sides in general. */
  realAi: 'Real AI',
  sugarPill: 'Sugar pill',
  /** Unit for percentage-point effects: "+6 pts" in English, "+6%p" in Korean. */
  ptsUnit: ' pts',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Copy failed. Select the text and copy it yourself.',
};

export const ko: typeof en = {
  brand: 'sugarpill',
  tagline: '당신의 AI는 설탕 알약보다 나은가?',
  navVote: '투표',
  navTally: '개표',
  navCreate: '새 시험 만들기',
  langToggle: 'English',
  langToggleAria: '영어로 바꾸기',
  tamper: '이 파일은 봉인된 뒤 수정되었습니다. 지문이 내용과 맞지 않으니 이 파일의 투표와 결과를 믿지 마세요.',
  badTrial: (msg: string) => `이 파일의 시험을 읽을 수 없습니다: ${msg}`,
  fingerprint: '시험',
  fingerprintHelp: '누군가 시험을 고치면 지문이 바뀝니다. 투표 코드에 지문 일부가 들어갑니다.',
  demoBadge: '데모',
  footer: '모든 작업이 이 파일 안에서 이루어지며, 아무것도 업로드되지 않습니다.',
  loading: '불러오는 중…',
  realAi: '진짜 AI',
  sugarPill: '설탕 알약',
  ptsUnit: '%p',
  copy: '복사',
  copied: '복사됨',
  copyFailed: '복사하지 못했습니다. 텍스트를 선택해 직접 복사하세요.',
};
