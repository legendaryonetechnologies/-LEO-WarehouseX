export type RoleId =
  | 'warehouse_manager'
  | 'receiving_clerk'
  | 'picker'
  | 'packer'
  | 'dispatch_lead'
  | 'client_account';

export type HandlingCategory =
  | 'Ambient'
  | 'Fragile'
  | 'ESD / Electronics'
  | 'Temperature Controlled'
  | 'Bulk / Heavy'
  | 'Apparel / Softgoods';

export type StockUnit = 'PCS' | 'BOX' | 'CTN' | 'PLT' | 'KG' | 'PKT' | 'SET';

export type BinStatus = 'Active' | 'Hold' | 'Maintenance' | 'Full' | 'Quarantine' | 'Staging';

export type InventoryStatus = 'Available' | 'Reserved' | 'Quarantine' | 'Damaged' | 'Returned';

export type ReceiptCondition = 'Good' | 'Partial' | 'Damaged' | 'Quarantine';

export type ReceiptStatus =
  | 'Expected'
  | 'Receiving'
  | 'Quarantined'
  | 'Staged'
  | 'Putaway Complete'
  | 'Rejected';

export type OrderPriority = 'Low' | 'Normal' | 'High' | 'Urgent';

export type OrderStatus =
  | 'Draft'
  | 'Pending Allocation'
  | 'Backordered'
  | 'Allocated'
  | 'Picking'
  | 'Packed'
  | 'Dispatched'
  | 'Cancelled';

export type PickTaskStatus = 'Pending' | 'In Progress' | 'Picked' | 'Packed' | 'Dispatched' | 'Exception' | 'Cancelled';

export type CycleCountStatus = 'Scheduled' | 'Counted' | 'Pending Review' | 'Approved' | 'Rejected';

export type ExceptionType = 'Damaged' | 'Lost' | 'Returned' | 'Shortage' | 'Mis-pick' | 'Over-capacity';

export type ExceptionStatus = 'Open' | 'Investigating' | 'Resolved' | 'Claimed' | 'Closed';

export type LedgerAction =
  | 'RECEIVE'
  | 'QUARANTINE'
  | 'PUTAWAY'
  | 'RESERVE'
  | 'UNRESERVE'
  | 'PICK'
  | 'PACK'
  | 'DISPATCH'
  | 'ADJUST_APPROVE'
  | 'RETURN'
  | 'DAMAGE_WRITEOFF';

export interface Client {
  id: string;
  code: string;
  alias: string;
  companyName: string;
  city: string;
  state: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  storageRatePerUnit: number; // INR / unit / month (demo)
  handlingFeePerOrder: number; // INR / order (demo)
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Sku {
  id: string;
  refId: string;
  clientId: string;
  skuCode: string;
  name: string;
  barcode: string;
  unit: StockUnit;
  dimensions: string; // e.g. "30 x 20 x 15 cm"
  weightKg: number;
  handlingCategory: HandlingCategory;
  stockThreshold: number;
  unitValueInr: number; // demo valuation
  active: boolean;
  archived: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  address: string;
  managerName: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BinLocation {
  id: string;
  refId: string;
  warehouseId: string;
  zone: string;
  aisle: string;
  rack: string;
  binCode: string; // e.g., A-01-R2-B03
  capacityUnits: number;
  allowedCategory: HandlingCategory | 'Any';
  isHoldBin: boolean;
  isStagingBin: boolean;
  isQuarantineBin: boolean;
  status: BinStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryLot {
  id: string;
  clientId: string;
  skuId: string;
  binId: string;
  lotNumber: string;
  quantity: number;
  status: InventoryStatus;
  receivedDate: string;
  expiryDate?: string;
  updatedAt: string;
}

export interface InboundReceiptLine {
  id: string;
  skuId: string;
  expectedQty: number;
  receivedQty: number;
  acceptedQty: number;
  quarantinedQty: number;
  lotNumber: string;
  condition: ReceiptCondition;
  targetBinId?: string;
  notes?: string;
}

export interface InboundReceipt {
  id: string;
  refId: string;
  inboundReference: string;
  warehouseId: string;
  clientId: string;
  supplierAlias: string;
  stagingBinId: string;
  status: ReceiptStatus;
  expectedDate: string;
  receivedDate?: string;
  acceptedBy?: string;
  lines: InboundReceiptLine[];
  notes?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderLine {
  id: string;
  skuId: string;
  requestedQty: number;
  allocatedQty: number;
  pickedQty: number;
  packedQty: number;
  backorderQty: number;
  lotAllocations: Array<{
    lotId: string;
    lotNumber: string;
    binId: string;
    qty: number;
  }>;
}

export interface FulfilmentOrder {
  id: string;
  refId: string;
  orderNumber: string;
  warehouseId: string;
  clientId: string;
  recipientAlias: string;
  destinationCity: string;
  priority: OrderPriority;
  dueDate: string;
  status: OrderStatus;
  lines: OrderLine[];
  handlingFeeSnapshotInr: number;
  notes?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PickTask {
  id: string;
  refId: string;
  taskCode: string;
  orderId: string;
  orderLineId: string;
  clientId: string;
  skuId: string;
  lotId: string;
  lotNumber: string;
  binId: string;
  assignedTo: string;
  expectedQty: number;
  pickedQty: number;
  status: PickTaskStatus;
  packId?: string;
  exceptionNote?: string;
  pickedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PackManifest {
  id: string;
  refId: string;
  packId: string;
  orderId: string;
  clientId: string;
  warehouseId: string;
  contentsSummary: string;
  cartonCount: number;
  totalWeightKg: number;
  carrierLabel: string;
  trackingRef: string; // simulated local reference
  dispatchDate?: string;
  dispatchedBy?: string;
  status: 'Packed' | 'Ready to Dispatch' | 'Dispatched (Simulated)' | 'Hold';
  exceptionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CycleCountRecord {
  id: string;
  refId: string;
  countNumber: string;
  warehouseId: string;
  binId: string;
  skuId: string;
  clientId: string;
  lotNumber: string;
  systemQty: number;
  countedQty: number;
  variance: number;
  reason: string;
  reviewer: string;
  status: CycleCountStatus;
  adjustmentApplied: boolean;
  scheduledDate: string;
  reviewedAt?: string;
  reviewNote?: string;
  claimRef?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExceptionRecord {
  id: string;
  refId: string;
  type: ExceptionType;
  clientId: string;
  skuId?: string;
  binId?: string;
  orderId?: string;
  cycleCountId?: string;
  quantity: number;
  estimatedValueInr: number;
  slaDueDate: string;
  status: ExceptionStatus;
  description: string;
  resolutionNote?: string;
  owner: string;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerEntry {
  id: string;
  timestamp: string;
  action: LedgerAction;
  clientId: string;
  skuId: string;
  lotNumber: string;
  fromBinId?: string;
  toBinId?: string;
  quantityDelta: number;
  referenceType: 'Receipt' | 'Order' | 'PickTask' | 'PackManifest' | 'CycleCount' | 'Exception';
  referenceId: string;
  referenceCode: string;
  actorName: string;
  actorRole: RoleId;
  note: string;
}

export interface ActivityItem {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: RoleId;
  module: string;
  action: string;
  summary: string;
  entityPath?: string;
}

export interface BusinessSettings {
  companyName: string;
  legalName: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  gstinPlaceholder: string; // demonstration only
  currency: 'INR';
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  numbering: {
    skuPrefix: string;
    receiptPrefix: string;
    orderPrefix: string;
    pickPrefix: string;
    packPrefix: string;
    countPrefix: string;
  };
  rules: {
    allowOverCapacityWarning: boolean;
    blockOverCapacityPutaway: boolean;
    defaultStockAccuracyTargetPct: number;
    defaultSlaHoursException: number;
    defaultWorkingHours: string;
  };
  dictionaries: {
    carriers: string[];
    exceptionReasons: string[];
  };
  printSettings: {
    showOfficialLogo: boolean;
    footerNote: string;
    showDemoBanner: boolean;
  };
  notifications: {
    lowStockAlerts: boolean;
    capacityWarnings: boolean;
    slaBreachAlerts: boolean;
  };
}

export interface PersistedStateV1 {
  schemaVersion: 1;
  seededAt: string;
  clients: Client[];
  skus: Sku[];
  warehouses: Warehouse[];
  bins: BinLocation[];
  inventoryLots: InventoryLot[];
  receipts: InboundReceipt[];
  orders: FulfilmentOrder[];
  pickTasks: PickTask[];
  packManifests: PackManifest[];
  cycleCounts: CycleCountRecord[];
  exceptions: ExceptionRecord[];
  ledger: LedgerEntry[];
  activities: ActivityItem[];
  settings: BusinessSettings;
}
