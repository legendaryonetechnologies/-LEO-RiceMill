import type { ModuleKey, PermissionAction, RoleId } from '@/types/models';

export interface RoleDefinition {
  id: RoleId;
  label: string;
  shortLabel: string;
  description: string;
  permissions: Record<ModuleKey, PermissionAction[]>;
}

const ALL: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'archive', 'export'];

export const ROLE_DEFINITIONS: Record<RoleId, RoleDefinition> = {
  mill_owner: {
    id: 'mill_owner',
    label: 'Mill Owner (Admin)',
    shortLabel: 'Owner',
    description: 'Full administrative access across all operations, approvals, finance, settings, and exports.',
    permissions: {
      dashboard: ALL,
      procurement: ALL,
      paddy_stock: ALL,
      milling: ALL,
      grading: ALL,
      dealer_orders: ALL,
      byproducts: ALL,
      reports: ALL,
      settings: ALL,
    },
  },
  procurement_agent: {
    id: 'procurement_agent',
    label: 'Procurement Agent',
    shortLabel: 'Procurement',
    description: 'Handles paddy weighment slips, farmer intake, moisture checks, and supplier views.',
    permissions: {
      dashboard: ['view'],
      procurement: ['view', 'create', 'edit', 'export'],
      paddy_stock: ['view'],
      milling: ['view'],
      grading: ['view'],
      dealer_orders: ['view'],
      byproducts: ['view'],
      reports: ['view', 'export'],
      settings: [],
    },
  },
  production_supervisor: {
    id: 'production_supervisor',
    label: 'Production Supervisor',
    shortLabel: 'Production',
    description: 'Manages milling batches, yield reconciliation, grading & bagging QC outcomes.',
    permissions: {
      dashboard: ['view'],
      procurement: ['view'],
      paddy_stock: ['view', 'edit'],
      milling: ['view', 'create', 'edit', 'approve', 'export'],
      grading: ['view', 'create', 'edit', 'approve', 'export'],
      dealer_orders: ['view'],
      byproducts: ['view', 'create'],
      reports: ['view', 'export'],
      settings: [],
    },
  },
  warehouse_clerk: {
    id: 'warehouse_clerk',
    label: 'Warehouse Clerk',
    shortLabel: 'Warehouse',
    description: 'Controls paddy lot bin transfers, bagged stock reservation, and order dispatch readiness.',
    permissions: {
      dashboard: ['view'],
      procurement: ['view'],
      paddy_stock: ['view', 'create', 'edit', 'export'],
      milling: ['view'],
      grading: ['view', 'create', 'edit', 'export'],
      dealer_orders: ['view', 'edit'],
      byproducts: ['view'],
      reports: ['view'],
      settings: [],
    },
  },
  accountant: {
    id: 'accountant',
    label: 'Accountant',
    shortLabel: 'Accounts',
    description: 'Oversees dealer invoicing, partial payments, byproduct sales/expenses, and reports.',
    permissions: {
      dashboard: ['view', 'export'],
      procurement: ['view', 'approve', 'export'],
      paddy_stock: ['view', 'export'],
      milling: ['view', 'export'],
      grading: ['view', 'export'],
      dealer_orders: ['view', 'create', 'edit', 'approve', 'export'],
      byproducts: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
      reports: ['view', 'export'],
      settings: ['view'],
    },
  },
};

export function hasPermission(role: RoleId, module: ModuleKey, action: PermissionAction): boolean {
  const def = ROLE_DEFINITIONS[role];
  if (!def) return false;
  return def.permissions[module]?.includes(action) ?? false;
}

export const ROLE_LIST: RoleDefinition[] = Object.values(ROLE_DEFINITIONS);
