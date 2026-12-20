# Blanket Run - Backend

Frontend: https://github.com/Nivekhitha/blanketRun-frontend

Live app: https://blanketrun-zsuzv8.amplify.app

Serverless delivery-coordination backend for **Blanket Run**, built on AWS in `ap-south-1` (Mumbai). Coordinators map blanket supply and need pins and create dispatch tasks; volunteers authenticate via Amazon Cognito, atomically claim open tasks, and advance deliveries through `PICKED_UP` -> `DELIVERED`.

## Architecture overview

| Layer | Service / Resource | Notes |
| --- | --- | --- |
| Auth & RBAC | Amazon Cognito (`ap-south-1_m6gyMInMT`) | SPA app client (`5f03s48qqjt9e6t8sk28b828d9`), `USER_PASSWORD_AUTH`, groups: `coordinator`, `volunteer` |
| API Routing | Amazon API Gateway HTTP API (`tasks-api`, `gls0kceaz3`) | JWT authorizer (`cognito-jwt`, `74vn56`) on all routes; CORS enabled |
| Compute | AWS Lambda (`Node.js 26.x`) | `claimTask`, `blanketApi`, and `corsPreflight` |
| Database | Amazon DynamoDB (`ap-south-1`) | `Pins` (`pinID`) and `Tasks1` (`taskID`), on-demand billing |

## Project structure

```text
lambdas/
  claimTask/
    index.mjs
  blanketApi/
    index.mjs
  corsPreflight/
    index.mjs
policies/
  claimTask-policy.json
  blanketApi-policy.json
README.md
```

## Lambda functions

| Lambda | Purpose |
| --- | --- |
| `claimTask` | Claims an open task for a volunteer. |
| `blanketApi` | Handles the Blanket Run API routes. |
| `corsPreflight` | Answers OPTIONS requests for CORS. |
