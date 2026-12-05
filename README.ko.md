# 🍬 sugarpill

**당신의 AI는 가짜 약보다 나은가?**

sugarpill은 회사에 도입한 AI와 싸고 아무 설정 없는 범용 모델을 실제 업무 질문으로 눈가림 비교하는 도구입니다. 그 업무를 하는 사람들이 어느 쪽이 쓴 답인지 모르는 채로 실제로 쓸 답을 고르고, 다 고른 뒤에 라벨을 공개합니다.

[English](README.md)

## 왜 필요한가

신약은 가짜 약(플라시보)을 이겨야 효과를 인정받습니다. AI 도입(AX)에는 이런 대조군이 거의 없습니다. 데모를 보여주고, 만족도 조사를 하고, "업무 시간이 몇 시간 줄었다"고 추정하는 정도입니다. 이 중 어느 것도 비싼 시스템이 가장 싼 대안보다 나은지는 보여주지 못합니다. 가장 싼 대안이란 같은 질문을 작은 범용 모델에 그냥 물어보는 것입니다.

sugarpill은 그 비교를 합니다.

## 작동 방식

1. **질문마다 답 두 개.** 실제 질문 하나마다 도입한 AI(*진짜 약*)의 답과 싼 범용 모델(*가짜 약*)의 답을 받습니다.
2. **눈가림 투표.** 투표자는 두 답을 라벨 없이, 무작위 순서로 나란히 봅니다. 질문마다 실제로 쓸 답을 고르거나 "비슷함", "둘 다 못 씀"을 고릅니다.
3. **공개.** 판정, 95% 범위가 붙은 효과 크기, 비용 차이, 그리고 내가 미리 적은 예상이 맞았는지가 나옵니다.

## 봉투

시험 하나는 HTML 파일 한 개, 즉 *봉투*로 주고받습니다.

- 질문, 섞인 답, 투표 화면, 통계가 전부 이 파일 하나에 들어 있습니다.
- 서버도, 설치도, 가입도 필요 없고, 인터넷이 없어도 브라우저에서 열립니다.
- 어느 쪽이 어느 답인지는 파일 안에 암호화되어 봉인되어 있습니다. 누가 시험 내용을 고치면 파일의 지문이 바뀝니다.
- 투표를 마치면 두 줄짜리 투표 결과가 나오고, 이걸 메신저에 붙여넣으면 됩니다.

  ```
  💊🍬🍬💊⬜🍬⬛💊🍬💊
  SP1.3f9a2c.k7xq.abbatbnaba.8i
  ```

  이모지 하나가 질문 하나입니다. 💊는 도입한 AI를, 🍬는 가짜 약을 고른 것이고, ⬜는 비슷함, ⬛는 둘 다 못 씀입니다. 집계에는 `SP1.`로 시작하는 코드만 쓰입니다.
- 모인 투표 결과를 봉투의 개표 화면에 붙여넣으면 집계됩니다. 메신저 대화를 통째로 붙여넣어도 됩니다.
- 봉투를 받은 사람은 누구나 그 파일로 자기 시험을 새로 만들 수 있습니다.

## 시작하기: 코드 없이

1. **빈 봉투를 준비합니다.** `npm run build:envelope`로 만들거나(결과물: `dist/envelope.html`), 받은 봉투를 열고 "새 시험 만들기"를 누릅니다.
2. **답을 모읍니다.** 도입한 AI에 실제 질문 10~30개를 묻고, 싼 범용 모델에도 같은 질문을 묻습니다. 질문과 두 답을 붙여넣습니다.
3. **원하면 더 적습니다.** 답 한 건당 비용과, 도입한 AI가 몇 문제를 이길지 예상을 적습니다.
4. **봉인합니다.** 새 파일이 내려받아지면 그 업무를 아는 사람들에게 보냅니다. 만든 사람은 이미 답을 봤으니 직접 투표하지 않습니다.
5. **개표합니다.** 사람들이 보내준 투표 결과를 봉투의 개표 화면에 붙여넣습니다.

## 시작하기: 개발자

```sh
npx sugarpill seal \
  --questions questions.txt \
  --treatment "cmd:python my_agent.py" \
  --placebo openai:<싼-모델> \
  --predict 7
```

모든 질문을 양쪽에 묻고, 답을 섞어 봉인한 뒤 `sugarpill-<제목>.html`을 만듭니다. 받은 답은 `.sugarpill/cache`에 저장되므로 다시 실행해도 비용이 거의 들지 않습니다.

답을 받아오는 쪽(arm)은 다음 중 무엇이든 됩니다.

| 지정 방식 | 답을 받는 방법 |
|---|---|
| `cmd:<셸 명령>` | 질문을 표준 입력과 `$SUGARPILL_QUESTION`으로 넘기고, 표준 출력을 답으로 읽습니다. 아는 접두어가 없으면 명령으로 취급합니다. |
| `http(s)://…` | `{"question": "…"}`를 POST하고, 텍스트 응답이나 JSON 필드(`--<arm>-field data.answer`)를 답으로 읽습니다. |
| `openai:<모델>` | OpenAI 호환 채팅 API를 호출합니다(`--<arm>-base-url`, `--<arm>-api-key-env`, `--<arm>-system`). |
| `file:<경로>` | 질문 순서에 맞춰 미리 준비한 답을 읽습니다. |

`<arm>` 자리에는 `treatment`나 `placebo`가 들어갑니다. 예시를 몇 개 더 들면:

```sh
# 사내 AI의 HTTP 엔드포인트 vs Ollama로 띄운 로컬 모델 (API 키 불필요)
npx sugarpill seal --questions q.txt \
  --treatment https://assistant.internal.example/api/ask --treatment-field data.answer \
  --placebo openai:<로컬-모델> --placebo-base-url http://localhost:11434/v1

# 만든 사람이 공개 코드를 알려주기 전까지 결과를 봉인
npx sugarpill seal --questions q.txt --treatment file:ours.txt --placebo file:plain.txt --reveal creator
```

투표 결과가 들어 있는 텍스트라면 무엇이든 개표할 수 있습니다.

```sh
npx sugarpill tally sugarpill-my-trial.html ballots.txt
pbpaste | npx sugarpill tally sugarpill-my-trial.html          # macOS 클립보드
npx sugarpill tally trial.html chat-export.txt --code ABCD-EFGH-JKLM --json
```

전체 옵션은 `npx sugarpill seal --help`로 볼 수 있습니다. 이 저장소를 클론했다면 `npm install && npm run build` 후 `npx sugarpill` 대신 `node dist/cli.js`를 쓰면 됩니다.

[`examples/`](examples/)에 API 키 없이 바로 봉인해 볼 수 있는 가상의 시험이 있습니다.

## 결과 읽기

예시 (`sugarpill tally` 출력 일부):

```
🤷 Can't tell them apart.
   Voters did not reliably prefer Acme Assistant over the sugar pill (Small plain model).

  Effect      +6.0 pts   Acme Assistant picked in 56% of decisive votes
  95% CI      41% – 71%   (resampling questions; 50% = no difference)
  Votes       120 from 12 ballots · 100 decisive · 14 about the same · 6 neither usable
  Cost        Acme Assistant costs 150× the sugar pill (Small plain model)
  Prediction  predicted Acme Assistant wins 8 of 10 · actual 5
```

| 판정 | 뜻 |
|---|---|
| **…, 가짜 약보다 낫다** | 투표자들이 도입한 AI를 더 골랐고, 95% 범위 전체가 50%보다 위에 있습니다. |
| **가짜 약이 이겼다** | 투표자들이 싼 모델을 더 골랐고, 범위 전체가 50%보다 아래에 있습니다. |
| **구분이 안 된다** | 표는 충분하지만 범위가 50%를 포함합니다. |
| **아직 표가 부족하다** | 승부가 갈린 표가 10표 미만입니다. |

*효과*는 승부가 갈린 표(어느 한쪽을 고른 표) 중 도입한 AI가 받은 비율에서 50%를 뺀 값입니다. "비슷함"과 "둘 다 못 씀"은 효과 계산에서 빠지지만 따로 보여줍니다. 여러 사람이 같은 질문을 채점하면 그만큼 범위를 넓혀서 계산합니다. 통계 방법은 [docs/method.md](docs/method.md)에 있습니다(영어).

"구분이 안 된다"는 실패가 아니라 결과입니다. 이 질문들에서는 업무를 하는 사람들이 비싼 시스템을 뚜렷하게 더 고르지 않았다는 뜻입니다.

## 한계

- **선호는 정답이 아닙니다.** 매끄럽게 틀린 답이 표를 받을 수 있습니다. 그래서 투표자는 그 업무를 아는 사람이어야 하고, "둘 다 못 씀" 선택지가 있습니다.
- **문서 기반 시스템에는 공정한 가짜 약이 필요합니다.** 사내 문서를 바탕으로 만든 AI는 그 문서를 본 적 없는 모델을 문서 관련 질문에서 당연히 이깁니다. 사실이긴 하지만 별로 궁금한 결과는 아닙니다. 파이프라인 자체가 값을 하는지 보려면 싼 모델에도 같은 문서를 넣어줘야 합니다. sugarpill은 아직 이런 가짜 약을 대신 만들어주지 않습니다.
- **기본 공개 방식은 가리는 것이지 숨기는 것이 아닙니다.** 기본 모드에서는 정답표 열쇠가 파일 안에 들어 있어서, 마음먹은 투표자는 찾아낼 수 있습니다. 이게 문제라면 `--reveal creator`를 쓰세요.
- **투표자 인증이 없습니다.** 같은 투표 결과가 중복되면 걸러내지만, 투표 결과를 지어내는 것은 막지 못합니다. 서로 믿는 팀 안에서 쓰는 도구입니다.
- **문체로 들킬 수 있습니다.** 두 답은 같은 방식으로 보여주지만, 한쪽이 늘 세 배씩 길게 쓴다면 투표자가 짐작할 수 있습니다.
- **결과는 그 질문들에 대한 것입니다.** 질문 10개는 그 10개에 대해서만 말해줍니다. 실제 질문을 쓰고, 답을 보기 전에 질문을 정하세요.

## 개인정보

- 봉투는 네트워크 요청을 하지 않습니다. 투표자가 결과를 어딘가에 붙여넣기 전까지 투표는 그 사람의 컴퓨터에만 있습니다.
- 투표 결과에는 선택, 무작위 투표자 ID, 시험 지문의 일부만 들어 있습니다. 이름이나 질문 내용은 없습니다.
- CLI는 지정한 엔드포인트에만 접속합니다. API 키는 환경 변수에서 읽고, 봉투에는 절대 쓰지 않습니다.
- 봉투에는 질문과 답 전체가 들어 있습니다. 볼 권한이 있는 사람에게만 보내세요.

## 앞으로

- **모델 채점**: 시험을 CI에서 돌리고, AI가 가짜 약을 못 이기면 빌드를 실패시킵니다.
- **사용 기록에서 질문 뽑기**: 질문을 무작위로 뽑아서 아무도 유리한 질문만 고를 수 없게 합니다.
- **아는 척 검사**: 존재하지 않는 제도를 물어보고, AI가 모른다고 하는지 봅니다.
- **브라우저 오버레이**: 사람들이 이미 쓰는 AI 화면 안에서 눈가림 비교를 합니다.

## 문서

- [docs/method.md](docs/method.md): 무엇을 세는지, 통계 방법, 공정한 시험을 하는 법
- [docs/format.md](docs/format.md): 시험 형식, 봉인, 지문, 투표 코드
- [examples/](examples/): 예시 시험과 API 키가 필요 없는 명령 예시

## 개발

빌드에는 Node 22 이상이 필요합니다. 배포된 CLI는 Node 20 이상에서 돌아갑니다.

```sh
npm install
npm run build        # dist/envelope.html, dist/cli.js
npm test
npm run dev          # 봉투 개발 서버. ?demo를 붙이면 예시 시험이 열립니다
```

핵심 로직은 Node 20 이상과 브라우저에서 동작하고, 라이브러리로도 쓸 수 있습니다.

```ts
import { sealTrial, unsealMapping, parseBallots, tally } from 'sugarpill';
```

## 라이선스

MIT
