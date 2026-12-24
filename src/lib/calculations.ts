import { roundCurrency, roundWeight } from './format';
import type {
  ByproductLedgerRecord,
  DealerOrder,
  GradingBaggingRecord,
  MillingBatch,
  PaddyProcurement,
  PaddyStockLot,
} from '@/types/models';

export function calcNetWeight(grossKg: number, tareKg: number): number {
  return roundWeight(Math.max(0, grossKg - tareKg));
}

export function calcProcurementTotal(netKg: number, ratePerKg: number): number {
  return roundCurrency(Math.max(0, netKg) * Math.max(0, ratePerKg));
}

export function calcMillingReconciliation(input: {
  inputKg: number;
  riceOutputKg: number;
  branKg: number;
  huskKg: number;
  brokenRiceKg: number;
  lossKg: number;
}) {
  const totalAccountedKg = roundWeight(
    input.riceOutputKg + input.branKg + input.huskKg + input.brokenRiceKg + input.lossKg,
  );
  const diffKg = roundWeight(input.inputKg - totalAccountedKg);
  const yieldPct = input.inputKg > 0 ? roundWeight((input.riceOutputKg / input.inputKg) * 100) : 0;
  const totalRecoveryPct =
    input.inputKg > 0
      ? roundWeight(((input.riceOutputKg + input.branKg + input.huskKg + input.brokenRiceKg) / input.inputKg) * 100)
      : 0;
  return {
    totalAccountedKg,
    diffKg,
    yieldPct,
    totalRecoveryPct,
    isBalanced: Math.abs(diffKg) <= 0.5,
  };
}

export function calcBaggingTotals(numberOfBags: number, bagSizeKg: number, looseKg: number) {
  const totalWeightKg = roundWeight(Math.max(0, numberOfBags) * Math.max(0, bagSizeKg) + Math.max(0, looseKg));
  return {
    totalWeightKg,
    baggedWeightKg: roundWeight(Math.max(0, numberOfBags) * Math.max(0, bagSizeKg)),
  };
}

export function calcOrderFinancials(input: {
  quantityBags: number;
  ratePerBag: number;
  discountAmount: number;
  taxRatePct: number;
  paidAmount?: number;
}) {
  const rawSubtotal = roundCurrency(Math.max(0, input.quantityBags) * Math.max(0, input.ratePerBag));
  const discount = roundCurrency(Math.min(rawSubtotal, Math.max(0, input.discountAmount)));
  const taxable = roundCurrency(rawSubtotal - discount);
  const taxAmount = roundCurrency((taxable * Math.max(0, input.taxRatePct)) / 100);
  const grandTotal = roundCurrency(taxable + taxAmount);
  const paid = roundCurrency(Math.max(0, input.paidAmount ?? 0));
  const outstandingAmount = roundCurrency(Math.max(0, grandTotal - paid));
  return {
    rawSubtotal,
    discount,
    taxable,
    taxAmount,
    grandTotal,
    paid,
    outstandingAmount,
  };
}

export function calcByproductFinancials(input: {
  quantityKg: number;
  ratePerKg: number;
  discountAmount: number;
  taxRatePct: number;
  paidAmount?: number;
}) {
  const rawSubtotal = roundCurrency(Math.max(0, input.quantityKg) * Math.max(0, input.ratePerKg));
  const discount = roundCurrency(Math.min(rawSubtotal, Math.max(0, input.discountAmount)));
  const taxable = roundCurrency(rawSubtotal - discount);
  const taxAmount = roundCurrency((taxable * Math.max(0, input.taxRatePct)) / 100);
  const totalAmount = roundCurrency(taxable + taxAmount);
  const paid = roundCurrency(Math.max(0, input.paidAmount ?? 0));
  const outstandingAmount = roundCurrency(Math.max(0, totalAmount - paid));
  return {
    rawSubtotal,
    discount,
    taxable,
    taxAmount,
    totalAmount,
    paid,
    outstandingAmount,
  };
}

export function computeDashboardMetrics(data: {
  procurements: PaddyProcurement[];
  paddyStock: PaddyStockLot[];
  millingBatches: MillingBatch[];
  gradingRecords: GradingBaggingRecord[];
  dealerOrders: DealerOrder[];
  byproducts: ByproductLedgerRecord[];
}) {
  const activeStock = data.paddyStock.filter((s) => !s.archived && s.status !== 'archived');
  const totalPaddyAvailableKg = roundWeight(activeStock.reduce((acc, s) => acc + s.availableKg, 0));
  const totalPaddyReservedKg = roundWeight(activeStock.reduce((acc, s) => acc + s.reservedKg, 0));
  const totalPaddyHeldKg = roundWeight(activeStock.reduce((acc, s) => acc + s.heldKg, 0));

  const activeBatches = data.millingBatches.filter(
    (b) => !b.archived && b.status !== 'cancelled' && b.status !== 'archived',
  );
  const completedBatches = activeBatches.filter((b) => b.status === 'completed' || b.status === 'reconciled');
  const totalInputKg = completedBatches.reduce((acc, b) => acc + b.inputKg, 0);
  const totalRiceOutKg = completedBatches.reduce((acc, b) => acc + b.riceOutputKg, 0);
  const avgMillingYieldPct = totalInputKg > 0 ? roundWeight((totalRiceOutKg / totalInputKg) * 100) : 0;

  const activeGrading = data.gradingRecords.filter((g) => !g.archived && g.qcStatus !== 'archived');
  const acceptedBags = activeGrading
    .filter((g) => g.qcStatus === 'accepted')
    .reduce((acc, g) => acc + g.availableBags, 0);
  const heldBags = activeGrading
    .filter((g) => g.qcStatus === 'held' || g.qcStatus === 'pending_qc')
    .reduce((acc, g) => acc + g.numberOfBags - g.dispatchedBags, 0);
  const rejectedBags = activeGrading
    .filter((g) => g.qcStatus === 'rejected')
    .reduce((acc, g) => acc + g.numberOfBags, 0);
  const acceptedKg = roundWeight(
    activeGrading
      .filter((g) => g.qcStatus === 'accepted')
      .reduce((acc, g) => acc + g.availableBags * g.bagSizeKg + g.looseKg, 0),
  );

  const activeByproducts = data.byproducts.filter(
    (b) => !b.archived && b.status !== 'reversed' && b.status !== 'archived',
  );
  const byproductSalesTotal = roundCurrency(
    activeByproducts.filter((b) => b.transactionType === 'sale').reduce((acc, b) => acc + b.totalAmount, 0),
  );
  const byproductExpensesTotal = roundCurrency(
    activeByproducts.filter((b) => b.transactionType === 'expense').reduce((acc, b) => acc + b.totalAmount, 0),
  );

  const activeOrders = data.dealerOrders.filter(
    (o) => !o.archived && o.status !== 'cancelled' && o.status !== 'archived',
  );
  const totalDealerDues = roundCurrency(activeOrders.reduce((acc, o) => acc + o.outstandingAmount, 0));
  const totalDealerSales = roundCurrency(activeOrders.reduce((acc, o) => acc + o.grandTotal, 0));
  const pendingOrdersCount = activeOrders.filter((o) => o.status !== 'settled').length;

  const activeProcurements = data.procurements.filter(
    (p) => !p.archived && p.status !== 'cancelled' && p.status !== 'archived',
  );
  const supplierBalanceDue = roundCurrency(
    activeProcurements.reduce((acc, p) => acc + Math.max(0, p.totalAmount - p.paidAmount), 0),
  );

  return {
    totalPaddyAvailableKg,
    totalPaddyReservedKg,
    totalPaddyHeldKg,
    avgMillingYieldPct,
    completedBatchesCount: completedBatches.length,
    acceptedBags,
    heldBags,
    rejectedBags,
    acceptedKg,
    byproductSalesTotal,
    byproductExpensesTotal,
    totalDealerDues,
    totalDealerSales,
    pendingOrdersCount,
    supplierBalanceDue,
  };
}
