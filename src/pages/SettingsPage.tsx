import React, { useState } from 'react';
import {
  Building2,
  ShieldCheck,
  Database,
  Download,
  Upload,
  RotateCcw,
  Save,
  Clock,
} from 'lucide-react';
import { useMillStore } from '@/store/useMillStore';
import { ROLE_LIST } from '@/lib/permissions';
import { exportJsonBackup } from '@/lib/exportUtils';
import { formatDateTime } from '@/lib/format';
import { Button, InputField, PageHeader, inputCls } from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/ToastProvider';
import type { DateDisplayFormat, ModuleKey } from '@/types/models';

const MODULES: ModuleKey[] = [
  'dashboard',
  'procurement',
  'paddy_stock',
  'milling',
  'grading',
  'dealer_orders',
  'byproducts',
  'reports',
  'settings',
];

export function SettingsPage() {
  const { toast } = useToast();
  const profile = useMillStore((s) => s.businessProfile);
  const refFormats = useMillStore((s) => s.refFormats);
  const dictionaries = useMillStore((s) => s.dictionaries);
  const operating = useMillStore((s) => s.operatingSettings);
  const theme = useMillStore((s) => s.theme);
  const branches = useMillStore((s) => s.branches);
  const activityLog = useMillStore((s) => s.activityLog);

  const updateBusinessProfile = useMillStore((s) => s.updateBusinessProfile);
  const updateRefFormats = useMillStore((s) => s.updateRefFormats);
  const updateDictionaries = useMillStore((s) => s.updateDictionaries);
  const updateOperatingSettings = useMillStore((s) => s.updateOperatingSettings);
  const setTheme = useMillStore((s) => s.setTheme);
  const exportSnapshot = useMillStore((s) => s.exportSnapshot);
  const importSnapshot = useMillStore((s) => s.importSnapshot);
  const resetDemoData = useMillStore((s) => s.resetDemoData);

  const [tab, setTab] = useState<'profile' | 'roles' | 'config' | 'data' | 'activity'>('profile');
  const [profileForm, setProfileForm] = useState(profile);
  const [refForm, setRefForm] = useState(refFormats);
  const [moistureThreshold, setMoistureThreshold] = useState(String(dictionaries.maxAcceptableMoisturePct));
  const [defaultTax, setDefaultTax] = useState(String(dictionaries.defaultTaxRatePct));
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateBusinessProfile(profileForm);
    toast('Business profile saved', 'Changes will reflect on printed slips and invoices.', 'success');
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateRefFormats(refForm);
    updateDictionaries({
      maxAcceptableMoisturePct: Number(moistureThreshold) || 14.5,
      defaultTaxRatePct: Number(defaultTax) || 0,
    });
    toast('Configuration updated', 'Reference formats and thresholds applied.', 'success');
  };

  const handleExportBackup = () => {
    const snap = exportSnapshot();
    exportJsonBackup(`leo-ricemill-backup-${new Date().toISOString().slice(0, 10)}.json`, snap);
    toast('Backup downloaded', 'JSON snapshot saved locally.', 'success');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = importSnapshot(parsed);
      if (!res.ok) {
        toast('Restore failed', res.error, 'error');
        return;
      }
      toast('Backup restored', 'Demo workspace updated from JSON snapshot.', 'success');
    } catch {
      toast('Invalid JSON', 'Selected file could not be parsed.', 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Data Management"
        subtitle="Configure business profile, print headers, role permissions matrix, reference numbering, thresholds, backups, and demo data reset."
      />

      <div className="flex flex-wrap gap-1.5 border-b border-border-warm dark:border-[#233c33] pb-2">
        {[
          { key: 'profile', label: 'Business Profile', icon: Building2 },
          { key: 'roles', label: 'Roles & Permissions', icon: ShieldCheck },
          { key: 'config', label: 'Formats & Policies', icon: Save },
          { key: 'data', label: 'Backup & Reset', icon: Database },
          { key: 'activity', label: 'Activity History', icon: Clock },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === t.key ? 'bg-paddy-800 text-white' : 'text-ink-muted hover:bg-cream-deep/60 dark:hover:bg-white/5'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="surface-card rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <InputField label="Company Name">
              <input className={inputCls} value={profileForm.companyName} onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })} />
            </InputField>
            <InputField label="Product Name">
              <input className={inputCls} value={profileForm.productName} onChange={(e) => setProfileForm({ ...profileForm, productName: e.target.value })} />
            </InputField>
            <InputField label="Address">
              <input className={inputCls} value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} />
            </InputField>
            <InputField label="City / State">
              <input className={inputCls} value={profileForm.city} onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })} />
            </InputField>
            <InputField label="Phone">
              <input className={inputCls} value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
            </InputField>
            <InputField label="Email">
              <input className={inputCls} value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} />
            </InputField>
            <InputField label="GST / Tax Demo Label">
              <input className={inputCls} value={profileForm.gstNumber} onChange={(e) => setProfileForm({ ...profileForm, gstNumber: e.target.value })} />
            </InputField>
            <InputField label="Date Display Format">
              <select
                className={inputCls}
                value={operating.dateFormat}
                onChange={(e) => updateOperatingSettings({ dateFormat: e.target.value as DateDisplayFormat })}
              >
                <option value="dd/MM/yyyy">dd/MM/yyyy (Indian Standard)</option>
                <option value="dd-MMM-yyyy">dd-MMM-yyyy</option>
                <option value="yyyy-MM-dd">yyyy-MM-dd (ISO)</option>
              </select>
            </InputField>
            <div className="sm:col-span-2">
              <InputField label="Invoice Footer Note">
                <textarea rows={2} className={inputCls} value={profileForm.invoiceFooter} onChange={(e) => setProfileForm({ ...profileForm, invoiceFooter: e.target.value })} />
              </InputField>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-warm dark:border-[#233c33]">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold">Theme:</span>
              <Button variant={theme === 'light' ? 'primary' : 'secondary'} size="sm" onClick={() => setTheme('light')}>Light</Button>
              <Button variant={theme === 'dark' ? 'primary' : 'secondary'} size="sm" onClick={() => setTheme('dark')}>Dark</Button>
            </div>
            <Button variant="primary" type="submit">
              <Save className="h-3.5 w-3.5" /> Save Profile
            </Button>
          </div>

          <div className="pt-4 border-t border-border-warm dark:border-[#233c33]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">Active Mill Units / Branches</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {branches.map((b) => (
                <div key={b.id} className="rounded-xl p-3 bg-cream-soft dark:bg-[#172b24] border border-border-warm dark:border-[#233c33] text-xs">
                  <div className="font-bold text-ink dark:text-white">{b.name} ({b.code})</div>
                  <div className="text-ink-muted">{b.location} · Capacity {b.capacityMt} MT/day</div>
                </div>
              ))}
            </div>
          </div>
        </form>
      )}

      {tab === 'roles' && (
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
            <strong>Frontend Demo Notice:</strong> Role-based permissions below control UI visibility and action buttons inside the browser demo only. They are not production-grade backend security.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-soft dark:bg-[#172b24] border-b border-border-warm dark:border-[#233c33]">
                <tr>
                  <th className="py-2.5 px-3">Module</th>
                  {ROLE_LIST.map((r) => (
                    <th key={r.id} className="py-2.5 px-3">{r.shortLabel}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60 dark:divide-[#233c33]">
                {MODULES.map((m) => (
                  <tr key={m}>
                    <td className="py-2.5 px-3 font-semibold capitalize">{m.replace('_', ' ')}</td>
                    {ROLE_LIST.map((r) => {
                      const perms = r.permissions[m];
                      return (
                        <td key={r.id} className="py-2.5 px-3 text-[11px] text-ink-muted">
                          {perms.length === 0 ? '—' : perms.length === 6 ? 'Full Access' : perms.join(', ')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'config' && (
        <form onSubmit={handleSaveConfig} className="surface-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display font-bold text-base">Reference Number Prefixes & Mill Policies</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <InputField label="Procurement Prefix">
              <input className={inputCls} value={refForm.procurementPrefix} onChange={(e) => setRefForm({ ...refForm, procurementPrefix: e.target.value })} />
            </InputField>
            <InputField label="Stock Lot Prefix">
              <input className={inputCls} value={refForm.stockLotPrefix} onChange={(e) => setRefForm({ ...refForm, stockLotPrefix: e.target.value })} />
            </InputField>
            <InputField label="Milling Prefix">
              <input className={inputCls} value={refForm.millingPrefix} onChange={(e) => setRefForm({ ...refForm, millingPrefix: e.target.value })} />
            </InputField>
            <InputField label="Dealer Order Prefix">
              <input className={inputCls} value={refForm.dealerOrderPrefix} onChange={(e) => setRefForm({ ...refForm, dealerOrderPrefix: e.target.value })} />
            </InputField>
            <InputField label="Max Moisture % (Auto-Hold)">
              <input type="number" step="0.1" className={inputCls} value={moistureThreshold} onChange={(e) => setMoistureThreshold(e.target.value)} />
            </InputField>
            <InputField label="Default Dealer Tax % (Demo)">
              <input type="number" step="0.5" className={inputCls} value={defaultTax} onChange={(e) => setDefaultTax(e.target.value)} />
            </InputField>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" type="submit"><Save className="h-3.5 w-3.5" /> Save Settings</Button>
          </div>
        </form>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="surface-card rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <h3 className="font-display font-bold text-base">Export JSON Backup</h3>
              <p className="text-xs text-ink-muted mt-1">Download all lots, batches, orders, ledgers, and settings as a versioned JSON snapshot.</p>
            </div>
            <Button variant="primary" size="sm" className="mt-4 w-fit" onClick={handleExportBackup}>
              <Download className="h-3.5 w-3.5" /> Download Backup
            </Button>
          </div>

          <div className="surface-card rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <h3 className="font-display font-bold text-base">Restore from Backup</h3>
              <p className="text-xs text-ink-muted mt-1">Validates schema version before replacing local demo state.</p>
            </div>
            <label className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border-warm dark:border-[#2a473d] text-xs font-medium cursor-pointer w-fit hover:bg-cream-soft dark:hover:bg-white/5">
              <Upload className="h-3.5 w-3.5" /> Import JSON Snapshot
              <input type="file" accept=".json,application/json" className="hidden" onChange={handleImportBackup} />
            </label>
          </div>

          <div className="surface-card rounded-2xl p-5 flex flex-col justify-between border-rose-200 dark:border-rose-900/60">
            <div>
              <h3 className="font-display font-bold text-base text-rose-700 dark:text-rose-400">Reset Demo Data</h3>
              <p className="text-xs text-ink-muted mt-1">Restores the original fictional Tamil Nadu seed dataset and clears local edits.</p>
            </div>
            <Button variant="danger" size="sm" className="mt-4 w-fit" onClick={() => setResetConfirmOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Seed Data
            </Button>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="surface-card rounded-2xl p-5">
          <h3 className="font-display font-bold text-base mb-3">Audit & Activity Log ({activityLog.length})</h3>
          <ul className="divide-y divide-border-warm/60 dark:divide-[#233c33] max-h-[480px] overflow-y-auto text-xs">
            {activityLog.map((act) => (
              <li key={act.id} className="py-2.5 flex items-start justify-between gap-4">
                <div>
                  <div className="font-medium text-ink dark:text-white">{act.summary}</div>
                  <div className="text-[11px] text-ink-muted mt-0.5">{act.module} · {act.action} · {act.entityRef} · by {act.actorName}</div>
                </div>
                <span className="text-[11px] text-ink-muted whitespace-nowrap">{formatDateTime(act.timestamp)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          resetDemoData();
          toast('Demo data restored', 'Initial Tamil Nadu seed dataset loaded.', 'success');
        }}
        title="Reset all demo data?"
        description="This will erase any records you created or edited in this browser and restore the initial LEO RiceMill fictional dataset."
        confirmLabel="Yes, Reset Data"
        tone="danger"
      />
    </div>
  );
}
