import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  FileSpreadsheet,
  Eye,
  Archive,
  RotateCcw,
  CheckCircle2,
  Warehouse,
  IndianRupee,
  Printer,
  Scale,
  Edit3,
  Upload,
} from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { hasPermission } from '@/lib/permissions';
import { PROCUREMENT_STATUS } from '@/data/statusConfig';
import { calcNetWeight, calcProcurementTotal } from '@/lib/calculations';
import { formatDateDisplay, formatINR, formatKg, todayIso, uid } from '@/lib/format';
import { exportToCsv, exportToExcel, formatFileSize } from '@/lib/exportUtils';
import { procurementSchema } from '@/lib/validation';
import { Button, EmptyState, InputField, PageHeader, StatusChip, inputCls } from '@/components/ui/Primitives';
import { Drawer, Modal } from '@/components/ui/Modal';
import { PrintHeader } from '@/components/ui/PrintHeader';
import { useToast } from '@/components/ui/ToastProvider';
import type { LocalAttachment, PaddyProcurement, ProcurementStatus } from '@/types/models';

export function ProcurementPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const activeRole = useMillStore((s) => s.activeRole);
  const activeBranchId = useMillStore((s) => s.activeBranchId);
  const procurements = useMillStore((s) => s.procurements);
  const suppliers = useMillStore((s) => s.suppliers);
  const branches = useMillStore((s) => s.branches);
  const bins = useMillStore((s) => s.bins);
  const varieties = useMillStore((s) => s.dictionaries.paddyVarieties);
  const maxMoisture = useMillStore((s) => s.dictionaries.maxAcceptableMoisturePct);
  const dateFmt = useMillStore((s) => s.operatingSettings.dateFormat);

  const createProcurement = useMillStore((s) => s.createProcurement);
  const updateProcurement = useMillStore((s) => s.updateProcurement);
  const advanceProcurementStatus = useMillStore((s) => s.advanceProcurementStatus);
  const recordSupplierPayment = useMillStore((s) => s.recordSupplierPayment);
  const toggleArchiveProcurement = useMillStore((s) => s.toggleArchiveProcurement);

  const canCreate = hasPermission(activeRole, 'procurement', 'create');
  const canEdit = hasPermission(activeRole, 'procurement', 'edit');
  const canApprove = hasPermission(activeRole, 'procurement', 'approve');
  const canArchive = hasPermission(activeRole, 'procurement', 'archive');
  const canExport = hasPermission(activeRole, 'procurement', 'export');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'netKg' | 'total'>('date');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [editing, setEditing] = useState<PaddyProcurement | null>(null);
  const [detailRec, setDetailRec] = useState<PaddyProcurement | null>(null);
  const [payRec, setPayRec] = useState<PaddyProcurement | null>(null);
  const [payAmount, setPayAmount] = useState('');

  // Form state
  const emptyForm = () => ({
    supplierId: suppliers[0]?.id ?? '',
    lotCode: `LOT-26-${Math.floor(200 + Math.random() * 799)}`,
    variety: varieties[0] ?? 'Ponni',
    grossKg: '',
    tareKg: '',
    moistureObservation: '',
    moisturePct: '13.0',
    grade: 'Grade A',
    ratePerKg: '24.5',
    paidAmount: '0',
    purchaseDate: todayIso(),
    vehicleNumber: '',
    slipNumber: `WS-${Math.floor(8820 + Math.random() * 900)}`,
    binId: bins[0]?.id ?? '',
    branchId: activeBranchId === 'all' ? branches[0]?.id ?? '' : activeBranchId,
    notes: '',
    attachments: [] as LocalAttachment[],
  });

  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (rec: PaddyProcurement) => {
    setEditing(rec);
    setForm({
      supplierId: rec.supplierId,
      lotCode: rec.lotCode,
      variety: rec.variety,
      grossKg: String(rec.grossKg),
      tareKg: String(rec.tareKg),
      moistureObservation: rec.moistureObservation,
      moisturePct: String(rec.moisturePct),
      grade: rec.grade,
      ratePerKg: String(rec.ratePerKg),
      paidAmount: String(rec.paidAmount),
      purchaseDate: rec.purchaseDate,
      vehicleNumber: rec.vehicleNumber,
      slipNumber: rec.slipNumber,
      binId: rec.binId,
      branchId: rec.branchId,
      notes: rec.notes ?? '',
      attachments: rec.attachments ?? [],
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const liveNetKg = calcNetWeight(Number(form.grossKg) || 0, Number(form.tareKg) || 0);
  const liveTotal = calcProcurementTotal(liveNetKg, Number(form.ratePerKg) || 0);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast('File too large', 'Attach demo files under 2 MB.', 'warning');
      return;
    }
    const att: LocalAttachment = {
      id: uid('att'),
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      uploadedAt: new Date().toISOString(),
    };
    setForm((prev) => ({ ...prev, attachments: [...prev.attachments, att] }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = procurementSchema.safeParse({
      ...form,
      grossKg: Number(form.grossKg),
      tareKg: Number(form.tareKg),
      moisturePct: Number(form.moisturePct),
      ratePerKg: Number(form.ratePerKg),
      paidAmount: Number(form.paidAmount || 0),
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errs[key]) errs[key] = issue.message;
      }
      setFormErrors(errs);
      return;
    }

    if (editing) {
      const res = updateProcurement(editing.id, { ...parsed.data, attachments: form.attachments });
      if (!res.ok) {
        toast('Update blocked', res.error, 'error');
        return;
      }
      toast('Weighment updated', `${editing.refId} saved locally.`, 'success');
    } else {
      const res = createProcurement({ ...parsed.data, attachments: form.attachments });
      if (!res.ok) {
        toast('Could not save', res.error, 'error');
        return;
      }
      toast('Weighment recorded', `Created ${res.data?.refId} (${formatKg(res.data?.netKg ?? 0)}).`, 'success');
    }
    setModalOpen(false);
    if (searchParams.has('new')) {
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const getSupplierName = (id: string) => suppliers.find((s) => s.id === id)?.name ?? 'Unknown Supplier';
  const getBinLabel = (id: string) => bins.find((b) => b.id === id)?.code ?? id;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return procurements
      .filter((p) => {
        if (activeBranchId !== 'all' && p.branchId !== activeBranchId) return false;
        if (Boolean(p.archived) !== showArchived) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (q) {
          const sup = getSupplierName(p.supplierId).toLowerCase();
          if (
            !p.refId.toLowerCase().includes(q) &&
            !p.lotCode.toLowerCase().includes(q) &&
            !p.variety.toLowerCase().includes(q) &&
            !p.slipNumber.toLowerCase().includes(q) &&
            !sup.includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'netKg') return b.netKg - a.netKg;
        if (sortBy === 'total') return b.totalAmount - a.totalAmount;
        return b.purchaseDate.localeCompare(a.purchaseDate);
      });
  }, [procurements, activeBranchId, showArchived, statusFilter, query, sortBy, suppliers]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, p) => {
        acc.netKg += p.netKg;
        acc.total += p.totalAmount;
        acc.due += Math.max(0, p.totalAmount - p.paidAmount);
        return acc;
      },
      { netKg: 0, total: 0, due: 0 },
    );
  }, [filtered]);

  const handleAdvance = (rec: PaddyProcurement, next: ProcurementStatus) => {
    const res = advanceProcurementStatus(rec.id, next);
    if (!res.ok) {
      toast('Action blocked', res.error, 'error');
      return;
    }
    toast(
      next === 'stocked' ? 'Posted to Paddy Stock' : `Status: ${next}`,
      next === 'stocked'
        ? `${formatKg(rec.netKg)} of ${rec.lotCode} added to ${getBinLabel(rec.binId)}.`
        : `${rec.refId} updated.`,
      'success',
    );
    if (detailRec?.id === rec.id) setDetailRec(null);
  };

  const handlePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payRec) return;
    const amt = Number(payAmount);
    const res = recordSupplierPayment(payRec.id, amt);
    if (!res.ok) {
      toast('Payment error', res.error, 'error');
      return;
    }
    toast('Supplier payment logged', `${formatINR(amt)} recorded on ${payRec.refId}.`, 'success');
    setPayRec(null);
    setPayAmount('');
  };

  const handleExportCsv = () => {
    exportToCsv(
      'leo-ricemill-procurement',
      ['Ref ID', 'Slip No', 'Date', 'Farmer/Vendor', 'Lot', 'Variety', 'Gross kg', 'Tare kg', 'Net kg', 'Moisture %', 'Grade', 'Rate/kg', 'Total INR', 'Paid INR', 'Status'],
      filtered.map((p) => [
        p.refId,
        p.slipNumber,
        p.purchaseDate,
        getSupplierName(p.supplierId),
        p.lotCode,
        p.variety,
        p.grossKg,
        p.tareKg,
        p.netKg,
        p.moisturePct,
        p.grade,
        p.ratePerKg,
        p.totalAmount,
        p.paidAmount,
        p.status,
      ]),
    );
    toast('CSV exported', `Exported ${filtered.length} procurement rows.`, 'info');
  };

  const handleExportExcel = () => {
    exportToExcel(
      'leo-ricemill-procurement',
      'Procurement',
      filtered.map((p) => ({
        'Ref ID': p.refId,
        'Slip No': p.slipNumber,
        Date: p.purchaseDate,
        'Farmer/Vendor': getSupplierName(p.supplierId),
        Lot: p.lotCode,
        Variety: p.variety,
        'Gross kg': p.grossKg,
        'Tare kg': p.tareKg,
        'Net kg': p.netKg,
        'Moisture %': p.moisturePct,
        Grade: p.grade,
        'Rate (INR/kg)': p.ratePerKg,
        'Total (INR)': p.totalAmount,
        'Paid (INR)': p.paidAmount,
        'Balance Due': Math.max(0, p.totalAmount - p.paidAmount),
        Status: PROCUREMENT_STATUS[p.status].label,
      })),
    );
    toast('Excel exported', `Downloaded ${filtered.length} rows (.xlsx).`, 'info');
  };

  const handleBulkArchive = () => {
    for (const id of selectedIds) toggleArchiveProcurement(id, !showArchived);
    toast(showArchived ? 'Restored selected' : 'Archived selected', `${selectedIds.length} records updated.`, 'info');
    setSelectedIds([]);
  };

  return (
    <div className="space-y-4">
      <PrintHeader documentTitle="Paddy Procurement Register" />
      <PageHeader
        title="Paddy Procurement"
        subtitle="Weighment slips, automatic net weight calculation, moisture observations, purchase totals, and supplier balance tracking."
        actions={
          <>
            {canExport && (
              <>
                <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={handleExportExcel}>
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                </Button>
                <Button variant="secondary" size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" /> Print
                </Button>
              </>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> New Weighment Slip
              </Button>
            )}
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Total Net Weight (Filtered)</div>
          <div className="font-display text-xl font-bold text-ink dark:text-white tabular-nums mt-0.5">{formatKg(totals.netKg)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Purchase Value</div>
          <div className="font-display text-xl font-bold text-paddy-800 dark:text-paddy-300 tabular-nums mt-0.5">{formatINR(totals.total)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Supplier Balance Due</div>
          <div className="font-display text-xl font-bold text-harvest-700 dark:text-harvest-400 tabular-nums mt-0.5">{formatINR(totals.due)}</div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="surface-card rounded-xl p-3 flex flex-col md:flex-row gap-2.5 md:items-center justify-between no-print">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ref, lot, farmer, slip..."
              className="w-full rounded-lg border border-border-warm dark:border-[#2a473d] bg-cream-soft dark:bg-[#0f1f1a] pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-paddy-500/20"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2.5 py-1.5 text-xs"
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            {Object.entries(PROCUREMENT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'netKg' | 'total')}
            className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2.5 py-1.5 text-xs"
            aria-label="Sort procurement"
          >
            <option value="date">Sort: Latest Date</option>
            <option value="netKg">Sort: Highest Net kg</option>
            <option value="total">Sort: Highest Value</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && canArchive && (
            <Button variant="secondary" size="sm" onClick={handleBulkArchive}>
              {showArchived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
              {showArchived ? 'Restore' : 'Archive'} ({selectedIds.length})
            </Button>
          )}
          <Button
            variant={showArchived ? 'gold' : 'ghost'}
            size="sm"
            onClick={() => {
              setShowArchived((v) => !v);
              setSelectedIds([]);
            }}
          >
            <Archive className="h-3.5 w-3.5" /> {showArchived ? 'Viewing Archived' : 'Archived'}
          </Button>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="No procurement slips found"
          description="Try clearing your filters or record a new paddy weighment slip to begin the lot workflow."
          action={canCreate && !showArchived ? <Button variant="primary" onClick={openCreate}><Plus className="h-4 w-4" /> New Weighment</Button> : undefined}
        />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33] text-[11px] uppercase tracking-wider text-ink-muted dark:text-paddy-200">
                <tr>
                  <th className="py-3 px-3 w-8 no-print">
                    <input
                      type="checkbox"
                      aria-label="Select all rows"
                      checked={selectedIds.length === filtered.length && filtered.length > 0}
                      onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((x) => x.id) : [])}
                    />
                  </th>
                  <th className="py-3 px-3">Ref ID / Slip</th>
                  <th className="py-3 px-3">Farmer / Vendor</th>
                  <th className="py-3 px-3">Lot & Variety</th>
                  <th className="py-3 px-3 text-right">Gross / Tare / Net</th>
                  <th className="py-3 px-3">Moisture Obs.</th>
                  <th className="py-3 px-3">Grade / Rate</th>
                  <th className="py-3 px-3 text-right">Total / Due</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Updated</th>
                  <th className="py-3 px-3 text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
                {filtered.map((p) => {
                  const due = Math.max(0, p.totalAmount - p.paidAmount);
                  const highMoisture = p.moisturePct > maxMoisture;
                  return (
                    <tr key={p.id} className="hover:bg-cream-soft/70 dark:hover:bg-paddy-900/30">
                      <td className="py-3 px-3 no-print">
                        <input
                          type="checkbox"
                          aria-label={`Select ${p.refId}`}
                          checked={selectedIds.includes(p.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                            )
                          }
                        />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-paddy-800 dark:text-paddy-300">{p.refId}</div>
                        <div className="text-[11px] text-ink-muted">{p.slipNumber} · {formatDateDisplay(p.purchaseDate, dateFmt)}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-ink dark:text-white">{getSupplierName(p.supplierId)}</div>
                        <div className="text-[11px] text-ink-muted">{p.vehicleNumber || '—'}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-paddy-50 dark:bg-paddy-900 text-paddy-800 dark:text-paddy-200 font-semibold">
                          {p.lotCode}
                        </span>
                        <div className="text-[11px] text-ink-muted mt-0.5">{p.variety}</div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-bold text-ink dark:text-white">{formatKg(p.netKg)}</div>
                        <div className="text-[10px] text-ink-muted">
                          {p.grossKg.toLocaleString('en-IN')} / {p.tareKg.toLocaleString('en-IN')} kg
                        </div>
                      </td>
                      <td className="py-3 px-3 max-w-[180px]">
                        <div className={highMoisture ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-ink dark:text-paddy-100'}>
                          {p.moisturePct}% {highMoisture && '(High)'}
                        </div>
                        <div className="text-[11px] text-ink-muted truncate" title={p.moistureObservation}>
                          {p.moistureObservation}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-ink dark:text-white">{p.grade}</div>
                        <div className="text-[11px] text-ink-muted tabular-nums">₹{p.ratePerKg}/kg</div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-ink dark:text-white">{formatINR(p.totalAmount)}</div>
                        <div className={due > 0 ? 'text-[11px] text-harvest-700 dark:text-harvest-400 font-medium' : 'text-[11px] text-emerald-600'}>
                          {due > 0 ? `Due: ${formatINR(due)}` : 'Settled'}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusChip meta={PROCUREMENT_STATUS[p.status]} />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[11px] text-ink-muted">
                        {formatDateDisplay(p.updatedAt, dateFmt)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="ghost" size="icon" title="View details" onClick={() => setDetailRec(p)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {canEdit && p.status !== 'stocked' && !p.archived && (
                            <Button variant="ghost" size="icon" title="Edit slip" onClick={() => openEdit(p)}>
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canApprove && p.status === 'weighed' && !p.archived && (
                            <Button variant="ghost" size="icon" title="Approve slip" onClick={() => handleAdvance(p, 'approved')}>
                              <CheckCircle2 className="h-3.5 w-3.5 text-harvest-600" />
                            </Button>
                          )}
                          {canApprove && p.status === 'approved' && !p.archived && (
                            <Button variant="ghost" size="icon" title="Post to Paddy Stock" onClick={() => handleAdvance(p, 'stocked')}>
                              <Warehouse className="h-3.5 w-3.5 text-emerald-600" />
                            </Button>
                          )}
                          {due > 0 && !p.archived && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Record supplier payment"
                              onClick={() => {
                                setPayRec(p);
                                setPayAmount(String(due));
                              }}
                            >
                              <IndianRupee className="h-3.5 w-3.5 text-paddy-700" />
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

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Weighment Slip ${editing.refId}` : 'New Paddy Weighment Slip'}
        subtitle="Net weight and purchase total are computed automatically from gross, tare, and rate."
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmit}>
              {editing ? 'Save Changes' : 'Save Weighment Slip'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <InputField label="Farmer / Vendor" required error={formErrors.supplierId}>
            <select
              className={inputCls}
              value={form.supplierId}
              onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.village})</option>
              ))}
            </select>
          </InputField>

          <InputField label="Lot Code" required error={formErrors.lotCode}>
            <input
              className={inputCls}
              value={form.lotCode}
              onChange={(e) => setForm({ ...form, lotCode: e.target.value })}
              placeholder="LOT-26-205"
            />
          </InputField>

          <InputField label="Weighment Slip No." required error={formErrors.slipNumber}>
            <input
              className={inputCls}
              value={form.slipNumber}
              onChange={(e) => setForm({ ...form, slipNumber: e.target.value })}
            />
          </InputField>

          <InputField label="Paddy Variety" required error={formErrors.variety}>
            <select
              className={inputCls}
              value={form.variety}
              onChange={(e) => setForm({ ...form, variety: e.target.value })}
            >
              {varieties.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </InputField>

          <InputField label="Grade" required error={formErrors.grade}>
            <select
              className={inputCls}
              value={form.grade}
              onChange={(e) => setForm({ ...form, grade: e.target.value })}
            >
              <option value="Premium">Premium</option>
              <option value="Grade A">Grade A</option>
              <option value="Standard">Standard</option>
              <option value="FAQ">FAQ</option>
            </select>
          </InputField>

          <InputField label="Purchase Date" required error={formErrors.purchaseDate}>
            <input
              type="date"
              className={inputCls}
              value={form.purchaseDate}
              onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
            />
          </InputField>

          <InputField label="Gross Weight (kg)" required error={formErrors.grossKg}>
            <input
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              value={form.grossKg}
              onChange={(e) => setForm({ ...form, grossKg: e.target.value })}
              placeholder="15200"
            />
          </InputField>

          <InputField label="Tare Weight (kg)" required error={formErrors.tareKg}>
            <input
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              value={form.tareKg}
              onChange={(e) => setForm({ ...form, tareKg: e.target.value })}
              placeholder="3200"
            />
          </InputField>

          <InputField label="Auto Net Weight (kg)">
            <div className="rounded-lg border border-paddy-200 dark:border-paddy-700 bg-paddy-50 dark:bg-paddy-900/50 px-3 py-2 text-sm font-bold text-paddy-900 dark:text-paddy-100 tabular-nums">
              {formatKg(liveNetKg)}
            </div>
          </InputField>

          <InputField label="Rate (₹ / kg)" required error={formErrors.ratePerKg}>
            <input
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              value={form.ratePerKg}
              onChange={(e) => setForm({ ...form, ratePerKg: e.target.value })}
            />
          </InputField>

          <InputField label="Advance / Paid (₹)" error={formErrors.paidAmount}>
            <input
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              value={form.paidAmount}
              onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
            />
          </InputField>

          <InputField label="Computed Purchase Total">
            <div className="rounded-lg border border-harvest-300 dark:border-harvest-700 bg-harvest-50 dark:bg-harvest-900/30 px-3 py-2 text-sm font-bold text-harvest-900 dark:text-harvest-300 tabular-nums">
              {formatINR(liveTotal)}
            </div>
          </InputField>

          <InputField label="Moisture %" required error={formErrors.moisturePct} hint={`Threshold: ${maxMoisture}% (higher auto-holds on stock intake)`}>
            <input
              type="number"
              min="0"
              max="40"
              step="0.1"
              className={inputCls}
              value={form.moisturePct}
              onChange={(e) => setForm({ ...form, moisturePct: e.target.value })}
            />
          </InputField>

          <InputField label="Target Storage Bin" required>
            <select
              className={inputCls}
              value={form.binId}
              onChange={(e) => setForm({ ...form, binId: e.target.value })}
            >
              {bins.map((b) => (
                <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
              ))}
            </select>
          </InputField>

          <InputField label="Vehicle Number">
            <input
              className={inputCls}
              value={form.vehicleNumber}
              onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
              placeholder="TN 49 XX 0000"
            />
          </InputField>

          <div className="sm:col-span-2 lg:col-span-3">
            <InputField label="Moisture Observation" required error={formErrors.moistureObservation}>
              <textarea
                rows={2}
                className={inputCls}
                value={form.moistureObservation}
                onChange={(e) => setForm({ ...form, moistureObservation: e.target.value })}
                placeholder="Dry golden grain, clean aroma, minimal chaff..."
              />
            </InputField>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <InputField label="Attach Weighbridge Slip (Local Preview Only)">
              <div className="flex items-center gap-3 flex-wrap">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-paddy-400 text-xs font-medium text-paddy-800 dark:text-paddy-200 cursor-pointer hover:bg-paddy-50 dark:hover:bg-paddy-900/40">
                  <Upload className="h-3.5 w-3.5" /> Select file
                  <input type="file" className="hidden" onChange={handleFileChange} />
                </label>
                {form.attachments.map((att) => (
                  <span key={att.id} className="text-[11px] bg-cream-deep dark:bg-paddy-900 px-2 py-1 rounded-md">
                    {att.fileName} ({formatFileSize(att.sizeBytes)})
                  </span>
                ))}
              </div>
            </InputField>
          </div>
        </form>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={Boolean(detailRec)}
        onClose={() => setDetailRec(null)}
        title={detailRec ? `${detailRec.refId} · ${detailRec.lotCode}` : ''}
        subtitle={detailRec ? `${getSupplierName(detailRec.supplierId)} · Slip ${detailRec.slipNumber}` : ''}
        footer={
          detailRec && (
            <>
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print Slip
              </Button>
              {canApprove && detailRec.status === 'draft' && (
                <Button variant="primary" size="sm" onClick={() => handleAdvance(detailRec, 'weighed')}>
                  Mark Weighed
                </Button>
              )}
              {canApprove && detailRec.status === 'weighed' && (
                <Button variant="gold" size="sm" onClick={() => handleAdvance(detailRec, 'approved')}>
                  Approve Slip
                </Button>
              )}
              {canApprove && detailRec.status === 'approved' && (
                <Button variant="primary" size="sm" onClick={() => handleAdvance(detailRec, 'stocked')}>
                  Post into Paddy Stock
                </Button>
              )}
            </>
          )
        }
      >
        {detailRec && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <StatusChip meta={PROCUREMENT_STATUS[detailRec.status]} />
              <span className="text-xs text-ink-muted">Date: {formatDateDisplay(detailRec.purchaseDate, dateFmt)}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-cream-soft dark:bg-[#172b24] border border-border-warm dark:border-[#233c33] text-xs">
              <div><div className="text-ink-muted">Farmer / Vendor</div><div className="font-semibold mt-0.5">{getSupplierName(detailRec.supplierId)}</div></div>
              <div><div className="text-ink-muted">Variety & Grade</div><div className="font-semibold mt-0.5">{detailRec.variety} · {detailRec.grade}</div></div>
              <div><div className="text-ink-muted">Gross / Tare</div><div className="font-semibold mt-0.5 tabular-nums">{formatKg(detailRec.grossKg)} / {formatKg(detailRec.tareKg)}</div></div>
              <div><div className="text-ink-muted">Net Weight</div><div className="font-bold text-paddy-800 dark:text-paddy-300 mt-0.5 tabular-nums">{formatKg(detailRec.netKg)}</div></div>
              <div><div className="text-ink-muted">Total Amount</div><div className="font-bold mt-0.5 tabular-nums">{formatINR(detailRec.totalAmount)}</div></div>
              <div><div className="text-ink-muted">Paid / Due</div><div className="font-semibold mt-0.5 tabular-nums">{formatINR(detailRec.paidAmount)} / {formatINR(Math.max(0, detailRec.totalAmount - detailRec.paidAmount))}</div></div>
              <div><div className="text-ink-muted">Moisture %</div><div className="font-semibold mt-0.5">{detailRec.moisturePct}%</div></div>
              <div><div className="text-ink-muted">Target Bin</div><div className="font-semibold mt-0.5">{getBinLabel(detailRec.binId)}</div></div>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-1">Moisture Observation</h4>
              <p className="text-xs text-ink dark:text-paddy-100 leading-relaxed">{detailRec.moistureObservation}</p>
            </div>
            {detailRec.attachments.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-1">Attachments (Local Metadata)</h4>
                <ul className="space-y-1 text-xs">
                  {detailRec.attachments.map((a) => (
                    <li key={a.id} className="px-2.5 py-1.5 rounded bg-cream-soft dark:bg-[#172b24]">{a.fileName} ({formatFileSize(a.sizeBytes)})</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Supplier Payment Modal */}
      <Modal
        open={Boolean(payRec)}
        onClose={() => setPayRec(null)}
        title="Record Supplier Payment"
        subtitle={payRec ? `${payRec.refId} · ${getSupplierName(payRec.supplierId)}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayRec(null)}>Cancel</Button>
            <Button variant="primary" onClick={handlePayment}>Record Payment (Demo)</Button>
          </>
        }
      >
        {payRec && (
          <form onSubmit={handlePayment} className="space-y-3">
            <div className="text-xs text-ink-muted">
              Balance due: <strong className="text-ink dark:text-white">{formatINR(Math.max(0, payRec.totalAmount - payRec.paidAmount))}</strong>
            </div>
            <InputField label="Amount (INR)" required>
              <input
                type="number"
                min="1"
                step="0.01"
                className={inputCls}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </InputField>
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Demo notice: payments are stored locally in your browser. No real bank transfer occurs.
            </p>
          </form>
        )}
      </Modal>
    </div>
  );
}
