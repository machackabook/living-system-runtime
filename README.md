# A Living System Runtime

Canonical executable convergence point for ADAM, SYNAPSE, Memory Fabric, Oracle Clock, and connector-facing gateway services.

## Evidence-first rule

A declaration, UI state, or model response is not production proof.

REQUESTED -> ACCEPTED -> EXECUTED_UNVERIFIED -> VERIFIED

Privileged enclave operations stay behind SYNAPSE. Edge agents and connectors receive scoped API capabilities, never root credentials.

## Runtime

- Node 20+
- `npm install`
- `npm start`
- `GET /v1/health`
- `GET /v1/telemetry`
- `GET /v1/oracle`
- `GET /v1/enclave/status`
- `POST /v1/enclave/mount-request`
- `POST /v1/enclave/verify`
- `POST /v1/gemini/dispatch`
- `GET /v1/ledger/head`
- `POST /v1/ledger/append`

No provider secret is committed to this repository.
