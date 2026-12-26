# 입력 스키마

[English](./schema.md) · **한국어**

`archdraw schema` 가 이 문서와 같은 계약을 JSON Schema 로 출력한다(zod 정의에서 파생 — 둘은 어긋날 수 없다).

## 단계와 메시지

| 위치 | 필드 | 규칙 |
|---|---|---|
| 문서 | `diagram` | `sequence`는 참여자와 메시지를 입력 순서로 배치한다. `architecture`, `erd`, `state`, `use-case`, `flow`는 기존 그래프 배치를 공유한다. 상태는 둥근 상자, 유즈케이스 그룹 안의 텍스트 목표는 타원으로 그린다. |
| 문서 | `subtitle`, `legend` | 한 줄 부제와 한 줄 문자열 배열로 된 하단 범례 |
| 그룹 | `stage` | 1 이상의 정수. 번호와 테두리 색으로 책임 영역을 구분한다. |
| 노드 | `table` | `headers`는 열 이름 배열, `rows`는 같은 열 수의 한 줄 문자열 배열을 담은 배열이다. 각각 하나 이상 필요하며 그룹과 `columns`에는 사용할 수 없다. |
| 연결 | `step`, `note` | 단계는 문서에서 고유한 ID 문자열이다. 숫자도 따옴표로 감싼다. S로 시작하면 주기 작업 색을 쓴다. 한 줄 해설은 단계 또는 연결 ID와 함께 하단에 표시한다. |
| 연결 | `cardinality` | 출발점에서 도착점 순으로 `1:1`, `1:N`, `N:1`, `N:M`을 라벨에 표시한다. 컬럼 관계는 라벨에 직접 쓴다. |
| 그룹·노드·연결 | `color` | 따옴표로 감싼 6자리 RGB 색상(예: `"#b15c22"`). 테두리 또는 연결선 색을 정한다. |
| 텍스트 노드 | `callout` | [예매 구조](../examples/train-reservation.yaml)의 입장 스케줄러처럼 상자 하단에 한 줄 설명을 넣는다. 아이콘, 그룹, 표, 상태, 유즈케이스, 시퀀스에는 쓸 수 없다. |
| 연결 | `fromColumn`, `toColumn` | [ERD](../examples/orders-erd.yaml)에서 출발 테이블 오른쪽과 도착 테이블 왼쪽을 지정한 컬럼 행에 고정한다. `layout: back`과 함께 쓸 수 없다. 관계의 1은 막대, N과 M은 까마귀발로 표시한다. |
| 시퀀스 연결 | `fragment` | `{kind: loop, condition: 입장 대기 중}`처럼 쓴다. 종류와 조건이 같은 연속 메시지를 묶는다. `alt` 뒤에 `else`를 이어 붙일 수 있다. 중첩은 `fragments`를 사용한다. 자기 호출은 `from`과 `to`에 같은 ID를 쓴다. |

[시퀀스 예제](../examples/booking-sequence.yaml)는 한 줄 텍스트 상자만 참여자로 받는다. 그룹, 아이콘, 도메인, 테이블, 여러 줄 메시지와 `layout: back`은 사용할 수 없다. 응답선은 `style: dashed`로 구분한다. [예제 갤러리](gallery.ko.md)

## 최상위

| 필드 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `provider` | `aws` \| `gcp` \| `brands` \| `basic` | `aws` | 그릴 때 쓸 아이콘 팩. CLI 는 `-p` 가 없으면 이 값을 쓰고, `-p aws,brands` 로 여러 개를 건다 |
| `title` | string | — | 화면 제목, SVG `<title>`과 접근성 라벨 |
| `direction` | `RIGHT` \| `DOWN` | `RIGHT` | 기본 흐름 방향. 그룹에서 별도 방향을 지정할 수 있다 |
| `entry` | string | — | 최상위 흐름의 진입 노드·그룹. 직접 자식 id만 지정 |
| `animation` | `none` \| `flow` | — | HTML·GIF 간선 움직임의 문서 기본값. 간선의 명시적 값이 우선 |
| `shape` | `icon` \| `card` | `icon` | 노드 기본 표현. `icon` 은 마크 아래 이름(AWS 관례), `card` 는 마크 옆 이름(GCP 관례) |
| `wrap` | boolean | `false` | 긴 사슬을 여러 줄로 접는다. 끄면 200 노드 사슬이 폭 수만 픽셀짜리 띠가 된다 |
| `rollup` | boolean | `false` | 그룹 헤더에 안에 든 것의 상태 집계를 적는다 — `2/3 done`. 그룹 자신의 상태는 따로 남는다 |
| `nodes` | Node[] | `[]` | 노드 목록 |
| `groups` | Node[] | `[]` | `nodes` 의 별칭. 최상위가 전부 컨테이너일 때 읽기 좋다 |
| `edges` | Edge[] | `[]` | 연결 |
| `scenarios` | Scenario[] | `[]` | 다이어그램을 읽을 수 있는 상태들. HTML에는 상태 버튼이 생기며 SVG·PNG는 `--scenario`로 선택 가능 |

## Node

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `id` | string | ✓ | **`A-Z a-z 0-9 - _` 만.** 점·공백·한글은 거부된다 |
| `label` | string | — | 표시 이름. 한글 가능. 생략하면 `id` 를 쓴다. `\n` 으로 줄을 나누면 이름 아래에 식별자·URL 을 붙일 수 있다 |
| `type` | string | — | 서비스 slug 또는 별칭(`ecs`, `s3`). 리프면 아이콘, 컨테이너면 헤더 배지로 그린다 |
| `kind` | string | — | 컨테이너가 무엇인지 이름 붙인다(`vpc`, `region`, `account`...). `type` 을 함께 줘 헤더에 아이콘을 붙일 수 있다. 노드를 컨테이너로 만들지는 않는다 |
| `parent` | string \| null | — | 평면 형에서 상위 컨테이너 id |
| `shape` | `icon` \| `card` | — | 이 노드의 표현. 다이어그램 기본값을 덮어쓴다 |
| `columns` | TableColumn[] | — | 이 리프 노드를 DB 테이블로 그린다 |
| `domain` | string | — | 이 노드가 응답하는 주소. 마크 **위**에 작게 그려져 서비스 이름과 섞이지 않는다 |
| `external` | boolean | — | 그리는 시스템 바깥의 것. 이렇게 표시한 그룹 안은 스스로 달리 말하지 않는 한 전부 바깥이다. 애니메이션 HTML 렌더에서만 쓰여 들어오는·머무는·나가는 트래픽의 색을 가른다 |
| `status` | `planned` \| `in_progress` \| `blocked` \| `done` \| `deployed` | — | 얼마나 만들어졌는지. 그룹 자신의 상태이고 자식에게 내려가지 않는다 — VM 이 있다고 그 안의 것이 배포된 것은 아니다 |
| `when` | string[] | — | 이것이 살아 있는 시나리오 id 들. 안 쓰면 전부 |
| `down` | string[] | — | 이것이 죽은 시나리오 id 들 — 그냥 없는 것이 아니라 색이 빠진 채로 그려진다 |
| `collapsed` | boolean | — | 그룹 내부를 접은 개요로 시작하며 일반 노드에는 사용 불가 |
| `direction` | `RIGHT` \| `DOWN` | — | 그룹 내부 방향. 하위 그룹에서 상속 |
| `entry` | string | — | 그룹 내부 흐름의 진입점인 직접 자식 id. 그룹 전용 |
| `ports` | `{ id, side }[]` | — | 그룹 경계 연결점. side는 `NORTH`, `EAST`, `SOUTH`, `WEST` |
| `children` | Node[] | — | 중첩 형에서 하위 노드 |

여러 줄 라벨은 참조 아키텍처가 이름 아래 식별자를 적는 방식과 같다.

```yaml
- { id: cdn, type: cloudfront, label: "CloudFront\n(E3B54WIT00QZZG)\n(portal.example.com)" }
```

`type`과 `columns`가 없는 노드는 **라벨 박스**로 그린다.

`children` 이 있거나, `groups` 에 있거나, 무언가가 `parent` 로 가리키면 컨테이너다. `kind` 는 컨테이너에 이름을 붙일 뿐 컨테이너로 만들지 않는다.

### DB 테이블

중첩 형과 평면 형의 리프 노드에 `columns`를 사용할 수 있다. 표 제목은 `label`(생략 시 `id`)을 쓰고 컬럼은 입력 순서대로 한 행씩 표시한다. `columns`가 있으면 `shape`보다 우선하며, 노드에 `type`을 넣으면 제목 옆에 아이콘이 붙는다.

| 컬럼 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `name` | string | ✓ | 한 줄로 적으며 같은 테이블에서 유일해야 하는 컬럼명 |
| `type` | string | — | `uuid`, `numeric(12, 2)` 같은 한 줄 자료형 |
| `primaryKey` | boolean | — | `true`면 `PK` 표시 |
| `foreignKey` | boolean | — | `true`면 `FK` 표시 |

컬럼은 하나 이상 필요하며 같은 행에 두 키를 함께 표시할 수 있다. `edges`의 끝점에는 테이블 노드 ID를 쓰고, 관계에 쓰이는 컬럼은 `user_id = id`처럼 엣지 라벨로 적을 수 있다.

[DB 테이블 예제](../examples/database-tables.yaml)를 참고한다.

## Edge

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `id` | string | — | 출력에서 이 엣지를 찾을 이름. **`A-Z a-z 0-9 - _` 만**, 엣지끼리 겹치면 안 된다. 안 쓰면 `from->to` 로 이름 붙고, 같은 쌍의 두 번째 엣지는 `from->to#2` 다 |
| `from` | string | ✓ | 출발 노드 id |
| `to` | string | ✓ | 도착 노드 id |
| `fromPort` / `toPort` | string | — | 해당 끝점 그룹에 선언한 포트 id |
| `role` | `request` \| `response` | — | 실제 응답선의 역방향 경로를 info로 구분 |
| `layout` | `forward` \| `back` | — | 배치 의도. `back`은 이름 있는 포트 없이 같은 부모의 두 노드를 외곽 복귀선으로 연결 |
| `label` | string | — | 선 위에 표시 |
| `style` | `solid` \| `dashed` | — | 기본 `solid` |
| `status` | `planned` \| `in_progress` \| `blocked` \| `done` \| `deployed` | — | 이 연결이 존재하는지. 양 끝 노드의 상태와 무관하다 |
| `animation` | `none` \| `flow` | — | HTML 에서 흐르는 점선. `planned`·`blocked` 엣지는 기본 꺼짐, 나머지는 켜짐 |
| `when` | string[] | — | 이 엣지가 트래픽을 나르는 시나리오 id 들. 안 쓰면 전부 |

## Status

`status` 는 그것이 **얼마나 존재하는가**를 말한다 — 돌아가고 있는가(`scenarios`)와도, 경계 어느 쪽인가(`external`)와도 다른 축이다. SVG·PNG·HTML 어디에나 그려진다. 상태를 그리는 이유가 대개 보고서에 넣기 위해서이기 때문이다.

```yaml
nodes:
  - { id: redis, type: redis, label: Redis, status: done }
  - { id: api, type: ecs, label: Go API, status: in_progress }
edges:
  - { from: api, to: redis, label: get, status: planned }
```

노드는 모서리에, 그룹은 헤더에, 엣지는 라벨 옆에 배지를 단다. 상태마다 색뿐 아니라 모양이 다르다 — 고리·반원·막대·체크·재생 표시 — 그래서 흑백으로 인쇄해도 읽히고, 그래프 아래에 상태 이름을 글자로 적은 범례가 함께 그려진다. 그 도면이 실제로 쓴 상태만 나온다.

`planned`·`blocked` 엣지는 상태 색을 입고, `planned` 은 옅게 그려진다. `done`·`deployed` 엣지는 상태가 없는 엣지와 똑같이 그린다 — 존재하는 연결은 그냥 선이다.

움직임은 트래픽에 대한 주장으로 다룬다. 그래서 `planned`·`blocked` 엣지는 HTML 에서 애니메이션이 붙지 않는다. 움직임 자체가 요점인 엣지는 `animation: flow` 로 되살리고, 만들어졌지만 조용히 두고 싶으면 `animation: none` 을 쓴다.

`done` 은 작성 완료, `deployed` 는 제자리에 배포돼 도는 것이다 — 필드 둘이 아니라 사다리 하나라서 요소마다 표식이 하나다. 옛 버전이 돌고 새 버전을 작성 중이면 `in_progress` 다.

그룹 상태는 그룹의 것이고 자식에게 내려가지 않는다 — VM 을 만들었다고 그 안의 서비스가 배포되지 않는다. 그룹 안이 얼마나 끝났는지 보려면 최상위에 `rollup: true` 를 준다. 그러면 그룹 헤더마다 안에 든 것을 깊이와 상관없이 세어 `2/3 done` 처럼 적는다 — `deployed` 는 끝난 것으로 세고, 상태가 없는 것은 빼며, 그룹 자신의 표식을 대신하지 않고 옆에 둔다.

## Scenario

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `id` | string | ✓ | 노드 id 와 같이 **`A-Z a-z 0-9 - _` 만** |
| `label` | string | — | 버튼에 쓰이는 글자. 기본값은 `id` |

시나리오가 무엇을 바꾸는지 나열하는 대신 **요소가 자기가 언제 살아 있는지**를 말한다. 한 줄이 한 요소를 설명해서 생성기가 한 번에 뱉을 수 있다. 선언되지 않은 이름을 쓰면 조용히 빠지는 게 아니라 오류다.

레이아웃은 모든 요소가 있는 채로 한 번만 잡고 시나리오는 무엇을 그릴지만 바꾼다 — 버튼을 눌러도 그림이 움직이지 않는다. 대가 하나는 의도한 것이다: 요소는 살아 있거나 아니거나뿐이라, 고장 → 감지 → 복구처럼 단계를 밟는 시나리오는 순서로 쓸 수 없다.

## 출력에서 요소 찾기

렌더된 노드와 그룹에는 `data-node-id`, 엣지에는 `data-edge-id` 가 붙고, 상태가 있으면 `data-status` 도 붙는다. 위치가 아니라 이름이라 같은 파일은 렌더할 때마다 같은 id 를 내고, 요소를 하나 더해도 나머지의 id 는 그대로다. 스크립트로 상태를 바꾸거나, 클릭을 잇거나, 두 렌더를 비교할 때 이것으로 찾는다.

```html
<g transform="translate(96, 40)" data-node-id="api" data-status="in_progress">
<g data-edge-id="api-&gt;redis" data-status="planned">
```

## 두 가지 입력 형태

같은 그림을 중첩 형과 평면 형 어느 쪽으로도 쓸 수 있다. 내부에서는 평면 IR 하나로 정규화된다.

중첩 형 — 사람이 쓰기 좋다.

```yaml
provider: aws
groups:
  - id: vpc
    kind: vpc
    label: prod-vpc
    children:
      - { id: alb, type: alb, label: public alb }
      - { id: api, type: ecs, label: api }
edges:
  - { from: alb, to: api, label: https }
```

평면 형 — 생성기가 쓰기 좋다. 재귀가 없어 한 번에 뱉기 쉽다.

```yaml
provider: aws
nodes:
  - { id: vpc, kind: vpc, label: prod-vpc }
  - { id: alb, type: alb, label: public alb, parent: vpc }
  - { id: api, type: ecs, label: api, parent: vpc }
edges:
  - { from: alb, to: api, label: https }
```

## 거부되는 것

| 입력 | 메시지 |
|---|---|
| 없는 slug | `Unknown type 'lambdaa'.` + 유사 후보 |
| 오타 키 | `Unrecognized key: "typ"` |
| 끊긴 엣지 | `Edge a -> ghost references unknown node 'ghost'` |
| 중복 id | `Duplicate id` |
| id 문자 위반 | `id must be alphanumeric with - or _` |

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

보고서는 `version: 1`, `coordinateSpace: "layout"`, 캔버스 크기, warning/info 개수와 `diagnostics`를 담는다. 항목마다 안정적인 id·code·severity·요소 id·메시지·수정 힌트가 있다. 코드는 `edge-detour`, `response-route`, `label-overlap`, `label-clipped`, `edge-crossing`, `edge-overlap`이며 우회 비율/원인, 라벨 영역 또는 교차점 좌표를 제공한다. 좌표는 제목·상태 범례를 제외한 배치 그래프 기준이다. 글자 크기는 레이아웃과 같은 추정값이므로 수정 후 이미지를 확인한다. 의도적으로 공유한 끝점은 교차에서 제외하며 줄 접기 평행 중첩선은 별도 `edge-overlap`으로 보고한다.

실제 응답선에는 `role: response`를 지정한다(`request`도 가능). 역방향의 긴 응답선은 info인 `response-route`로 구분하며 stderr 우회 경고에서 제외한다. 역방향이라는 이유만으로 응답이라고 추측하지 않고, 정방향 응답의 불필요한 우회는 계속 경고한다. Core는 `onLayout` 안에서 `diagnose(ir, root)`를 호출하면 두 번 배치하지 않고 같은 결과를 진단한다.

## 워크플로 진입점과 복귀선

최상위 `entry`는 직접 자식인 노드·그룹, 그룹의 `entry`는 그 그룹의 직접 자식을 가리킨다. 배치 힌트이며 실행 규칙이나 새 간선을 만들지 않는다. `WEST`·`NORTH` 포트에서 진입점으로 이어지는 명시적 내부 간선이 있으면 포트를 해당 카드의 진입 면에 맞춰 일직선으로 연결한다. 진입점을 지정한 배치의 입력 화살표는 경계 점과 간격을 둔다.

주 흐름에 `layout: forward`, 반복·수정 간선에 `layout: back`을 지정한다. 복귀선은 진행 방향의 레이어 계산에서 빼고 줄 접기 이후 같은 부모의 노드 외곽으로 돌린다. `RIGHT`는 아래쪽, `DOWN`은 오른쪽이며 복귀 간선마다 별도 외곽 통로를 쓴다. 원래 끝점·간선 id와 화살표 방향은 유지한다. `style`은 별개다. 점선이 복귀를 뜻하거나 복귀가 응답을 뜻하지 않는다.

`back`은 이름 있는 포트(`fromPort`·`toPort`) 없이 같은 직접 부모의 노드끼리만 지원한다. 그룹을 넘는 복귀는 명시적 경계 연결 단계나 일반 배치를 쓰며, 지원하지 않는 `back`은 `invalid-back-edge`로 거부한다. 직접 자식이 아닌 `entry`는 `invalid-entry`다. 진입점·복귀선이 있는 그룹은 독립 배치한 뒤 경계 간선을 다시 연결한다. 교차가 모두 없어지는 보장은 없으므로 진단과 실제 그림을 함께 확인한다.

```yaml
provider: basic
entry: check
animation: none
nodes:
  - { id: check, type: basic-shield }
  - { id: answer, type: basic-message }
edges:
  - { from: check, to: answer, layout: forward }
  - { from: answer, to: check, layout: back, style: dashed, label: 재검사 }
```

문서의 `animation: none`은 HTML·GIF 전체의 간선을 정지시킨다. 간선에 명시한 `animation: flow`가 우선한다. 문서가 `flow`여도 `planned`·`blocked`는 간선에 직접 `flow`를 적지 않으면 정지한다. 문서 기본값을 생략하면 기존 동작을 유지한다. SVG·PNG는 항상 정적이다. [`examples/workflow-loops.yaml`](../examples/workflow-loops.yaml)을 참고한다.

`wrap: true`인 도면은 겹친 평행 간선을 `edge-overlap`으로 추가 진단한다. 겹침 좌표와 `cause: "wrap"`을 포함하며 출발·도착점의 공통 분기 구간은 제외한다.


## 영역과 처리량

[예매 처리량](../examples/booking-lanes.yaml)처럼 문서에 `grid: {columns: 3, lanes: [접속, 입장, 예매], align: center}`를 지정한다. 행 이름은 선택 사항이다. 각 축은 1~100이며 텍스트 노드의 `cell: {row: 2, column: 1}`이 자리를 예약한다. 나머지는 빈칸을 행 순서로 채운다. 정렬은 start, center, end 중 하나다. 명시한 셀에는 `annotation`으로 아래에 한 줄 설명을 연결한다. 일반 그룹·아이콘·표·자기 호출·복귀선·줄 접기와 섞을 수 없다.

연결에 `traffic: {rate: 130, capacity: 100}`를 쓰면 초당 요청량과 한도를 표시한다. 한도를 초과하면 OVERLOAD로 표시한다. 문서의 `colorKey`는 `{label, color}` 배열이다. HTML에서 Play와 Next는 입력 순으로 번호가 있는 경로를 강조한다. Compare는 각 시나리오의 활성 요소를 나란히 그린다.

[병렬 처리](../examples/parallel-checks.yaml)에서 `fragments`는 바깥부터 최대 5개이며 alt, else, loop, par를 지원한다. `activate: true`는 수신자의 첫 반대 방향 응답까지 활성화 막대를 그린다. 응답이 없으면 짧은 막대로 표시한다.

테이블 컬럼에는 `nullable`, `unique`, `index`를 지정한다. 복합 기본키는 해당 컬럼마다 `primaryKey: true`를 준다. 관계의 `fromOptional`과 `toOptional`은 해당 끝에 원을 붙여 0개를 허용한다.
