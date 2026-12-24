import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Warehouse,
  Gauge,
  PackageCheck,
  ReceiptIndianRupee,
  IndianRupee,
  ArrowRight,
  Plus,
  AlertTriangle,
  Clock,
  Scale,
  Factory,
  ShoppingBag,
  Activity,
} from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { computeDashboardMetrics } from '@/lib/calculations';
import { formatDateDisplay, formatINR, formatKg, formatMt, formatDateTime, cn } from '@/lib/format';
import { BYPRODUCT_LABEL } from '@/data/statusConfig';
import { Button, PageHeader } from '@/components/ui/Primitives';

const CHART_COLORS = ['#1d5744', '#c48418', '#318a6d', '#e6b44d', '#55ab8e', '#7d520e'];

export function DashboardPage() {
  const navigate = useNavigate();
  const [dateRange, setDateRange] = useState<'7d' | '30d' | 'all'>('all');

  const activeBranchId = useMillStore((s) => s.activeBranchId);
  const branches = useMillStore((s) => s.branches);
  const procurements = useMillStore((s) => s.procurements);
  const paddyStock = useMillStore((s) => s.paddyStock);
  const millingBatches = useMillStore((s) => s.millingBatches);
  const gradingRecords = useMillStore((s) => s.gradingRecords);
  const dealerOrders = useMillStore((s) => s.dealerOrders);
  const byproducts = useMillStore((s) => s.byproducts);
  const activityLog = useMillStore((s) => s.activityLog);
  const dateFmt = useMillStore((s) => s.operatingSettings.dateFormat);
  const activeRole = useMillStore((s) => s.activeRole);

  const filterByBranchAndDate = <T extends { branchId: string }>(
    list: T[],
    getDate: (item: T) => string,
  ): T[] => {
    const now = new Date('2026-12-24T23:59:59Z').getTime();
    const cutoff =
      dateRange === '7d'
        ? now - 7 * 86400000
        : dateRange === '30d'
          ? now - 30 * 86400000
          : 0;
    return list.filter((item) => {
      if (activeBranchId !== 'all' && item.branchId !== activeBranchId) return false;
      if (cutoff > 0) {
        const ts = new Date(getDate(item)).getTime();
        if (!Number.isNaN(ts) && ts < cutoff) return false;
      }
      return true;
    });
  };

  const filtered = useMemo(() => {
    return {
      procurements: filterByBranchAndDate(procurements, (p) => p.purchaseDate),
      paddyStock: paddyStock.filter((l) => activeBranchId === 'all' || l.branchId === activeBranchId),
      millingBatches: filterByBranchAndDate(millingBatches, (m) => m.batchDate),
      gradingRecords: filterByBranchAndDate(gradingRecords, (g) => g.baggedDate),
      dealerOrders: filterByBranchAndDate(dealerOrders, (o) => o.orderDate),
      byproducts: filterByBranchAndDate(byproducts, (b) => b.transactionDate),
    };
  }, [procurements, paddyStock, millingBatches, gradingRecords, dealerOrders, byproducts, activeBranchId, dateRange]);

  const metrics = useMemo(() => computeDashboardMetrics(filtered), [filtered]);

  const stockByVariety = useMemo(() => {
    const map = new Map<string, { variety: string; available: number; reserved: number; held: number }>();
    for (const l of filtered.paddyStock.filter((x) => !x.archived)) {
      const key = l.variety.split('(')[0].trim();
      const prev = map.get(key) ?? { variety: key, available: 0, reserved: 0, held: 0 };
      prev.available += l.availableKg;
      prev.reserved += l.reservedKg;
      prev.held += l.heldKg;
      map.set(key, prev);
    }
    return Array.from(map.values()).filter((x) => x.available + x.reserved + x.held > 0);
  }, [filtered.paddyStock]);

  const yieldTrend = useMemo(() => {
    return filtered.millingBatches
      .filter((m) => !m.archived && m.yieldPct > 0 && m.status !== 'cancelled')
      .slice()
      .sort((a, b) => a.batchDate.localeCompare(b.batchDate))
      .map((m) => ({
        batch: m.batchCode,
        date: formatDateDisplay(m.batchDate, dateFmt),
        yieldPct: m.yieldPct,
        riceKg: m.riceOutputKg,
      }));
  }, [filtered.millingBatches, dateFmt]);

  const byproductMix = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of filtered.byproducts.filter((x) => !x.archived && x.transactionType === 'sale' && x.status !== 'reversed')) {
      const lbl = BYPRODUCT_LABEL[b.byproduct];
      map.set(lbl, (map.get(lbl) ?? 0) + b.totalAmount);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: Math.round(value) }));
  }, [filtered.byproducts]);

  const pendingItems = useMemo(() => {
    const items: { id: string; title: string; subtitle: string; to: string; tone: 'warning' | 'danger' | 'info' }[] = [];
    for (const p of filtered.procurements.filter((x) => !x.archived && (x.status === 'draft' || x.status === 'weighed' || x.status === 'approved'))) {
      items.push({
        id: p.id,
        title: `${p.refId} (${p.status.toUpperCase()})`,
        subtitle: `${p.netKg.toLocaleString('en-IN')} kg ${p.variety} ready for next step`,
        to: '/procurement',
        tone: 'info',
      });
    }
    for (const l of filtered.paddyStock.filter((x) => !x.archived && x.heldKg > 0)) {
      items.push({
        id: l.id,
        title: `${l.lotCode} held stock`,
        subtitle: `${formatKg(l.heldKg)} flagged for moisture / QC hold`,
        to: '/paddy-stock',
        tone: 'warning',
      });
    }
    for (const g of filtered.gradingRecords.filter((x) => !x.archived && x.qcStatus === 'pending_qc')) {
      items.push({
        id: g.id,
        title: `${g.refId} QC pending`,
        subtitle: `${g.numberOfBags} bags ${g.grade} awaiting approval`,
        to: '/grading-bagging',
        tone: 'warning',
      });
    }
    for (const o of filtered.dealerOrders.filter((x) => !x.archived && x.creditStatus === 'hold' && x.outstandingAmount > 0)) {
      items.push({
        id: o.id,
        title: `${o.refId} credit hold`,
        subtitle: `${formatINR(o.outstandingAmount)} overdue on hold account`,
        to: '/dealer-orders',
        tone: 'danger',
      });
    }
    return items.slice(0, 6);
  }, [filtered]);

  const activeBranchName =
    activeBranchId === 'all'
      ? 'All Mill Units'
      : branches.find((b) => b.id === activeBranchId)?.name ?? 'Selected Unit';

  const kpis = [
    {
      label: 'Paddy Stock (Available)',
      value: formatMt(metrics.totalPaddyAvailableKg),
      sub: `${formatKg(metrics.totalPaddyAvailableKg)} · ${formatKg(metrics.totalPaddyHeldKg)} held`,
      icon: Warehouse,
      to: '/paddy-stock',
      accent: 'text-paddy-700 dark:text-paddy-300 bg-paddy-50 dark:bg-paddy-900/60',
    },
    {
      label: 'Avg. Milling Yield',
      value: `${metrics.avgMillingYieldPct}%`,
      sub: `${metrics.completedBatchesCount} completed batches`,
      icon: Gauge,
      to: '/milling-batches',
      accent: 'text-harvest-700 dark:text-harvest-300 bg-harvest-100 dark:bg-harvest-900/40',
    },
    {
      label: 'Accepted Rice Inventory',
      value: `${metrics.acceptedBags.toLocaleString('en-IN')} bags`,
      sub: `${formatKg(metrics.acceptedKg)} · ${metrics.heldBags} held`,
      icon: PackageCheck,
      to: '/grading-bagging',
      accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60',
    },
    {
      label: 'Byproduct Sales',
      value: formatINR(metrics.byproductSalesTotal),
      sub: `Expenses: ${formatINR(metrics.byproductExpensesTotal)}`,
      icon: ReceiptIndianRupee,
      to: '/byproducts',
      accent: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60',
    },
    {
      label: 'Dealer Dues Outstanding',
      value: formatINR(metrics.totalDealerDues),
      sub: `${metrics.pendingOrdersCount} active orders`,
      icon: IndianRupee,
      to: '/dealer-orders',
      accent: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mill Operations Dashboard"
        subtitle={`${activeBranchName} · Real-time metrics computed from local store records (${activeRole.replace('_', ' ')} view).`}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-lg border border-border-warm dark:border-[#2a473d] bg-white dark:bg-[#13241e] p-0.5 text-xs">
              {([
                { key: '7d', label: '7D' },
                { key: '30d', label: '30D' },
                { key: 'all', label: 'All' },
              ] as const).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDateRange(opt.key)}
                  className={cn(
                    'px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer',
                    dateRange === opt.key
                      ? 'bg-paddy-800 text-white dark:bg-paddy-600'
                      : 'text-ink-muted hover:text-ink dark:text-paddy-200',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <Button variant="primary" size="sm" onClick={() => navigate('/procurement?new=1')}>
              <Plus className="h-3.5 w-3.5" /> New Weighment
            </Button>
            <Button variant="gold" size="sm" onClick={() => navigate('/dealer-orders?new=1')}>
              <ShoppingBag className="h-3.5 w-3.5" /> Dealer Order
            </Button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.to)}
              className="surface-card rounded-2xl p-4 text-left hover:border-paddy-400 dark:hover:border-paddy-500 transition-all group cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className={cn('h-9 w-9 rounded-xl flex items-center justify-center shrink-0', kpi.accent)}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <ArrowRight className="h-4 w-4 text-ink-muted opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted dark:text-paddy-300">
                {kpi.label}
              </div>
              <div className="font-display text-2xl font-bold text-ink dark:text-white mt-0.5 tabular-nums">
                {kpi.value}
              </div>
              <div className="text-xs text-ink-muted dark:text-paddy-200/75 mt-1 truncate">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Quick Pipeline Strip */}
      <div className="surface-card rounded-2xl p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="text-xs font-bold uppercase tracking-wider text-paddy-800 dark:text-paddy-300">
            End-to-End Mill Pipeline (Live Counts)
          </div>
          <span className="text-[11px] text-ink-muted">Click any stage to jump into its workspace</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: '1. Weighments', value: filtered.procurements.filter((p) => !p.archived).length, icon: Scale, to: '/procurement' },
            { label: '2. Active Lots', value: filtered.paddyStock.filter((l) => !l.archived && l.availableKg > 0).length, icon: Warehouse, to: '/paddy-stock' },
            { label: '3. Milling Runs', value: filtered.millingBatches.filter((m) => !m.archived).length, icon: Factory, to: '/milling-batches' },
            { label: '4. Bagged Batches', value: filtered.gradingRecords.filter((g) => !g.archived).length, icon: PackageCheck, to: '/grading-bagging' },
            { label: '5. Dealer Orders', value: filtered.dealerOrders.filter((o) => !o.archived).length, icon: ShoppingBag, to: '/dealer-orders' },
            { label: '6. Byproduct Logs', value: filtered.byproducts.filter((b) => !b.archived).length, icon: ReceiptIndianRupee, to: '/byproducts' },
          ].map((stage) => {
            const Icon = stage.icon;
            return (
              <button
                key={stage.label}
                type="button"
                onClick={() => navigate(stage.to)}
                className="flex items-center justify-between gap-2 rounded-xl border border-border-warm dark:border-[#254036] bg-cream-soft dark:bg-[#172b24] px-3 py-2.5 hover:border-harvest-500 transition-colors cursor-pointer"
              >
                <div className="min-w-0 text-left">
                  <div className="text-[11px] font-medium text-ink-muted dark:text-paddy-200/80 truncate">{stage.label}</div>
                  <div className="font-display text-lg font-bold text-ink dark:text-white tabular-nums">{stage.value}</div>
                </div>
                <Icon className="h-4 w-4 text-harvest-600 dark:text-harvest-400 shrink-0" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Paddy Stock by Variety */}
        <div className="surface-card rounded-2xl p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-bold text-base text-ink dark:text-white">Paddy Stock by Variety (kg)</h2>
              <p className="text-xs text-ink-muted">Available vs reserved vs held quantities</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/paddy-stock')}>
              View Stock <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          {stockByVariety.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-ink-muted">No stock records in selected scope.</div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockByVariety} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(82,99,92,0.18)" />
                  <XAxis dataKey="variety" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => `${val.toLocaleString('en-IN')} kg`} />
                  <Bar dataKey="available" name="Available" stackId="a" fill="#1d5744" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="reserved" name="Reserved" stackId="a" fill="#c48418" />
                  <Bar dataKey="held" name="Held (QC)" stackId="a" fill="#e07a5f" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Byproduct Sales Mix */}
        <div className="surface-card rounded-2xl p-5">
          <div className="mb-4">
            <h2 className="font-display font-bold text-base text-ink dark:text-white">Byproduct Sales Mix</h2>
            <p className="text-xs text-ink-muted">Revenue distribution by byproduct</p>
          </div>
          {byproductMix.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-ink-muted">No byproduct sales yet.</div>
          ) : (
            <>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={byproductMix}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {byproductMix.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: number) => formatINR(val)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5">
                {byproductMix.map((entry, idx) => (
                  <div key={entry.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-ink-muted dark:text-paddy-200">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-semibold text-ink dark:text-white tabular-nums">{formatINR(entry.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Yield Trend + Pending Actions + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Milling Yield Trend */}
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-bold text-base text-ink dark:text-white">Milling Yield %</h2>
              <p className="text-xs text-ink-muted">Batch-by-batch recovery</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/reports')}>
              Reports
            </Button>
          </div>
          {yieldTrend.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-ink-muted">No completed batches yet.</div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={yieldTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(82,99,92,0.18)" />
                  <XAxis dataKey="batch" tick={{ fontSize: 11 }} />
                  <YAxis domain={[55, 75]} tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip formatter={(val: number) => `${val}%`} />
                  <Area
                    type="monotone"
                    dataKey="yieldPct"
                    name="Yield"
                    stroke="#1d5744"
                    fill="#318a6d"
                    fillOpacity={0.22}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Actionable Reminders */}
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-base text-ink dark:text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-harvest-600" />
              Pending Actions ({pendingItems.length})
            </h2>
          </div>
          {pendingItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-muted">All queues are clear.</div>
          ) : (
            <ul className="space-y-2">
              {pendingItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="w-full text-left rounded-xl border border-border-warm dark:border-[#254036] bg-cream-soft dark:bg-[#172b24] px-3 py-2.5 hover:border-paddy-500 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink dark:text-white">{item.title}</span>
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full shrink-0',
                          item.tone === 'danger' && 'bg-rose-500',
                          item.tone === 'warning' && 'bg-amber-500',
                          item.tone === 'info' && 'bg-sky-500',
                        )}
                      />
                    </div>
                    <p className="text-[11px] text-ink-muted dark:text-paddy-200/80 mt-0.5">{item.subtitle}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Activity */}
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-base text-ink dark:text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-paddy-600 dark:text-paddy-300" />
              Recent Activity
            </h2>
          </div>
          <ul className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
            {activityLog.slice(0, 7).map((act) => (
              <li key={act.id} className="flex items-start gap-2.5 text-xs">
                <Clock className="h-3.5 w-3.5 text-ink-muted mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-ink dark:text-paddy-50 leading-snug">{act.summary}</p>
                  <p className="text-[10px] text-ink-muted mt-0.5">
                    {act.actorName} · {act.entityRef} · {formatDateTime(act.timestamp)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Supplier balance summary note */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-paddy-50 dark:bg-paddy-900/40 border border-paddy-200 dark:border-paddy-700/60 text-xs">
        <span className="text-paddy-900 dark:text-paddy-100">
          Supplier Balance Due (Active Slips): <strong className="tabular-nums">{formatINR(metrics.supplierBalanceDue)}</strong>
          {' · '}Total Dealer Sales (Period): <strong className="tabular-nums">{formatINR(metrics.totalDealerSales)}</strong>
        </span>
        <span className="text-paddy-700 dark:text-paddy-300 font-medium">
          All figures recomputed directly from browser LocalStorage.
        </span>
      </div>
    </div>
  );
}
