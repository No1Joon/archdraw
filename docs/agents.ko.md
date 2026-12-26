# 에이전트용 사용법

[English](./agents.md) · **한국어**

archdraw 는 LLM 을 호출하지 않는다. **에이전트가 YAML 을 쓰고 archdraw 가 그린다.**

Node.js 22.24.0 이상(22.x), 24.24.0 이상(24.x), 26.15.1 이상(26.x)이 필요하다.

그리기 전에 `archdraw guide`로 관점을 선택하고 `archdraw examples booking-sequence`로 원본을 확인한다. 그룹에는 `stage`, 연결에는 문자열 `step`과 `note`, 문서에는 `legend`를 쓴다.

## 그리기 전

[설계 질문](./design.ko.md)을 고르고 범위와 독자를 정한다. 책임별로 그룹을 나누고 사용자 요청은 1, 2, 주기 작업은 S1, S2로 표시한다. 선 의미와 실패 경로를 설명하고 미확인 처리량은 추측하지 않는다.

## 3단계

```bash
# 1. 쓸 수 있는 type 을 찾는다 — 추측하지 않는다
npx archdraw types postgres
npx archdraw types s3 lambda kinesis clickhouse   # 질의 여러 개를 한 번에 — 각 답이 `# 질의` 머리글 아래에 나온다
npx archdraw types run -p gcp
npx archdraw types redis -p aws,brands   # 팩을 여러 개 걸면 둘 다 나온다

# 2. 렌더 없이 검증한다 — 빠르고, 실패하면 exit 1
cat diagram.yaml | npx archdraw - --check

# 3. 그린다
cat diagram.yaml | npx archdraw - -o out.png -s 2
npx archdraw diagram.yaml -o out.html         # 자족형 페이지 하나. 트래픽이 흐른다
npx archdraw diagram.yaml -o out.svg          # 파일도 된다
npx archdraw diagram.yaml                     # -o 생략 시 stdout 으로 SVG
npx archdraw serve diagram.yaml --watch       # 저장할 때마다 로컬 미리보기 갱신
```

`scenarios` 를 적으면 페이지에 상태마다 버튼이 하나씩 생긴다. 요소가 자기가 언제 살아 있는지 말한다 — 노드·엣지에 `when: [normal]`, 그 상태에서 죽은 노드에 `down: [cache-down]` — 아무 말도 안 하면 전부에서 살아 있다. 그래프는 모든 요소가 있는 채로 한 번만 배치하므로 버튼을 눌러도 그리는 것만 바뀌고 그림은 안 움직인다. 선언 안 된 이름을 쓰면 줄이 조용히 빠지는 게 아니라 오류다.

입력 계약은 [`schema.ko.md`](./schema.ko.md) 에 있고, 같은 내용을 기계가 읽을 형태로도 낸다.

```bash
npx archdraw schema          # JSON Schema (중첩 형 포함)
npx archdraw schema --flat   # 평면 형만
```

`.html` 은 같은 그림에 점이 엣지 방향으로 흘러가고 팬·줌이 붙은 것이다. 파일 하나로 끝나 띄울 서버가 없다. 시스템이 소유하지 않는 것에 `external: true` 를 달면 — 노드마다 달아도 되고 그것들을 담은 그룹에 한 번 달아도 된다 — 밖에서 들어오는·안에 머무는·밖으로 나가는 트래픽이 세 색으로 갈리고 범례가 붙는다. 아무 말도 안 하면 전부 안쪽이라 한 색이고 범례도 없다.

## 오류를 신호로 쓴다

메시지는 그대로 읽고 고칠 수 있게 쓰여 있다. 임의로 다른 값을 넣지 말고 메시지가 시키는 대로 고친다.

```
$ echo 'nodes: [{ id: a, type: lambdaa }]' | archdraw - --check
Unknown type 'lambdaa'.
  Did you mean: lambda?
```

해석되지 않는 `type` 은 **절대 비슷한 아이콘으로 대체되지 않는다.** 틀린 아이콘이 맞는 것처럼 렌더되면 다이어그램이 거짓말을 하기 때문이다.

## 검증 JSON

`archdraw diagram.yaml --check --json`은 stdout에 JSON 보고서 하나를 쓰고 stderr에는 일반 안내를 쓰지 않는다. 유효하면 exit 0, 실패하면 exit 1이다. 렌더나 레이아웃 계산은 하지 않는다. `--json`을 생략하면 기존 텍스트 출력을 쓴다.

```json
{
  "version": 1,
  "valid": false,
  "errors": [{
    "code": "unknown-type",
    "severity": "error",
    "message": "Unknown type 'lambdaa'.",
    "hint": "Did you mean: lambda?",
    "path": ["nodes", 0, "type"],
    "elements": [{ "kind": "node", "id": "api" }],
    "suggestions": ["lambda"]
  }]
}
```

성공은 `{"version":1,"valid":true,"errors":[]}`다. 스키마·요소 참조·아이콘 검사 중 실패한 단계에서 독립 오류를 함께 반환한다. 보고된 경로를 고친 뒤 다시 검증한다. `path`는 원본 중첩·평면 입력의 경로이며 배열 인덱스는 0부터다. `elements`는 확인 가능한 노드·간선 ID이며 알 수 없으면 빈 배열이다. `hint`와 `suggestions`는 선택 필드다. YAML/JSON 문법 오류는 `parse-error`이며 가능하면 1부터 세는 `line`·`column`을 포함한다. 인자·파일 오류의 경로는 빈 배열이다. 아이콘 오타는 후보만 제안하고 자동 대체하지 않는다.

오류 코드는 `parse-error`, `invalid-schema`, `duplicate-node`, `group-only-field`, `duplicate-port`, `duplicate-column`, `table-on-group`, `unknown-parent`, `parent-cycle`, `unknown-node`, `unknown-port`, `duplicate-edge`, `duplicate-scenario`, `unknown-scenario`, `scenario-required`, `invalid-collapse`, `invalid-entry`, `invalid-back-edge`, `unknown-type`, `invalid-options`, `io-error`, 기타 `validation-error` / `invalid-diagram`이다. 문구 대신 `version`·`code`로 분기한다. 알 수 없는 플래그 등 Commander의 인자 파싱 오류는 기존 stderr 형식을 유지한다.

`--json`은 `--check`와 함께 쓰며 `--out`·`--diagnostics`와 조합할 수 없다. 품질 진단은 레이아웃을 계산하는 별도 보고서다. 입력 검증은 계약·참조를, 품질 진단은 렌더의 기하 정보를 검사한다. 둘 다 연결 의미나 아키텍처 설계 타당성을 보증하지 않는다.

### 아이콘 검색 JSON

`archdraw types 대기 redis -p basic,brands --json`은 질의 순서대로 `results`를 출력한다. 각 항목은 `query`, `matched`, 전체 개수 `total`, 상위 `matches`(provider, slug, 선택 alias), 다른 팩의 `alternatives`를 담는다. 미일치 질의가 하나라도 있으면 결과를 모두 출력하고 코드 1로 끝난다. 질의가 없으면 팩별 선택을 합산한 개수를 출력한다.

## 팩 고르기

| 팩 | 무엇이 있나 |
|---|---|
| `aws` · `gcp` | 클라우드 공식 서비스 아이콘 |
| `basic` | 역할·행동 픽토그램 64개: `basic-clock`, `basic-user-check`, `basic-branch`, `basic-error` |
| `brands` | 브랜드·OSS 마크 — Redis·nginx·PostgreSQL·Docker·Cloudflare 등 |

`-p aws,brands` 처럼 콤마로 여러 개를 건다. 하나의 다이어그램이 클라우드와 그 위에서 도는 소프트웨어를 함께 담는 일이 흔하다.

**제품과 그 관리형 서비스는 다른 아이콘이다.** 고르기 전에 어느 쪽을 그리는지 정하고, 배포 형태가 그것을 결정하게 한다 — 자체 호스팅이면 `brands` 의 제품 마크, 관리형이면 벤더 팩의 것이다. `redis` 는 `amazon-elasticache` 가 아니고, `postgresql` 은 `amazon-rds` 가 아니며, `apachekafka` 는 `amazon-managed-streaming-for-apache-kafka` 가 아니다.

**alias 는 지름길이지 판정이 아니다.** `postgres` 는 자체 호스팅 마크인 `postgresql` 로 풀린다 — 관리형 "RDS Postgres" 는 `rds` 여야 하고, alias 를 그대로 쓰면 그림이 거짓말을 한다. 벤더 팩도 함께 검색해 결과 중에서 고른다.

## 아이콘이 없는 구성요소

내부 서비스의 `type`을 생략하면 라벨 박스로 그려진다. 리프 노드에 `columns`를 적으면 DB 테이블로 그려진다. 노드의 `type`은 표 제목 옆 아이콘을, `columns[].type`은 컬럼의 자료형을 지정한다. 엣지에는 테이블 노드 ID를 쓴다. [DB 테이블 필드와 예제](./schema.ko.md#db-테이블)

**플랫폼 위에서 도는 워크로드에는 그 플랫폼의 아이콘을 붙이지 않는다.** GKE 위의 서비스 셋은 GKE 셋이 아니고 ECS 위의 태스크 셋도 ECS 셋이 아니다 — 아이콘이 있다는 것이 그것을 쓸 이유가 되지는 않는다. 플랫폼은 그룹에 `kind` 와 `type` 으로 한 번만 얹고, 그 안의 서비스는 `type` 없이 둔다.

```yaml
nodes:
  - { id: api, type: ecs, label: api }
  - { id: atlas, label: MongoDB Atlas }   # 아이콘 없음 — 박스로 그려진다
edges:
  - { from: api, to: atlas, label: query }
```

## 읽히는 그림을 만드는 규칙

- **길어지면 `wrap: true` 를 켠다.** 한 줄로 늘어선 사슬은 한없이 길어진다 — 200 노드면 폭 수만 픽셀짜리 띠가 된다. 켜면 여러 줄로 접힌다.
- **접기의 대가는 하나다.** 두 줄에 걸친 엣지는 앞 줄 끝으로 나가 다음 줄 첫머리로 들어온다. 그룹 경계를 넘는 엣지와 같은 값이다 — archdraw 가 렌더 뒤 그런 엣지와 원인을 알려주니, 무엇을 옮기기 전에 그 안내부터 읽는다.
- **접기는 사슬을 따른다.** 줄은 그림이 읽히는 순서대로 최상위 상자 사이에서 끊기므로 사슬은 다음 줄 첫머리에서 이어지고, 그룹이 두 줄로 쪼개지지 않는다. 한 줄보다 긴 그룹은 그 안쪽도 같은 방식으로 접혀, 그림의 나머지보다 길게 뻗지 않는다.
- **최상위 형제를 묶는다.** 외부 의존과 매니지드 서비스를 각각 그룹으로 모으면 가로로만 길어지는 것을 막고 경계가 드러난다.
- **다만 묶는 데에는 대가가 있다.** 양 끝이 다른 그룹에 있는 엣지는 사이의 모든 그룹을 돌아서 그려진다. 많이 대화하는 둘 사이에 경계를 그으면 그림이 좁아지는 게 아니라 넓어진다. 렌더 뒤 archdraw 가 직선의 두 배 넘게 돌아간 엣지를 원인과 함께 짚어 준다 — 많이 대화하는 둘 사이의 경계면 묶어서 해결되고, `direction` 을 거스르는 엣지면 묶어도 안 된다.
- **접는 데에는 대가가 둘 있다.** 접힌 줄과 줄 사이를 잇는 엣지는 그 줄들을 돌아서 그려진다 — 그룹 경계와 같은 값이고, 렌더 뒤 archdraw 가 둘 중 어느 쪽인지 짚어 주니 손대기 전에 그 문구를 읽는다. 그리고 접는 단위가 사슬이 아니라 레이아웃의 레이어 순서라 주 사슬이 순서대로 안 읽힐 수 있다 — 잰 그림 여섯 중 넷에서 읽는 사람이 페이지를 거슬러 올라갔고 그중 둘은 번들 예제다. 접은 그림은 순서대로 읽히는지 확인하고 쓴다.
- **파일의 `provider` 에 그림이 쓰는 팩을 모두 적는다.** `-p` 는 그 실행 한 번만 덮어쓴다 — 플래그가 있어야만 그려지는 파일은 다음 사람이 열면 깨진 파일이다. 렌더 뒤 archdraw 가 짚어 준다.
- **라벨의 줄바꿈은 진짜 줄바꿈으로 넣는다** — 따옴표 라벨 안의 `"한\n줄"` 이나 `|-` 블록. 역슬래시를 둘 쓰면 `\n` 이 글자로 그려지고, 그만큼 넓어진 노드는 좁게 그리려던 것과 정반대다.
- **무엇이 만들어졌는지는 라벨이 아니라 `status` 로 적는다.** 노드·엣지에 `status: planned | in_progress | blocked | done | deployed` 을 주면 모든 출력에 표식이 붙고 상태 이름을 글자로 적은 범례가 따라온다. 라벨에 `[완료]` 를 적는 방식은 카드 크기와 주변 배치를 바꾸면서 렌더러에는 아무것도 알려주지 않는다. 노드와 그 노드로 들어오는 엣지는 별개의 답이다 — 캐시는 떠 있는데 앱이 아직 붙지 않았다면 노드는 `done`, 엣지는 `planned` 다.
- **`status` 는 작업에 대한 것이지 가동에 대한 것이 아니다.** `done` 은 작성 완료, `deployed` 는 제자리에 배포돼 도는 것이고, 지금 떠 있는가는 `scenarios` 다. 그룹 상태는 그룹의 것이고 자식에게 내려가지 않는다 — 자식 집계는 `rollup: true` 가 헤더에 따로 적는다.
- **`direction` 은 기본 방향이다.** 그룹에서 별도 방향을 지정할 수 있다. 흐름이 한 줄로 길면 `RIGHT`, 층이 쌓이면 `DOWN` 이 대체로 낫다.
- **id 는 영숫자·`-`·`_` 만.** 라벨에는 한글을 써도 되지만 id 에는 못 쓴다.
- 사실만 그린다. 확인하지 못한 구성요소는 넣지 않는다.

## 애니메이션 GIF 출력

`archdraw diagram.yaml -o diagram.gif -s 2`로 README에 넣을 간선 흐름 애니메이션을 출력한다. 1.2초, 20 fps, 24프레임을 반복하며 번들 글꼴과 HTML의 테마, 시나리오, 포커스, 그룹 접기, 간선 애니메이션 규칙을 따른다. `-s`는 PNG와 GIF 모두에 적용한다. 브라우저나 ffmpeg 설치가 필요 없다. 프레임당 1,600만 픽셀, 한 변 65,535픽셀을 넘으면 `-s`를 낮추거나 `--focus`/`--collapse`로 줄인다. GIF에는 조작 버튼이 없으며 시나리오를 자동 전환하지 않는다.

## 여러 다이어그램을 HTML 탭으로 묶기

`archdraw tabs overview.yaml processing.yaml admin.json -o architecture.html --title "시스템 아키텍처"`를 실행하면 다이어그램마다 탭이 생기고, 결과를 오프라인 HTML 파일 하나로 열 수 있다. 첫 파일이 기본 탭이다. 인자 순서가 탭 순서이고, 각 다이어그램의 `title`이나 확장자를 뺀 파일명이 탭 이름이다. 각 파일의 `provider`를 사용한다. 클릭하거나 방향키를 눌러 탭을 바꾸고, 각 탭에서 버튼으로 확대·축소하거나 화면에 맞출 수 있다. `--theme dark`로 다크 테마를 적용할 수 있다. 합치기 전에 `archdraw <input> --check --json`으로 각 파일을 검증한다.

## 시나리오 집중 보기와 내보내기

`archdraw diagram.yaml --scenario normal --focus -o normal.png`는 선택한 시나리오에서 제외된 노드·선을 숨기고 다시 배치한다. `down`으로 지정한 장애 노드는 장애 표시로 남긴다. 상위 그룹이 제외되면 자식과 연결선도 제외된다. `--focus`를 생략하면 기존 배치를 유지하고 제외 대상을 흐리게 한다. 두 옵션을 모두 생략하면 전체 그래프를 내보낸다.

HTML에는 기존 흐림 보기와 함께 Focus 전환 및 Export SVG / Export PNG 버튼이 있다. 현재 선택과 보기를 내보내며 이동·확대 변환과 트래픽 애니메이션은 제거한다. HTML PNG는 브라우저의 글꼴을 사용해 2배 크기로 저장하며 CLI PNG는 번들 글꼴을 사용한다. 외부 네트워크 없이 동작한다.

## 그룹 접기·펼치기

그룹에 `collapsed: true`를 지정하면 내부를 접은 개요로 시작한다. 숨긴 자식의 외부 연결은 가장 바깥쪽 접힌 그룹으로 연결하며 선의 id·라벨을 보존한다. 내부 연결은 숨기고 다시 배치한다. 일반 노드에는 이 필드를 지정할 수 없다.

HTML의 Groups 패널에서 그룹별 전환, Collapse all / Expand all을 사용할 수 있다. 브라우저에서도 같은 배치·SVG 렌더 코드를 실행하며 외부 통신이 없다. 시나리오와 내보내기에 함께 적용되고 저장 후 새로고침에도 유지한다. 인터랙티브 HTML은 약 1.7 MB의 배치 런타임과 사용한 아이콘만 포함한다.

CLI는 `--collapse all`, `--collapse project,other`, `--expand-all`을 제공한다. Core의 `RenderOptions.collapsed`에는 그룹 id 배열을 전달하며 `[]`는 모두 펼친다.

## 그룹별 방향과 경계 연결점

그룹의 `direction: RIGHT | DOWN`은 그 그룹 내부 배치에 적용되며 하위 그룹은 가장 가까운 방향을 상속한다. 별도 방향이나 포트가 있는 그룹을 독립 배치한 뒤 경계를 가로지르는 선을 이어 붙인다. `wrap`에서도 이런 그룹은 내부를 접지 않고 바깥 그래프를 접는다.

그룹에 `ports: [{ id: ssh, side: WEST }]`를 선언하고 선의 `fromPort`·`toPort`에 포트 id를 지정한다. 방향은 `NORTH | EAST | SOUTH | WEST`다. 선의 `from`·`to`는 그룹 id이며, 경계에서 내부 노드까지 별도 선으로 연결할 수 있다. 포트 이름은 그룹 안에서 고유해야 하고 선언되지 않은 포트는 오류다. 일반 노드에는 포트·배치 방향을 지정할 수 없다. SVG 연결점에는 `data-port-id`가 붙는다.

예: `from: monitor, to: project, toPort: ssh`와 `from: project, fromPort: ssh, to: api`를 연결한다. 배치만을 위해 보안 그룹을 합치지 않고 경계 연결 위치를 지정할 수 있다.

## JSON 품질 진단

`archdraw diagram.yaml --diagnostics quality.json -o diagram.png`는 렌더와 JSON 보고서를 함께 저장한다. `--diagnostics -`는 SVG 대신 JSON만 표준 출력으로 내보내며 `-o`를 함께 주면 렌더 파일도 만든다. 현재 선택한 시나리오·그룹 접기에 적용한다. 품질 경고 자체로 종료 코드는 바뀌지 않으며 잘못된 입력은 1이다. 배치가 필요한 진단과 검증 전용 `--check`는 함께 사용할 수 없다.

보고서는 `version: 1`, `coordinateSpace: "layout"`, 캔버스 크기, warning/info 개수와 `diagnostics`를 담는다. 항목마다 안정적인 id·code·severity·요소 id·메시지·수정 힌트가 있다. 코드는 `edge-detour`, `response-route`, `label-overlap`, `label-clipped`, `edge-crossing`, `edge-overlap`이며 우회 비율/원인, 라벨 영역 또는 교차점 좌표를 제공한다. 좌표는 제목·상태 범례를 제외한 배치 그래프 기준이다. 글자 크기는 레이아웃과 같은 추정값이므로 수정 후 이미지를 확인한다. 의도적으로 공유한 끝점은 교차에서 제외한다. 줄 접기의 평행 중첩선은 별도 `edge-overlap`으로 보고한다.

실제 응답선에는 `role: response`를 지정한다(`request`도 가능). 역방향의 긴 응답선은 info인 `response-route`로 구분하며 stderr 우회 경고에서 제외한다. 역방향이라는 이유만으로 응답이라고 추측하지 않고, 정방향 응답의 불필요한 우회는 계속 경고한다. Core는 `onLayout` 안에서 `diagnose(ir, root)`를 호출하면 두 번 배치하지 않고 같은 결과를 진단한다.

## 워크플로 역할과 복귀선

범용 픽토그램은 `provider: basic`, 서비스 아이콘과 조합할 때는 `provider: aws,brands,basic`을 쓴다. `archdraw types 대기 확인 분기 오류 -p basic`으로 검색한다. 정식 type과 영어 별칭에는 `basic-` 접두사를 붙이고 한국어 별칭도 쓸 수 있다. 대기는 시계·모래시계, 사용자 확인은 `basic-user-check`, 판단은 `basic-branch`, 실패는 `basic-error`를 쓴다. 물음표는 실제 질문에만 쓰며 확인된 벤더 마크를 역할 아이콘으로 대체하지 않는다.

최상위·그룹 `entry`는 직접 자식이어야 하며 배치만 안내한다. 진행 간선은 `layout: forward`, 같은 부모 안의 반복·수정 간선은 `layout: back`으로 줄 접기 이후 외곽 복귀선을 쓴다. 복귀선은 그룹 경계를 넘거나 이름 있는 포트를 사용할 수 없으므로 명시적인 경계 연결 단계를 쓴다. WEST·NORTH 포트에서 그룹 진입점으로 향하는 내부 간선은 진입점에 일직선으로 맞춘다. 실제 연결은 유지하며 교차가 모두 없어짐을 보장하지 않는다.

HTML·GIF에서 정적 워크플로는 문서에 `animation: none`을 쓴다. 명시적인 간선 `animation: flow`가 우선한다. 문서가 `flow`여도 planned·blocked 간선은 직접 `flow`를 쓰기 전까지 정지한다. 문서에서 생략하면 기존 기본값을 따른다. `--diagnostics`는 공통 끝점 구간을 제외한 줄 접기 평행 중첩선을 `edge-overlap`으로 보고한다. 검증에는 `invalid-entry`·`invalid-back-edge`, 실제 배치 실패에는 `routing-failed`가 추가될 수 있다.

## 한 정의에서 구조도·시퀀스·ERD 만들기

예매 예제로 시작해 세 탭을 한 HTML에 저장한다. 파일 이름이 이미 사용 중이면 다른 이름을 선택한다.

```sh
archdraw init system -o booking.yaml
archdraw lint booking.yaml --json
archdraw views booking.yaml -o booking.html
```

`init`은 system, architecture, sequence, erd, state, use-case, grid, flow, security, operations 중 하나를 받는다. 출력 경로를 생략하면 YAML을 표준 출력으로 보낸다. `guide`로 작성 기준을 살펴본다.

`views`는 구조도 입력에서 컬럼이 있는 노드를 ERD에 포함한다. `fromColumn`, `toColumn`, `cardinality` 중 하나가 있는 테이블 간 연결은 관계이며, 관계 표시가 없는 연결은 입력 순서대로 시퀀스 메시지가 된다. 한 개 이상의 테이블과 메시지가 필요하다. 시퀀스와 ERD에는 전체 시나리오의 항목이 합쳐진다.

`lint`는 고립된 노드, 누락된 제목·작업명, 연결 없는 외래키, 처리 한도 초과, 배치 경고를 점검한다. 유효한 입력은 경고가 있어도 성공하며 `--strict`는 경고가 있으면 종료 코드 1을 반환한다.

## OpenAPI에서 시작하기

`archdraw import openapi.yaml | archdraw - -o api.png`는 OpenAPI 3의 인라인 HTTP 작업을 응답 코드별로 나누고 요청·응답 미디어 타입과 스키마를 표시한다. `--models`는 모델 속성과 로컬 참조를 그린다. 배열, 중첩 객체, `allOf`·`oneOf`·`anyOf`를 기호로 요약하며 스키마 중첩은 16단계까지 허용한다. 외부 파일을 읽거나 DB 키를 추론하지 않는다.

### SQL·Prisma 모델 가져오기

`archdraw import schema.sql | archdraw - -o erd.png` 또는 `archdraw import schema.prisma`를 사용한다. 표준 입력은 `archdraw import - --format sql`처럼 형식을 지정한다. 입력을 실행하거나 DB에 접속하지 않는다.

SQL은 따옴표 없는 CREATE TABLE의 단순 타입, 길이·정밀도, PK·FK·UNIQUE·NOT NULL을 읽는다. 기본값 식과 ALTER TABLE은 지원하지 않는다. Prisma는 한 줄에 하나씩 작성한 스칼라 필드, 명시적 관계(fields와 references), 단일 컬럼 인덱스와 유일성, 복합 기본키를 읽는다. 암시적 다대다 관계나 물리적 이름 매핑은 변환하지 않는다.
