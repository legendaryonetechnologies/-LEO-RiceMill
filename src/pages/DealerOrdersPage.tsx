import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Eye,
  Truck,
  FileText,
  IndianRupee,
  Lock,
  Printer,
  Download,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { hasPermission } from '@/lib/permissions';
import { CREDIT_STATUS_META, DEALER_ORDER_STATUS } from '@/data/statusConfig';
import { calcOrderFinancials } from '@/lib/calculations';
import { formatDateDisplay, formatINR, formatKg, todayIso } from '@/lib/format';
import { exportToCsv } from '@/lib/exportUtils';
import { dealerOrderSchema } from '@/lib/validation';
import { Button, EmptyState, InputField, PageHeader, StatusChip, inputCls } from '@/components/ui/Primitives';
import { Drawer, Modal } from '@/components/ui/Modal';
import { PrintHeader } from '@/components/ui/PrintHeader';
import { useToast } from '@/components/ui/ToastProvider';
import type { DealerOrder, PaymentEntry } from '@/types/models';

export function DealerOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const activeRole = useMillStore((s) => s.activeRole);
  const activeBranchId = useMillStore((s) => s.activeBranchId);
  const dealerOrders = useMillStore((s) => s.dealerOrders);
  const dealers = useMillStore((s) => s.dealers);
  const gradingRecords = useMillStore((s) => s.gradingRecords);
  const defaultTax = useMillStore((s) => s.dictionaries.defaultTaxRatePct);
  const dateFmt = useMillStore((s) => s.operatingSettings.dateFormat);

  const createDealerOrder = useMillStore((s) => s.createDealerOrder);
  const reserveDealerOrderStock = useMillStore((s) => s.reserveDealerOrderStock);
  const dispatchDealerOrder = useMillStore((s) => s.dispatchDealerOrder);
  const postDealerInvoice = useMillStore((s) => s.postDealerInvoice);
  const recordDealerPayment = useMillStore((s) => s.recordDealerPayment);
  const cancelDealerOrder = useMillStore((s) => s.cancelDealerOrder);

  const canCreate = hasPermission(activeRole, 'dealer_orders', 'create');
  const canEdit = hasPermission(activeRole, 'dealer_orders', 'edit');
  const canApprove = hasPermission(activeRole, 'dealer_orders', 'approve');
  const canExport = hasPermission(activeRole, 'dealer_orders', 'export');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [detailOrder, setDetailOrder] = useState<DealerOrder | null>(null);
  const [payOrder, setPayOrder] = useState<DealerOrder | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<PaymentEntry['mode']>('NEFT/RTGS');
  const [payRef, setPayRef] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const acceptedBatches = gradingRecords.filter((g) => !g.archived && g.qcStatus === 'accepted' && g.availableBags > 0);

  const [form, setForm] = useState({
    dealerId: dealers[0]?.id ?? '',
    gradingRecordId: acceptedBatches[0]?.id ?? '',
    grade: acceptedBatches[0]?.grade ?? 'Grade A Premium',
    bagSizeKg: String(acceptedBatches[0]?.bagSizeKg ?? 25),
    quantityBags: '10',
    ratePerBag: '1550',
    discountAmount: '0',
    taxRatePct: String(defaultTax),
    orderDate: todayIso(),
    deliveryDate: todayIso(),
    notes: '',
  });

  const liveFin = calcOrderFinancials({
    quantityBags: Number(form.quantityBags) || 0,
    ratePerBag: Number(form.ratePerBag) || 0,
    discountAmount: Number(form.discountAmount) || 0,
    taxRatePct: Number(form.taxRatePct) || 0,
  });

  const getDealer = (id: string) => dealers.find((d) => d.id === id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dealerOrders
      .filter((o) => {
        if (activeBranchId !== 'all' && o.branchId !== activeBranchId) return false;
        if (o.archived) return false;
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (q) {
          const dName = getDealer(o.dealerId)?.name.toLowerCase() ?? '';
          if (!o.refId.toLowerCase().includes(q) && !dName.includes(q) && !o.grade.toLowerCase().includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  }, [dealerOrders, activeBranchId, statusFilter, query, dealers]);

  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, o) => {
          if (o.status !== 'cancelled') {
            acc.sales += o.grandTotal;
            acc.paid += o.paidAmount;
            acc.due += o.outstandingAmount;
          }
          return acc;
        },
        { sales: 0, paid: 0, due: 0 },
      ),
    [filtered],
  );

  const handleBatchPick = (id: string) => {
    const gb = acceptedBatches.find((x) => x.id === id);
    if (!gb) {
      setForm({ ...form, gradingRecordId: '' });
      return;
    }
    setForm({
      ...form,
      gradingRecordId: gb.id,
      grade: gb.grade,
      bagSizeKg: String(gb.bagSizeKg),
    });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = dealerOrderSchema.safeParse({
      ...form,
      bagSizeKg: Number(form.bagSizeKg),
      quantityBags: Number(form.quantityBags),
      ratePerBag: Number(form.ratePerBag),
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
    const res = createDealerOrder(parsed.data);
    if (!res.ok) {
      toast('Order blocked', res.error, 'error');
      return;
    }
    toast('Dealer order created', `${res.data?.refId} (${formatINR(res.data?.grandTotal ?? 0)}).`, 'success');
    setModalOpen(false);
    if (searchParams.has('new')) {
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOrder) return;
    const res = recordDealerPayment(payOrder.id, {
      date: todayIso(),
      amount: Number(payAmount),
      mode: payMode,
      reference: payRef || `DEMO-${Date.now().toString().slice(-4)}`,
    });
    if (!res.ok) {
      toast('Payment blocked', res.error, 'error');
      return;
    }
    toast('Payment recorded (Demo)', `${formatINR(Number(payAmount))} logged on ${payOrder.refId}.`, 'success');
    setPayOrder(null);
    setPayRef('');
  };

  const liveDetailOrder = detailOrder ? dealerOrders.find((o) => o.id === detailOrder.id) ?? null : null;

  return (
    <div className="space-y-4">
      <PrintHeader documentTitle="Dealer Orders & Demo Invoice Register" />
      <PageHeader
        title="Dealer Orders"
        subtitle="Reserve QC-accepted bagged stock, dispatch loads, post demo invoices, and collect partial payments with credit status tracking."
        actions={
          <>
            {canExport && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  exportToCsv(
                    'leo-ricemill-dealer-orders',
                    ['Ref ID', 'Invoice', 'Dealer', 'Grade', 'Bag kg', 'Qty Bags', 'Rate', 'Discount', 'Grand Total', 'Paid', 'Due', 'Delivery Date', 'Credit', 'Status'],
                    filtered.map((o) => [o.refId, o.invoiceNumber ?? '', getDealer(o.dealerId)?.name ?? '', o.grade, o.bagSizeKg, o.quantityBags, o.ratePerBag, o.discountAmount, o.grandTotal, o.paidAmount, o.outstandingAmount, o.deliveryDate, o.creditStatus, o.status]),
                  );
                  toast('CSV exported', `${filtered.length} dealer orders downloaded.`, 'info');
                }}
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => { setErrors({}); setModalOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> New Dealer Order
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Order Value (Active)</div>
          <div className="font-display text-xl font-bold text-ink dark:text-white tabular-nums mt-0.5">{formatINR(totals.sales)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Collected Payments</div>
          <div className="font-display text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">{formatINR(totals.paid)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Dealer Dues Outstanding</div>
          <div className="font-display text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums mt-0.5">{formatINR(totals.due)}</div>
        </div>
      </div>

      <div className="surface-card rounded-xl p-3 flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order ref, dealer, grade..."
            className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-cream-soft dark:bg-[#0f1f1a] pl-9 pr-3 py-1.5 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Statuses</option>
          {Object.entries(DEALER_ORDER_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={ShoppingBag} title="No dealer orders found" description="Create a new order to allocate bagged rice stock and invoice dealers." />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33] text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="py-3 px-3">Ref ID / Invoice</th>
                  <th className="py-3 px-3">Dealer</th>
                  <th className="py-3 px-3">Grade / Bag</th>
                  <th className="py-3 px-3 text-right">Qty / Weight</th>
                  <th className="py-3 px-3 text-right">Rate / Disc</th>
                  <th className="py-3 px-3 text-right">Total / Due</th>
                  <th className="py-3 px-3">Delivery / Credit</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
                {filtered.map((o) => {
                  const dealer = getDealer(o.dealerId);
                  return (
                    <tr key={o.id} className="hover:bg-cream-soft/70 dark:hover:bg-paddy-900/30">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-paddy-800 dark:text-paddy-300">{o.refId}</div>
                        <div className="text-[11px] text-ink-muted">{o.invoiceNumber ?? 'Draft Invoice'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-ink dark:text-white">{dealer?.name ?? 'Unknown'}</div>
                        <div className="text-[11px] text-ink-muted">{dealer?.city}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium">{o.grade}</div>
                        <div className="text-[11px] text-ink-muted">{o.bagSizeKg} kg bags</div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        <div className="font-semibold">{o.quantityBags} bags</div>
                        <div className="text-[10px] text-ink-muted">{formatKg(o.totalKg)}</div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        <div>{formatINR(o.ratePerBag)}/bag</div>
                        {o.discountAmount > 0 && <div className="text-[10px] text-emerald-600">−{formatINR(o.discountAmount)}</div>}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        <div className="font-bold text-ink dark:text-white">{formatINR(o.grandTotal)}</div>
                        <div className={o.outstandingAmount > 0 ? 'text-[11px] text-rose-600 font-semibold' : 'text-[11px] text-emerald-600'}>
                          {o.outstandingAmount > 0 ? `Due: ${formatINR(o.outstandingAmount)}` : 'Settled'}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-[11px]">{formatDateDisplay(o.deliveryDate, dateFmt)}</div>
                        <div className="mt-0.5"><StatusChip meta={CREDIT_STATUS_META[o.creditStatus]} className="px-1.5 py-0 text-[10px]" /></div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap"><StatusChip meta={DEALER_ORDER_STATUS[o.status]} /></td>
                      <td className="py-3 px-3 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="ghost" size="icon" title="Order details" onClick={() => setDetailOrder(o)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {canEdit && o.status === 'confirmed' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Reserve stock"
                              onClick={() => {
                                const res = reserveDealerOrderStock(o.id);
                                if (!res.ok) toast('Reserve blocked', res.error, 'error');
                                else toast('Stock reserved', `${o.quantityBags} bags held for ${o.refId}.`, 'info');
                              }}
                            >
                              <Lock className="h-3.5 w-3.5 text-harvest-600" />
                            </Button>
                          )}
                          {canEdit && (o.status === 'reserved' || o.status === 'confirmed') && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Dispatch order"
                              onClick={() => {
                                const res = dispatchDealerOrder(o.id);
                                if (!res.ok) toast('Dispatch blocked', res.error, 'error');
                                else toast('Order dispatched', `${o.refId} dispatched from finished bay.`, 'success');
                              }}
                            >
                              <Truck className="h-3.5 w-3.5 text-paddy-700" />
                            </Button>
                          )}
                          {canApprove && o.invoiceStatus === 'draft' && o.status !== 'cancelled' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Post demo invoice"
                              onClick={() => {
                                const res = postDealerInvoice(o.id);
                                if (!res.ok) toast('Invoice blocked', res.error, 'error');
                                else toast('Demo invoice posted', `${o.refId} invoiced locally.`, 'success');
                              }}
                            >
                              <FileText className="h-3.5 w-3.5 text-sky-600" />
                            </Button>
                          )}
                          {o.outstandingAmount > 0 && o.status !== 'cancelled' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Record payment"
                              onClick={() => {
                                setPayOrder(o);
                                setPayAmount(String(o.outstandingAmount));
                                setPayRef('');
                              }}
                            >
                              <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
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

      {/* Create Order Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Dealer Order"
        subtitle="Allocate directly from QC-accepted bagged stock lots."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleCreate}>Create Order</Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <InputField label="Dealer" required error={errors.dealerId}>
            <select className={inputCls} value={form.dealerId} onChange={(e) => setForm({ ...form, dealerId: e.target.value })}>
              {dealers.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.city}) — {d.creditStatus.toUpperCase()}</option>)}
            </select>
          </InputField>
          <InputField label="Accepted Bagged Stock Lot">
            <select className={inputCls} value={form.gradingRecordId} onChange={(e) => handleBatchPick(e.target.value)}>
              <option value="">Unassigned / Reserve later</option>
              {acceptedBatches.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.refId} · {g.grade} ({g.availableBags} × {g.bagSizeKg} kg avail.)
                </option>
              ))}
            </select>
          </InputField>
          <InputField label="Rice Grade" required>
            <input className={inputCls} value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} />
          </InputField>
          <InputField label="Bag Size (kg)" required>
            <input type="number" min="1" className={inputCls} value={form.bagSizeKg} onChange={(e) => setForm({ ...form, bagSizeKg: e.target.value })} />
          </InputField>
          <InputField label="Quantity (Bags)" required error={errors.quantityBags}>
            <input type="number" min="1" className={inputCls} value={form.quantityBags} onChange={(e) => setForm({ ...form, quantityBags: e.target.value })} />
          </InputField>
          <InputField label="Rate per Bag (₹)" required error={errors.ratePerBag}>
            <input type="number" min="1" className={inputCls} value={form.ratePerBag} onChange={(e) => setForm({ ...form, ratePerBag: e.target.value })} />
          </InputField>
          <InputField label="Discount (₹)">
            <input type="number" min="0" className={inputCls} value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: e.target.value })} />
          </InputField>
          <InputField label="Demo Tax % (Configurable)">
            <input type="number" min="0" max="28" step="0.5" className={inputCls} value={form.taxRatePct} onChange={(e) => setForm({ ...form, taxRatePct: e.target.value })} />
          </InputField>
          <InputField label="Order Date" required>
            <input type="date" className={inputCls} value={form.orderDate} onChange={(e) => setForm({ ...form, orderDate: e.target.value })} />
          </InputField>
          <InputField label="Delivery Date" required>
            <input type="date" className={inputCls} value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} />
          </InputField>
          <div className="sm:col-span-2 p-3 rounded-xl bg-harvest-50 dark:bg-harvest-900/25 border border-harvest-300 dark:border-harvest-700 flex flex-wrap justify-between gap-2 text-xs">
            <span>Subtotal: <strong>{formatINR(liveFin.rawSubtotal)}</strong></span>
            <span>Discount: <strong>−{formatINR(liveFin.discount)}</strong></span>
            <span>Tax: <strong>{formatINR(liveFin.taxAmount)}</strong></span>
            <span className="text-sm font-bold text-paddy-900 dark:text-harvest-300">Payable: {formatINR(liveFin.grandTotal)}</span>
          </div>
        </form>
      </Modal>

      {/* Order Detail Drawer */}
      <Drawer
        open={Boolean(liveDetailOrder)}
        onClose={() => setDetailOrder(null)}
        title={liveDetailOrder ? `${liveDetailOrder.refId}` : ''}
        subtitle={liveDetailOrder ? getDealer(liveDetailOrder.dealerId)?.name : ''}
        footer={
          liveDetailOrder && (
            <>
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print Invoice
              </Button>
              {canApprove && liveDetailOrder.invoiceStatus === 'draft' && liveDetailOrder.status !== 'cancelled' && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    const res = cancelDealerOrder(liveDetailOrder.id, 'Cancelled from detail panel');
                    if (!res.ok) toast('Cancel blocked', res.error, 'error');
                    else toast('Order cancelled', 'Reserved bags released if applicable.', 'warning');
                  }}
                >
                  <XCircle className="h-3.5 w-3.5" /> Cancel
                </Button>
              )}
            </>
          )
        }
      >
        {liveDetailOrder && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusChip meta={DEALER_ORDER_STATUS[liveDetailOrder.status]} />
              <span className="font-mono font-semibold">{liveDetailOrder.invoiceNumber ?? 'Draft (Not Posted)'}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-cream-soft dark:bg-[#172b24] border border-border-warm dark:border-[#233c33]">
              <div><div className="text-ink-muted">Grade & Pack</div><div className="font-semibold mt-0.5">{liveDetailOrder.grade} · {liveDetailOrder.bagSizeKg} kg</div></div>
              <div><div className="text-ink-muted">Quantity</div><div className="font-semibold mt-0.5">{liveDetailOrder.quantityBags} bags ({formatKg(liveDetailOrder.totalKg)})</div></div>
              <div><div className="text-ink-muted">Grand Total</div><div className="font-bold text-sm mt-0.5">{formatINR(liveDetailOrder.grandTotal)}</div></div>
              <div><div className="text-ink-muted">Paid / Due</div><div className="font-semibold mt-0.5">{formatINR(liveDetailOrder.paidAmount)} / {formatINR(liveDetailOrder.outstandingAmount)}</div></div>
            </div>
            <div>
              <h4 className="font-bold uppercase tracking-wider text-ink-muted mb-2">Payment History (Demo Local Ledger)</h4>
              {liveDetailOrder.payments.length === 0 ? (
                <p className="text-ink-muted italic">No payments recorded yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {liveDetailOrder.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-cream-soft dark:bg-[#172b24]">
                      <div>
                        <div className="font-semibold">{p.mode} · {p.reference}</div>
                        <div className="text-[10px] text-ink-muted">{formatDateDisplay(p.date, dateFmt)} by {p.recordedBy}</div>
                      </div>
                      <div className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{formatINR(p.amount)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Payment Modal */}
      <Modal
        open={Boolean(payOrder)}
        onClose={() => setPayOrder(null)}
        title="Record Dealer Payment"
        subtitle={payOrder ? `${payOrder.refId} · Outstanding: ${formatINR(payOrder.outstandingAmount)}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayOrder(null)}>Cancel</Button>
            <Button variant="primary" onClick={handlePaymentSubmit}>Save Payment (Demo)</Button>
          </>
        }
      >
        <form onSubmit={handlePaymentSubmit} className="space-y-3">
          <InputField label="Amount (INR)" required>
            <input type="number" min="1" step="0.01" className={inputCls} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </InputField>
          <InputField label="Payment Mode">
            <select className={inputCls} value={payMode} onChange={(e) => setPayMode(e.target.value as PaymentEntry['mode'])}>
              <option value="NEFT/RTGS">NEFT/RTGS</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Cheque">Cheque</option>
            </select>
          </InputField>
          <InputField label="Reference No.">
            <input className={inputCls} value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="NEFT-DEMO-1234" />
          </InputField>
          <p className="text-[11px] text-amber-700 dark:text-amber-400">
            Simulated payment only — stored locally in browser state.
          </p>
        </form>
      </Modal>
    </div>
  );
}
