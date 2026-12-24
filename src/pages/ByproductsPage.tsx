import React, { useMemo, useState } from 'react';
import { Plus, Search, IndianRupee, RotateCcw, Download, ReceiptIndianRupee } from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { hasPermission } from '@/lib/permissions';
import { BYPRODUCT_LABEL, BYPRODUCT_TX_LABEL, LEDGER_STATUS_META } from '@/data/statusConfig';
import { calcByproductFinancials } from '@/lib/calculations';
import { formatDateDisplay, formatINR, formatKg, todayIso } from '@/lib/format';
import { exportToCsv } from '@/lib/exportUtils';
import { byproductSchema } from '@/lib/validation';
import { Button, EmptyState, InputField, PageHeader, StatusChip, inputCls } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/ToastProvider';
import type { ByproductLedgerRecord, ByproductTransactionType, ByproductType } from '@/types/models';

export function ByproductsPage() {
  const { toast } = useToast();
  const activeRole = useMillStore((s) => s.activeRole);
  const activeBranchId = useMillStore((s) => s.activeBranchId);
  const byproducts = useMillStore((s) => s.byproducts);
  const defaultRates = useMillStore((s) => s.dictionaries.defaultByproductRates);
  const defaultTax = useMillStore((s) => s.dictionaries.byproductTaxRatePct);
  const dateFmt = useMillStore((s) => s.operatingSettings.dateFormat);

  const createByproductRecord = useMillStore((s) => s.createByproductRecord);
  const recordByproductPayment = useMillStore((s) => s.recordByproductPayment);
  const reverseByproductRecord = useMillStore((s) => s.reverseByproductRecord);

  const canCreate = hasPermission(activeRole, 'byproducts', 'create');
  const canApprove = hasPermission(activeRole, 'byproducts', 'approve');
  const canExport = hasPermission(activeRole, 'byproducts', 'export');

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [payRec, setPayRec] = useState<ByproductLedgerRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    byproduct: 'rice_bran' as ByproductType,
    transactionType: 'sale' as ByproductTransactionType,
    quantityKg: '500',
    ratePerKg: String(defaultRates.rice_bran),
    discountAmount: '0',
    taxRatePct: String(defaultTax),
    buyerName: '',
    ledgerParty: '',
    transactionDate: todayIso(),
    referenceNote: '',
    paidAmount: '0',
  });

  const liveFin =
    form.transactionType === 'expense'
      ? calcByproductFinancials({ quantityKg: 1, ratePerKg: Number(form.ratePerKg) || 0, discountAmount: 0, taxRatePct: 0 })
      : calcByproductFinancials({
          quantityKg: Number(form.quantityKg) || 0,
          ratePerKg: Number(form.ratePerKg) || 0,
          discountAmount: Number(form.discountAmount) || 0,
          taxRatePct: Number(form.taxRatePct) || 0,
        });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return byproducts
      .filter((b) => {
        if (activeBranchId !== 'all' && b.branchId !== activeBranchId) return false;
        if (b.archived) return false;
        if (typeFilter !== 'all' && b.transactionType !== typeFilter) return false;
        if (q && !b.refId.toLowerCase().includes(q) && !b.buyerName.toLowerCase().includes(q) && !b.ledgerParty.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
  }, [byproducts, activeBranchId, typeFilter, query]);

  const summary = useMemo(
    () =>
      filtered.reduce(
        (acc, b) => {
          if (b.status === 'reversed') return acc;
          if (b.transactionType === 'sale') acc.sales += b.totalAmount;
          if (b.transactionType === 'expense') acc.expenses += b.totalAmount;
          acc.receivable += Math.max(0, b.totalAmount - b.paidAmount);
          return acc;
        },
        { sales: 0, expenses: 0, receivable: 0 },
      ),
    [filtered],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = byproductSchema.safeParse({
      ...form,
      quantityKg: Number(form.quantityKg || 0),
      ratePerKg: Number(form.ratePerKg || 0),
      discountAmount: Number(form.discountAmount || 0),
      taxRatePct: Number(form.taxRatePct || 0),
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errs[key]) errs[key] = issue.message;
      }
      setErrors(errs);
      return;
    }
    const res = createByproductRecord({
      ...parsed.data,
      paidAmount: Number(form.paidAmount || 0),
    });
    if (!res.ok) {
      toast('Entry blocked', res.error, 'error');
      return;
    }
    toast('Ledger entry saved', `${res.data?.refId} (${formatINR(res.data?.totalAmount ?? 0)}).`, 'success');
    setModalOpen(false);
  };

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payRec) return;
    const res = recordByproductPayment(payRec.id, {
      date: todayIso(),
      amount: Number(payAmount),
      mode: 'NEFT/RTGS',
      reference: `BP-DEMO-${Date.now().toString().slice(-4)}`,
    });
    if (!res.ok) {
      toast('Payment blocked', res.error, 'error');
      return;
    }
    toast('Settlement recorded', `${formatINR(Number(payAmount))} posted to ${payRec.refId}.`, 'success');
    setPayRec(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Byproducts & Accounts"
        subtitle="Record rice bran, paddy husk, broken rice sales, mill expenses, and supplier/customer ledger settlements separately from main rice orders."
        actions={
          <>
            {canExport && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  exportToCsv(
                    'leo-ricemill-byproducts',
                    ['Ref ID', 'Date', 'Byproduct', 'Type', 'Qty kg', 'Rate/kg', 'Buyer/Party', 'Ledger', 'Total', 'Paid', 'Status'],
                    filtered.map((b) => [b.refId, b.transactionDate, BYPRODUCT_LABEL[b.byproduct], b.transactionType, b.quantityKg, b.ratePerKg, b.buyerName, b.ledgerParty, b.totalAmount, b.paidAmount, b.status]),
                  );
                  toast('CSV exported', `${filtered.length} ledger rows downloaded.`, 'info');
                }}
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => { setErrors({}); setModalOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> New Entry
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Byproduct Sales</div>
          <div className="font-display text-xl font-bold text-paddy-800 dark:text-paddy-300 tabular-nums mt-0.5">{formatINR(summary.sales)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Expenses Logged</div>
          <div className="font-display text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">{formatINR(summary.expenses)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Pending Settlement</div>
          <div className="font-display text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums mt-0.5">{formatINR(summary.receivable)}</div>
        </div>
      </div>

      <div className="surface-card rounded-xl p-3 flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search buyer, ledger, ref..."
            className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-cream-soft dark:bg-[#0f1f1a] pl-9 pr-3 py-1.5 text-xs"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Transaction Types</option>
          {Object.entries(BYPRODUCT_TX_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={ReceiptIndianRupee} title="No byproduct ledger entries" description="Record a bran, husk, or broken rice sale or operational expense." />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33] text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="py-3 px-3">Ref ID / Date</th>
                  <th className="py-3 px-3">Byproduct</th>
                  <th className="py-3 px-3">Transaction</th>
                  <th className="py-3 px-3 text-right">Qty / Rate</th>
                  <th className="py-3 px-3">Buyer / Party</th>
                  <th className="py-3 px-3">Ledger Account</th>
                  <th className="py-3 px-3 text-right">Total / Paid</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
                {filtered.map((b) => {
                  const due = Math.max(0, b.totalAmount - b.paidAmount);
                  return (
                    <tr key={b.id} className="hover:bg-cream-soft/70 dark:hover:bg-paddy-900/30">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-paddy-800 dark:text-paddy-300">{b.refId}</div>
                        <div className="text-[11px] text-ink-muted">{formatDateDisplay(b.transactionDate, dateFmt)}</div>
                      </td>
                      <td className="py-3 px-3 font-medium">{BYPRODUCT_LABEL[b.byproduct]}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-cream-deep dark:bg-paddy-900 text-[11px] font-semibold">
                          {BYPRODUCT_TX_LABEL[b.transactionType]}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        <div>{b.quantityKg > 0 ? formatKg(b.quantityKg) : '—'}</div>
                        <div className="text-[10px] text-ink-muted">{b.ratePerKg > 0 ? `₹${b.ratePerKg}/kg` : 'Flat'}</div>
                      </td>
                      <td className="py-3 px-3 font-medium text-ink dark:text-white">{b.buyerName}</td>
                      <td className="py-3 px-3 text-ink-muted">{b.ledgerParty}</td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        <div className="font-bold text-ink dark:text-white">{formatINR(b.totalAmount)}</div>
                        <div className={due > 0 && b.status !== 'reversed' ? 'text-[10px] text-rose-600' : 'text-[10px] text-emerald-600'}>
                          {b.status === 'reversed' ? 'Reversed' : due > 0 ? `Due: ${formatINR(due)}` : 'Settled'}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap"><StatusChip meta={LEDGER_STATUS_META[b.status]} /></td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {due > 0 && b.status !== 'reversed' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Record settlement"
                              onClick={() => {
                                setPayRec(b);
                                setPayAmount(String(due));
                              }}
                            >
                              <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
                            </Button>
                          )}
                          {canApprove && b.status !== 'reversed' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Reverse entry"
                              onClick={() => {
                                reverseByproductRecord(b.id, 'Reversed from ledger workspace');
                                toast('Entry reversed', `${b.refId} marked reversed.`, 'warning');
                              }}
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Byproduct / Account Entry"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmit}>Save Entry</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <InputField label="Byproduct" required>
            <select
              className={inputCls}
              value={form.byproduct}
              onChange={(e) => {
                const bp = e.target.value as ByproductType;
                setForm({ ...form, byproduct: bp, ratePerKg: String(defaultRates[bp] ?? 10) });
              }}
            >
              {Object.entries(BYPRODUCT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </InputField>
          <InputField label="Transaction Type" required>
            <select className={inputCls} value={form.transactionType} onChange={(e) => setForm({ ...form, transactionType: e.target.value as ByproductTransactionType })}>
              {Object.entries(BYPRODUCT_TX_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </InputField>
          <InputField label={form.transactionType === 'expense' ? 'Quantity (optional)' : 'Quantity (kg)'} error={errors.quantityKg}>
            <input type="number" min="0" className={inputCls} value={form.quantityKg} onChange={(e) => setForm({ ...form, quantityKg: e.target.value })} />
          </InputField>
          <InputField label={form.transactionType === 'expense' ? 'Expense Amount (₹)' : 'Rate (₹ / kg)'} required error={errors.ratePerKg}>
            <input type="number" min="0" step="0.1" className={inputCls} value={form.ratePerKg} onChange={(e) => setForm({ ...form, ratePerKg: e.target.value })} />
          </InputField>
          <InputField label="Buyer / Party Name" required error={errors.buyerName}>
            <input className={inputCls} value={form.buyerName} onChange={(e) => setForm({ ...form, buyerName: e.target.value })} placeholder="Delta Oil Extraction Pvt Ltd" />
          </InputField>
          <InputField label="Ledger Account" required error={errors.ledgerParty}>
            <input className={inputCls} value={form.ledgerParty} onChange={(e) => setForm({ ...form, ledgerParty: e.target.value })} placeholder="Delta Oil Ledger" />
          </InputField>
          <InputField label="Date" required>
            <input type="date" className={inputCls} value={form.transactionDate} onChange={(e) => setForm({ ...form, transactionDate: e.target.value })} />
          </InputField>
          <InputField label="Amount Paid Immediately (₹)">
            <input type="number" min="0" className={inputCls} value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} />
          </InputField>
          <div className="sm:col-span-2">
            <InputField label="Reference Note" required error={errors.referenceNote}>
              <input className={inputCls} value={form.referenceNote} onChange={(e) => setForm({ ...form, referenceNote: e.target.value })} placeholder="Gate pass / batch reference" />
            </InputField>
          </div>
          <div className="sm:col-span-2 p-3 rounded-xl bg-paddy-50 dark:bg-paddy-900/40 border border-paddy-200 dark:border-paddy-700 flex justify-between text-xs">
            <span>Tax ({form.transactionType === 'expense' ? 0 : form.taxRatePct}%): <strong>{formatINR(liveFin.taxAmount)}</strong></span>
            <span className="font-bold text-sm text-paddy-900 dark:text-paddy-100">Total: {formatINR(liveFin.totalAmount)}</span>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payRec)}
        onClose={() => setPayRec(null)}
        title="Record Byproduct Settlement"
        subtitle={payRec ? `${payRec.refId} · ${payRec.buyerName}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayRec(null)}>Cancel</Button>
            <Button variant="primary" onClick={handlePay}>Record Settlement</Button>
          </>
        }
      >
        <form onSubmit={handlePay} className="space-y-3">
          <InputField label="Settlement Amount (₹)" required>
            <input type="number" min="1" step="0.01" className={inputCls} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </InputField>
        </form>
      </Modal>
    </div>
  );
}
