import { z } from 'zod';

export const procurementSchema = z
  .object({
    supplierId: z.string().min(1, 'Select a farmer or vendor'),
    lotCode: z.string().trim().min(3, 'Lot code must be at least 3 characters'),
    variety: z.string().trim().min(1, 'Select or enter paddy variety'),
    grossKg: z.number().positive('Gross weight must be greater than 0'),
    tareKg: z.number().min(0, 'Tare weight cannot be negative'),
    moistureObservation: z.string().trim().min(2, 'Enter moisture observation'),
    moisturePct: z.number().min(0).max(40, 'Moisture % must be between 0 and 40'),
    grade: z.string().trim().min(1, 'Select paddy grade'),
    ratePerKg: z.number().positive('Rate per kg must be greater than 0'),
    paidAmount: z.number().min(0, 'Paid amount cannot be negative'),
    purchaseDate: z.string().min(1, 'Select purchase date'),
    vehicleNumber: z.string().trim().optional(),
    slipNumber: z.string().trim().min(1, 'Weighment slip number is required'),
    binId: z.string().min(1, 'Select destination storage bin'),
    branchId: z.string().min(1, 'Select branch'),
    notes: z.string().optional(),
  })
  .refine((data) => data.grossKg > data.tareKg, {
    message: 'Gross weight must be strictly greater than tare weight',
    path: ['tareKg'],
  });

export const paddyStockTransferSchema = z.object({
  lotId: z.string().min(1, 'Select a lot'),
  toBinId: z.string().min(1, 'Select destination bin'),
  quantityKg: z.number().positive('Transfer quantity must be greater than 0'),
  reason: z.string().trim().min(2, 'Provide a brief reason for transfer'),
});

export const millingBatchSchema = z.object({
  stockLotId: z.string().min(1, 'Select input paddy lot'),
  inputKg: z.number().positive('Input kg must be greater than 0'),
  riceOutputKg: z.number().min(0, 'Cannot be negative'),
  branKg: z.number().min(0, 'Cannot be negative'),
  huskKg: z.number().min(0, 'Cannot be negative'),
  brokenRiceKg: z.number().min(0, 'Cannot be negative'),
  lossKg: z.number().min(0, 'Cannot be negative'),
  shift: z.enum(['Morning', 'Evening', 'Night']),
  operatorName: z.string().trim().min(2, 'Operator name is required'),
  batchDate: z.string().min(1, 'Batch date is required'),
  notes: z.string().optional(),
});

export const gradingSchema = z.object({
  millingBatchId: z.string().min(1, 'Select a milling batch'),
  grade: z.string().trim().min(1, 'Select rice grade'),
  bagSizeKg: z.number().positive('Bag size must be greater than 0'),
  numberOfBags: z.number().int('Bags must be a whole number').min(0, 'Cannot be negative'),
  looseKg: z.number().min(0, 'Cannot be negative'),
  qcStatus: z.enum(['pending_qc', 'accepted', 'held', 'rejected', 'dispatched']),
  qcRemarks: z.string().trim().min(2, 'Enter brief QC observation'),
  baggedDate: z.string().min(1, 'Date is required'),
  binId: z.string().min(1, 'Select storage bin'),
});

export const dealerOrderSchema = z.object({
  dealerId: z.string().min(1, 'Select a dealer'),
  gradingRecordId: z.string().optional(),
  grade: z.string().trim().min(1, 'Select rice grade'),
  bagSizeKg: z.number().positive('Bag size must be greater than 0'),
  quantityBags: z.number().int().positive('Order quantity must be at least 1 bag'),
  ratePerBag: z.number().positive('Rate per bag must be greater than 0'),
  discountAmount: z.number().min(0, 'Discount cannot be negative'),
  taxRatePct: z.number().min(0).max(28, 'Tax rate must be between 0% and 28%'),
  orderDate: z.string().min(1, 'Order date is required'),
  deliveryDate: z.string().min(1, 'Delivery date is required'),
  notes: z.string().optional(),
});

export const byproductSchema = z.object({
  byproduct: z.enum(['rice_bran', 'husk', 'broken_rice', 'polish_dust']),
  transactionType: z.enum(['sale', 'expense', 'settlement', 'adjustment']),
  quantityKg: z.number().min(0, 'Quantity cannot be negative'),
  ratePerKg: z.number().min(0, 'Rate cannot be negative'),
  discountAmount: z.number().min(0, 'Discount cannot be negative'),
  taxRatePct: z.number().min(0).max(28),
  buyerName: z.string().trim().min(2, 'Buyer / party name is required'),
  ledgerParty: z.string().trim().min(2, 'Ledger account name is required'),
  transactionDate: z.string().min(1, 'Transaction date is required'),
  referenceNote: z.string().trim().min(2, 'Reference note is required'),
});
