# 설계 예제 갤러리

같은 예매 서비스를 책임, 데이터, 시간 순서로 나눠 읽는다. 그림 아래의 YAML을 수정해 다시 그릴 수 있다.

## 입장과 좌석 확보는 어디서 나뉘는가?

![입장과 좌석 확보는 어디서 나뉘는가?](img/train-reservation.png)

[train-reservation.yaml](../examples/train-reservation.yaml)

## 순번과 입장 만료 시각

![순번과 입장 만료 시각](img/queue-data.png)

[queue-data.yaml](../examples/queue-data.yaml)

## 승객과 운영자의 권한

![승객과 운영자의 권한](img/booking-use-case.png)

[booking-use-case.yaml](../examples/booking-use-case.yaml)

## 예매 API의 요청과 응답

![예매 API의 요청과 응답](img/booking-sequence.png)

[booking-sequence.yaml](../examples/booking-sequence.yaml)

## 요청·응답과 모델 관계

[예매 API 계약](booking.openapi.yaml)에서 201과 409의 응답 타입을 비교한다. 성공 응답 Receipt는 Booking 필드와 예매 번호를 결합한다.

![HTTP](img/booking-api.png)

![Booking · Receipt](img/booking-models.png)

```sh
archdraw import docs/booking.openapi.yaml | archdraw - -o api.png
archdraw import docs/booking.openapi.yaml --models | archdraw - -o models.png
```

## 입장 만료와 예매 취소

![입장 만료와 예매 취소](img/booking-state.png)

[booking-state.yaml](../examples/booking-state.yaml)

## 여러 주문이 한 사용자를 참조하는 관계

![여러 주문이 한 사용자를 참조하는 관계](img/orders-erd.png)

[orders-erd.yaml](../examples/orders-erd.yaml)

## 결제 거절과 재고 복원

![결제 거절과 재고 복원](img/payment-recovery.png)

[payment-recovery.yaml](../examples/payment-recovery.yaml)

## 로그인과 세션 발급

![로그인과 세션 발급](img/login.png)

[login.yaml](../examples/login.yaml)

## 메시지 저장과 실시간 전달

![메시지 저장과 실시간 전달](img/chat.png)

[chat.yaml](../examples/chat.yaml)

## 전송 실패와 재시도 한도

![전송 실패와 재시도 한도](img/notifications.png)

[notifications.yaml](../examples/notifications.yaml)

## 색인 갱신과 검색 경로

![색인 갱신과 검색 경로](img/search.png)

[search.yaml](../examples/search.yaml)

## 검사 전 파일의 격리

![검사 전 파일의 격리](img/upload.png)

[upload.yaml](../examples/upload.yaml)

## 지연 경보와 요청 추적

![지연 경보와 요청 추적](img/observability.png)

[observability.yaml](../examples/observability.yaml)

## 배치 처리

![배치 처리](img/batch-etl.png)

[batch-etl.yaml](../examples/batch-etl.yaml)

## 캐시 장애 전환

![캐시 장애 전환](img/cache-failover.png)

[cache-failover.yaml](../examples/cache-failover.yaml)

## 배포 파이프라인

![배포 파이프라인](img/cicd-gitops.png)

[cicd-gitops.yaml](../examples/cicd-gitops.yaml)

## 처리량과 병목

![처리량과 병목](img/booking-lanes.png)

[booking-lanes.yaml](../examples/booking-lanes.yaml)

## 병렬 확인과 조건 분기

![병렬 확인과 조건 분기](img/parallel-checks.png)

[parallel-checks.yaml](../examples/parallel-checks.yaml)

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

![Booking](img/booking-system.png)

[booking-system.yaml](../examples/booking-system.yaml) · [SQL](booking.sql) · [Prisma](booking.prisma)
