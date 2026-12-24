import { describe, expect, it, beforeEach } from 'vitest';
import {
  calcBaggingTotals,
  calcMillingReconciliation,
  calcNetWeight,
  calcOrderFinancials,
  calcProcurementTotal,
  computeDashboardMetrics,
} from '@/lib/calculations';
import { useMillStore } from '@/store/useMillStore';

describe('LEO RiceMill calculations', () => {
  it('computes net weight and procurement total safely', () => {
    expect(calcNetWeight(18420, 3420)).toBe(15000);
    expect(calcNetWeight(2000, 3000)).toBe(0);
    expect(calcProcurementTotal(15000, 24.5)).toBe(367500);
  });

  it('reconciles milling output vs input accurately', () => {
    const recon = calcMillingReconciliation({
      inputKg: 5000,
      riceOutputKg: 3280,
      branKg: 380,
      huskKg: 980,
      brokenRiceKg: 260,
      lossKg: 100,
    });
    expect(recon.totalAccountedKg).toBe(5000);
    expect(recon.diffKg).toBe(0);
    expect(recon.yieldPct).toBe(65.6);
    expect(recon.isBalanced).toBe(true);
  });

  it('converts bags and loose kg to total weight', () => {
    const totals = calcBaggingTotals(130, 25, 30);
    expect(totals.baggedWeightKg).toBe(3250);
    expect(totals.totalWeightKg).toBe(3280);
  });

  it('calculates dealer order financials with discount and tax', () => {
    const fin = calcOrderFinancials({
      quantityBags: 40,
      ratePerBag: 1500,
      discountAmount: 2000,
      taxRatePct: 5,
      paidAmount: 20000,
    });
    expect(fin.rawSubtotal).toBe(60000);
    expect(fin.taxable).toBe(58000);
    expect(fin.taxAmount).toBe(2900);
    expect(fin.grandTotal).toBe(60900);
    expect(fin.outstandingAmount).toBe(40900);
  });
});

describe('LEO RiceMill end-to-end store journey', () => {
  beforeEach(() => {
    useMillStore.getState().resetDemoData();
  });

  it('runs procurement -> stock -> milling -> grading -> dealer order -> settlement atomically', () => {
    const store = useMillStore.getState();

    // 1. Create procurement slip
    const ppRes = store.createProcurement({
      supplierId: 'sup_1',
      lotCode: 'LOT-TEST-900',
      variety: 'Ponni',
      grossKg: 13000,
      tareKg: 3000,
      moistureObservation: 'Clean dry test grain',
      moisturePct: 12.5,
      grade: 'Grade A',
      ratePerKg: 25,
      paidAmount: 100000,
      purchaseDate: '2026-12-24',
      slipNumber: 'WS-TEST-900',
      binId: 'bin_a1',
      branchId: 'br_tnj',
    });
    expect(ppRes.ok).toBe(true);
    const ppId = ppRes.data!.id;
    expect(ppRes.data!.netKg).toBe(10000);
    expect(ppRes.data!.totalAmount).toBe(250000);

    // Prevent duplicate lot code
    const dupRes = useMillStore.getState().createProcurement({
      supplierId: 'sup_1',
      lotCode: 'LOT-TEST-900',
      variety: 'Ponni',
      grossKg: 5000,
      tareKg: 1000,
      moistureObservation: 'Duplicate test',
      moisturePct: 12.5,
      grade: 'Grade A',
      ratePerKg: 25,
      paidAmount: 0,
      purchaseDate: '2026-12-24',
      slipNumber: 'WS-DUP',
      binId: 'bin_a1',
      branchId: 'br_tnj',
    });
    expect(dupRes.ok).toBe(false);

    // 2. Approve & post to stock
    expect(useMillStore.getState().advanceProcurementStatus(ppId, 'approved').ok).toBe(true);
    expect(useMillStore.getState().advanceProcurementStatus(ppId, 'stocked').ok).toBe(true);

    const createdLot = useMillStore.getState().paddyStock.find((l) => l.lotCode === 'LOT-TEST-900');
    expect(createdLot).toBeDefined();
    expect(createdLot!.availableKg).toBe(10000);

    // 3. Allocate milling batch & block negative stock
    const badBatch = useMillStore.getState().createMillingBatch({
      stockLotId: createdLot!.id,
      inputKg: 20000,
      riceOutputKg: 0,
      branKg: 0,
      huskKg: 0,
      brokenRiceKg: 0,
      lossKg: 0,
      shift: 'Morning',
      operatorName: 'Test Op',
      batchDate: '2026-12-24',
    });
    expect(badBatch.ok).toBe(false);

    const mbRes = useMillStore.getState().createMillingBatch({
      stockLotId: createdLot!.id,
      inputKg: 5000,
      riceOutputKg: 3250,
      branKg: 380,
      huskKg: 1000,
      brokenRiceKg: 270,
      lossKg: 100,
      shift: 'Morning',
      operatorName: 'Manikandan R',
      batchDate: '2026-12-24',
    });
    expect(mbRes.ok).toBe(true);
    expect(mbRes.data!.yieldPct).toBe(65);
    expect(useMillStore.getState().reconcileMillingBatch(mbRes.data!.id).ok).toBe(true);

    const afterLot = useMillStore.getState().paddyStock.find((l) => l.id === createdLot!.id)!;
    expect(afterLot.availableKg).toBe(5000);
    expect(afterLot.consumedKg).toBe(5000);

    // 4. Grade & bag rice
    const gbRes = useMillStore.getState().createGradingRecord({
      millingBatchId: mbRes.data!.id,
      grade: 'Grade A Premium',
      bagSizeKg: 25,
      numberOfBags: 130,
      looseKg: 0,
      qcStatus: 'pending_qc',
      qcRemarks: 'Visual inspection pending',
      baggedDate: '2026-12-24',
      binId: 'bin_b1',
    });
    expect(gbRes.ok).toBe(true);

    // Cannot create dealer order from pending QC lot
    const blockedOrder = useMillStore.getState().createDealerOrder({
      dealerId: 'dlr_1',
      gradingRecordId: gbRes.data!.id,
      grade: 'Grade A Premium',
      bagSizeKg: 25,
      quantityBags: 20,
      ratePerBag: 1500,
      discountAmount: 0,
      taxRatePct: 0,
      orderDate: '2026-12-24',
      deliveryDate: '2026-12-26',
    });
    expect(blockedOrder.ok).toBe(false);

    // Accept QC and create order
    expect(useMillStore.getState().updateGradingQc(gbRes.data!.id, 'accepted', 'Passed QC').ok).toBe(true);

    const orderRes = useMillStore.getState().createDealerOrder({
      dealerId: 'dlr_1',
      gradingRecordId: gbRes.data!.id,
      grade: 'Grade A Premium',
      bagSizeKg: 25,
      quantityBags: 20,
      ratePerBag: 1500,
      discountAmount: 0,
      taxRatePct: 0,
      orderDate: '2026-12-24',
      deliveryDate: '2026-12-26',
    });
    expect(orderRes.ok).toBe(true);
    const oid = orderRes.data!.id;

    expect(useMillStore.getState().reserveDealerOrderStock(oid).ok).toBe(true);
    expect(useMillStore.getState().dispatchDealerOrder(oid).ok).toBe(true);
    expect(useMillStore.getState().postDealerInvoice(oid).ok).toBe(true);

    // Prevent overpayment
    expect(
      useMillStore.getState().recordDealerPayment(oid, {
        date: '2026-12-24',
        amount: 99999,
        mode: 'UPI',
        reference: 'OVERPAY',
      }).ok,
    ).toBe(false);

    // Partial + final payment
    expect(
      useMillStore.getState().recordDealerPayment(oid, {
        date: '2026-12-24',
        amount: 10000,
        mode: 'UPI',
        reference: 'PART-1',
      }).ok,
    ).toBe(true);
    expect(
      useMillStore.getState().recordDealerPayment(oid, {
        date: '2026-12-24',
        amount: 20000,
        mode: 'NEFT/RTGS',
        reference: 'FINAL-2',
      }).ok,
    ).toBe(true);

    const finalOrder = useMillStore.getState().dealerOrders.find((o) => o.id === oid)!;
    expect(finalOrder.status).toBe('settled');
    expect(finalOrder.outstandingAmount).toBe(0);

    const metrics = computeDashboardMetrics(useMillStore.getState());
    expect(metrics.totalPaddyAvailableKg).toBeGreaterThan(0);
    expect(metrics.avgMillingYieldPct).toBeGreaterThan(60);
  });
});
