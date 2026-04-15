# Provider Billing Ledger

This ledger tracks provider-level generation spend events separately from contractor pricing, project estimates, and real-job calibration.

## Purpose

- persist one billing event per image generation, inpaint, or image edit call
- keep the provider, model, image size, and backend billing estimate together
- export a CSV for later reconciliation against provider invoice exports
- allow manual attachment of a real invoice amount without changing the original generation history

## What It Is Not

- not a contractor estimate ledger
- not a real-job catalog
- not a replacement for provider invoice exports
- not a pricing signal for the renovation estimate engine

## Current Workflow

1. Image generation endpoints append a billing event to `Backend/data/provider-billing-ledger.json`.
2. Each event stores provider, model, operation kind, image size, room context, and the backend rate-card estimate.
3. Event-level ledger rows can be exported to CSV with `npm run export:provider-billing-ledger`.
4. A real provider invoice amount can be attached later with `npm run reconcile:provider-billing-ledger -- --id <eventId> --actualInvoiceUsd <amount>`.
5. Batch invoice exports can be linked to multiple events with `npm run import:provider-billing-invoice-batch -- --file <invoice-batch.json>` or the equivalent inline flags.
6. Imported invoice batches can be exported separately with `npm run export:provider-billing-invoices`.

## Runtime Endpoints

- `GET /api/ai/provider-billing-ledger`
- `GET /api/ai/provider-billing-ledger/export`
- `GET /api/ai/provider-billing-ledger/invoices/export`
- `POST /api/ai/provider-billing-ledger/import-batch`
- `POST /api/ai/provider-billing-ledger/reconcile`

## Reconciliation Rule

The original backend rate-card estimate stays immutable as the generated-event baseline.
Single-event reconciliation adds `actualInvoiceUsd`, `actualInvoiceSource`, and `invoiceReference` for later comparison against the original estimate.
Batch reconciliation keeps invoice totals at the invoice-batch level and links the covered events through `invoiceBatchId` instead of forcing a fake per-event actual amount.

## Next Step

The current ledger supports both single-event and batch invoice reconciliation.
The next layer would be provider-export parsing or invoice-template adapters so we can import real provider exports with less manual normalization.