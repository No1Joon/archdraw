# archdraw

[English](./README.md) · **한국어**

YAML 로 클라우드 아키텍처 다이어그램(SVG/PNG/GIF/HTML)을 그리는 CLI. AWS 793 · GCP 216 · 브랜드/OSS 3,453 개의 아이콘과 폰트를 번들해 `npx` 로 바로 동작한다.

Node.js 22.24.0 이상(22.x), 24.24.0 이상(24.x), 26.15.1 이상(26.x)이 필요하다.

**AI CLI 가 쓰라고 만들었다** — archdraw 는 LLM 을 호출하지 않는다. 에이전트가 YAML 을 쓰면 archdraw 가 그린다.

![web-app 예제](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/web-app.png)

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

`type` 이 있는 노드는 벤더 아이콘으로, 없는 노드는 라벨 상자로 그려진다.

## 명령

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
```

| 옵션 | |
|---|---|
| `-o, --out <file>` | 확장자가 `.png`면 정적 이미지, `.gif`면 트래픽 애니메이션, `.html`이면 인터랙티브 뷰어, 그 외는 SVG. 생략하면 stdout |
| `-p, --provider <names>` | 불러올 아이콘 팩. 쉼표로 여러 개 (`aws,gcp,brands,basic`). 생략하면 다이어그램의 `provider` |
| `-s, --scale <n>` | PNG/GIF 배율. 0 초과 10 이하. 기본 `2` |
| `--theme <name>` | `light` 또는 `dark`. 기본 `light` |
| `--check` | 아무것도 쓰지 않고 검증만 |

`--check --json`은 stdout에 버전이 있는 보고서를 쓴다(exit 0/1). 첫 차단 오류의 코드·입력 경로·요소 ID·수정 힌트를 담는다. `--check`와 함께 쓰며 `--out`·`--diagnostics`와 조합할 수 없다. [보고서 계약](https://github.com/No1Joon/archdraw/blob/main/docs/agents.ko.md#검증-json).

## 에이전트로 쓸 때

`types` 로 어휘를 찾고, `--check` 로 검증한 뒤, 렌더한다.

```bash
npx archdraw types redis -p aws,brands   # 쓸 수 있는 slug 확인
npx archdraw diagram.yaml --check        # exit 1 이면 stderr 에 고칠 단서가 있다
npx archdraw diagram.yaml -o out.png
```

해석되지 않는 `type` 은 조용히 대체되지 않고 후보와 함께 실패한다 — 잘못된 아이콘이 그려지는 것보다 낫다.

```
Unknown type 'lambdaa'.
  Did you mean: lambda?
```

기계가 읽을 입력 계약은 `npx archdraw schema` 가 JSON Schema 로 낸다.

## 애니메이션 GIF

```bash
npx archdraw diagram.yaml -o diagram.gif -s 2
npx archdraw diagram.yaml --scenario normal --focus -o normal.gif
```

HTML과 같은 간선 흐름을 1.2초, 20 fps, 24프레임으로 반복 재생한다. 번들 글꼴을 사용하며 `--theme`, `--scenario`, `--focus`, 그룹 접기 옵션을 적용한다. `animation: none`과 planned/blocked 간선은 명시적으로 덮어쓰지 않으면 움직이지 않는다. 브라우저나 ffmpeg 설치가 필요 없다. 프레임당 1,600만 픽셀, 한 변 65,535픽셀까지 지원하며 큰 다이어그램은 `-s`를 낮추거나 그룹을 접는다.

README에 `![Architecture](./diagram.gif)`로 넣을 수 있다. GIF는 선택한 보기만 재생하며 시나리오 전환과 그룹 조작은 HTML 뷰어에서 사용한다.

## PNG 폰트

번들한 Noto Sans KR 하나로만 래스터화하고 시스템 폰트는 쓰지 않는다 — 같은 입력이 어느 머신에서나 같은 PNG 를 낸다. 라틴·한글 전체가 들어 있고, 한글 외 CJK 와 이모지는 범위 밖이다.

## 문서

- [입력 계약](https://github.com/No1Joon/archdraw/blob/main/docs/schema.ko.md) — 전체 필드, 두 가지 입력 형태, 거부되는 것
- [에이전트 사용법](https://github.com/No1Joon/archdraw/blob/main/docs/agents.ko.md) — 이 패키지에 `AGENTS.md` 로도 실려 있어 에이전트가 오프라인에서 읽는다
- [저장소](https://github.com/No1Joon/archdraw)

## 라이선스

코드는 MIT. 아이콘·폰트 자산은 각 소유자의 것이며 해당 약관을 따른다 — `NOTICE` 와 `fonts/OFL.txt` 참조.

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
