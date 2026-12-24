import React, { useMemo, useState } from 'react';
import { Plus, Search, CheckCircle2, Edit3, XCircle, Download, Factory } from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { hasPermission } from '@/lib/permissions';
import { MILLING_STATUS } from '@/data/statusConfig';
import { calcMillingReconciliation } from '@/lib/calculations';
import { formatDateDisplay, formatKg, todayIso } from '@/lib/format';
import { exportToCsv } from '@/lib/exportUtils';
import { millingBatchSchema } from '@/lib/validation';
import { Button, EmptyState, InputField, PageHeader, StatusChip, inputCls } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/ToastProvider';
import type { MillingBatch } from '@/types/models';

export function MillingBatchesPage() {
  const { toast } = useToast();
  const activeRole = useMillStore((s) => s.activeRole);
  const activeBranchId = useMillStore((s) => s.activeBranchId);
  const paddyStock = useMillStore((s) => s.paddyStock);
  const millingBatches = useMillStore((s) => s.millingBatches);
  const dateFmt = useMillStore((s) => s.operatingSettings.dateFormat);

  const createMillingBatch = useMillStore((s) => s.createMillingBatch);
  const updateMillingBatch = useMillStore((s) => s.updateMillingBatch);
  const reconcileMillingBatch = useMillStore((s) => s.reconcileMillingBatch);
  const cancelMillingBatch = useMillStore((s) => s.cancelMillingBatch);

  const canCreate = hasPermission(activeRole, 'milling', 'create');
  const canEdit = hasPermission(activeRole, 'milling', 'edit');
  const canApprove = hasPermission(activeRole, 'milling', 'approve');
  const canExport = hasPermission(activeRole, 'milling', 'export');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MillingBatch | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const availableLots = paddyStock.filter((l) => !l.archived && l.availableKg > 0);

  const emptyForm = () => ({
    stockLotId: availableLots[0]?.id ?? '',
    inputKg: availableLots[0] ? String(Math.min(4000, availableLots[0].availableKg)) : '',
    riceOutputKg: '0',
    branKg: '0',
    huskKg: '0',
    brokenRiceKg: '0',
    lossKg: '0',
    shift: 'Morning' as 'Morning' | 'Evening' | 'Night',
    operatorName: 'Manikandan R',
    batchDate: todayIso(),
    notes: '',
  });

  const [form, setForm] = useState(emptyForm);

  const recon = calcMillingReconciliation({
    inputKg: Number(form.inputKg) || 0,
    riceOutputKg: Number(form.riceOutputKg) || 0,
    branKg: Number(form.branKg) || 0,
    huskKg: Number(form.huskKg) || 0,
    brokenRiceKg: Number(form.brokenRiceKg) || 0,
    lossKg: Number(form.lossKg) || 0,
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (b: MillingBatch) => {
    setEditing(b);
    setForm({
      stockLotId: b.stockLotId,
      inputKg: String(b.inputKg),
      riceOutputKg: String(b.riceOutputKg),
      branKg: String(b.branKg),
      huskKg: String(b.huskKg),
      brokenRiceKg: String(b.brokenRiceKg),
      lossKg: String(b.lossKg),
      shift: b.shift,
      operatorName: b.operatorName,
      batchDate: b.batchDate,
      notes: b.notes ?? '',
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = millingBatchSchema.safeParse({
      ...form,
      inputKg: Number(form.inputKg),
      riceOutputKg: Number(form.riceOutputKg || 0),
      branKg: Number(form.branKg || 0),
      huskKg: Number(form.huskKg || 0),
      brokenRiceKg: Number(form.brokenRiceKg || 0),
      lossKg: Number(form.lossKg || 0),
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

    if (editing) {
      const res = updateMillingBatch(editing.id, parsed.data);
      if (!res.ok) {
        toast('Update blocked', res.error, 'error');
        return;
      }
      toast('Batch updated', `${editing.batchCode} outputs recalculated.`, 'success');
    } else {
      const res = createMillingBatch(parsed.data);
      if (!res.ok) {
        toast('Allocation failed', res.error, 'error');
        return;
      }
      toast('Milling batch allocated', `${res.data?.batchCode} deducted from paddy lot.`, 'success');
    }
    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return millingBatches
      .filter((m) => {
        if (activeBranchId !== 'all' && m.branchId !== activeBranchId) return false;
        if (m.archived) return false;
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;
        if (q && !m.refId.toLowerCase().includes(q) && !m.batchCode.toLowerCase().includes(q) && !m.lotCode.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.batchDate.localeCompare(a.batchDate));
  }, [millingBatches, activeBranchId, statusFilter, query]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Milling Batches"
        subtitle="Record-only milling batch tracking. Compute rice yield % and reconcile output (rice + bran + husk + broken + loss) against input paddy kg."
        actions={
          <>
            {canExport && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  exportToCsv(
                    'leo-ricemill-milling-batches',
                    ['Ref ID', 'Batch', 'Lot', 'Variety', 'Input kg', 'Rice kg', 'Bran kg', 'Husk kg', 'Broken kg', 'Loss kg', 'Yield %', 'Diff kg', 'Shift', 'Status'],
                    filtered.map((m) => [m.refId, m.batchCode, m.lotCode, m.variety, m.inputKg, m.riceOutputKg, m.branKg, m.huskKg, m.brokenRiceKg, m.lossKg, m.yieldPct, m.reconciliationDiffKg, m.shift, m.status]),
                  );
                  toast('CSV exported', `${filtered.length} milling batches downloaded.`, 'info');
                }}
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={openCreate} disabled={availableLots.length === 0}>
                <Plus className="h-3.5 w-3.5" /> Allocate Batch
              </Button>
            )}
          </>
        }
      />

      <div className="surface-card rounded-xl p-3 flex flex-wrap gap-2 items-center justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search batch or lot..."
              className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-cream-soft dark:bg-[#0f1f1a] pl-9 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            {Object.entries(MILLING_STATUS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
        <span className="text-[11px] text-ink-muted">Record-only operational log — no process instructions provided.</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Factory} title="No milling batches found" description="Allocate an available paddy lot to start logging milling outputs." />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33] text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="py-3 px-3">Ref ID / Batch</th>
                  <th className="py-3 px-3">Input Lot / kg</th>
                  <th className="py-3 px-3 text-right">Rice kg</th>
                  <th className="py-3 px-3 text-right">Bran kg</th>
                  <th className="py-3 px-3 text-right">Husk kg</th>
                  <th className="py-3 px-3 text-right">Broken / Loss</th>
                  <th className="py-3 px-3 text-right">Yield %</th>
                  <th className="py-3 px-3 text-right">Diff kg</th>
                  <th className="py-3 px-3">Shift / Date</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-cream-soft/70 dark:hover:bg-paddy-900/30">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-paddy-800 dark:text-paddy-300">{m.refId}</div>
                      <div className="text-[11px] font-semibold">{m.batchCode}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono text-[11px] font-semibold">{m.lotCode} ({m.variety.split('(')[0].trim()})</div>
                      <div className="text-[11px] text-ink-muted tabular-nums">In: {formatKg(m.inputKg)}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-bold tabular-nums">{formatKg(m.riceOutputKg)}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatKg(m.branKg)}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatKg(m.huskKg)}</td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div>{formatKg(m.brokenRiceKg)}</div>
                      <div className="text-[10px] text-ink-muted">Loss: {formatKg(m.lossKg)}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-bold tabular-nums text-harvest-700 dark:text-harvest-400">
                      {m.yieldPct}%
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <span className={Math.abs(m.reconciliationDiffKg) <= 0.5 ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                        {m.reconciliationDiffKg} kg
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div>{m.shift} · {m.operatorName}</div>
                      <div className="text-[11px] text-ink-muted">{formatDateDisplay(m.batchDate, dateFmt)}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap"><StatusChip meta={MILLING_STATUS[m.status]} /></td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && m.status !== 'reconciled' && m.status !== 'cancelled' && (
                          <Button variant="ghost" size="icon" title="Log/Edit outputs" onClick={() => openEdit(m)}>
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {canApprove && m.status === 'completed' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Reconcile & Lock"
                            onClick={() => {
                              const res = reconcileMillingBatch(m.id);
                              if (!res.ok) toast('Cannot reconcile', res.error, 'error');
                              else toast('Batch reconciled', `${m.batchCode} locked at ${m.yieldPct}% yield.`, 'success');
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          </Button>
                        )}
                        {canApprove && m.status !== 'reconciled' && m.status !== 'cancelled' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Cancel & Restore Stock"
                            onClick={() => {
                              const res = cancelMillingBatch(m.id, 'Cancelled by supervisor');
                              if (!res.ok) toast('Cancel blocked', res.error, 'error');
                              else toast('Batch cancelled', `Restored ${formatKg(m.inputKg)} to ${m.lotCode}.`, 'warning');
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5 text-rose-600" />
                          </Button>
                        )}
                      </div>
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
        title={editing ? `Log Outputs — ${editing.batchCode}` : 'Allocate New Milling Batch'}
        subtitle="Input weight is deducted from available paddy stock. Reconcile all outputs against input."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmit}>{editing ? 'Save Outputs' : 'Create Batch'}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <InputField label="Input Paddy Lot" required error={errors.stockLotId}>
              <select
                className={inputCls}
                value={form.stockLotId}
                disabled={Boolean(editing)}
                onChange={(e) => setForm({ ...form, stockLotId: e.target.value })}
              >
                {paddyStock.filter((l) => !l.archived && (l.availableKg > 0 || l.id === form.stockLotId)).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lotCode} — {l.variety} ({l.availableKg.toLocaleString('en-IN')} kg avail.)
                  </option>
                ))}
              </select>
            </InputField>
          </div>
          <InputField label="Input Weight (kg)" required error={errors.inputKg}>
            <input type="number" min="1" disabled={Boolean(editing)} className={inputCls} value={form.inputKg} onChange={(e) => setForm({ ...form, inputKg: e.target.value })} />
          </InputField>
          <InputField label="Head Rice Output (kg)" error={errors.riceOutputKg}>
            <input type="number" min="0" className={inputCls} value={form.riceOutputKg} onChange={(e) => setForm({ ...form, riceOutputKg: e.target.value })} />
          </InputField>
          <InputField label="Rice Bran (kg)" error={errors.branKg}>
            <input type="number" min="0" className={inputCls} value={form.branKg} onChange={(e) => setForm({ ...form, branKg: e.target.value })} />
          </InputField>
          <InputField label="Husk (kg)" error={errors.huskKg}>
            <input type="number" min="0" className={inputCls} value={form.huskKg} onChange={(e) => setForm({ ...form, huskKg: e.target.value })} />
          </InputField>
          <InputField label="Broken Rice (kg)" error={errors.brokenRiceKg}>
            <input type="number" min="0" className={inputCls} value={form.brokenRiceKg} onChange={(e) => setForm({ ...form, brokenRiceKg: e.target.value })} />
          </InputField>
          <InputField label="Process Loss (kg)" error={errors.lossKg}>
            <input type="number" min="0" className={inputCls} value={form.lossKg} onChange={(e) => setForm({ ...form, lossKg: e.target.value })} />
          </InputField>
          <InputField label="Shift" required>
            <select className={inputCls} value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value as 'Morning' | 'Evening' | 'Night' })}>
              <option value="Morning">Morning</option>
              <option value="Evening">Evening</option>
              <option value="Night">Night</option>
            </select>
          </InputField>
          <InputField label="Operator Name" required error={errors.operatorName}>
            <input className={inputCls} value={form.operatorName} onChange={(e) => setForm({ ...form, operatorName: e.target.value })} />
          </InputField>
          <InputField label="Batch Date" required error={errors.batchDate}>
            <input type="date" className={inputCls} value={form.batchDate} onChange={(e) => setForm({ ...form, batchDate: e.target.value })} />
          </InputField>

          <div className="sm:col-span-2 lg:col-span-3 p-3 rounded-xl bg-cream-soft dark:bg-[#172b24] border border-border-warm dark:border-[#233c33] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>Rice Yield: <strong className="text-paddy-800 dark:text-paddy-300 text-sm">{recon.yieldPct}%</strong></div>
            <div>Accounted Total: <strong>{formatKg(recon.totalAccountedKg)}</strong></div>
            <div>
              Difference:{' '}
              <strong className={recon.isBalanced ? 'text-emerald-600' : 'text-amber-600'}>
                {recon.diffKg} kg {recon.isBalanced ? '(Balanced)' : '(Unreconciled)'}
              </strong>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
