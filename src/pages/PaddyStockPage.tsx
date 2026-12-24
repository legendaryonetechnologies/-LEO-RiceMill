import React, { useMemo, useState } from 'react';
import {
  Search,
  ArrowLeftRight,
  ShieldAlert,
  Download,
  FileSpreadsheet,
  Warehouse,
} from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { hasPermission } from '@/lib/permissions';
import { PADDY_STOCK_STATUS } from '@/data/statusConfig';
import { formatDateDisplay, formatKg } from '@/lib/format';
import { exportToCsv, exportToExcel } from '@/lib/exportUtils';
import { Button, EmptyState, InputField, PageHeader, StatusChip, inputCls } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/ToastProvider';
import type { PaddyStockLot } from '@/types/models';

export function PaddyStockPage() {
  const { toast } = useToast();
  const activeRole = useMillStore((s) => s.activeRole);
  const activeBranchId = useMillStore((s) => s.activeBranchId);
  const paddyStock = useMillStore((s) => s.paddyStock);
  const transfers = useMillStore((s) => s.transfers);
  const bins = useMillStore((s) => s.bins);
  const dateFmt = useMillStore((s) => s.operatingSettings.dateFormat);

  const transferPaddyStock = useMillStore((s) => s.transferPaddyStock);
  const updateLotHoldStatus = useMillStore((s) => s.updateLotHoldStatus);

  const canEdit = hasPermission(activeRole, 'paddy_stock', 'edit');
  const canExport = hasPermission(activeRole, 'paddy_stock', 'export');

  const [tab, setTab] = useState<'lots' | 'transfers'>('lots');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [transferLot, setTransferLot] = useState<PaddyStockLot | null>(null);
  const [toBinId, setToBinId] = useState('');
  const [transferQty, setTransferQty] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const [holdLot, setHoldLot] = useState<PaddyStockLot | null>(null);
  const [holdQty, setHoldQty] = useState('');
  const [holdReason, setHoldReason] = useState('');

  const getBinLabel = (id: string) => {
    const b = bins.find((x) => x.id === id);
    return b ? `${b.code} (${b.name})` : id;
  };

  const filteredLots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return paddyStock.filter((l) => {
      if (activeBranchId !== 'all' && l.branchId !== activeBranchId) return false;
      if (l.archived) return false;
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (q && !l.refId.toLowerCase().includes(q) && !l.lotCode.toLowerCase().includes(q) && !l.variety.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [paddyStock, activeBranchId, statusFilter, query]);

  const summary = useMemo(
    () =>
      filteredLots.reduce(
        (acc, l) => {
          acc.available += l.availableKg;
          acc.reserved += l.reservedKg;
          acc.held += l.heldKg;
          acc.consumed += l.consumedKg;
          return acc;
        },
        { available: 0, reserved: 0, held: 0, consumed: 0 },
      ),
    [filteredLots],
  );

  const submitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferLot) return;
    const res = transferPaddyStock(transferLot.id, toBinId, Number(transferQty), transferReason || 'Bin transfer');
    if (!res.ok) {
      toast('Transfer blocked', res.error, 'error');
      return;
    }
    toast('Stock transferred', `${transferLot.lotCode} moved to ${getBinLabel(toBinId)}.`, 'success');
    setTransferLot(null);
  };

  const submitHold = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdLot) return;
    const res = updateLotHoldStatus(holdLot.id, Number(holdQty), holdReason || 'QC moisture review');
    if (!res.ok) {
      toast('Hold update blocked', res.error, 'error');
      return;
    }
    toast('Lot hold updated', `${holdLot.lotCode} quantities reconciled.`, 'success');
    setHoldLot(null);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    if (type === 'csv') {
      exportToCsv(
        'leo-ricemill-paddy-stock',
        ['Ref ID', 'Lot', 'Variety', 'Bin', 'Available kg', 'Reserved kg', 'Held kg', 'Consumed kg', 'Issue Date', 'Status'],
        filteredLots.map((l) => [l.refId, l.lotCode, l.variety, getBinLabel(l.binId), l.availableKg, l.reservedKg, l.heldKg, l.consumedKg, l.issueDate, l.status]),
      );
    } else {
      exportToExcel(
        'leo-ricemill-paddy-stock',
        'Paddy Stock',
        filteredLots.map((l) => ({
          'Ref ID': l.refId,
          Lot: l.lotCode,
          Variety: l.variety,
          Bin: getBinLabel(l.binId),
          'Available kg': l.availableKg,
          'Reserved kg': l.reservedKg,
          'Held kg': l.heldKg,
          'Consumed kg': l.consumedKg,
          'Issue Date': l.issueDate,
          Status: PADDY_STOCK_STATUS[l.status].label,
        })),
      );
    }
    toast('Export ready', `Downloaded ${filteredLots.length} stock lots.`, 'info');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Paddy Stock & Bin Lots"
        subtitle="Lot-level raw paddy inventory with strict nonnegative guards, bin transfers, and QC moisture holds."
        actions={
          canExport && (
            <>
              <Button variant="secondary" size="sm" onClick={() => handleExport('csv')}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={() => handleExport('xlsx')}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
              </Button>
            </>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Available for Milling</div>
          <div className="font-display text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">{formatKg(summary.available)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Reserved</div>
          <div className="font-display text-xl font-bold text-harvest-700 dark:text-harvest-400 tabular-nums mt-0.5">{formatKg(summary.reserved)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Held (QC / Moisture)</div>
          <div className="font-display text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">{formatKg(summary.held)}</div>
        </div>
        <div className="surface-card rounded-xl px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Consumed in Milling</div>
          <div className="font-display text-xl font-bold text-ink dark:text-white tabular-nums mt-0.5">{formatKg(summary.consumed)}</div>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="surface-card rounded-xl p-3 flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="inline-flex rounded-lg border border-border-warm dark:border-[#2a473d] p-0.5 bg-cream-soft dark:bg-[#0f1f1a] w-fit">
          <button
            type="button"
            onClick={() => setTab('lots')}
            className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${tab === 'lots' ? 'bg-paddy-800 text-white' : 'text-ink-muted'}`}
          >
            Stock Lots ({filteredLots.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('transfers')}
            className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${tab === 'transfers' ? 'bg-paddy-800 text-white' : 'text-ink-muted'}`}
          >
            Transfer Ledger ({transfers.length})
          </button>
        </div>

        {tab === 'lots' && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search lot or variety..."
                className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-cream-soft dark:bg-[#0f1f1a] pl-9 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#0f1f1a] px-2.5 py-1.5 text-xs"
              aria-label="Filter stock status"
            >
              <option value="all">All Statuses</option>
              {Object.entries(PADDY_STOCK_STATUS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {tab === 'lots' ? (
        filteredLots.length === 0 ? (
          <EmptyState
            icon={Warehouse}
            title="No paddy lots match"
            description="Post an approved procurement slip into stock to populate lots here."
          />
        ) : (
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33] text-[11px] uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="py-3 px-3">Ref ID</th>
                    <th className="py-3 px-3">Lot</th>
                    <th className="py-3 px-3">Variety & Grade</th>
                    <th className="py-3 px-3">Bin</th>
                    <th className="py-3 px-3 text-right">Available kg</th>
                    <th className="py-3 px-3 text-right">Reserved / Held</th>
                    <th className="py-3 px-3">Issue Date</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
                  {filteredLots.map((l) => (
                    <tr key={l.id} className="hover:bg-cream-soft/70 dark:hover:bg-paddy-900/30">
                      <td className="py-3 px-3 font-mono font-semibold text-paddy-800 dark:text-paddy-300">{l.refId}</td>
                      <td className="py-3 px-3 font-mono font-semibold">{l.lotCode}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-ink dark:text-white">{l.variety}</div>
                        <div className="text-[11px] text-ink-muted">{l.grade}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">{getBinLabel(l.binId)}</td>
                      <td className="py-3 px-3 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatKg(l.availableKg)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        <div className="text-harvest-700 dark:text-harvest-400">{formatKg(l.reservedKg)} res.</div>
                        {l.heldKg > 0 && <div className="text-amber-700 dark:text-amber-400 text-[11px]">{formatKg(l.heldKg)} held</div>}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">{formatDateDisplay(l.issueDate, dateFmt)}</td>
                      <td className="py-3 px-3 whitespace-nowrap"><StatusChip meta={PADDY_STOCK_STATUS[l.status]} /></td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {canEdit && (l.availableKg > 0 || l.heldKg > 0) && (
                          <div className="inline-flex items-center gap-1">
                            {l.availableKg > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setTransferLot(l);
                                  setToBinId(bins.find((b) => b.id !== l.binId)?.id ?? '');
                                  setTransferQty(String(l.availableKg));
                                  setTransferReason('');
                                }}
                              >
                                <ArrowLeftRight className="h-3.5 w-3.5" /> Move
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setHoldLot(l);
                                setHoldQty(String(l.heldKg));
                                setHoldReason(l.notes ?? '');
                              }}
                            >
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-600" /> Hold/Release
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
        )
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33] text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="py-3 px-3">Ref ID</th>
                  <th className="py-3 px-3">Lot</th>
                  <th className="py-3 px-3">From Bin</th>
                  <th className="py-3 px-3">To Bin</th>
                  <th className="py-3 px-3 text-right">Quantity</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Reason</th>
                  <th className="py-3 px-3">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
                {transfers.map((t) => (
                  <tr key={t.id}>
                    <td className="py-3 px-3 font-mono font-semibold text-paddy-800 dark:text-paddy-300">{t.refId}</td>
                    <td className="py-3 px-3 font-mono">{t.lotCode}</td>
                    <td className="py-3 px-3">{getBinLabel(t.fromBinId)}</td>
                    <td className="py-3 px-3">{getBinLabel(t.toBinId)}</td>
                    <td className="py-3 px-3 text-right font-semibold tabular-nums">{formatKg(t.quantityKg)}</td>
                    <td className="py-3 px-3">{formatDateDisplay(t.transferDate, dateFmt)}</td>
                    <td className="py-3 px-3">{t.reason}</td>
                    <td className="py-3 px-3">{t.performedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bin Transfer Modal */}
      <Modal
        open={Boolean(transferLot)}
        onClose={() => setTransferLot(null)}
        title="Transfer Paddy Lot to Another Bin"
        subtitle={transferLot ? `${transferLot.lotCode} · Available: ${formatKg(transferLot.availableKg)}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTransferLot(null)}>Cancel</Button>
            <Button variant="primary" onClick={submitTransfer}>Confirm Transfer</Button>
          </>
        }
      >
        {transferLot && (
          <form onSubmit={submitTransfer} className="space-y-3">
            <InputField label="Destination Bin" required>
              <select className={inputCls} value={toBinId} onChange={(e) => setToBinId(e.target.value)}>
                {bins.filter((b) => b.id !== transferLot.binId).map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </InputField>
            <InputField label="Quantity to Move (kg)" required hint={`Max available: ${transferLot.availableKg} kg`}>
              <input
                type="number"
                min="1"
                max={transferLot.availableKg}
                className={inputCls}
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
              />
            </InputField>
            <InputField label="Reason" required>
              <input className={inputCls} value={transferReason} onChange={(e) => setTransferReason(e.target.value)} placeholder="Consolidate before milling shift" />
            </InputField>
          </form>
        )}
      </Modal>

      {/* Hold/Release Modal */}
      <Modal
        open={Boolean(holdLot)}
        onClose={() => setHoldLot(null)}
        title="Update QC Hold Quantity"
        subtitle={holdLot ? `${holdLot.lotCode} · Free total: ${formatKg(holdLot.availableKg + holdLot.heldKg)}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setHoldLot(null)}>Cancel</Button>
            <Button variant="gold" onClick={submitHold}>Update Hold</Button>
          </>
        }
      >
        {holdLot && (
          <form onSubmit={submitHold} className="space-y-3">
            <InputField label="Quantity on Hold (kg)" hint="Set to 0 to release entire lot back to Available.">
              <input
                type="number"
                min="0"
                max={holdLot.availableKg + holdLot.heldKg}
                className={inputCls}
                value={holdQty}
                onChange={(e) => setHoldQty(e.target.value)}
              />
            </InputField>
            <InputField label="Observation / Reason">
              <textarea rows={2} className={inputCls} value={holdReason} onChange={(e) => setHoldReason(e.target.value)} />
            </InputField>
          </form>
        )}
      </Modal>
    </div>
  );
}
