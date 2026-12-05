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
