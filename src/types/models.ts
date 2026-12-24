export type RoleId =
  | 'mill_owner'
  | 'procurement_agent'
  | 'production_supervisor'
  | 'warehouse_clerk'
  | 'accountant';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'archive'
  | 'export';

export type ModuleKey =
  | 'dashboard'
  | 'procurement'
  | 'paddy_stock'
  | 'milling'
  | 'grading'
  | 'dealer_orders'
  | 'byproducts'
  | 'reports'
  | 'settings';

export type CurrencyFormat = 'INR';
export type DateDisplayFormat = 'dd/MM/yyyy' | 'dd-MMM-yyyy' | 'yyyy-MM-dd';

export type ProcurementStatus =
  | 'draft'
  | 'weighed'
  | 'approved'
  | 'stocked'
  | 'cancelled'
  | 'archived';

export type PaddyStockStatus =
  | 'available'
  | 'partially_reserved'
  | 'reserved'
  | 'held'
  | 'depleted'
  | 'archived';

export type MillingBatchStatus =
  | 'planned'
  | 'in_progress'
  | 'completed'
  | 'reconciled'
  | 'on_hold'
  | 'cancelled'
  | 'archived';

export type GradingQcStatus =
  | 'pending_qc'
  | 'accepted'
  | 'held'
  | 'rejected'
  | 'dispatched'
  | 'archived';

export type DealerOrderStatus =
  | 'draft'
  | 'confirmed'
  | 'reserved'
  | 'dispatched'
  | 'invoiced'
  | 'partially_paid'
  | 'settled'
  | 'cancelled'
  | 'archived';

export type CreditStatus = 'good' | 'watch' | 'hold' | 'advance_only';

export type ByproductType = 'rice_bran' | 'husk' | 'broken_rice' | 'polish_dust';

export type ByproductTransactionType =
  | 'sale'
  | 'expense'
  | 'settlement'
  | 'adjustment';

export type LedgerStatus = 'draft' | 'posted' | 'partially_paid' | 'settled' | 'reversed' | 'archived';

export type RiceGradeOption =
  | 'Grade A Premium'
  | 'Super Fine'
  | 'Standard Steam'
  | 'Boiled Classic'
  | 'Idli Special'
  | 'Raw Sortex';

export type PaddyVarietyOption =
  | 'Ponni'
  | 'BPT 5204 (Samba Masuri)'
  | 'ADT 43'
  | 'CR 1009 (Savitri)'
  | 'IR 20'
  | 'Sona Masuri';

export interface BaseEntity {
  id: string;
  refId: string;
  branchId: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  archived?: boolean;
  notes?: string;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  location: string;
  phone: string;
  capacityMt: number;
  active: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  village: string;
  district: string;
  phone: string;
  gstOrPan: string;
  openingBalance: number;
  active: boolean;
}

export interface Dealer {
  id: string;
  code: string;
  name: string;
  city: string;
  district: string;
  contactPerson: string;
  phone: string;
  gstNumber: string;
  creditLimit: number;
  creditStatus: CreditStatus;
  openingBalance: number;
  active: boolean;
}

export interface StorageBin {
  id: string;
  code: string;
  name: string;
  branchId: string;
  capacityKg: number;
  zone: string;
  active: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: RoleId;
  phone: string;
  shift: 'Morning' | 'Evening' | 'Night' | 'General';
  branchId: string;
  active: boolean;
}

export interface LocalAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  dataUrl?: string;
}

export interface PaddyProcurement extends BaseEntity {
  supplierId: string;
  lotCode: string;
  variety: PaddyVarietyOption | string;
  grossKg: number;
  tareKg: number;
  netKg: number;
  moistureObservation: string;
  moisturePct: number;
  grade: string;
  ratePerKg: number;
  totalAmount: number;
  paidAmount: number;
  purchaseDate: string;
  vehicleNumber: string;
  slipNumber: string;
  binId: string;
  status: ProcurementStatus;
  attachments: LocalAttachment[];
}

export interface PaddyStockLot extends BaseEntity {
  procurementId?: string;
  lotCode: string;
  variety: string;
  binId: string;
  initialKg: number;
  availableKg: number;
  reservedKg: number;
  heldKg: number;
  consumedKg: number;
  issueDate: string;
  grade: string;
  avgRatePerKg: number;
  status: PaddyStockStatus;
}

export interface StockTransferRecord {
  id: string;
  refId: string;
  lotId: string;
  lotCode: string;
  fromBinId: string;
  toBinId: string;
  quantityKg: number;
  transferDate: string;
  reason: string;
  performedBy: string;
}

export interface MillingBatch extends BaseEntity {
  batchCode: string;
  stockLotId: string;
  lotCode: string;
  variety: string;
  inputKg: number;
  riceOutputKg: number;
  branKg: number;
  huskKg: number;
  brokenRiceKg: number;
  lossKg: number;
  yieldPct: number;
  reconciliationDiffKg: number;
  shift: 'Morning' | 'Evening' | 'Night';
  operatorName: string;
  batchDate: string;
  status: MillingBatchStatus;
}

export interface GradingBaggingRecord extends BaseEntity {
  millingBatchId: string;
  batchCode: string;
  lotCode: string;
  variety: string;
  grade: RiceGradeOption | string;
  bagSizeKg: number;
  numberOfBags: number;
  looseKg: number;
  totalWeightKg: number;
  reservedBags: number;
  dispatchedBags: number;
  availableBags: number;
  qcStatus: GradingQcStatus;
  qcRemarks: string;
  baggedDate: string;
  binId: string;
}

export interface DealerOrderLine {
  id: string;
  gradingRecordId?: string;
  lotCode: string;
  grade: string;
  bagSizeKg: number;
  quantityBags: number;
  totalKg: number;
  ratePerBag: number;
  discountAmount: number;
  lineSubtotal: number;
}

export interface PaymentEntry {
  id: string;
  date: string;
  amount: number;
  mode: 'Cash' | 'NEFT/RTGS' | 'UPI' | 'Cheque' | 'Adjustment';
  reference: string;
  note?: string;
  recordedBy: string;
  isRefund?: boolean;
}

export interface DealerOrder extends BaseEntity {
  dealerId: string;
  grade: string;
  bagSizeKg: number;
  quantityBags: number;
  totalKg: number;
  ratePerBag: number;
  discountAmount: number;
  taxRatePct: number;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  outstandingAmount: number;
  orderDate: string;
  deliveryDate: string;
  creditStatus: CreditStatus;
  invoiceNumber?: string;
  invoiceStatus: 'draft' | 'posted' | 'void' | 'reversed';
  lines: DealerOrderLine[];
  payments: PaymentEntry[];
  status: DealerOrderStatus;
  priceSnapshotAt?: string;
  dispatchedAt?: string;
}

export interface ByproductLedgerRecord extends BaseEntity {
  byproduct: ByproductType;
  transactionType: ByproductTransactionType;
  quantityKg: number;
  ratePerKg: number;
  discountAmount: number;
  taxRatePct: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  buyerName: string;
  dealerId?: string;
  supplierId?: string;
  millingBatchId?: string;
  ledgerParty: string;
  transactionDate: string;
  referenceNote: string;
  status: LedgerStatus;
  payments: PaymentEntry[];
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: RoleId;
  module: ModuleKey;
  action: string;
  entityRef: string;
  entityId?: string;
  summary: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  link?: string;
  severity: 'info' | 'warning' | 'success' | 'danger';
}

export interface BusinessProfile {
  companyName: string;
  productName: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  gstNumber: string;
  fssaiDemoNote: string;
  bankDetails: string;
  invoiceFooter: string;
}

export interface RefFormatConfig {
  procurementPrefix: string;
  stockLotPrefix: string;
  millingPrefix: string;
  gradingPrefix: string;
  dealerOrderPrefix: string;
  byproductPrefix: string;
  transferPrefix: string;
}

export interface DictionarySettings {
  paddyVarieties: string[];
  riceGrades: string[];
  bagSizesKg: number[];
  defaultTaxRatePct: number;
  byproductTaxRatePct: number;
  lowStockThresholdKg: number;
  minExpectedYieldPct: number;
  maxAcceptableMoisturePct: number;
  defaultByproductRates: Record<ByproductType, number>;
}

export interface OperatingSettings {
  workingDays: string;
  morningShift: string;
  eveningShift: string;
  nightShift: string;
  holidays: string[];
  notificationsEnabled: boolean;
  lowStockAlerts: boolean;
  creditAlerts: boolean;
  language: 'en-IN' | 'en-GB';
  dateFormat: DateDisplayFormat;
  currency: CurrencyFormat;
}

export interface AppStateData {
  schemaVersion: number;
  branches: Branch[];
  suppliers: Supplier[];
  dealers: Dealer[];
  bins: StorageBin[];
  staff: StaffMember[];
  procurements: PaddyProcurement[];
  paddyStock: PaddyStockLot[];
  transfers: StockTransferRecord[];
  millingBatches: MillingBatch[];
  gradingRecords: GradingBaggingRecord[];
  dealerOrders: DealerOrder[];
  byproducts: ByproductLedgerRecord[];
  activityLog: ActivityEvent[];
  notifications: AppNotification[];
  businessProfile: BusinessProfile;
  refFormats: RefFormatConfig;
  dictionaries: DictionarySettings;
  operatingSettings: OperatingSettings;
  theme: 'light' | 'dark';
  activeRole: RoleId;
  activeBranchId: string; // 'all' or branch id
  lastSavedAt: string;
}
