# System design gallery

Follow the same booking service across responsibilities, data and time. Edit the YAML below each diagram to reproduce it.

## When does admission become a booking?

![When does admission become a booking?](img/train-reservation.png)

[train-reservation.yaml](../examples/train-reservation.yaml)

## Queue position and expiry

![Queue position and expiry](img/queue-data.png)

[queue-data.yaml](../examples/queue-data.yaml)

## Passenger and operator goals

![Passenger and operator goals](img/booking-use-case.png)

[booking-use-case.yaml](../examples/booking-use-case.yaml)

## Booking messages in time order

![Booking messages in time order](img/booking-sequence.png)

[booking-sequence.yaml](../examples/booking-sequence.yaml)

## Request, responses and models

Compare the 201 and 409 responses in the [booking contract](booking.openapi.yaml). A successful Receipt combines Booking fields with a reservation ID.

![HTTP](img/booking-api.png)

![Booking · Receipt](img/booking-models.png)

```sh
archdraw import docs/booking.openapi.yaml | archdraw - -o api.png
archdraw import docs/booking.openapi.yaml --models | archdraw - -o models.png
```

## Expiry and cancellation

![Expiry and cancellation](img/booking-state.png)

[booking-state.yaml](../examples/booking-state.yaml)

## Many orders reference one user

![Many orders reference one user](img/orders-erd.png)

[orders-erd.yaml](../examples/orders-erd.yaml)

## Restoring inventory after rejection

![Restoring inventory after rejection](img/payment-recovery.png)

[payment-recovery.yaml](../examples/payment-recovery.yaml)

## Login and session creation

![Login and session creation](img/login.png)

[login.yaml](../examples/login.yaml)

## Message persistence and delivery

![Message persistence and delivery](img/chat.png)

[chat.yaml](../examples/chat.yaml)

## Retries and dead letters

![Retries and dead letters](img/notifications.png)

[notifications.yaml](../examples/notifications.yaml)

## Index updates and queries

![Index updates and queries](img/search.png)

[search.yaml](../examples/search.yaml)

## Quarantine before publication

![Quarantine before publication](img/upload.png)

[upload.yaml](../examples/upload.yaml)

## Latency alerts and trace correlation

![Latency alerts and trace correlation](img/observability.png)

[observability.yaml](../examples/observability.yaml)

## Batch processing

![Batch processing](img/batch-etl.png)

[batch-etl.yaml](../examples/batch-etl.yaml)

## Cache failover

![Cache failover](img/cache-failover.png)

[cache-failover.yaml](../examples/cache-failover.yaml)

## Deployment pipeline

![Deployment pipeline](img/cicd-gitops.png)

[cicd-gitops.yaml](../examples/cicd-gitops.yaml)

## Load and bottlenecks

![Load and bottlenecks](img/booking-lanes.png)

[booking-lanes.yaml](../examples/booking-lanes.yaml)

## Parallel checks and alternatives

![Parallel checks and alternatives](img/parallel-checks.png)

[parallel-checks.yaml](../examples/parallel-checks.yaml)

## Generate architecture, sequence and ERD views

Start with the booking template and save three tabs in one HTML file. Choose new filenames to preserve existing work.

```sh
archdraw init system -o booking.yaml
archdraw lint booking.yaml --json
archdraw views booking.yaml -o booking.html
```

Choose system, architecture, sequence, erd, state, use-case, grid, flow, security or operations with `init`. Omit the output filename to print YAML. See `guide` for design criteria.

`views` takes an architecture document with at least one table and one message. Nodes with columns form the ERD. Edges between tables with `fromColumn`, `toColumn` or `cardinality` describe relationships. Edges without these markers become sequence messages in input order. Derived views combine scenarios.

`lint` checks for missing titles, isolated nodes, unlabelled actions, unlinked foreign keys, overload and layout issues. Warnings are advisory by default. Use `--strict` to return exit code 1 on warnings.

![Booking](img/booking-system.png)

[booking-system.yaml](../examples/booking-system.yaml) · [SQL](booking.sql) · [Prisma](booking.prisma)
