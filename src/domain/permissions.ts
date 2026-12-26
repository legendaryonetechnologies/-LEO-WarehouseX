import type { RoleId } from './types';

export interface RoleDefinition {
  id: RoleId;
  label: string;
  shortLabel: string;
  demoUserName: string;
  description: string;
  permissions: {
    canViewAllClients: boolean;
    canManageMaster: boolean;
    canManageLayout: boolean;
    canReceivePutaway: boolean;
    canApproveOrders: boolean;
    canPick: boolean;
    canPackDispatch: boolean;
    canCreateCycleCount: boolean;
    canApproveCycleCount: boolean;
    canManageExceptions: boolean;
    canExport: boolean;
    canArchive: boolean;
    canManageSettings: boolean;
  };
}

export const ROLES: Record<RoleId, RoleDefinition> = {
  warehouse_manager: {
    id: 'warehouse_manager',
    label: 'Warehouse Manager',
    shortLabel: 'Manager',
    demoUserName: 'Karthik Subramanian',
    description: 'Full operational oversight, approvals, settings, layout, and reconciliation.',
    permissions: {
      canViewAllClients: true,
      canManageMaster: true,
      canManageLayout: true,
      canReceivePutaway: true,
      canApproveOrders: true,
      canPick: true,
      canPackDispatch: true,
      canCreateCycleCount: true,
      canApproveCycleCount: true,
      canManageExceptions: true,
      canExport: true,
      canArchive: true,
      canManageSettings: true,
    },
  },
  receiving_clerk: {
    id: 'receiving_clerk',
    label: 'Receiving Clerk',
    shortLabel: 'Receiving',
    demoUserName: 'Meenakshi Sundaram',
    description: 'Processes inbound receipts, records damages/quarantine, and puts away stock.',
    permissions: {
      canViewAllClients: true,
      canManageMaster: false,
      canManageLayout: false,
      canReceivePutaway: true,
      canApproveOrders: false,
      canPick: false,
      canPackDispatch: false,
      canCreateCycleCount: true,
      canApproveCycleCount: false,
      canManageExceptions: true,
      canExport: true,
      canArchive: false,
      canManageSettings: false,
    },
  },
  picker: {
    id: 'picker',
    label: 'Floor Picker',
    shortLabel: 'Picker',
    demoUserName: 'Senthil Murugan',
    description: 'Executes assigned bin pick tasks, flags shortages, and logs cycle counts.',
    permissions: {
      canViewAllClients: true,
      canManageMaster: false,
      canManageLayout: false,
      canReceivePutaway: false,
      canApproveOrders: false,
      canPick: true,
      canPackDispatch: false,
      canCreateCycleCount: true,
      canApproveCycleCount: false,
      canManageExceptions: false,
      canExport: false,
      canArchive: false,
      canManageSettings: false,
    },
  },
  packer: {
    id: 'packer',
    label: 'Packing Associate',
    shortLabel: 'Packer',
    demoUserName: 'Divya Bharathi',
    description: 'Verifies picked quantities, builds pack manifests, and prepares cartons.',
    permissions: {
      canViewAllClients: true,
      canManageMaster: false,
      canManageLayout: false,
      canReceivePutaway: false,
      canApproveOrders: false,
      canPick: false,
      canPackDispatch: true,
      canCreateCycleCount: false,
      canApproveCycleCount: false,
      canManageExceptions: true,
      canExport: true,
      canArchive: false,
      canManageSettings: false,
    },
  },
  dispatch_lead: {
    id: 'dispatch_lead',
    label: 'Dispatch Lead',
    shortLabel: 'Dispatch',
    demoUserName: 'Aravind Natarajan',
    description: 'Reviews packing manifests, assigns carrier labels, and confirms simulated dispatch.',
    permissions: {
      canViewAllClients: true,
      canManageMaster: false,
      canManageLayout: false,
      canReceivePutaway: false,
      canApproveOrders: true,
      canPick: false,
      canPackDispatch: true,
      canCreateCycleCount: true,
      canApproveCycleCount: false,
      canManageExceptions: true,
      canExport: true,
      canArchive: false,
      canManageSettings: false,
    },
  },
  client_account: {
    id: 'client_account',
    label: 'Client Account User',
    shortLabel: 'Client',
    demoUserName: 'Priya Venkatesh (Kaveri Electronics)',
    description: 'Read-only visibility into client SKUs, orders, inventory, and reports (scoped view).',
    permissions: {
      canViewAllClients: false,
      canManageMaster: false,
      canManageLayout: false,
      canReceivePutaway: false,
      canApproveOrders: false,
      canPick: false,
      canPackDispatch: false,
      canCreateCycleCount: false,
      canApproveCycleCount: false,
      canManageExceptions: false,
      canExport: true,
      canArchive: false,
      canManageSettings: false,
    },
  },
};

export const ROLE_LIST = Object.values(ROLES);
export const CLIENT_ACCOUNT_DEMO_CLIENT_ID = 'cli-kaveri';
