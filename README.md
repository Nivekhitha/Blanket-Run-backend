# Blanket Run — Backend

Serverless delivery-coordination backend for **Blanket Run**, built on AWS in `ap-south-1` (Mumbai). Coordinators map blanket supply and need pins and create dispatch tasks; volunteers authenticate via Amazon Cognito, atomically claim open tasks, and advance deliveries through `PICKED_UP` → `DELIVERED`.

---

## Architecture Overview

| Layer | Service / Resource | Notes |
| --- | --- | --- |
| Auth & RBAC | Amazon Cognito (`ap-south-1_m6gyMInMT`) | SPA app client (`5f03s48qqjt9e6t8sk28b828d9`), `USER_PASSWORD_AUTH`, groups: `coordinator`, `volunteer` |
| API Routing | Amazon API Gateway HTTP API (`tasks-api`, `gls0kceaz3`) | JWT authorizer (`cognito-jwt`, `74vn56`) on all routes; CORS enabled |
| Compute | AWS Lambda (`Node.js 26.x`) | `claimTask` and `blanketApi` |
| Database | Amazon DynamoDB (`ap-south-1`) | `Pins` (`pinID`) and `Tasks1` (`taskID`), on-demand billing |

---

## Repository Structure

```text
blanketrun-backend/
├── lambdas/
│   ├── claimTask/
│   │   └── index.mjs              # POST /tasks/{id}/claim
│   └── blanketApi/
│       └── index.mjs              # GET/POST /pins, GET/POST /tasks, POST /tasks/{id}/status
├── policies/
│   ├── claimTask-policy.json      # dynamodb:UpdateItem on Tasks1
│   └── blanketApi-policy.json     # Scan, PutItem, UpdateItem, ConditionCheckItem on Pins & Tasks1
└── README.md
