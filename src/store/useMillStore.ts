import { create } from 'zustand';
import { createSeedState, SCHEMA_VERSION } from '@/data/seed';
import {
  calcBaggingTotals,
  calcByproductFinancials,
  calcMillingReconciliation,
  calcNetWeight,
  calcOrderFinancials,
  calcProcurementTotal,
} from '@/lib/calculations';
import { generateNextRef, roundCurrency, roundWeight, todayIso, uid } from '@/lib/format';
import { ROLE_DEFINITIONS } from '@/lib/permissions';
import type {
  ActivityEvent,
  AppStateData,
  Branch,
  BusinessProfile,
  ByproductLedgerRecord,
  ByproductTransactionType,
  ByproductType,
  Dealer,
  DealerOrder,
  DictionarySettings,
  GradingBaggingRecord,
  GradingQcStatus,
  LocalAttachment,
  MillingBatch,
  ModuleKey,
  OperatingSettings,
  PaddyProcurement,
  PaddyStockLot,
  PaymentEntry,
  ProcurementStatus,
  RefFormatConfig,
  RoleId,
  StorageBin,
  Supplier,
} from '@/types/models';

const STORAGE_KEY = 'leo_ricemill_state_v1';

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function loadInitialState(): AppStateData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as Partial<AppStateData>;
    if (!parsed || parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.procurements)) {
      return createSeedState();
    }
    return {
      ...createSeedState(),
      ...parsed,
    } as AppStateData;
  } catch {
    return createSeedState();
  }
}

function persistState(state: AppStateData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function extractData(s: AppStateData): AppStateData {
  return {
    schemaVersion: s.schemaVersion,
    branches: s.branches,
    suppliers: s.suppliers,
    dealers: s.dealers,
    bins: s.bins,
    staff: s.staff,
    procurements: s.procurements,
    paddyStock: s.paddyStock,
    transfers: s.transfers,
    millingBatches: s.millingBatches,
    gradingRecords: s.gradingRecords,
    dealerOrders: s.dealerOrders,
    byproducts: s.byproducts,
    activityLog: s.activityLog,
    notifications: s.notifications,
    businessProfile: s.businessProfile,
    refFormats: s.refFormats,
    dictionaries: s.dictionaries,
    operatingSettings: s.operatingSettings,
    theme: s.theme,
    activeRole: s.activeRole,
    activeBranchId: s.activeBranchId,
    lastSavedAt: s.lastSavedAt,
  };
}

function makeActivity(
  state: AppStateData,
  module: ModuleKey,
  action: string,
  entityRef: string,
  summary: string,
  severity: ActivityEvent['severity'] = 'info',
  entityId?: string,
): ActivityEvent {
  return {
    id: uid('act'),
    timestamp: new Date().toISOString(),
    actorName: ROLE_DEFINITIONS[state.activeRole]?.shortLabel ?? 'Demo User',
    actorRole: state.activeRole,
    module,
    action,
    entityRef,
    entityId,
    summary,
    severity,
  };
}

export interface CreateProcurementInput {
  supplierId: string;
  lotCode: string;
  variety: string;
  grossKg: number;
  tareKg: number;
  moistureObservation: string;
  moisturePct: number;
  grade: string;
  ratePerKg: number;
  paidAmount: number;
  purchaseDate: string;
  vehicleNumber?: string;
  slipNumber: string;
  binId: string;
  branchId: string;
  notes?: string;
  status?: ProcurementStatus;
  attachments?: LocalAttachment[];
}

export interface CreateMillingInput {
  stockLotId: string;
  inputKg: number;
  riceOutputKg: number;
  branKg: number;
  huskKg: number;
  brokenRiceKg: number;
  lossKg: number;
  shift: 'Morning' | 'Evening' | 'Night';
  operatorName: string;
  batchDate: string;
  notes?: string;
  status?: MillingBatch['status'];
}

export interface CreateGradingInput {
  millingBatchId: string;
  grade: string;
  bagSizeKg: number;
  numberOfBags: number;
  looseKg: number;
  qcStatus: GradingQcStatus;
  qcRemarks: string;
  baggedDate: string;
  binId: string;
  notes?: string;
}

export interface CreateDealerOrderInput {
  dealerId: string;
  gradingRecordId?: string;
  grade: string;
  bagSizeKg: number;
  quantityBags: number;
  ratePerBag: number;
  discountAmount: number;
  taxRatePct: number;
  orderDate: string;
  deliveryDate: string;
  notes?: string;
}

export interface CreateByproductInput {
  byproduct: ByproductType;
  transactionType: ByproductTransactionType;
  quantityKg: number;
  ratePerKg: number;
  discountAmount: number;
  taxRatePct: number;
  buyerName: string;
  ledgerParty: string;
  millingBatchId?: string;
  dealerId?: string;
  supplierId?: string;
  transactionDate: string;
  referenceNote: string;
  paidAmount?: number;
  notes?: string;
}

export interface MillStore extends AppStateData {
  // Preferences & UI state
  setTheme: (theme: 'light' | 'dark') => void;
  setActiveRole: (role: RoleId) => void;
  setActiveBranchId: (branchId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Settings updates
  updateBusinessProfile: (patch: Partial<BusinessProfile>) => void;
  updateRefFormats: (patch: Partial<RefFormatConfig>) => void;
  updateDictionaries: (patch: Partial<DictionarySettings>) => void;
  updateOperatingSettings: (patch: Partial<OperatingSettings>) => void;
  addSupplier: (sup: Omit<Supplier, 'id' | 'code'>) => ActionResult<Supplier>;
  addDealer: (dlr: Omit<Dealer, 'id' | 'code'>) => ActionResult<Dealer>;
  addBranch: (br: Omit<Branch, 'id'>) => ActionResult<Branch>;
  addBin: (bin: Omit<StorageBin, 'id'>) => ActionResult<StorageBin>;

  // 01 Procurement
  createProcurement: (input: CreateProcurementInput) => ActionResult<PaddyProcurement>;
  updateProcurement: (id: string, patch: Partial<CreateProcurementInput>) => ActionResult;
  advanceProcurementStatus: (id: string, target: ProcurementStatus) => ActionResult;
  recordSupplierPayment: (id: string, amount: number) => ActionResult;
  toggleArchiveProcurement: (id: string, archive: boolean) => ActionResult;

  // 02 Paddy Stock
  transferPaddyStock: (lotId: string, toBinId: string, quantityKg: number, reason: string) => ActionResult;
  updateLotHoldStatus: (lotId: string, holdKg: number, reason: string) => ActionResult;
  toggleArchiveStockLot: (id: string, archive: boolean) => ActionResult;

  // 03 Milling Batches
  createMillingBatch: (input: CreateMillingInput) => ActionResult<MillingBatch>;
  updateMillingBatch: (id: string, patch: Partial<CreateMillingInput>) => ActionResult;
  reconcileMillingBatch: (id: string) => ActionResult;
  cancelMillingBatch: (id: string, reason?: string) => ActionResult;
  toggleArchiveMillingBatch: (id: string, archive: boolean) => ActionResult;

  // 04 Grading & Bagging
  createGradingRecord: (input: CreateGradingInput) => ActionResult<GradingBaggingRecord>;
  updateGradingQc: (id: string, qcStatus: GradingQcStatus, qcRemarks: string) => ActionResult;
  toggleArchiveGrading: (id: string, archive: boolean) => ActionResult;

  // 05 Dealer Orders
  createDealerOrder: (input: CreateDealerOrderInput) => ActionResult<DealerOrder>;
  reserveDealerOrderStock: (orderId: string) => ActionResult;
  dispatchDealerOrder: (orderId: string) => ActionResult;
  postDealerInvoice: (orderId: string) => ActionResult;
  recordDealerPayment: (
    orderId: string,
    payment: Omit<PaymentEntry, 'id' | 'recordedBy'>,
  ) => ActionResult;
  cancelDealerOrder: (orderId: string, reason?: string) => ActionResult;
  toggleArchiveDealerOrder: (id: string, archive: boolean) => ActionResult;

  // 06 Byproducts & Accounts
  createByproductRecord: (input: CreateByproductInput) => ActionResult<ByproductLedgerRecord>;
  recordByproductPayment: (
    id: string,
    payment: Omit<PaymentEntry, 'id' | 'recordedBy'>,
  ) => ActionResult;
  reverseByproductRecord: (id: string, reason?: string) => ActionResult;
  toggleArchiveByproduct: (id: string, archive: boolean) => ActionResult;

  // Backup & Reset
  exportSnapshot: () => AppStateData;
  importSnapshot: (snapshot: unknown) => ActionResult;
  resetDemoData: () => void;
}

const initialState = loadInitialState();

export const useMillStore = create<MillStore>((set, get) => {
  const commit = (updater: (s: AppStateData) => AppStateData) => {
    set((current) => {
      const next = updater(extractData(current));
      next.lastSavedAt = new Date().toISOString();
      persistState(next);
      return next;
    });
  };

  return {
    ...initialState,

    setTheme: (theme) => commit((s) => ({ ...s, theme })),
    setActiveRole: (activeRole) => commit((s) => ({ ...s, activeRole })),
    setActiveBranchId: (activeBranchId) => commit((s) => ({ ...s, activeBranchId })),
    markNotificationRead: (id) =>
      commit((s) => ({
        ...s,
        notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      })),
    markAllNotificationsRead: () =>
      commit((s) => ({
        ...s,
        notifications: s.notifications.map((n) => ({ ...n, read: true })),
      })),

    updateBusinessProfile: (patch) =>
      commit((s) => ({
        ...s,
        businessProfile: { ...s.businessProfile, ...patch },
        activityLog: [
          makeActivity(s, 'settings', 'UPDATED', 'PROFILE', 'Updated business profile and printout branding.', 'info'),
          ...s.activityLog,
        ].slice(0, 120),
      })),

    updateRefFormats: (patch) =>
      commit((s) => ({
        ...s,
        refFormats: { ...s.refFormats, ...patch },
      })),

    updateDictionaries: (patch) =>
      commit((s) => ({
        ...s,
        dictionaries: { ...s.dictionaries, ...patch },
      })),

    updateOperatingSettings: (patch) =>
      commit((s) => ({
        ...s,
        operatingSettings: { ...s.operatingSettings, ...patch },
      })),

    addSupplier: (sup) => {
      const s = get();
      const newSup: Supplier = {
        ...sup,
        id: uid('sup'),
        code: `FRM-${String(s.suppliers.length + 1).padStart(3, '0')}`,
      };
      commit((curr) => ({ ...curr, suppliers: [...curr.suppliers, newSup] }));
      return { ok: true, data: newSup };
    },

    addDealer: (dlr) => {
      const s = get();
      const newDlr: Dealer = {
        ...dlr,
        id: uid('dlr'),
        code: `DLR-${String(s.dealers.length + 1).padStart(3, '0')}`,
      };
      commit((curr) => ({ ...curr, dealers: [...curr.dealers, newDlr] }));
      return { ok: true, data: newDlr };
    },

    addBranch: (br) => {
      const newBr: Branch = { ...br, id: uid('br') };
      commit((curr) => ({ ...curr, branches: [...curr.branches, newBr] }));
      return { ok: true, data: newBr };
    },

    addBin: (bin) => {
      const newBin: StorageBin = { ...bin, id: uid('bin') };
      commit((curr) => ({ ...curr, bins: [...curr.bins, newBin] }));
      return { ok: true, data: newBin };
    },

    // === 01 PROCUREMENT ===
    createProcurement: (input) => {
      const state = get();
      if (input.grossKg <= input.tareKg) {
        return { ok: false, error: 'Gross weight must be greater than tare weight.' };
      }
      const dupLot = state.procurements.some(
        (p) => !p.archived && p.status !== 'cancelled' && p.lotCode.toLowerCase() === input.lotCode.trim().toLowerCase(),
      );
      if (dupLot) {
        return { ok: false, error: `Lot code "${input.lotCode}" already exists.` };
      }
      const netKg = calcNetWeight(input.grossKg, input.tareKg);
      const totalAmount = calcProcurementTotal(netKg, input.ratePerKg);
      const refId = generateNextRef(state.refFormats.procurementPrefix, state.procurements.map((p) => p.refId));
      const now = new Date().toISOString();
      const status: ProcurementStatus = input.status ?? 'weighed';
      const newRec: PaddyProcurement = {
        id: uid('pp'),
        refId,
        branchId: input.branchId,
        supplierId: input.supplierId,
        lotCode: input.lotCode.trim(),
        variety: input.variety,
        grossKg: roundWeight(input.grossKg),
        tareKg: roundWeight(input.tareKg),
        netKg,
        moistureObservation: input.moistureObservation.trim(),
        moisturePct: input.moisturePct,
        grade: input.grade,
        ratePerKg: roundCurrency(input.ratePerKg),
        totalAmount,
        paidAmount: roundCurrency(Math.min(totalAmount, Math.max(0, input.paidAmount))),
        purchaseDate: input.purchaseDate,
        vehicleNumber: input.vehicleNumber?.trim() || '',
        slipNumber: input.slipNumber.trim(),
        binId: input.binId,
        status,
        attachments: input.attachments ?? [],
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
        createdBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
      };

      const supplierName = state.suppliers.find((x) => x.id === input.supplierId)?.name ?? 'Supplier';
      commit((s) => ({
        ...s,
        procurements: [newRec, ...s.procurements],
        activityLog: [
          makeActivity(
            s,
            'procurement',
            'CREATED',
            refId,
            `Recorded weighment ${newRec.slipNumber} for ${supplierName} (${netKg.toLocaleString('en-IN')} kg ${newRec.variety}).`,
            'success',
            newRec.id,
          ),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true, data: newRec };
    },

    updateProcurement: (id, patch) => {
      const state = get();
      const existing = state.procurements.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Procurement record not found.' };
      if (existing.status === 'stocked') {
        return { ok: false, error: 'Stocked procurement slips cannot be edited directly. Use stock adjustments instead.' };
      }
      const grossKg = patch.grossKg ?? existing.grossKg;
      const tareKg = patch.tareKg ?? existing.tareKg;
      if (grossKg <= tareKg) {
        return { ok: false, error: 'Gross weight must be greater than tare weight.' };
      }
      const netKg = calcNetWeight(grossKg, tareKg);
      const ratePerKg = patch.ratePerKg ?? existing.ratePerKg;
      const totalAmount = calcProcurementTotal(netKg, ratePerKg);
      commit((s) => ({
        ...s,
        procurements: s.procurements.map((p) =>
          p.id === id
            ? {
                ...p,
                ...patch,
                grossKg: roundWeight(grossKg),
                tareKg: roundWeight(tareKg),
                netKg,
                ratePerKg: roundCurrency(ratePerKg),
                totalAmount,
                updatedAt: new Date().toISOString(),
              }
            : p,
        ),
        activityLog: [
          makeActivity(s, 'procurement', 'UPDATED', existing.refId, `Updated procurement slip ${existing.refId}.`, 'info', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    advanceProcurementStatus: (id, target) => {
      const state = get();
      const rec = state.procurements.find((p) => p.id === id);
      if (!rec) return { ok: false, error: 'Procurement record not found.' };
      if (rec.status === 'stocked' && target !== 'archived') {
        return { ok: false, error: 'Already stocked in bin. Cannot revert procurement slip.' };
      }
      const now = new Date().toISOString();

      if (target === 'stocked') {
        // Atomic cross-module side effect: create PaddyStockLot
        const lotExists = state.paddyStock.some((l) => l.procurementId === rec.id);
        if (lotExists) {
          return { ok: false, error: 'A stock lot already exists for this procurement slip.' };
        }
        const lotRef = generateNextRef(state.refFormats.stockLotPrefix, state.paddyStock.map((l) => l.refId));
        const isHighMoisture = rec.moisturePct > state.dictionaries.maxAcceptableMoisturePct;
        const newLot: PaddyStockLot = {
          id: uid('lot'),
          refId: lotRef,
          branchId: rec.branchId,
          procurementId: rec.id,
          lotCode: rec.lotCode,
          variety: rec.variety,
          binId: rec.binId,
          initialKg: rec.netKg,
          availableKg: isHighMoisture ? 0 : rec.netKg,
          reservedKg: 0,
          heldKg: isHighMoisture ? rec.netKg : 0,
          consumedKg: 0,
          issueDate: todayIso(),
          grade: rec.grade,
          avgRatePerKg: rec.ratePerKg,
          status: isHighMoisture ? 'held' : 'available',
          notes: isHighMoisture
            ? `Auto-held on intake: moisture ${rec.moisturePct}% exceeds threshold (${state.dictionaries.maxAcceptableMoisturePct}%).`
            : `Stocked from procurement slip ${rec.refId}.`,
          createdAt: now,
          updatedAt: now,
          createdBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
        };
        commit((s) => ({
          ...s,
          procurements: s.procurements.map((p) => (p.id === id ? { ...p, status: 'stocked', updatedAt: now } : p)),
          paddyStock: [newLot, ...s.paddyStock],
          activityLog: [
            makeActivity(
              s,
              'procurement',
              'STOCKED',
              rec.refId,
              `Posted ${rec.netKg.toLocaleString('en-IN')} kg of ${rec.lotCode} into paddy stock (${lotRef}).`,
              isHighMoisture ? 'warning' : 'success',
              rec.id,
            ),
            ...s.activityLog,
          ].slice(0, 120),
        }));
        return { ok: true };
      }

      commit((s) => ({
        ...s,
        procurements: s.procurements.map((p) => (p.id === id ? { ...p, status: target, updatedAt: now } : p)),
        activityLog: [
          makeActivity(s, 'procurement', target.toUpperCase(), rec.refId, `Changed ${rec.refId} status to ${target}.`, 'info', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    recordSupplierPayment: (id, amount) => {
      const state = get();
      const rec = state.procurements.find((p) => p.id === id);
      if (!rec) return { ok: false, error: 'Record not found.' };
      if (amount <= 0) return { ok: false, error: 'Payment amount must be greater than 0.' };
      const due = roundCurrency(rec.totalAmount - rec.paidAmount);
      if (amount > due + 0.01) {
        return { ok: false, error: `Amount exceeds supplier balance due (₹${due.toLocaleString('en-IN')}).` };
      }
      commit((s) => ({
        ...s,
        procurements: s.procurements.map((p) =>
          p.id === id
            ? { ...p, paidAmount: roundCurrency(p.paidAmount + amount), updatedAt: new Date().toISOString() }
            : p,
        ),
        activityLog: [
          makeActivity(s, 'procurement', 'PAID', rec.refId, `Recorded supplier settlement of ₹${amount.toLocaleString('en-IN')} on ${rec.refId}.`, 'success', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    toggleArchiveProcurement: (id, archive) => {
      commit((s) => ({
        ...s,
        procurements: s.procurements.map((p) =>
          p.id === id
            ? { ...p, archived: archive, updatedAt: new Date().toISOString() }
            : p,
        ),
      }));
      return { ok: true };
    },

    // === 02 PADDY STOCK ===
    transferPaddyStock: (lotId, toBinId, quantityKg, reason) => {
      const state = get();
      const lot = state.paddyStock.find((l) => l.id === lotId);
      if (!lot) return { ok: false, error: 'Stock lot not found.' };
      if (lot.binId === toBinId) return { ok: false, error: 'Destination bin must differ from source bin.' };
      if (quantityKg <= 0) return { ok: false, error: 'Quantity must be positive.' };
      if (quantityKg > lot.availableKg) {
        return { ok: false, error: `Cannot transfer ${quantityKg} kg; only ${lot.availableKg} kg available.` };
      }
      const fromBin = state.bins.find((b) => b.id === lot.binId)?.code ?? lot.binId;
      const toBin = state.bins.find((b) => b.id === toBinId)?.code ?? toBinId;
      const refId = generateNextRef(state.refFormats.transferPrefix, state.transfers.map((t) => t.refId));
      const now = new Date().toISOString();
      commit((s) => ({
        ...s,
        paddyStock: s.paddyStock.map((l) =>
          l.id === lotId ? { ...l, binId: toBinId, updatedAt: now } : l,
        ),
        transfers: [
          {
            id: uid('tr'),
            refId,
            lotId: lot.id,
            lotCode: lot.lotCode,
            fromBinId: lot.binId,
            toBinId,
            quantityKg: roundWeight(quantityKg),
            transferDate: todayIso(),
            reason,
            performedBy: ROLE_DEFINITIONS[s.activeRole].shortLabel,
          },
          ...s.transfers,
        ],
        activityLog: [
          makeActivity(s, 'paddy_stock', 'TRANSFERRED', lot.refId, `Transferred ${lot.lotCode} (${quantityKg.toLocaleString('en-IN')} kg) from ${fromBin} to ${toBin}.`, 'info', lot.id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    updateLotHoldStatus: (lotId, holdKg, reason) => {
      const state = get();
      const lot = state.paddyStock.find((l) => l.id === lotId);
      if (!lot) return { ok: false, error: 'Stock lot not found.' };
      const freeTotal = roundWeight(lot.availableKg + lot.heldKg);
      if (holdKg < 0 || holdKg > freeTotal) {
        return { ok: false, error: `Hold quantity must be between 0 and ${freeTotal} kg.` };
      }
      const newAvailable = roundWeight(freeTotal - holdKg);
      const newStatus: PaddyStockLot['status'] =
        holdKg > 0 && newAvailable === 0
          ? 'held'
          : lot.reservedKg > 0
            ? 'partially_reserved'
            : newAvailable === 0 && lot.consumedKg > 0
              ? 'depleted'
              : holdKg > 0
                ? 'held'
                : 'available';
      commit((s) => ({
        ...s,
        paddyStock: s.paddyStock.map((l) =>
          l.id === lotId
            ? { ...l, availableKg: newAvailable, heldKg: roundWeight(holdKg), status: newStatus, notes: reason, updatedAt: new Date().toISOString() }
            : l,
        ),
        activityLog: [
          makeActivity(s, 'paddy_stock', 'HOLD_UPDATED', lot.refId, `Updated hold on ${lot.lotCode}: ${holdKg.toLocaleString('en-IN')} kg held, ${newAvailable.toLocaleString('en-IN')} kg available.`, 'warning', lotId),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    toggleArchiveStockLot: (id, archive) => {
      commit((s) => ({
        ...s,
        paddyStock: s.paddyStock.map((l) => (l.id === id ? { ...l, archived: archive } : l)),
      }));
      return { ok: true };
    },

    // === 03 MILLING BATCHES ===
    createMillingBatch: (input) => {
      const state = get();
      const lot = state.paddyStock.find((l) => l.id === input.stockLotId);
      if (!lot) return { ok: false, error: 'Selected paddy stock lot not found.' };
      if (input.inputKg <= 0) return { ok: false, error: 'Input weight must be positive.' };
      if (input.inputKg > lot.availableKg) {
        return { ok: false, error: `Insufficient paddy stock. Available in ${lot.lotCode}: ${lot.availableKg.toLocaleString('en-IN')} kg.` };
      }

      const recon = calcMillingReconciliation(input);
      const refId = generateNextRef(state.refFormats.millingPrefix, state.millingBatches.map((m) => m.refId));
      const batchCode = `B-${String(2601 + state.millingBatches.length)}`;
      const now = new Date().toISOString();
      const status: MillingBatch['status'] =
        input.status ??
        (recon.isBalanced && input.riceOutputKg > 0
          ? 'completed'
          : input.riceOutputKg === 0
            ? 'in_progress'
            : 'completed');

      const newBatch: MillingBatch = {
        id: uid('mb'),
        refId,
        branchId: lot.branchId,
        batchCode,
        stockLotId: lot.id,
        lotCode: lot.lotCode,
        variety: lot.variety,
        inputKg: roundWeight(input.inputKg),
        riceOutputKg: roundWeight(input.riceOutputKg),
        branKg: roundWeight(input.branKg),
        huskKg: roundWeight(input.huskKg),
        brokenRiceKg: roundWeight(input.brokenRiceKg),
        lossKg: roundWeight(input.lossKg),
        yieldPct: recon.yieldPct,
        reconciliationDiffKg: recon.diffKg,
        shift: input.shift,
        operatorName: input.operatorName.trim(),
        batchDate: input.batchDate,
        status,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
        createdBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
      };

      const nextAvail = roundWeight(lot.availableKg - input.inputKg);
      const nextConsumed = roundWeight(lot.consumedKg + input.inputKg);
      const nextLotStatus: PaddyStockLot['status'] =
        nextAvail === 0 && lot.reservedKg === 0 && lot.heldKg === 0
          ? 'depleted'
          : lot.reservedKg > 0
            ? 'partially_reserved'
            : lot.status;

      commit((s) => ({
        ...s,
        millingBatches: [newBatch, ...s.millingBatches],
        paddyStock: s.paddyStock.map((l) =>
          l.id === lot.id
            ? { ...l, availableKg: nextAvail, consumedKg: nextConsumed, status: nextLotStatus, updatedAt: now }
            : l,
        ),
        activityLog: [
          makeActivity(
            s,
            'milling',
            'ALLOCATED',
            refId,
            `Allocated ${input.inputKg.toLocaleString('en-IN')} kg from ${lot.lotCode} to batch ${batchCode} (yield ${recon.yieldPct}%).`,
            'success',
            newBatch.id,
          ),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true, data: newBatch };
    },

    updateMillingBatch: (id, patch) => {
      const state = get();
      const existing = state.millingBatches.find((b) => b.id === id);
      if (!existing) return { ok: false, error: 'Milling batch not found.' };
      if (existing.status === 'reconciled') {
        return { ok: false, error: 'Reconciled batches are locked to protect output history.' };
      }
      const next = {
        inputKg: patch.inputKg ?? existing.inputKg,
        riceOutputKg: patch.riceOutputKg ?? existing.riceOutputKg,
        branKg: patch.branKg ?? existing.branKg,
        huskKg: patch.huskKg ?? existing.huskKg,
        brokenRiceKg: patch.brokenRiceKg ?? existing.brokenRiceKg,
        lossKg: patch.lossKg ?? existing.lossKg,
      };
      const recon = calcMillingReconciliation(next);
      commit((s) => ({
        ...s,
        millingBatches: s.millingBatches.map((b) =>
          b.id === id
            ? {
                ...b,
                ...patch,
                ...next,
                yieldPct: recon.yieldPct,
                reconciliationDiffKg: recon.diffKg,
                status: patch.status ?? (next.riceOutputKg > 0 ? 'completed' : b.status),
                updatedAt: new Date().toISOString(),
              }
            : b,
        ),
        activityLog: [
          makeActivity(s, 'milling', 'OUTPUT_LOGGED', existing.refId, `Updated outputs for ${existing.batchCode} (yield ${recon.yieldPct}%, diff ${recon.diffKg} kg).`, 'info', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    reconcileMillingBatch: (id) => {
      const state = get();
      const batch = state.millingBatches.find((b) => b.id === id);
      if (!batch) return { ok: false, error: 'Batch not found.' };
      if (Math.abs(batch.reconciliationDiffKg) > 0.5) {
        return {
          ok: false,
          error: `Batch has an unreconciled difference of ${batch.reconciliationDiffKg} kg. Adjust outputs or loss kg so input equals total accounted weight.`,
        };
      }
      commit((s) => ({
        ...s,
        millingBatches: s.millingBatches.map((b) =>
          b.id === id ? { ...b, status: 'reconciled', updatedAt: new Date().toISOString() } : b,
        ),
        activityLog: [
          makeActivity(s, 'milling', 'RECONCILED', batch.refId, `Reconciled milling batch ${batch.batchCode} at ${batch.yieldPct}% rice yield.`, 'success', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    cancelMillingBatch: (id, reason) => {
      const state = get();
      const batch = state.millingBatches.find((b) => b.id === id);
      if (!batch) return { ok: false, error: 'Batch not found.' };
      if (batch.status === 'reconciled') return { ok: false, error: 'Reconciled batch cannot be cancelled.' };
      const hasGrading = state.gradingRecords.some((g) => g.millingBatchId === id && !g.archived);
      if (hasGrading) return { ok: false, error: 'Cannot cancel batch with linked grading & bagging records.' };

      const now = new Date().toISOString();
      commit((s) => ({
        ...s,
        millingBatches: s.millingBatches.map((b) =>
          b.id === id ? { ...b, status: 'cancelled', notes: reason || b.notes, updatedAt: now } : b,
        ),
        paddyStock: s.paddyStock.map((l) =>
          l.id === batch.stockLotId
            ? {
                ...l,
                availableKg: roundWeight(l.availableKg + batch.inputKg),
                consumedKg: roundWeight(Math.max(0, l.consumedKg - batch.inputKg)),
                status: 'available',
                updatedAt: now,
              }
            : l,
        ),
        activityLog: [
          makeActivity(s, 'milling', 'CANCELLED', batch.refId, `Cancelled batch ${batch.batchCode} and restored ${batch.inputKg.toLocaleString('en-IN')} kg to ${batch.lotCode}.`, 'warning', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    toggleArchiveMillingBatch: (id, archive) => {
      commit((s) => ({
        ...s,
        millingBatches: s.millingBatches.map((b) => (b.id === id ? { ...b, archived: archive } : b)),
      }));
      return { ok: true };
    },

    // === 04 GRADING & BAGGING ===
    createGradingRecord: (input) => {
      const state = get();
      const batch = state.millingBatches.find((b) => b.id === input.millingBatchId);
      if (!batch) return { ok: false, error: 'Selected milling batch not found.' };
      const { totalWeightKg } = calcBaggingTotals(input.numberOfBags, input.bagSizeKg, input.looseKg);
      if (totalWeightKg <= 0) return { ok: false, error: 'Total bagged weight must be greater than 0.' };

      const alreadyBagged = state.gradingRecords
        .filter((g) => g.millingBatchId === batch.id && !g.archived && g.qcStatus !== 'rejected')
        .reduce((acc, g) => acc + g.totalWeightKg, 0);
      if (alreadyBagged + totalWeightKg > batch.riceOutputKg + 1) {
        return {
          ok: false,
          error: `Exceeds batch rice output (${batch.riceOutputKg} kg). Already bagged: ${alreadyBagged} kg.`,
        };
      }

      const refId = generateNextRef(state.refFormats.gradingPrefix, state.gradingRecords.map((g) => g.refId));
      const now = new Date().toISOString();
      const newRec: GradingBaggingRecord = {
        id: uid('gb'),
        refId,
        branchId: batch.branchId,
        millingBatchId: batch.id,
        batchCode: batch.batchCode,
        lotCode: batch.lotCode,
        variety: batch.variety,
        grade: input.grade,
        bagSizeKg: input.bagSizeKg,
        numberOfBags: input.numberOfBags,
        looseKg: roundWeight(input.looseKg),
        totalWeightKg,
        reservedBags: 0,
        dispatchedBags: 0,
        availableBags: input.qcStatus === 'rejected' ? 0 : input.numberOfBags,
        qcStatus: input.qcStatus,
        qcRemarks: input.qcRemarks.trim(),
        baggedDate: input.baggedDate,
        binId: input.binId,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
        createdBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
      };
      commit((s) => ({
        ...s,
        gradingRecords: [newRec, ...s.gradingRecords],
        activityLog: [
          makeActivity(s, 'grading', 'BAGGED', refId, `Bagged ${newRec.numberOfBags} × ${newRec.bagSizeKg} kg (${newRec.grade}) from ${batch.batchCode}.`, 'success', newRec.id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true, data: newRec };
    },

    updateGradingQc: (id, qcStatus, qcRemarks) => {
      const state = get();
      const rec = state.gradingRecords.find((g) => g.id === id);
      if (!rec) return { ok: false, error: 'Grading record not found.' };
      const availableBags =
        qcStatus === 'rejected'
          ? 0
          : Math.max(0, rec.numberOfBags - rec.reservedBags - rec.dispatchedBags);
      commit((s) => ({
        ...s,
        gradingRecords: s.gradingRecords.map((g) =>
          g.id === id
            ? { ...g, qcStatus, qcRemarks, availableBags, updatedAt: new Date().toISOString() }
            : g,
        ),
        activityLog: [
          makeActivity(s, 'grading', 'QC_UPDATED', rec.refId, `Updated QC status on ${rec.refId} to ${qcStatus}.`, qcStatus === 'accepted' ? 'success' : 'warning', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    toggleArchiveGrading: (id, archive) => {
      commit((s) => ({
        ...s,
        gradingRecords: s.gradingRecords.map((g) => (g.id === id ? { ...g, archived: archive } : g)),
      }));
      return { ok: true };
    },

    // === 05 DEALER ORDERS ===
    createDealerOrder: (input) => {
      const state = get();
      const dealer = state.dealers.find((d) => d.id === input.dealerId);
      if (!dealer) return { ok: false, error: 'Select a valid dealer.' };
      const grading = input.gradingRecordId
        ? state.gradingRecords.find((g) => g.id === input.gradingRecordId)
        : undefined;
      if (grading && grading.qcStatus !== 'accepted') {
        return { ok: false, error: 'Only QC-accepted rice batches can be allocated to dealer orders.' };
      }
      if (grading && input.quantityBags > grading.availableBags) {
        return { ok: false, error: `Only ${grading.availableBags} bags available in ${grading.refId}.` };
      }
      const fin = calcOrderFinancials({
        quantityBags: input.quantityBags,
        ratePerBag: input.ratePerBag,
        discountAmount: input.discountAmount,
        taxRatePct: input.taxRatePct,
      });
      const refId = generateNextRef(state.refFormats.dealerOrderPrefix, state.dealerOrders.map((o) => o.refId));
      const now = new Date().toISOString();
      const totalKg = roundWeight(input.quantityBags * input.bagSizeKg);
      const branchId = grading?.branchId ?? (state.activeBranchId === 'all' ? state.branches[0].id : state.activeBranchId);

      const newOrder: DealerOrder = {
        id: uid('do'),
        refId,
        branchId,
        dealerId: dealer.id,
        grade: input.grade,
        bagSizeKg: input.bagSizeKg,
        quantityBags: input.quantityBags,
        totalKg,
        ratePerBag: roundCurrency(input.ratePerBag),
        discountAmount: fin.discount,
        taxRatePct: input.taxRatePct,
        subtotal: fin.rawSubtotal,
        taxAmount: fin.taxAmount,
        grandTotal: fin.grandTotal,
        paidAmount: 0,
        outstandingAmount: fin.grandTotal,
        orderDate: input.orderDate,
        deliveryDate: input.deliveryDate,
        creditStatus: dealer.creditStatus,
        invoiceStatus: 'draft',
        lines: [
          {
            id: uid('ln'),
            gradingRecordId: grading?.id,
            lotCode: grading?.lotCode ?? 'UNASSIGNED',
            grade: input.grade,
            bagSizeKg: input.bagSizeKg,
            quantityBags: input.quantityBags,
            totalKg,
            ratePerBag: roundCurrency(input.ratePerBag),
            discountAmount: fin.discount,
            lineSubtotal: fin.taxable,
          },
        ],
        payments: [],
        status: 'confirmed',
        priceSnapshotAt: now,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
        createdBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
      };

      commit((s) => ({
        ...s,
        dealerOrders: [newOrder, ...s.dealerOrders],
        activityLog: [
          makeActivity(s, 'dealer_orders', 'CREATED', refId, `Created dealer order for ${dealer.name} (${input.quantityBags} bags ${input.grade}, ₹${fin.grandTotal.toLocaleString('en-IN')}).`, 'success', newOrder.id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true, data: newOrder };
    },

    reserveDealerOrderStock: (orderId) => {
      const state = get();
      const order = state.dealerOrders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.status !== 'confirmed' && order.status !== 'draft') {
        return { ok: false, error: 'Stock is already reserved or order progressed.' };
      }
      const line = order.lines[0];
      if (!line?.gradingRecordId) {
        commit((s) => ({
          ...s,
          dealerOrders: s.dealerOrders.map((o) =>
            o.id === orderId ? { ...o, status: 'reserved', updatedAt: new Date().toISOString() } : o,
          ),
        }));
        return { ok: true };
      }
      const gb = state.gradingRecords.find((g) => g.id === line.gradingRecordId);
      if (!gb) return { ok: false, error: 'Linked bagged stock record not found.' };
      if (order.quantityBags > gb.availableBags) {
        return { ok: false, error: `Insufficient bags available in ${gb.refId}. Available: ${gb.availableBags}.` };
      }
      const now = new Date().toISOString();
      commit((s) => ({
        ...s,
        gradingRecords: s.gradingRecords.map((g) =>
          g.id === gb.id
            ? {
                ...g,
                reservedBags: g.reservedBags + order.quantityBags,
                availableBags: g.availableBags - order.quantityBags,
                updatedAt: now,
              }
            : g,
        ),
        dealerOrders: s.dealerOrders.map((o) =>
          o.id === orderId ? { ...o, status: 'reserved', updatedAt: now } : o,
        ),
        activityLog: [
          makeActivity(s, 'dealer_orders', 'RESERVED', order.refId, `Reserved ${order.quantityBags} bags from ${gb.refId} for ${order.refId}.`, 'info', orderId),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    dispatchDealerOrder: (orderId) => {
      const state = get();
      const order = state.dealerOrders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.status !== 'reserved' && order.status !== 'confirmed') {
        return { ok: false, error: 'Order must be confirmed or reserved before dispatch.' };
      }
      const line = order.lines[0];
      const now = new Date().toISOString();
      const gb = line?.gradingRecordId ? state.gradingRecords.find((g) => g.id === line.gradingRecordId) : undefined;
      if (gb && order.status === 'confirmed' && order.quantityBags > gb.availableBags) {
        return { ok: false, error: `Only ${gb.availableBags} bags available in ${gb.refId}.` };
      }

      commit((s) => ({
        ...s,
        gradingRecords: gb
          ? s.gradingRecords.map((g) => {
              if (g.id !== gb.id) return g;
              const fromReserved = order.status === 'reserved';
              const nextReserved = fromReserved ? Math.max(0, g.reservedBags - order.quantityBags) : g.reservedBags;
              const nextAvail = fromReserved ? g.availableBags : Math.max(0, g.availableBags - order.quantityBags);
              const nextDispatched = g.dispatchedBags + order.quantityBags;
              return {
                ...g,
                reservedBags: nextReserved,
                availableBags: nextAvail,
                dispatchedBags: nextDispatched,
                qcStatus: nextAvail === 0 && nextReserved === 0 ? 'dispatched' : g.qcStatus,
                updatedAt: now,
              };
            })
          : s.gradingRecords,
        dealerOrders: s.dealerOrders.map((o) =>
          o.id === orderId ? { ...o, status: 'dispatched', dispatchedAt: now, updatedAt: now } : o,
        ),
        activityLog: [
          makeActivity(s, 'dealer_orders', 'DISPATCHED', order.refId, `Dispatched ${order.quantityBags} bags (${order.totalKg.toLocaleString('en-IN')} kg) for ${order.refId}.`, 'success', orderId),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    postDealerInvoice: (orderId) => {
      const state = get();
      const order = state.dealerOrders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.invoiceStatus === 'posted') return { ok: false, error: 'Invoice already posted.' };
      const existingInvs = state.dealerOrders.map((o) => o.invoiceNumber).filter((x): x is string => Boolean(x));
      const invNo = generateNextRef('INV', existingInvs);
      const now = new Date().toISOString();
      commit((s) => ({
        ...s,
        dealerOrders: s.dealerOrders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                invoiceNumber: invNo,
                invoiceStatus: 'posted',
                status: o.paidAmount >= o.grandTotal ? 'settled' : o.paidAmount > 0 ? 'partially_paid' : 'invoiced',
                updatedAt: now,
              }
            : o,
        ),
        activityLog: [
          makeActivity(s, 'dealer_orders', 'INVOICED', order.refId, `Posted demo invoice ${invNo} for ₹${order.grandTotal.toLocaleString('en-IN')}.`, 'info', orderId),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    recordDealerPayment: (orderId, payment) => {
      const state = get();
      const order = state.dealerOrders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (payment.amount <= 0) return { ok: false, error: 'Payment amount must be greater than 0.' };
      if (!payment.isRefund && payment.amount > order.outstandingAmount + 0.01) {
        return { ok: false, error: `Amount exceeds outstanding balance (₹${order.outstandingAmount.toLocaleString('en-IN')}).` };
      }
      const signed = payment.isRefund ? -payment.amount : payment.amount;
      const newPaid = roundCurrency(Math.max(0, order.paidAmount + signed));
      const newOutstanding = roundCurrency(Math.max(0, order.grandTotal - newPaid));
      const newStatus: DealerOrder['status'] =
        newOutstanding === 0 ? 'settled' : newPaid > 0 ? 'partially_paid' : order.status;
      const entry: PaymentEntry = {
        ...payment,
        id: uid('pay'),
        recordedBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
      };
      commit((s) => ({
        ...s,
        dealerOrders: s.dealerOrders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                paidAmount: newPaid,
                outstandingAmount: newOutstanding,
                status: newStatus,
                payments: [...o.payments, entry],
                updatedAt: new Date().toISOString(),
              }
            : o,
        ),
        activityLog: [
          makeActivity(
            s,
            'dealer_orders',
            payment.isRefund ? 'REFUNDED' : 'PAYMENT',
            order.refId,
            `${payment.isRefund ? 'Recorded refund' : 'Received'} ₹${payment.amount.toLocaleString('en-IN')} (${payment.mode}) on ${order.refId}.`,
            'success',
            orderId,
          ),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    cancelDealerOrder: (orderId, reason) => {
      const state = get();
      const order = state.dealerOrders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.invoiceStatus === 'posted') {
        return { ok: false, error: 'Posted invoices cannot be cancelled directly; record a refund or adjustment.' };
      }
      const now = new Date().toISOString();
      const line = order.lines[0];
      const shouldRelease = order.status === 'reserved' && line?.gradingRecordId;
      commit((s) => ({
        ...s,
        gradingRecords: shouldRelease
          ? s.gradingRecords.map((g) =>
              g.id === line.gradingRecordId
                ? {
                    ...g,
                    reservedBags: Math.max(0, g.reservedBags - order.quantityBags),
                    availableBags: g.availableBags + order.quantityBags,
                    updatedAt: now,
                  }
                : g,
            )
          : s.gradingRecords,
        dealerOrders: s.dealerOrders.map((o) =>
          o.id === orderId ? { ...o, status: 'cancelled', invoiceStatus: 'void', notes: reason || o.notes, updatedAt: now } : o,
        ),
        activityLog: [
          makeActivity(s, 'dealer_orders', 'CANCELLED', order.refId, `Cancelled order ${order.refId}${shouldRelease ? ' and released reserved bags' : ''}.`, 'warning', orderId),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    toggleArchiveDealerOrder: (id, archive) => {
      commit((s) => ({
        ...s,
        dealerOrders: s.dealerOrders.map((o) => (o.id === id ? { ...o, archived: archive } : o)),
      }));
      return { ok: true };
    },

    // === 06 BYPRODUCTS & ACCOUNTS ===
    createByproductRecord: (input) => {
      const state = get();
      const isExpense = input.transactionType === 'expense';
      const fin = isExpense
        ? calcByproductFinancials({
            quantityKg: 1,
            ratePerKg: input.ratePerKg,
            discountAmount: 0,
            taxRatePct: 0,
            paidAmount: input.paidAmount,
          })
        : calcByproductFinancials({
            quantityKg: input.quantityKg,
            ratePerKg: input.ratePerKg,
            discountAmount: input.discountAmount,
            taxRatePct: input.taxRatePct,
            paidAmount: input.paidAmount,
          });
      if (fin.totalAmount <= 0) return { ok: false, error: 'Total transaction value must be greater than 0.' };

      const refId = generateNextRef(state.refFormats.byproductPrefix, state.byproducts.map((b) => b.refId));
      const now = new Date().toISOString();
      const status: ByproductLedgerRecord['status'] =
        fin.paid >= fin.totalAmount ? 'settled' : fin.paid > 0 ? 'partially_paid' : 'posted';
      const branchId = state.activeBranchId === 'all' ? state.branches[0].id : state.activeBranchId;

      const newRec: ByproductLedgerRecord = {
        id: uid('bp'),
        refId,
        branchId,
        byproduct: input.byproduct,
        transactionType: input.transactionType,
        quantityKg: roundWeight(input.quantityKg),
        ratePerKg: roundCurrency(input.ratePerKg),
        discountAmount: fin.discount,
        taxRatePct: input.taxRatePct,
        subtotal: fin.rawSubtotal,
        taxAmount: fin.taxAmount,
        totalAmount: fin.totalAmount,
        paidAmount: Math.min(fin.totalAmount, fin.paid),
        buyerName: input.buyerName.trim(),
        dealerId: input.dealerId,
        supplierId: input.supplierId,
        millingBatchId: input.millingBatchId,
        ledgerParty: input.ledgerParty.trim(),
        transactionDate: input.transactionDate,
        referenceNote: input.referenceNote.trim(),
        status,
        payments:
          fin.paid > 0
            ? [
                {
                  id: uid('bpp'),
                  date: input.transactionDate,
                  amount: Math.min(fin.totalAmount, fin.paid),
                  mode: 'Cash',
                  reference: `INIT-${refId}`,
                  recordedBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
                },
              ]
            : [],
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
        createdBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
      };
      commit((s) => ({
        ...s,
        byproducts: [newRec, ...s.byproducts],
        activityLog: [
          makeActivity(s, 'byproducts', input.transactionType.toUpperCase(), refId, `Recorded byproduct ${input.transactionType} for ${newRec.buyerName} (₹${fin.totalAmount.toLocaleString('en-IN')}).`, 'success', newRec.id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true, data: newRec };
    },

    recordByproductPayment: (id, payment) => {
      const state = get();
      const rec = state.byproducts.find((b) => b.id === id);
      if (!rec) return { ok: false, error: 'Record not found.' };
      const due = roundCurrency(rec.totalAmount - rec.paidAmount);
      if (payment.amount <= 0 || payment.amount > due + 0.01) {
        return { ok: false, error: `Payment must be between ₹1 and ₹${due.toLocaleString('en-IN')}.` };
      }
      const nextPaid = roundCurrency(rec.paidAmount + payment.amount);
      const entry: PaymentEntry = {
        ...payment,
        id: uid('bpp'),
        recordedBy: ROLE_DEFINITIONS[state.activeRole].shortLabel,
      };
      commit((s) => ({
        ...s,
        byproducts: s.byproducts.map((b) =>
          b.id === id
            ? {
                ...b,
                paidAmount: nextPaid,
                status: nextPaid >= b.totalAmount ? 'settled' : 'partially_paid',
                payments: [...b.payments, entry],
                updatedAt: new Date().toISOString(),
              }
            : b,
        ),
        activityLog: [
          makeActivity(s, 'byproducts', 'PAYMENT', rec.refId, `Settled ₹${payment.amount.toLocaleString('en-IN')} on ${rec.refId}.`, 'success', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    reverseByproductRecord: (id, reason) => {
      const state = get();
      const rec = state.byproducts.find((b) => b.id === id);
      if (!rec) return { ok: false, error: 'Record not found.' };
      commit((s) => ({
        ...s,
        byproducts: s.byproducts.map((b) =>
          b.id === id
            ? { ...b, status: 'reversed', notes: reason || b.notes, updatedAt: new Date().toISOString() }
            : b,
        ),
        activityLog: [
          makeActivity(s, 'byproducts', 'REVERSED', rec.refId, `Reversed ledger entry ${rec.refId}.`, 'warning', id),
          ...s.activityLog,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    toggleArchiveByproduct: (id, archive) => {
      commit((s) => ({
        ...s,
        byproducts: s.byproducts.map((b) => (b.id === id ? { ...b, archived: archive } : b)),
      }));
      return { ok: true };
    },

    exportSnapshot: () => extractData(get()),

    importSnapshot: (snapshot) => {
      if (!snapshot || typeof snapshot !== 'object') {
        return { ok: false, error: 'Invalid backup file format.' };
      }
      const data = snapshot as Partial<AppStateData>;
      if (data.schemaVersion !== SCHEMA_VERSION || !Array.isArray(data.procurements) || !Array.isArray(data.paddyStock)) {
        return { ok: false, error: 'Backup schema version or core collections do not match LEO RiceMill.' };
      }
      const merged: AppStateData = {
        ...createSeedState(),
        ...data,
        lastSavedAt: new Date().toISOString(),
      };
      persistState(merged);
      set(merged);
      return { ok: true };
    },

    resetDemoData: () => {
      const fresh = createSeedState();
      fresh.theme = get().theme;
      persistState(fresh);
      set(fresh);
    },
  };
});
