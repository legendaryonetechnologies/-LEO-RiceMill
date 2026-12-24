import React, { useMemo, useState } from 'react';
import { Plus, Search, CheckCircle2, ShieldAlert, XCircle, PackageCheck, Download } from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { hasPermission } from '@/lib/permissions';
import { GRADING_QC_STATUS } from '@/data/statusConfig';
import { calcBaggingTotals } from '@/lib/calculations';
import { formatDateDisplay, formatKg, todayIso } from '@/lib/format';
import { exportToCsv } from '@/lib/exportUtils';
import { gradingSchema } from '@/lib/validation';
import { Button, EmptyState, InputField, PageHeader, StatusChip, inputCls } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/ToastProvider';
import type { GradingBaggingRecord, GradingQcStatus } from '@/types/models';

export function GradingBaggingPage() {
  const { toast } = useToast();
  const activeRole = useMillStore((s) => s.activeRole);
  const activeBranchId = useMillStore((s) => s.activeBranchId);
  const millingBatches = useMillStore((s) => s.millingBatches);
  const gradingRecords = useMillStore((s) => s.gradingRecords);
  const riceGrades = useMillStore((s) => s.dictionaries.riceGrades);
  const bagSizes = useMillStore((s) => s.dictionaries.bagSizesKg);
  const bins = useMillStore((s) => s.bins);
  const dateFmt = useMillStore((s) => s.operatingSettings.dateFormat);

  const createGradingRecord = useMillStore((s) => s.createGradingRecord);
  const updateGradingQc = useMillStore((s) => s.updateGradingQc);

  const canCreate = hasPermission(activeRole, 'grading', 'create');
  const canApprove = hasPermission(activeRole, 'grading', 'approve');
  const canExport = hasPermission(activeRole, 'grading', 'export');

  const [query, setQuery] = useState('');
  const [qcFilter, setQcFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [qcTarget, setQcTarget] = useState<GradingBaggingRecord | null>(null);
  const [qcRemarks, setQcRemarks] = useState('');
  const [qcChoice, setQcChoice] = useState<GradingQcStatus>('accepted');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const eligibleBatches = millingBatches.filter(
    (m) => !m.archived && m.riceOutputKg > 0 && m.status !== 'cancelled',
  );

  const [form, setForm] = useState({
    millingBatchId: eligibleBatches[0]?.id ?? '',
    grade: riceGrades[0] ?? 'Grade A Premium',
    bagSizeKg: String(bagSizes[1] ?? 25),
    numberOfBags: '40',
    looseKg: '0',
    qcStatus: 'pending_qc' as GradingQcStatus,
    qcRemarks: 'Freshly milled lot graded and bagged.',
    baggedDate: todayIso(),
    binId: bins.find((b) => b.zone.includes('Finished'))?.id ?? bins[0]?.id ?? '',
  });

  const liveTotals = calcBaggingTotals(Number(form.numberOfBags) || 0, Number(form.bagSizeKg) || 0, Number(form.looseKg) || 0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return gradingRecords
      .filter((g) => {
        if (activeBranchId !== 'all' && g.branchId !== activeBranchId) return false;
        if (g.archived) return false;
        if (qcFilter !== 'all' && g.qcStatus !== qcFilter) return false;
        if (q && !g.refId.toLowerCase().includes(q) && !g.batchCode.toLowerCase().includes(q) && !g.lotCode.toLowerCase().includes(q) && !g.grade.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.baggedDate.localeCompare(a.baggedDate));
  }, [gradingRecords, activeBranchId, qcFilter, query]);

  const qcTotals = useMemo(() => {
    return filtered.reduce(
      (acc, g) => {
        if (g.qcStatus === 'accepted') acc.accepted += g.availableBags;
        else if (g.qcStatus === 'held' || g.qcStatus === 'pending_qc') acc.held += g.numberOfBags - g.dispatchedBags;
        else if (g.qcStatus === 'rejected') acc.rejected += g.numberOfBags;
        return acc;
      },
      { accepted: 0, held: 0, rejected: 0 },
    );
  }, [filtered]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = gradingSchema.safeParse({
      ...form,
      bagSizeKg: Number(form.bagSizeKg),
      numberOfBags: Number(form.numberOfBags),
      looseKg: Number(form.looseKg || 0),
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
    const res = createGradingRecord(parsed.data);
    if (!res.ok) {
      toast('Bagging blocked', res.error, 'error');
      return;
    }
    toast('Bagging recorded', `${res.data?.numberOfBags} bags logged (${res.data?.refId}).`, 'success');
    setModalOpen(false);
  };

  const handleQcUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qcTarget) return;
    const res = updateGradingQc(qcTarget.id, qcChoice, qcRemarks);
    if (!res.ok) {
      toast('QC update failed', res.error, 'error');
      return;
    }
    toast('QC status updated', `${qcTarget.refId} marked ${qcChoice}.`, 'success');
    setQcTarget(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Grading & Bagging"
        subtitle="Convert milled head rice into bagged SKUs while preserving lot traceability and separating accepted, held, and rejected outputs."
        actions={
          <>
            {canExport && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  exportToCsv(
                    'leo-ricemill-grading-bagging',
                    ['Ref ID', 'Batch', 'Lot Code', 'Grade', 'Bag Size kg', 'Bags', 'Loose kg', 'Total kg', 'Available Bags', 'Reserved', 'Dispatched', 'QC Status'],
                    filtered.map((g) => [g.refId, g.batchCode, g.lotCode, g.grade, g.bagSizeKg, g.numberOfBags, g.looseKg, g.totalWeightKg, g.availableBags, g.reservedBags, g.dispatchedBags, g.qcStatus]),
                  );
                  toast('CSV exported', `${filtered.length} records exported.`, 'info');
                }}
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => { setErrors({}); setModalOpen(true); }} disabled={eligibleBatches.length === 0}>
                <Plus className="h-3.5 w-3.5" /> New Bagging Run
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Accepted (Available)</div>
          <div className="font-display text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">{qcTotals.accepted} bags</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Held / Pending QC</div>
          <div className="font-display text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">{qcTotals.held} bags</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Rejected</div>
          <div className="font-display text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums mt-0.5">{qcTotals.rejected} bags</div>
        </div>
      </div>

      <div className="surface-card rounded-xl p-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search batch, lot, grade..."
            className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-cream-soft dark:bg-[#0f1f1a] pl-9 pr-3 py-1.5 text-xs"
          />
        </div>
        <select
          value={qcFilter}
          onChange={(e) => setQcFilter(e.target.value)}
          className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2.5 py-1.5 text-xs"
        >
          <option value="all">All QC Statuses</option>
          {Object.entries(GRADING_QC_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={PackageCheck} title="No grading records found" description="Create a bagging run from a completed milling batch." />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33] text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="py-3 px-3">Ref ID</th>
                  <th className="py-3 px-3">Batch / Lot Code</th>
                  <th className="py-3 px-3">Grade</th>
                  <th className="py-3 px-3 text-right">Bag Size / Count</th>
                  <th className="py-3 px-3 text-right">Loose / Total kg</th>
                  <th className="py-3 px-3 text-right">Avail / Res / Disp</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">QC Status</th>
                  <th className="py-3 px-3 text-right">QC Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
                {filtered.map((g) => (
                  <tr key={g.id} className="hover:bg-cream-soft/70 dark:hover:bg-paddy-900/30">
                    <td className="py-3 px-3 font-mono font-semibold text-paddy-800 dark:text-paddy-300">{g.refId}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-semibold">{g.batchCode}</div>
                      <div className="font-mono text-[11px] text-ink-muted">{g.lotCode}</div>
                    </td>
                    <td className="py-3 px-3 font-medium text-ink dark:text-white">{g.grade}</td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <strong>{g.numberOfBags}</strong> × {g.bagSizeKg} kg
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div>{formatKg(g.totalWeightKg)}</div>
                      <div className="text-[10px] text-ink-muted">Loose: {g.looseKg} kg</div>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">{g.availableBags}</span>
                      {' / '}
                      <span className="text-harvest-700 dark:text-harvest-400">{g.reservedBags}</span>
                      {' / '}
                      <span className="text-ink-muted">{g.dispatchedBags}</span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">{formatDateDisplay(g.baggedDate, dateFmt)}</td>
                    <td className="py-3 px-3 whitespace-nowrap"><StatusChip meta={GRADING_QC_STATUS[g.qcStatus]} /></td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      {canApprove && g.qcStatus !== 'dispatched' && (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Accept QC"
                            onClick={() => {
                              setQcTarget(g);
                              setQcChoice('accepted');
                              setQcRemarks(g.qcRemarks);
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Hold QC"
                            onClick={() => {
                              setQcTarget(g);
                              setQcChoice('held');
                              setQcRemarks(g.qcRemarks);
                            }}
                          >
                            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Reject QC"
                            onClick={() => {
                              setQcTarget(g);
                              setQcChoice('rejected');
                              setQcRemarks(g.qcRemarks);
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5 text-rose-600" />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Grading & Bagging Run"
        subtitle="Preserves source lot code from selected milling batch."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmit}>Save Bagging Run</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <InputField label="Milling Batch" required error={errors.millingBatchId}>
              <select className={inputCls} value={form.millingBatchId} onChange={(e) => setForm({ ...form, millingBatchId: e.target.value })}>
                {eligibleBatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.batchCode} ({m.lotCode}) — Rice output: {formatKg(m.riceOutputKg)}
                  </option>
                ))}
              </select>
            </InputField>
          </div>
          <InputField label="Rice Grade" required error={errors.grade}>
            <select className={inputCls} value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })}>
              {riceGrades.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </InputField>
          <InputField label="Bag Size (kg)" required error={errors.bagSizeKg}>
            <select className={inputCls} value={form.bagSizeKg} onChange={(e) => setForm({ ...form, bagSizeKg: e.target.value })}>
              {bagSizes.map((s) => <option key={s} value={s}>{s} kg</option>)}
            </select>
          </InputField>
          <InputField label="Number of Bags" required error={errors.numberOfBags}>
            <input type="number" min="0" className={inputCls} value={form.numberOfBags} onChange={(e) => setForm({ ...form, numberOfBags: e.target.value })} />
          </InputField>
          <InputField label="Loose Weight (kg)" error={errors.looseKg}>
            <input type="number" min="0" step="0.1" className={inputCls} value={form.looseKg} onChange={(e) => setForm({ ...form, looseKg: e.target.value })} />
          </InputField>
          <InputField label="Initial QC Status" required>
            <select className={inputCls} value={form.qcStatus} onChange={(e) => setForm({ ...form, qcStatus: e.target.value as GradingQcStatus })}>
              <option value="pending_qc">Pending QC</option>
              <option value="accepted">Accepted</option>
              <option value="held">Held</option>
              <option value="rejected">Rejected</option>
            </select>
          </InputField>
          <InputField label="Storage Bay" required>
            <select className={inputCls} value={form.binId} onChange={(e) => setForm({ ...form, binId: e.target.value })}>
              {bins.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
            </select>
          </InputField>
          <InputField label="Bagged Date" required>
            <input type="date" className={inputCls} value={form.baggedDate} onChange={(e) => setForm({ ...form, baggedDate: e.target.value })} />
          </InputField>
          <div className="flex items-end">
            <div className="w-full rounded-lg bg-paddy-50 dark:bg-paddy-900/50 border border-paddy-200 dark:border-paddy-700 px-3 py-2 text-xs">
              Total Converted Weight: <strong className="text-sm text-paddy-900 dark:text-paddy-100">{formatKg(liveTotals.totalWeightKg)}</strong>
            </div>
          </div>
          <div className="sm:col-span-2">
            <InputField label="QC Remarks" required error={errors.qcRemarks}>
              <textarea rows={2} className={inputCls} value={form.qcRemarks} onChange={(e) => setForm({ ...form, qcRemarks: e.target.value })} />
            </InputField>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(qcTarget)}
        onClose={() => setQcTarget(null)}
        title="Update Quality Check Status"
        subtitle={qcTarget ? `${qcTarget.refId} · ${qcTarget.grade}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setQcTarget(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleQcUpdate}>Save QC Status</Button>
          </>
        }
      >
        <form onSubmit={handleQcUpdate} className="space-y-3">
          <InputField label="QC Decision">
            <select className={inputCls} value={qcChoice} onChange={(e) => setQcChoice(e.target.value as GradingQcStatus)}>
              <option value="accepted">Accepted (Available for Dealer Orders)</option>
              <option value="held">Held (Secondary Review)</option>
              <option value="rejected">Rejected (Divert from Sale)</option>
              <option value="pending_qc">Pending QC</option>
            </select>
          </InputField>
          <InputField label="Remarks">
            <textarea rows={2} className={inputCls} value={qcRemarks} onChange={(e) => setQcRemarks(e.target.value)} />
          </InputField>
        </form>
      </Modal>
    </div>
  );
}
