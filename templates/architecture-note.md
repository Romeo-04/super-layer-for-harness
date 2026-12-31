# Architecture note

Save as `docs/architecture/{name}.md`. The rules for the diagrams are in `UNDERSTANDING.md`, part A.
Delete a section that does not apply. Everything below is an example shape: replace all of it.

````markdown
# {Name}

{What it does and why it exists, in two sentences.}

Status: {Planned | Matches the code at commit abc1234}

## Parts

**What are the parts, and which depends on which?**

```mermaid
flowchart LR
  page["CheckoutPage"] -->|"placeOrder(cart)"| api["POST /orders"]
  api --> service["OrderService"]
  service --> repo["OrderRepository"]
  service --> pay["PaymentClient"]
  repo --> db[("orders table")]
```

{Notice: only OrderService knows about both payment and storage.}

## Main path

**What happens when a customer places an order?**

```mermaid
sequenceDiagram
  actor C as Customer
  participant A as POST /orders
  participant S as OrderService
  participant P as PaymentClient
  participant R as OrderRepository
  C->>A: cart, idempotencyKey
  A->>S: place(cart, key)
  S->>R: insertPending(order)
  S->>P: charge(total, key)
  P-->>S: chargeId
  S->>R: markPaid(orderId, chargeId)
  S-->>A: Order
  A-->>C: 201 Created
```

{Notice: the order is stored before the charge.}

## When it fails

**What happens when {the most important failure}?**

{Sequence diagram of the failure path.}

## Types

**What does each type hold, and what can it do?**

```mermaid
classDiagram
  class Order {
    +OrderId id
    +Money total
    +OrderStatus status
  }
  class OrderService {
    +place(cart, key) Order
  }
  class PaymentClient {
    <<interface>>
    +charge(amount, key) ChargeId
  }
  OrderService ..> PaymentClient : uses
  OrderService ..> Order : creates
```

## Lifecycle

**Which states can an order be in?**

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Paid: charge succeeds
  Pending --> Failed: charge declined
  Paid --> Refunded: refund issued
```

## Trace of one real request

| # | Where | Receives | Does | Returns |
|---|---|---|---|---|
| 1 | `routes/orders.ts:14` | `{cart, key}` | Parses the body into a Cart | `Cart` |

Underneath: {what the runtime, framework or database does that the code does not show.}

Cost: {queries, network trips, time or memory, and how it grows.}

## Why this shape

- Chosen: {shape}, because {reason}.
- Rejected: {shape}, because {reason}.
- This would change if {fact}.

## Easy to get wrong

- {Something that surprises a newcomer.}
````
