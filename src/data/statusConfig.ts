import type {
  ByproductTransactionType,
  ByproductType,
  CreditStatus,
  DealerOrderStatus,
  GradingQcStatus,
  LedgerStatus,
  MillingBatchStatus,
  PaddyStockStatus,
  ProcurementStatus,
} from '@/types/models';

export interface StatusMeta {
  label: string;
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'gold';
}

export const PROCUREMENT_STATUS: Record<ProcurementStatus, StatusMeta> = {
  draft: { label: 'Draft Slip', tone: 'neutral' },
  weighed: { label: 'Weighed', tone: 'info' },
  approved: { label: 'Approved', tone: 'gold' },
  stocked: { label: 'Stocked in Bin', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export const PADDY_STOCK_STATUS: Record<PaddyStockStatus, StatusMeta> = {
  available: { label: 'Available', tone: 'success' },
  partially_reserved: { label: 'Partially Reserved', tone: 'gold' },
  reserved: { label: 'Reserved', tone: 'info' },
  held: { label: 'Held (QC)', tone: 'warning' },
  depleted: { label: 'Depleted', tone: 'neutral' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export const MILLING_STATUS: Record<MillingBatchStatus, StatusMeta> = {
  planned: { label: 'Planned', tone: 'neutral' },
  in_progress: { label: 'In Milling', tone: 'info' },
  completed: { label: 'Output Logged', tone: 'gold' },
  reconciled: { label: 'Reconciled', tone: 'success' },
  on_hold: { label: 'On Hold', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export const GRADING_QC_STATUS: Record<GradingQcStatus, StatusMeta> = {
  pending_qc: { label: 'Pending QC', tone: 'info' },
  accepted: { label: 'Accepted', tone: 'success' },
  held: { label: 'Held', tone: 'warning' },
  rejected: { label: 'Rejected', tone: 'danger' },
  dispatched: { label: 'Dispatched', tone: 'gold' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export const DEALER_ORDER_STATUS: Record<DealerOrderStatus, StatusMeta> = {
  draft: { label: 'Draft', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'info' },
  reserved: { label: 'Stock Reserved', tone: 'gold' },
  dispatched: { label: 'Dispatched', tone: 'info' },
  invoiced: { label: 'Invoiced', tone: 'warning' },
  partially_paid: { label: 'Partially Paid', tone: 'gold' },
  settled: { label: 'Settled', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export const CREDIT_STATUS_META: Record<CreditStatus, StatusMeta> = {
  good: { label: 'Good Standing', tone: 'success' },
  watch: { label: 'Credit Watch', tone: 'warning' },
  hold: { label: 'On Hold', tone: 'danger' },
  advance_only: { label: 'Advance Only', tone: 'info' },
};

export const BYPRODUCT_LABEL: Record<ByproductType, string> = {
  rice_bran: 'Rice Bran',
  husk: 'Paddy Husk',
  broken_rice: 'Broken Rice',
  polish_dust: 'Polish / Dust',
};

export const BYPRODUCT_TX_LABEL: Record<ByproductTransactionType, string> = {
  sale: 'Sale',
  expense: 'Expense',
  settlement: 'Settlement',
  adjustment: 'Adjustment',
};

export const LEDGER_STATUS_META: Record<LedgerStatus, StatusMeta> = {
  draft: { label: 'Draft', tone: 'neutral' },
  posted: { label: 'Posted', tone: 'info' },
  partially_paid: { label: 'Partially Paid', tone: 'gold' },
  settled: { label: 'Settled', tone: 'success' },
  reversed: { label: 'Reversed', tone: 'danger' },
  archived: { label: 'Archived', tone: 'neutral' },
};
