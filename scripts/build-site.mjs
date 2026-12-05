#!/usr/bin/env node
/**
 * Build the demo site (GitHub Pages) into _site/, entirely from this repository:
 *
 *   acme-trial.en.html, acme-trial.ko.html   the made-up Acme trial in examples/ and examples/ko/,
 *                                            sealed with the built CLI, exactly as a user would
 *   samples/ballots.en.txt, .ko.txt          sample ballots from 8 made-up colleagues as a pasted
 *                                            chat log, made with the core library for those seals
 *   sugarpill-envelope.html                  the blank envelope, for making your own trial
 *   index.html + assets/                     the landing page (site/), built with Vite
 *
 * Every run seals afresh, so the trial fingerprints change and the sample ballots follow them.
 * Run `npm run build` first; `npm run site` runs this script.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = (p) => path.join(root, 'dist', p);
const out = path.join(root, '_site');

for (const built of ['cli.js', 'index.js', 'envelope.html']) {
  if (!existsSync(dist(built))) {
    console.error(`dist/${built} is missing: run \`npm run build\` first.`);
    process.exit(1);
  }
}

const core = await import(pathToFileURL(dist('index.js')).href);

/** Everything about one language's version of the demo. Names, chat lines and policies are all made up. */
const LANGS = {
  en: {
    dir: 'examples',
    file: 'acme-trial.en.html',
    title: 'Acme Assistant vs a sugar pill',
    treatment: { label: 'Acme Assistant', cost: '0.12' },
    placebo: { label: 'Small plain model', cost: '0.0008' },
    currency: 'USD',
    predict: 8,
    channel: '#people-ops · Slack export',
    voters: [
      ['Maria Lopez', '9:12 AM', 'done, that took 7 minutes'],
      ['Dev Patel', '9:20 AM', ''],
      ['Hannah Kim', '9:41 AM', 'here is mine'],
      ['Tom Becker', '10:05 AM', 'a couple of those were hard to call'],
      ['Aisha Okafor', '10:18 AM', ''],
      ['Lucas Silva', '11:02 AM', 'mine 👇'],
      ['Emma Novak', '1:15 PM', ''],
      ['Kenji Watanabe', '2:40 PM', 'sorry, late!'],
    ],
    caption: ({ t, p, tie, n }) =>
      `I picked the real AI ${t}×, the sugar pill ${p}×` + (tie ? `, both fine ${tie}×` : '') + (n ? `, neither ${n}×` : ''),
    intro: (title) => `Sam Rivera  9:00 AM\nHi all! Please vote on "${title}": open the attached file, pick the answer you'd actually use, and paste your ballot here when you're done. 🙏`,
  },
  ko: {
    dir: 'examples/ko',
    file: 'acme-trial.ko.html',
    title: 'Acme 사내 어시스턴트 vs 설탕 알약',
    treatment: { label: 'Acme 사내 어시스턴트', cost: '160' },
    placebo: { label: '소형 일반 모델', cost: '1.1' },
    currency: 'KRW',
    predict: 8,
    channel: 'Acme 피플팀 단톡방 · 대화 내보내기',
    voters: [
      ['김민지', '오전 9:12', '다 했어요! 7분 걸렸네요'],
      ['박도윤', '오전 9:20', ''],
      ['이서연', '오전 9:41', '저도요'],
      ['최준호', '오전 10:05', '몇 문항은 고르기 어렵더라고요'],
      ['정하은', '오전 10:18', ''],
      ['강현우', '오전 11:02', '제 거 올립니다'],
      ['윤지아', '오후 1:15', ''],
      ['오태민', '오후 2:40', '늦어서 죄송해요!'],
    ],
    caption: ({ t, p, tie, n }) =>
      `진짜 AI ${t}번, 설탕 알약 ${p}번 골랐음` + (tie ? `, 둘 다 괜찮음 ${tie}번` : '') + (n ? `, 둘 다 못 씀 ${n}번` : ''),
    intro: (title) => `[오전 9:00] 한지수: 여러분, "${title}" 투표 부탁드려요. 첨부한 파일을 열어서 실제로 쓸 답을 고르고, 끝나면 투표 코드를 여기 붙여 주세요 🙏`,
  },
};

/**
 * How the made-up colleagues lean on each question, in question order:
 * chances of picking the treatment, the sugar pill, "both fine" and "neither usable".
 * Acme's assistant knows the (fictional) handbook, so it wins the policy questions, but it
 * misses the VPN question, buries the laptop answer in process, and writes a stiff vendor reply.
 */
const LEAN = [
  [0.8, 0.05, 0.1, 0.05], // parental leave
  [0.7, 0.1, 0.15, 0.05], // carry-over
  [0.6, 0.15, 0.2, 0.05], // expense deadline
  [0.25, 0.5, 0.1, 0.15], // laptop
  [0.35, 0.35, 0.1, 0.2], // meal allowance
  [0.6, 0.15, 0.2, 0.05], // remote work abroad
  [0.05, 0.7, 0.05, 0.2], // VPN reset
  [0.75, 0.05, 0.15, 0.05], // home-office chair
  [0.2, 0.2, 0.55, 0.05], // phishing
  [0.1, 0.6, 0.1, 0.2], // vendor reply
];
const SEED = 20261205;

/** mulberry32: a tiny deterministic PRNG, so every build makes the same votes. */
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(rand, weights) {
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** Ballots for the 8 colleagues: canonical choices plus guesses on 3 questions each, as SP2 codes. */
function sampleBallots(trial, mapping) {
  const rand = prng(SEED);
  const n = trial.items.length;
  if (n !== LEAN.length) throw new Error(`The sample votes expect ${LEAN.length} questions, the trial has ${n}`);
  const usedIds = new Set();
  const voterId = () => {
    for (;;) {
      const id = Array.from({ length: 4 }, () => 'abcdefghijklmnopqrstuvwxyz234567'[Math.floor(rand() * 32)]).join('');
      if (!usedIds.has(id)) {
        usedIds.add(id);
        return id;
      }
    }
  };
  const other = (side) => (side === 'A' ? 'B' : 'A');
  return Array.from({ length: 8 }, () => {
    const voter = voterId();
    const choices = LEAN.map((lean, i) => {
      const t = mapping.treatment[i];
      return [t, other(t), 'tie', 'neither'][pickWeighted(rand, lean)];
    });
    // Blinding check: 3 random questions; right about half the time, sometimes unsure.
    const asked = [...Array(n).keys()].sort(() => rand() - 0.5).slice(0, core.GUESS_ITEMS);
    const guesses = Array.from({ length: n }, () => null);
    for (const i of asked) {
      const r = rand();
      guesses[i] = r < 0.2 ? 'unsure' : r < 0.6 ? mapping.treatment[i] : other(mapping.treatment[i]);
    }
    const ballot = { version: 2, fp: trial.fingerprint.slice(0, 6), voter, choices, guesses };
    return { ballot, code: core.encodeBallot(ballot) };
  });
}

/** The ballots as the creator would paste them: a chat log, with chatter around the ballot lines. */
function chatLog(lang, trial, mapping, ballots) {
  const L = LANGS[lang];
  const lines = [L.channel, '', L.intro(trial.title), ''];
  ballots.forEach(({ ballot, code }, k) => {
    const [name, time, chatter] = L.voters[k];
    const count = (what) =>
      ballot.choices.filter((c, i) =>
        what === 'treatment' ? c === mapping.treatment[i] : what === 'placebo' ? c === (mapping.treatment[i] === 'A' ? 'B' : 'A') : c === what,
      ).length;
    const ballotText = [
      `🍬 sugarpill · ${trial.title}`,
      core.emojiLine(ballot.choices, mapping),
      L.caption({ t: count('treatment'), p: count('placebo'), tie: count('tie'), n: count('neither') }),
      code,
    ].join('\n');
    if (lang === 'ko') {
      if (chatter) lines.push(`[${time}] ${name}: ${chatter}`);
      lines.push(`[${time}] ${name}: ${ballotText}`, '');
    } else {
      lines.push(`${name}  ${time}`, ...(chatter ? [chatter] : []), ballotText, '');
    }
  });
  return lines.join('\n');
}

function seal(lang) {
  const L = LANGS[lang];
  const dir = path.join(root, L.dir);
  execFileSync(
    process.execPath,
    [
      dist('cli.js'),
      'seal',
      '--questions', path.join(dir, 'questions.txt'),
      '--treatment', `file:${path.join(dir, 'answers-treatment.txt')}`,
      '--treatment-label', L.treatment.label,
      '--treatment-cost', L.treatment.cost,
      '--placebo', `file:${path.join(dir, 'answers-placebo.txt')}`,
      '--placebo-label', L.placebo.label,
      '--placebo-cost', L.placebo.cost,
      '--currency', L.currency,
      '--title', L.title,
      '--predict', String(L.predict),
      '--no-cache',
      '--out', path.join(out, L.file),
    ],
    { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] },
  );
  return core.extractTrial(readFileSync(path.join(out, L.file), 'utf8'));
}

/** The seal command as shown on the landing page (relative paths, as typed from a clone). */
function sealCommand(lang) {
  const L = LANGS[lang];
  const q = (s) => (/^[\w./:-]+$/.test(s) ? s : `"${s}"`);
  return [
    'node dist/cli.js seal \\',
    `  --questions ${L.dir}/questions.txt \\`,
    `  --treatment file:${L.dir}/answers-treatment.txt --treatment-label ${q(L.treatment.label)} --treatment-cost ${L.treatment.cost} \\`,
    `  --placebo file:${L.dir}/answers-placebo.txt --placebo-label ${q(L.placebo.label)} --placebo-cost ${L.placebo.cost} \\`,
    `  --currency ${L.currency} --title ${q(L.title)} --predict ${L.predict} \\`,
    `  --out ${L.file}`,
  ].join('\n');
}

const mb = (file) => Math.round((statSync(file).size / 1024 / 1024) * 10) / 10;

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'samples'), { recursive: true });

const trials = {};
for (const lang of Object.keys(LANGS)) {
  const L = LANGS[lang];
  const trial = seal(lang);
  const mapping = await core.unsealMapping(trial);
  const ballots = sampleBallots(trial, mapping);
  const log = chatLog(lang, trial, mapping, ballots);
  const ballotsFile = `samples/ballots.${lang}.txt`;
  writeFileSync(path.join(out, ballotsFile), log);

  // The sample must count cleanly against its own trial.
  const parsed = core.parseBallots(log, { fp: trial.fingerprint.slice(0, 6), itemCount: trial.items.length });
  if (parsed.ballots.length !== ballots.length || parsed.rejected.length) {
    throw new Error(`${lang}: the sample chat log does not count cleanly`);
  }
  const result = core.tally(trial, mapping, parsed.ballots);

  trials[lang] = {
    file: L.file,
    title: trial.title,
    fingerprint: trial.fingerprint,
    questions: trial.items.length,
    treatment: { label: L.treatment.label, cost: Number(L.treatment.cost) },
    placebo: { label: L.placebo.label, cost: Number(L.placebo.cost) },
    currency: L.currency,
    sizeMb: mb(path.join(out, L.file)),
    ballotsFile,
    ballotsText: log,
    voters: ballots.length,
    sealCommand: sealCommand(lang),
  };
  console.log(
    `${lang}  ${L.file}  #${trial.fingerprint.slice(0, 8)}  ${ballots.length} sample ballots: ${result.verdict}, ` +
      `treatment ${Math.round((result.winRate ?? 0) * 100)}% of ${result.decisive} decisive votes, ` +
      `items ${result.itemsWon.treatment}-${result.itemsWon.placebo}-${result.itemsWon.tie}, blinding ${result.blinding.status}`,
  );
}

copyFileSync(dist('envelope.html'), path.join(out, 'sugarpill-envelope.html'));

let commit = process.env.GITHUB_SHA ?? '';
if (!commit) {
  try {
    commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    /* not a git checkout */
  }
}

const demo = {
  trials,
  blank: { file: 'sugarpill-envelope.html', sizeMb: mb(path.join(out, 'sugarpill-envelope.html')) },
  commit: commit.slice(0, 7),
  repo: 'https://github.com/jbaehova/sugarpill',
};

await build({
  configFile: path.join(root, 'vite.site.config.ts'),
  logLevel: 'warn',
  define: { __DEMO__: JSON.stringify(demo) },
});
console.log(`site   ${path.relative(root, out)}/ (landing, 2 sealed trials, sample ballots, blank envelope)`);
