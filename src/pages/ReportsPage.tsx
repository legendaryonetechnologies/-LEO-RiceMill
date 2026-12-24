import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { BYPRODUCT_LABEL } from '@/data/statusConfig';
import { formatINR, formatKg } from '@/lib/format';
import { exportToCsv, exportToExcel } from '@/lib/exportUtils';
import { Button, PageHeader } from '@/components/ui/Primitives';
import { PrintHeader } from '@/components/ui/PrintHeader';
import { useToast } from '@/components/ui/ToastProvider';

type ReportTab = 'paddy_stock' | 'milling_yield' | 'rice_grades' | 'byproduct_sales' | 'dealer_dues';

export function ReportsPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<ReportTab>('paddy_stock');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const activeBranchId = useMillStore((s) => s.activeBranchId);
  const paddyStock = useMillStore((s) => s.paddyStock);
  const millingBatches = useMillStore((s) => s.millingBatches);
  const gradingRecords = useMillStore((s) => s.gradingRecords);
  const byproducts = useMillStore((s) => s.byproducts);
  const dealerOrders = useMillStore((s) => s.dealerOrders);
  const dealers = useMillStore((s) => s.dealers);
  const bins = useMillStore((s) => s.bins);

  const inRange = (d: string) => {
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const reportData = useMemo(() => {
    const branchMatch = (bId: string) => activeBranchId === 'all' || bId === activeBranchId;

    if (activeTab === 'paddy_stock') {
      const rows = paddyStock
        .filter((l) => !l.archived && branchMatch(l.branchId) && inRange(l.issueDate))
        .map((l) => ({
          Lot: l.lotCode,
          Variety: l.variety,
          Bin: bins.find((b) => b.id === l.binId)?.code ?? l.binId,
          Available: l.availableKg,
          Reserved: l.reservedKg,
          Held: l.heldKg,
          Consumed: l.consumedKg,
          Status: l.status,
        }));
      return {
        title: 'Paddy Stock Summary',
        headers: ['Lot', 'Variety', 'Bin', 'Available kg', 'Reserved kg', 'Held kg', 'Consumed kg', 'Status'],
        rows,
        chartData: rows.map((r) => ({ name: r.Lot, value: r.Available, secondary: r.Held })),
        chartLabel: 'Available kg',
      };
    }

    if (activeTab === 'milling_yield') {
      const rows = millingBatches
        .filter((m) => !m.archived && m.status !== 'cancelled' && branchMatch(m.branchId) && inRange(m.batchDate))
        .map((m) => ({
          Batch: m.batchCode,
          Lot: m.lotCode,
          Variety: m.variety,
          InputKg: m.inputKg,
          RiceKg: m.riceOutputKg,
          BranKg: m.branKg,
          HuskKg: m.huskKg,
          YieldPct: m.yieldPct,
          DiffKg: m.reconciliationDiffKg,
        }));
      return {
        title: 'Milling Yield & Reconciliation Report',
        headers: ['Batch', 'Lot', 'Variety', 'Input kg', 'Rice kg', 'Bran kg', 'Husk kg', 'Yield %', 'Diff kg'],
        rows,
        chartData: rows.map((r) => ({ name: r.Batch, value: r.YieldPct })),
        chartLabel: 'Yield %',
      };
    }

    if (activeTab === 'rice_grades') {
      const map = new Map<string, { Grade: string; AcceptedBags: number; HeldBags: number; RejectedBags: number; AvailableKg: number }>();
      for (const g of gradingRecords.filter((x) => !x.archived && branchMatch(x.branchId) && inRange(x.baggedDate))) {
        const prev = map.get(g.grade) ?? { Grade: g.grade, AcceptedBags: 0, HeldBags: 0, RejectedBags: 0, AvailableKg: 0 };
        if (g.qcStatus === 'accepted') {
          prev.AcceptedBags += g.availableBags;
          prev.AvailableKg += g.availableBags * g.bagSizeKg + g.looseKg;
        } else if (g.qcStatus === 'held' || g.qcStatus === 'pending_qc') {
          prev.HeldBags += g.numberOfBags - g.dispatchedBags;
        } else if (g.qcStatus === 'rejected') {
          prev.RejectedBags += g.numberOfBags;
        }
        map.set(g.grade, prev);
      }
      const rows = Array.from(map.values());
      return {
        title: 'Rice Grade Inventory Report',
        headers: ['Grade', 'Accepted (Avail) Bags', 'Held/Pending Bags', 'Rejected Bags', 'Available kg'],
        rows,
        chartData: rows.map((r) => ({ name: r.Grade, value: r.AcceptedBags })),
        chartLabel: 'Accepted Bags',
      };
    }

    if (activeTab === 'byproduct_sales') {
      const rows = byproducts
        .filter((b) => !b.archived && b.status !== 'reversed' && branchMatch(b.branchId) && inRange(b.transactionDate))
        .map((b) => ({
          Ref: b.refId,
          Date: b.transactionDate,
          Byproduct: BYPRODUCT_LABEL[b.byproduct],
          Type: b.transactionType,
          Party: b.buyerName,
          QtyKg: b.quantityKg,
          TotalINR: b.totalAmount,
          PaidINR: b.paidAmount,
        }));
      return {
        title: 'Byproduct Sales & Expense Report',
        headers: ['Ref', 'Date', 'Byproduct', 'Type', 'Party', 'Qty kg', 'Total INR', 'Paid INR'],
        rows,
        chartData: rows.map((r) => ({ name: r.Ref, value: r.TotalINR })),
        chartLabel: 'Amount (INR)',
      };
    }

    const rows = dealerOrders
      .filter((o) => !o.archived && o.status !== 'cancelled' && branchMatch(o.branchId) && inRange(o.orderDate))
      .map((o) => ({
        OrderRef: o.refId,
        Dealer: dealers.find((d) => d.id === o.dealerId)?.name ?? 'Unknown',
        Grade: o.grade,
        GrandTotal: o.grandTotal,
        Paid: o.paidAmount,
        Due: o.outstandingAmount,
        Credit: o.creditStatus,
        Status: o.status,
      }));
    return {
      title: 'Dealer Dues & Collections Report',
      headers: ['Order Ref', 'Dealer', 'Grade', 'Grand Total INR', 'Paid INR', 'Due INR', 'Credit Status', 'Order Status'],
      rows,
      chartData: rows.map((r) => ({ name: r.OrderRef, value: r.Due })),
      chartLabel: 'Outstanding INR',
    };
  }, [activeTab, activeBranchId, dateFrom, dateTo, paddyStock, millingBatches, gradingRecords, byproducts, dealerOrders, dealers, bins]);

  const tabs: { key: ReportTab; label: string }[] = [
    { key: 'paddy_stock', label: 'Paddy Stock' },
    { key: 'milling_yield', label: 'Milling Yield' },
    { key: 'rice_grades', label: 'Rice Grade Inventory' },
    { key: 'byproduct_sales', label: 'Byproduct Sales' },
    { key: 'dealer_dues', label: 'Dealer Dues' },
  ];

  const handleExportCsv = () => {
    exportToCsv(
      `leo-ricemill-${activeTab}`,
      reportData.headers,
      reportData.rows.map((r) => Object.values(r)),
    );
    toast('CSV exported', `Downloaded ${reportData.rows.length} rows.`, 'info');
  };

  const handleExportExcel = () => {
    exportToExcel(`leo-ricemill-${activeTab}`, reportData.title, reportData.rows as Record<string, unknown>[]);
    toast('Excel exported', `Downloaded ${reportData.title} (.xlsx).`, 'info');
  };

  return (
    <div className="space-y-4">
      <PrintHeader documentTitle={reportData.title} />
      <PageHeader
        title="Report Center"
        subtitle="Filtered analytics, charts, and matching CSV / Excel / Print exports driven directly by live store data."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={handleExportExcel}>
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button variant="primary" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </Button>
          </>
        }
      />

      {/* Tabs + Date Range */}
      <div className="surface-card rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === t.key
                  ? 'bg-paddy-800 text-white dark:bg-paddy-600'
                  : 'text-ink-muted hover:bg-cream-deep/60 dark:hover:bg-white/5'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2 py-1"
          />
          <span className="text-ink-muted">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2 py-1"
          />
          {(dateFrom || dateTo) && (
            <Button variant="ghost" size="sm" onClick={() => { setDateFrom(''); setDateTo(''); }}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Chart */}
      <div className="surface-card rounded-2xl p-5">
        <h2 className="font-display font-bold text-base text-ink dark:text-white mb-4">{reportData.title}</h2>
        {reportData.chartData.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-sm text-ink-muted">No matching data for selected filters.</div>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reportData.chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(82,99,92,0.18)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(v: number) =>
                    activeTab === 'byproduct_sales' || activeTab === 'dealer_dues'
                      ? formatINR(v)
                      : activeTab === 'milling_yield'
                        ? `${v}%`
                        : activeTab === 'rice_grades'
                          ? `${v} bags`
                          : formatKg(v)
                  }
                />
                <Bar dataKey="value" name={reportData.chartLabel} fill="#1d5744" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33] text-[11px] uppercase tracking-wider text-ink-muted">
              <tr>
                {reportData.headers.map((h) => (
                  <th key={h} className="py-3 px-3 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
              {reportData.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-cream-soft/60 dark:hover:bg-paddy-900/20">
                  {Object.values(row).map((val, cIdx) => (
                    <td key={cIdx} className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                      {typeof val === 'number' ? val.toLocaleString('en-IN') : String(val)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
