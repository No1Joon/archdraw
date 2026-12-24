# 설계 질문에 맞는 그림 고르기

먼저 독자가 결정할 문제를 한 문장으로 쓴다. 예매 시스템에서 “입장한 사람은 반드시 좌석을 확보하는가?”에 답하려면 입장 자격과 재고 변경이 서로 다른 곳에서 결정됨을 보여줘야 한다.

![대기열, 입장 제어, 예매를 분리한 기차표 예매 구조](img/train-reservation.png)

[예매 YAML](../examples/train-reservation.yaml)에서 실선은 작업·데이터 전달, 점선은 자격 조회다. 숫자는 사용자 요청 흐름이고 S는 독립적으로 반복되는 작업이다.

1. **등록** — 같은 사용자가 다시 접속해도 기존 순번을 유지한다. 조회 주기를 분산해 폴링이 한꺼번에 몰리지 않게 한다.
2. **입장** — 스케줄러가 처리 여력에 따라 앞에서 N명에게 기한이 있는 자격을 준다. 입장 자체로 재고가 줄지는 않는다.
3. **예매** — 입장 자격이 유효해도 매진될 수 있다. 이 예제에서는 DB가 잔여 수량을 조건부로 차감하고 같은 트랜잭션에 예매를 기록한다. 결제와 좌석 번호 배정은 생략했다.

## 독자가 확인할 내용

| 설계 질문 | 그림에 넣을 정보 | 예제 |
|---|---|---|
| 누가 무엇을 완료하는가? | 시작점, 정상 경로, 실패 시 복귀 지점, 예상 피크 요청량과 p95 응답 목표 | [검토와 재시도](../examples/workflow-loops.yaml) |
| 어떤 데이터가 함께 바뀌는가? | PK·FK와 관계, 트랜잭션 범위, 캐시 만료 기준 | [주문 데이터](../examples/database-tables.yaml) |
| 호출이 실패하면 어떻게 되는가? | 메서드, 경로, 요청·응답 예, 오류 코드, 재시도와 중복 방지 | [API](../examples/serverless-api.yaml) |
| 어디에서 처리량을 제한하는가? | 진입점, 병목, 큐, 복제와 장애 전환 | [캐시 장애](../examples/cache-failover.yaml) |
| 누가 경계를 통과하고 누가 복구하는가? | 인증·인가, 암호화 구간, 로그와 경보, 배포·롤백 주체 | [경계](../examples/group-routing.yaml) · [배포](../examples/cicd-gitops.yaml) |

목표치가 없으면 미정으로 남긴다. 정합성이 필요한 주문 관계와 만료되는 입장 정보를 구분하고 읽기·쓰기 패턴에 맞춰 저장소를 고른다.

## 전체에서 상세로

[Azure 설계 가이드](https://learn.microsoft.com/azure/well-architected/architect-role/design-diagrams)처럼 전체 그림에는 책임 경계와 방향을 남긴다. [Google Cloud 3계층 예제](https://docs.cloud.google.com/application-design-center/docs/three-tier-web-app)처럼 업무 목표와 각 계층의 역할을 연결한다. [Cloudflare의 대기열 분석](https://blog.cloudflare.com/how-waiting-room-queues/)처럼 트래픽이 한 곳에 몰릴 때를 별도 그림으로 비교한다.

그룹을 접어 전체를 보고, 같은 배치에서 장애를 비교할 때는 scenarios를 사용한다. 서로 다른 그림은 아래 명령으로 묶는다.

```sh
npx archdraw tabs examples/train-reservation.yaml examples/database-tables.yaml -o design.html
```
