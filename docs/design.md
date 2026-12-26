# Choose a diagram by the decision it supports

Does admission guarantee a seat? Follow the two paths in the [reservation example](../examples/train-reservation.yaml).

![Queue registration, admission and booking](img/train-reservation.png)

Numbers follow the user. S1 and S2 run periodically. Solid arrows carry work or data. The dotted arrow checks eligibility. Reconnecting preserves a user's position. The scheduler admits up to N people according to available capacity. Admission expires and reserves no stock. The database conditionally decrements stock and records the booking in one transaction. Payment and seat assignment are outside this view.

| Question | Show | Starting point |
|---|---|---|
| What must the user finish? | Actor, success, retries, peak demand and p95 target | [Workflow](../examples/workflow-loops.yaml) |
| What must change together? | Keys, relationships, transaction scope and expiry | [Tables](../examples/database-tables.yaml) |
| What happens on failure? | Method, path, request, response, errors and safe retries | [API](../examples/serverless-api.yaml) |
| What limits throughput? | Entry, queues, replication and failover | [Cache](../examples/cache-failover.yaml) |
| Who can cross a boundary or recover a service? | Identity, permissions, encryption, alerts and rollback | [Boundary](../examples/group-routing.yaml) and [deployment](../examples/cicd-gitops.yaml) |

Leave unknown targets open. Choose storage by consistency requirements and access patterns. Follow [Azure's diagram guidance](https://learn.microsoft.com/azure/well-architected/architect-role/design-diagrams) to separate overview and detail. Connect business goals to tiers as in [Google Cloud's example](https://docs.cloud.google.com/application-design-center/docs/three-tier-web-app). Compare uneven load as in [Cloudflare's queue analysis](https://blog.cloudflare.com/how-waiting-room-queues/).

Collapse groups for the overview. Use scenarios to compare failures in place. Combine distinct diagrams with `npx archdraw tabs examples/train-reservation.yaml examples/database-tables.yaml -o design.html`.
