# archdraw

[English](./README.md) · **한국어**

YAML 로 클라우드 아키텍처 다이어그램(SVG/PNG/GIF/HTML)을 그리는 CLI·라이브러리. AWS 793 · GCP 216 · 브랜드/OSS 3,453 개의 아이콘을 쓴다.

**AI CLI 가 쓰라고 만들었다** — archdraw 는 LLM 을 호출하지 않는다. 에이전트가 YAML 을 쓰면 archdraw 가 그린다.

[설계 예제 갤러리](./docs/gallery.ko.md) · [설계 가이드](./docs/design.ko.md)

![web-app 예제](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/web-app.png)

위 그림은 [`examples/web-app.yaml`](./examples/web-app.yaml) 을 그대로 렌더한 것이다.

```bash
npx archdraw examples/web-app.yaml -o web-app.png
```

## 시작하기

Node.js 22.24.0 이상(22.x), 24.24.0 이상(24.x), 26.15.1 이상(26.x)이 필요하다. 설치 없이 바로:

```bash
cat <<'YAML' | npx archdraw - -o out.png
provider: aws
nodes:
  - { id: alb, type: alb, label: public alb }
  - { id: api, type: ecs, label: api }
  - { id: atlas, label: MongoDB Atlas }
edges:
  - { from: alb, to: api, label: https }
  - { from: api, to: atlas, label: query }
YAML
```

`type`을 쓰면 벤더 아이콘을, 생략하면 라벨 상자를 그린다. `columns`를 적으면 자료형과 키가 있는 DB 테이블을 그릴 수 있다. [DB 테이블 예제](./examples/database-tables.yaml)

## CLI

자동화에서는 `--check --json`으로 오류 코드·입력 경로·요소 ID·수정 힌트를 읽는다. [검증 보고서 계약](./docs/agents.ko.md#검증-json)을 참고한다.

```bash
archdraw <input> [-o out] [-p aws,brands] [--theme dark]  # 렌더. input 이 - 면 stdin, -o 생략 시 stdout
archdraw <input> --check                                  # 검증만. 실패 시 exit 1
archdraw <input> --check --json                           # 자동화용 검증 보고서
archdraw types <query> [-p aws,brands]                    # 쓸 수 있는 type 검색
archdraw init [kind] [-o new.yaml]
archdraw lint <input> [--json] [--strict]
archdraw views <input> -o new.html
archdraw import <input> --format sql|prisma|openapi
archdraw guide [topic]
archdraw examples [name]
archdraw examples train-reservation | archdraw - -o booking.png
archdraw import openapi.yaml [--models] > diagram.json
archdraw schema [--flat]                                  # 입력 계약을 JSON Schema 로
archdraw tabs <input...> -o architecture.html            # 여러 다이어그램을 한 HTML의 탭으로
archdraw serve <file> --watch [--port 4173]               # 저장할 때마다 다시 그리는 미리보기
```

| 옵션 | |
|---|---|
| `-o, --out <file>` | 확장자가 `.png`면 정적 이미지, `.gif`면 트래픽 애니메이션, `.html`이면 인터랙티브 뷰어, 그 외는 SVG. 생략하면 stdout |
| `-p, --provider <names>` | 불러올 아이콘 팩. 쉼표로 여러 개 (`aws,gcp,brands,basic`). 생략하면 다이어그램의 `provider` |
| `-s, --scale <n>` | PNG/GIF 배율. 0 초과 10 이하. 기본 `2` |
| `--theme <name>` | `light` 또는 `dark`. 기본 `light` |
| `--check` | 아무것도 쓰지 않고 검증만 |

해석되지 않는 `type` 은 조용히 대체되지 않고 후보와 함께 실패한다 — 잘못된 아이콘이 그려지는 것보다 낫다.

```
Unknown type 'lambdaa'.
  Did you mean: lambda?
```

### 아이콘 검색 JSON

`archdraw types 대기 redis -p basic,brands --json`은 질의 순서대로 `results`를 출력한다. 각 항목은 `query`, `matched`, 전체 개수 `total`, 상위 `matches`(provider, slug, 선택 alias), 다른 팩의 `alternatives`를 담는다. 미일치 질의가 하나라도 있으면 결과를 모두 출력하고 코드 1로 끝난다. 질의가 없으면 팩별 선택을 합산한 개수를 출력한다.

## 애니메이션 GIF

```bash
npx archdraw diagram.yaml -o diagram.gif -s 2
npx archdraw diagram.yaml --scenario normal --focus -o normal.gif
```

HTML과 같은 간선 흐름을 1.2초, 20 fps, 24프레임으로 반복 재생한다. 번들 글꼴을 사용하며 `--theme`, `--scenario`, `--focus`, 그룹 접기 옵션을 적용한다. `animation: none`과 planned/blocked 간선은 명시적으로 덮어쓰지 않으면 움직이지 않는다. 브라우저나 ffmpeg 설치가 필요 없다. 프레임당 1,600만 픽셀, 한 변 65,535픽셀까지 지원하며 큰 다이어그램은 `-s`를 낮추거나 그룹을 접는다.

README에 `![Architecture](./diagram.gif)`로 넣을 수 있다. GIF는 선택한 보기만 재생하며 시나리오 전환과 그룹 조작은 HTML 뷰어에서 사용한다.

## 입력

두 가지 형태를 받는다. 사람은 중첩 형(`children`)이 편하고, 생성기는 재귀 없는 평면 형(`parent`)이 편하다. 둘은 같은 그림이 된다.

```yaml
# 중첩 형
groups:
  - id: vpc
    label: Production VPC
    kind: vpc
    children:
      - { id: api, type: ecs, label: API }
```

```yaml
# 평면 형
nodes:
  - { id: vpc, kind: vpc, label: Production VPC }
  - { id: api, type: ecs, label: API, parent: vpc }
```

전체 필드는 [`docs/schema.ko.md`](./docs/schema.ko.md) 에 있다. 기계가 읽을 형태는 `npx archdraw schema` 가 JSON Schema 로 내며, zod 정의에서 파생하므로 문서와 어긋나지 않는다.

## 예제

[설계 질문별 가이드](./docs/design.ko.md)

<details>
<summary><a href="./examples/train-reservation.yaml">기차표 예매와 입장 제어</a></summary>

![기차표 예매와 입장 제어](./docs/img/train-reservation.png)

</details>

<details>
<summary><a href="./examples/database-tables.yaml">주문과 사용자 관계</a></summary>

![주문과 사용자 관계](./docs/img/database-tables.png)

</details>

<details>
<summary><a href="./examples/group-routing.yaml">그룹 경계 연결</a></summary>

![그룹 경계 연결](./docs/img/group-routing.png)

</details>

<details>
<summary><a href="./examples/workflow-loops.yaml">검토와 재시도</a></summary>

![검토와 재시도](./docs/img/workflow-loops.png)

</details>

규모가 달라져도 문법은 같다. 아래 그림은 전부 `examples/` 의 YAML 을 그대로 렌더한 것이다.

```bash
npx archdraw examples/startup.yaml -o startup.png
```

### 초기 — [`examples/startup.yaml`](./examples/startup.yaml)

단일 AZ. EC2 하나가 전부고 나머지는 관리형에 맡긴다.

![startup 예제](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/startup.png)

### 중간 — [`examples/growth.yaml`](./examples/growth.yaml)

멀티 AZ. 모놀리스를 ECS 서비스로 쪼개고 큐·캐시·읽기 복제본과 관측을 분리한다.

![growth 예제](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/growth.png)

### 대규모 — [`examples/enterprise.yaml`](./examples/enterprise.yaml)

계정으로 경계를 긋고 리전을 두 개 굴린다. EKS·Aurora Global·MSK 위에 데이터 플랫폼과 공용 서비스 계정이 붙는다.

![enterprise 예제](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/enterprise.png)

### 그 밖 — 같은 문법이 취하는 다른 모양들

렌더 방법은 같다. 열어서 보면 된다.

<details>
<summary><a href="./examples/serverless-api.yaml"><code>serverless-api.yaml</code></a> — API Gateway·Lambda·EventBridge — 놓을 서버가 없고 관리형 서비스뿐이다</summary>

![serverless-api](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/serverless-api.png)

</details>

<details>
<summary><a href="./examples/gcp-data-platform.yaml"><code>gcp-data-platform.yaml</code></a> — GCP 를 <code>shape: card</code> 와 <code>direction: DOWN</code> 으로, 계층을 쌓아서</summary>

![gcp-data-platform](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/gcp-data-platform.png)

</details>

<details>
<summary><a href="./examples/k8s-onprem.yaml"><code>k8s-onprem.yaml</code></a> — 자체 호스팅만 — 제품 자신의 마크를 쓰고 관리형 아이콘을 대신 세우지 않는다</summary>

![k8s-onprem](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/k8s-onprem.png)

</details>

<details>
<summary><a href="./examples/ml-platform.yaml"><code>ml-platform.yaml</code></a> — 생성기가 뱉는 평면 형, 팩 둘을 동시에</summary>

![ml-platform](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/ml-platform.png)

</details>

<details>
<summary><a href="./examples/iot-telemetry.yaml"><code>iot-telemetry.yaml</code></a> — <code>external</code> 로 표시한 기기군에서 시작해 핫·콜드 저장으로 흘러든다</summary>

![iot-telemetry](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/iot-telemetry.png)

</details>

<details>
<summary><a href="./examples/cicd-gitops.yaml"><code>cicd-gitops.yaml</code></a> — 배포 파이프라인 — 클러스터 둘이 그 종착지다</summary>

![cicd-gitops](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/cicd-gitops.png)

</details>

<details>
<summary><a href="./examples/hybrid-network.yaml"><code>hybrid-network.yaml</code></a> — 데이터센터와 깊게 중첩된 VPC 서브넷 사이의 Direct Connect·VPN</summary>

![hybrid-network](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/hybrid-network.png)

</details>

<details>
<summary><a href="./examples/jamstack-edge.yaml"><code>jamstack-edge.yaml</code></a> — 처음부터 끝까지 관리형 플랫폼, 마크가 없는 자리는 아이콘 없는 상자로</summary>

![jamstack-edge](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/jamstack-edge.png)

</details>

<details>
<summary><a href="./examples/batch-etl.yaml"><code>batch-etl.yaml</code></a> — <code>wrap: true</code> 가 긴 사슬을 순서대로 읽히는 여러 줄로 접는 모습</summary>

![batch-etl](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/batch-etl.png)

</details>

<details>
<summary><a href="./examples/multicloud.yaml"><code>multicloud.yaml</code></a> — 세 팩을 한꺼번에 — AWS 서빙 옆에 GCP 분석</summary>

![multicloud](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/multicloud.png)

</details>

<details>
<summary><a href="./examples/cache-failover.yaml"><code>cache-failover.yaml</code></a> — 한 레이아웃 위에 시나리오 셋 — <code>-o x.html</code> 로 내보내 버튼을 눌러 본다</summary>

![cache-failover](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/cache-failover.png)

</details>

<details>
<summary><a href="./examples/build-status.yaml"><code>build-status.yaml</code></a> — 무엇이 만들어졌고 무엇이 아직인지를 한 그림에 — 상태 표식과 범례</summary>

![build-status](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/build-status.png)

</details>

## 문서

| | |
|---|---|
| [`docs/schema.ko.md`](./docs/schema.ko.md) | 입력 계약 — 전체 필드, 두 가지 입력 형태, 거부되는 것 |
| [`docs/agents.ko.md`](./docs/agents.ko.md) | 에이전트 사용법 — 어휘 탐색 → 검증 → 렌더 |
| [`examples/`](./examples) | 위 [예제](#예제) 전부의 원본 YAML |


## 워크플로 픽토그램

벤더와 무관한 역할은 `provider: basic`, 서비스 아이콘과 함께 쓰려면 `provider: aws,brands,basic`을 지정한다. 정식 이름은 `basic-`으로 시작해 기존 서비스 마크를 덮어쓰지 않는다. 영어 별칭도 같은 접두사를 쓰고 `대기` 같은 한국어 별칭도 지원한다.

```bash
npx archdraw types 대기 확인 분기 오류 -p basic
npx archdraw examples/workflow-loops.yaml -o workflow.png
```

```yaml
provider: basic
shape: card
animation: none
nodes:
  - { id: waiting, type: basic-clock, label: 확인 대기 }
  - { id: decide, type: basic-branch, label: 결과 분기 }
  - { id: failed, type: basic-error, label: 실패 }
```

[아이콘 64개 목록](./packages/icons-basic/README.ko.md)에서 이름을 고른다. 반복 흐름은 최상위·그룹 `entry`, 진행 간선 `layout: forward`, 같은 부모 사이 복귀 간선 `layout: back`을 사용한다. [계약과 제한](./docs/schema.ko.md#워크플로-진입점과-복귀선)을 확인한다. 문서의 `animation: none`은 HTML·GIF 전체를 정지시키고, 간선의 명시적인 `flow`만 이를 덮어쓴다.

## 패키지

| 패키지 | 역할 |
|---|---|
| [`archdraw`](./packages/cli) | CLI. 네 아이콘 팩과 폰트를 번들해 `npx` 로 바로 동작한다 |
| [`@archdraw/core`](./packages/core) | 파싱·검증·ELK 레이아웃·SVG 렌더. 아이콘 자산 없음 |
| [`@archdraw/react`](./packages/react) | `<Architecture />` 컴포넌트 |
| [`@archdraw/icons-aws`](./packages/icons-aws) · [`@archdraw/icons-gcp`](./packages/icons-gcp) | 클라우드 공식 아이콘 + slug/alias 레지스트리. 의존성 0 |
| [`@archdraw/icons-brands`](./packages/icons-brands) | 브랜드·OSS 아이콘(Simple Icons, CC0). Redis·nginx·MongoDB 등 |
| [`@archdraw/icons-basic`](./packages/icons-basic) | 범용 픽토그램 64개: 대기·확인·분기·오류·문서·인프라(MIT) |

## 렌더에 대해

- SVG 렌더는 DOM 을 타지 않는다. 브라우저와 Node 가 같은 코드로 같은 결과를 낸다.
- PNG 는 번들한 Noto Sans KR 로만 래스터화한다 — 시스템 폰트에 기대지 않으므로 어느 머신에서나 같은 그림이 나온다. 라틴·한글 범위는 [`packages/cli/fonts`](./packages/cli/fonts) 참조.
- 레이아웃은 [ELK](https://eclipse.dev/elk/) 가 잡는다. 간선은 직교로 라우팅되어 아이콘을 피한다.

## 개발

```bash
pnpm install
pnpm build          # tsdown (ESM + d.mts)
pnpm test           # vitest — core 의 SVG 스냅샷 포함
pnpm typecheck
pnpm lint           # biome
pnpm icons:sync aws # 공식 아이콘 배포본 → packages/icons-aws/svg
pnpm changeset      # 버전 제안
```

Node 22.24.0, pnpm 10. `pnpm install` 전에 `fnm install`과 `fnm use`로 `.node-version`의 버전을 선택한다. CI와 npm 발행도 같은 파일을 읽는다. 워크스페이스 설치는 `engine-strict=true`로 Node 요구사항을 강제한다. `pnpm icons:sync` 는 `unzip` 을 쓴다.

CI는 Node 22에서 전체 검사하고 같은 빌드·설치된 의존성으로 Node 24·26의 CLI 실행만 검사한다. 두 버전에서 전체 테스트나 빌드를 반복하지 않는다. Vite·launch-editor의 전이 보안 패치는 `pnpm.overrides`에 고정한다.

## 라이선스

코드는 MIT. 아이콘·폰트 자산은 각 소유자의 것이며 해당 약관을 따른다 — 각 패키지의 `NOTICE` 를 참조한다.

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
