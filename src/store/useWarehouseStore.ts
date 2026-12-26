import { create } from 'zustand';
import type {
  PersistedStateV1,
  RoleId,
  Client,
  Sku,
  BinLocation,
  Warehouse,
  InboundReceipt,
  InboundReceiptLine,
  FulfilmentOrder,
  OrderPriority,
  CycleCountRecord,
  ExceptionRecord,
  ExceptionStatus,
  BusinessSettings,
  LedgerEntry,
  ActivityItem,
  ReceiptCondition,
  PickTaskStatus,
} from '../domain/types';
import { ROLES } from '../domain/permissions';
import { genId, nextRef, nowIso, todayIso } from '../domain/format';
import {
  isSkuUniqueForClient,
  getBinOccupiedQty,
  canPlaceInBin,
  getAllocatableLots,
  calculateCycleCountVariance,
} from '../domain/rules';
import {
  loadPersistedState,
  savePersistedState,
  loadUiPrefs,
  saveUiPrefs,
} from '../data/storage';
import { createSeedState } from '../data/seed';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  warning?: string;
  id?: string;
}

interface WarehouseStore extends PersistedStateV1 {
  theme: 'light' | 'dark';
  roleId: RoleId;
  sidebarCollapsed: boolean;
  toasts: ToastMessage[];

  // UI actions
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;
  setRole: (roleId: RoleId) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Client & SKU
  addClient: (data: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateClient: (id: string, patch: Partial<Client>) => ActionResult;
  addSku: (data: Omit<Sku, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateSku: (id: string, patch: Partial<Sku>) => ActionResult;
  toggleArchiveSku: (id: string) => ActionResult;

  // Warehouse & Bins
  addWarehouse: (data: Omit<Warehouse, 'id' | 'createdAt' | 'updatedAt'>) => ActionResult;
  addBin: (data: Omit<BinLocation, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateBin: (id: string, patch: Partial<BinLocation>) => ActionResult;

  // Receiving & Putaway
  createReceipt: (input: {
    inboundReference: string;
    warehouseId: string;
    clientId: string;
    supplierAlias: string;
    stagingBinId: string;
    expectedDate: string;
    notes?: string;
    lines: Array<{
      skuId: string;
      expectedQty: number;
      lotNumber: string;
      condition: ReceiptCondition;
      targetBinId?: string;
    }>;
  }) => ActionResult;
  receiveReceiptLine: (input: {
    receiptId: string;
    lineId: string;
    receivedQty: number;
    acceptedQty: number;
    quarantinedQty: number;
    condition: ReceiptCondition;
    notes?: string;
  }) => ActionResult;
  putawayReceipt: (receiptId: string, lineTargetBins: Record<string, string>) => ActionResult;
  rejectReceipt: (receiptId: string, reason: string) => ActionResult;

  // Fulfilment Orders
  createOrder: (input: {
    warehouseId: string;
    clientId: string;
    recipientAlias: string;
    destinationCity: string;
    priority: OrderPriority;
    dueDate: string;
    notes?: string;
    lines: Array<{ skuId: string; requestedQty: number }>;
  }) => ActionResult;
  allocateOrder: (orderId: string) => ActionResult;
  cancelOrder: (orderId: string, reason?: string) => ActionResult;

  // Pick, Pack & Dispatch
  confirmPick: (taskId: string, pickedQty: number, exceptionNote?: string) => ActionResult;
  createPackManifest: (input: {
    orderId: string;
    cartonCount: number;
    carrierLabel: string;
    exceptionNote?: string;
  }) => ActionResult;
  dispatchManifest: (manifestId: string, carrierLabel?: string) => ActionResult;

  // Cycle Counts & Exceptions
  createCycleCount: (input: {
    warehouseId: string;
    binId: string;
    skuId: string;
    lotNumber: string;
    countedQty: number;
    reason: string;
    scheduledDate: string;
  }) => ActionResult;
  submitCycleCount: (countId: string, countedQty: number, reason: string) => ActionResult;
  reviewCycleCount: (countId: string, decision: 'Approved' | 'Rejected', reviewNote?: string) => ActionResult;
  createException: (input: Omit<ExceptionRecord, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateExceptionStatus: (id: string, status: ExceptionStatus, resolutionNote?: string) => ActionResult;

  // Settings & Data Management
  updateSettings: (patch: Partial<BusinessSettings>) => ActionResult;
  restoreSnapshot: (snapshot: PersistedStateV1) => ActionResult;
  resetDemoData: () => void;
}

function extractPersisted(s: WarehouseStore): PersistedStateV1 {
  return {
    schemaVersion: 1,
    seededAt: s.seededAt,
    clients: s.clients,
    skus: s.skus,
    warehouses: s.warehouses,
    bins: s.bins,
    inventoryLots: s.inventoryLots,
    receipts: s.receipts,
    orders: s.orders,
    pickTasks: s.pickTasks,
    packManifests: s.packManifests,
    cycleCounts: s.cycleCounts,
    exceptions: s.exceptions,
    ledger: s.ledger,
    activities: s.activities,
    settings: s.settings,
  };
}

function appendActivity(
  activities: ActivityItem[],
  roleId: RoleId,
  module: string,
  action: string,
  summary: string,
  entityPath?: string
): ActivityItem[] {
  const entry: ActivityItem = {
    id: genId('act'),
    timestamp: nowIso(),
    actorName: ROLES[roleId].demoUserName,
    actorRole: roleId,
    module,
    action,
    summary,
    entityPath,
  };
  return [entry, ...activities].slice(0, 150);
}

function appendLedger(
  ledger: LedgerEntry[],
  roleId: RoleId,
  entry: Omit<LedgerEntry, 'id' | 'timestamp' | 'actorName' | 'actorRole'>
): LedgerEntry[] {
  const full: LedgerEntry = {
    ...entry,
    id: genId('led'),
    timestamp: nowIso(),
    actorName: ROLES[roleId].demoUserName,
    actorRole: roleId,
  };
  return [full, ...ledger];
}

const initialData = loadPersistedState();
const initialPrefs = loadUiPrefs();

export const useWarehouseStore = create<WarehouseStore>((set, get) => {
  const commit = (updater: (s: WarehouseStore) => Partial<WarehouseStore>) => {
    set((s) => {
      const patch = updater(s);
      const next = { ...s, ...patch };
      savePersistedState(extractPersisted(next));
      return patch;
    });
  };

  return {
    ...initialData,
    theme: initialPrefs.theme,
    roleId: initialPrefs.roleId,
    sidebarCollapsed: initialPrefs.sidebarCollapsed,
    toasts: [],

    setTheme: (theme) => {
      saveUiPrefs({ theme, roleId: get().roleId, sidebarCollapsed: get().sidebarCollapsed });
      set({ theme });
    },
    toggleTheme: () => {
      const theme = get().theme === 'light' ? 'dark' : 'light';
      saveUiPrefs({ theme, roleId: get().roleId, sidebarCollapsed: get().sidebarCollapsed });
      set({ theme });
    },
    setRole: (roleId) => {
      saveUiPrefs({ theme: get().theme, roleId, sidebarCollapsed: get().sidebarCollapsed });
      set({ roleId });
      get().pushToast({
        type: 'info',
        title: `Switched role: ${ROLES[roleId].label}`,
        description: 'Simulated frontend permissions updated.',
      });
    },
    setSidebarCollapsed: (sidebarCollapsed) => {
      saveUiPrefs({ theme: get().theme, roleId: get().roleId, sidebarCollapsed });
      set({ sidebarCollapsed });
    },
    pushToast: (toast) => {
      const id = genId('tst');
      set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
      setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    // ===== CLIENTS & SKUS =====
    addClient: (data) => {
      const state = get();
      if (state.clients.some((c) => c.code.toLowerCase() === data.code.trim().toLowerCase())) {
        return { ok: false, error: `Client code "${data.code}" already exists.` };
      }
      const id = genId('cli');
      const ts = nowIso();
      const client: Client = { ...data, id, code: data.code.trim().toUpperCase(), createdAt: ts, updatedAt: ts };
      commit((s) => ({
        clients: [...s.clients, client],
        activities: appendActivity(s.activities, s.roleId, 'Client & SKU', 'Added client', `Created client ${client.alias} (${client.code}).`, '/clients-skus'),
      }));
      return { ok: true, id };
    },

    updateClient: (id, patch) => {
      commit((s) => ({
        clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowIso() } : c)),
        activities: appendActivity(s.activities, s.roleId, 'Client & SKU', 'Updated client', `Updated client record.`, '/clients-skus'),
      }));
      return { ok: true, id };
    },

    addSku: (data) => {
      const state = get();
      if (!data.clientId || !data.skuCode.trim() || !data.name.trim()) {
        return { ok: false, error: 'Client, SKU code, and product name are required.' };
      }
      if (!isSkuUniqueForClient(state.skus, data.clientId, data.skuCode)) {
        return { ok: false, error: `SKU "${data.skuCode}" already exists for this client.` };
      }
      if (data.weightKg < 0 || data.stockThreshold < 0 || data.unitValueInr < 0) {
        return { ok: false, error: 'Weight, stock threshold, and unit value must be non-negative.' };
      }
      const id = genId('sku');
      const refId = nextRef(state.settings.numbering.skuPrefix, state.skus.length);
      const ts = nowIso();
      const sku: Sku = {
        ...data,
        id,
        refId,
        skuCode: data.skuCode.trim().toUpperCase(),
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      };
      commit((s) => ({
        skus: [sku, ...s.skus],
        activities: appendActivity(s.activities, s.roleId, 'Client & SKU', 'Created SKU', `Added ${sku.skuCode} (${sku.name}).`, `/clients-skus/${id}`),
      }));
      return { ok: true, id };
    },

    updateSku: (id, patch) => {
      const state = get();
      const existing = state.skus.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'SKU not found.' };
      const nextCode = patch.skuCode ?? existing.skuCode;
      const nextClient = patch.clientId ?? existing.clientId;
      if (!isSkuUniqueForClient(state.skus, nextClient, nextCode, id)) {
        return { ok: false, error: `SKU "${nextCode}" already exists for the selected client.` };
      }
      commit((s) => ({
        skus: s.skus.map((x) => (x.id === id ? { ...x, ...patch, skuCode: nextCode.trim().toUpperCase(), updatedAt: nowIso() } : x)),
        activities: appendActivity(s.activities, s.roleId, 'Client & SKU', 'Updated SKU', `Updated ${nextCode}.`, `/clients-skus/${id}`),
      }));
      return { ok: true, id };
    },

    toggleArchiveSku: (id) => {
      const existing = get().skus.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'SKU not found.' };
      const archived = !existing.archived;
      commit((s) => ({
        skus: s.skus.map((x) => (x.id === id ? { ...x, archived, active: archived ? false : true, updatedAt: nowIso() } : x)),
        activities: appendActivity(s.activities, s.roleId, 'Client & SKU', archived ? 'Archived SKU' : 'Restored SKU', `${archived ? 'Archived' : 'Restored'} ${existing.skuCode}.`, `/clients-skus/${id}`),
      }));
      return { ok: true, id };
    },

    // ===== WAREHOUSE & BINS =====
    addWarehouse: (data) => {
      const state = get();
      if (state.warehouses.some((w) => w.code.toLowerCase() === data.code.trim().toLowerCase())) {
        return { ok: false, error: `Warehouse code "${data.code}" already exists.` };
      }
      const id = genId('wh');
      const ts = nowIso();
      const wh: Warehouse = { ...data, id, code: data.code.trim().toUpperCase(), createdAt: ts, updatedAt: ts };
      commit((s) => ({
        warehouses: [...s.warehouses, wh],
        activities: appendActivity(s.activities, s.roleId, 'Warehouse Layout', 'Added warehouse', `Added ${wh.name} (${wh.code}).`, '/warehouses'),
      }));
      return { ok: true, id };
    },

    addBin: (data) => {
      const state = get();
      const code = data.binCode.trim().toUpperCase();
      if (state.bins.some((b) => b.warehouseId === data.warehouseId && b.binCode.toUpperCase() === code)) {
        return { ok: false, error: `Bin "${code}" already exists in this warehouse.` };
      }
      if (data.capacityUnits <= 0) {
        return { ok: false, error: 'Capacity must be greater than zero.' };
      }
      const id = genId('bin');
      const refId = `BIN-${String(state.bins.length + 1).padStart(3, '0')}`;
      const ts = nowIso();
      const bin: BinLocation = { ...data, id, refId, binCode: code, createdAt: ts, updatedAt: ts };
      commit((s) => ({
        bins: [...s.bins, bin],
        activities: appendActivity(s.activities, s.roleId, 'Warehouse Layout', 'Added bin', `Created bin ${bin.binCode} in ${bin.zone}.`, `/warehouses/${id}`),
      }));
      return { ok: true, id };
    },

    updateBin: (id, patch) => {
      const state = get();
      const existing = state.bins.find((b) => b.id === id);
      if (!existing) return { ok: false, error: 'Bin not found.' };
      const occupied = getBinOccupiedQty(state.inventoryLots, id);
      if (patch.capacityUnits !== undefined && patch.capacityUnits < occupied) {
        return { ok: false, error: `Cannot lower capacity below currently occupied quantity (${occupied} units).` };
      }
      commit((s) => ({
        bins: s.bins.map((b) => (b.id === id ? { ...b, ...patch, updatedAt: nowIso() } : b)),
        activities: appendActivity(s.activities, s.roleId, 'Warehouse Layout', 'Updated bin', `Updated bin ${existing.binCode}.`, `/warehouses/${id}`),
      }));
      return { ok: true, id };
    },

    // ===== RECEIVING & PUTAWAY =====
    createReceipt: (input) => {
      const state = get();
      if (!input.inboundReference.trim()) return { ok: false, error: 'Inbound reference is required.' };
      if (state.receipts.some((r) => r.inboundReference.toLowerCase() === input.inboundReference.trim().toLowerCase())) {
        return { ok: false, error: `Inbound reference "${input.inboundReference}" already exists.` };
      }
      if (input.lines.length === 0) return { ok: false, error: 'Add at least one SKU line.' };
      for (const l of input.lines) {
        if (l.expectedQty <= 0) return { ok: false, error: 'Expected quantity must be greater than zero.' };
        const sku = state.skus.find((x) => x.id === l.skuId);
        if (!sku || sku.clientId !== input.clientId) {
          return { ok: false, error: 'All receipt SKUs must belong to the selected client.' };
        }
      }
      const id = genId('rcp');
      const refId = nextRef(state.settings.numbering.receiptPrefix, state.receipts.length);
      const ts = nowIso();
      const lines: InboundReceiptLine[] = input.lines.map((l) => ({
        id: genId('rcpl'),
        skuId: l.skuId,
        expectedQty: l.expectedQty,
        receivedQty: 0,
        acceptedQty: 0,
        quarantinedQty: 0,
        lotNumber: l.lotNumber.trim().toUpperCase() || `LOT-${todayIso().replace(/-/g, '')}`,
        condition: l.condition,
        targetBinId: l.targetBinId,
      }));
      const receipt: InboundReceipt = {
        id,
        refId,
        inboundReference: input.inboundReference.trim().toUpperCase(),
        warehouseId: input.warehouseId,
        clientId: input.clientId,
        supplierAlias: input.supplierAlias.trim() || 'Unspecified Supplier',
        stagingBinId: input.stagingBinId,
        status: 'Expected',
        expectedDate: input.expectedDate,
        lines,
        notes: input.notes,
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      };
      commit((s) => ({
        receipts: [receipt, ...s.receipts],
        activities: appendActivity(s.activities, s.roleId, 'Receiving', 'Created receipt', `Scheduled ${receipt.refId} (${receipt.inboundReference}).`, `/receiving/${id}`),
      }));
      return { ok: true, id };
    },

    receiveReceiptLine: (input) => {
      const state = get();
      const receipt = state.receipts.find((r) => r.id === input.receiptId);
      if (!receipt) return { ok: false, error: 'Receipt not found.' };
      if (receipt.status === 'Putaway Complete' || receipt.status === 'Rejected') {
        return { ok: false, error: `Receipt ${receipt.refId} is already ${receipt.status}.` };
      }
      const line = receipt.lines.find((l) => l.id === input.lineId);
      if (!line) return { ok: false, error: 'Receipt line not found.' };
      if (input.receivedQty < 0 || input.acceptedQty < 0 || input.quarantinedQty < 0) {
        return { ok: false, error: 'Quantities cannot be negative.' };
      }
      if (input.acceptedQty + input.quarantinedQty > input.receivedQty) {
        return { ok: false, error: 'Accepted + quarantined quantities cannot exceed received quantity.' };
      }

      const quarantineBin =
        state.bins.find((b) => b.warehouseId === receipt.warehouseId && b.isQuarantineBin) ??
        state.bins.find((b) => b.id === receipt.stagingBinId);

      const deltaAccepted = input.acceptedQty - line.acceptedQty;
      const deltaQuarantined = input.quarantinedQty - line.quarantinedQty;
      const ts = nowIso();

      commit((s) => {
        let lots = [...s.inventoryLots];
        let ledger = s.ledger;
        let exceptions = s.exceptions;

        // Place newly accepted into staging bin as Quarantine/Hold until Putaway Complete
        if (deltaAccepted > 0) {
          const existingStaging = lots.find(
            (l) =>
              l.clientId === receipt.clientId &&
              l.skuId === line.skuId &&
              l.binId === receipt.stagingBinId &&
              l.lotNumber === line.lotNumber &&
              l.status === 'Quarantine'
          );
          if (existingStaging) {
            lots = lots.map((l) => (l.id === existingStaging.id ? { ...l, quantity: l.quantity + deltaAccepted, updatedAt: ts } : l));
          } else {
            lots.push({
              id: genId('lot'),
              clientId: receipt.clientId,
              skuId: line.skuId,
              binId: receipt.stagingBinId,
              lotNumber: line.lotNumber,
              quantity: deltaAccepted,
              status: 'Quarantine',
              receivedDate: todayIso(),
              updatedAt: ts,
            });
          }
          ledger = appendLedger(ledger, s.roleId, {
            action: 'RECEIVE',
            clientId: receipt.clientId,
            skuId: line.skuId,
            lotNumber: line.lotNumber,
            toBinId: receipt.stagingBinId,
            quantityDelta: deltaAccepted,
            referenceType: 'Receipt',
            referenceId: receipt.id,
            referenceCode: receipt.refId,
            note: `Received ${deltaAccepted} accepted units into staging.`,
          });
        }

        // Route damaged/quarantined units into Quarantine bin
        if (deltaQuarantined > 0 && quarantineBin) {
          const existingQ = lots.find(
            (l) =>
              l.clientId === receipt.clientId &&
              l.skuId === line.skuId &&
              l.binId === quarantineBin.id &&
              l.lotNumber === `${line.lotNumber}-Q` &&
              l.status === 'Damaged'
          );
          if (existingQ) {
            lots = lots.map((l) => (l.id === existingQ.id ? { ...l, quantity: l.quantity + deltaQuarantined, updatedAt: ts } : l));
          } else {
            lots.push({
              id: genId('lot'),
              clientId: receipt.clientId,
              skuId: line.skuId,
              binId: quarantineBin.id,
              lotNumber: `${line.lotNumber}-Q`,
              quantity: deltaQuarantined,
              status: 'Damaged',
              receivedDate: todayIso(),
              updatedAt: ts,
            });
          }
          ledger = appendLedger(ledger, s.roleId, {
            action: 'QUARANTINE',
            clientId: receipt.clientId,
            skuId: line.skuId,
            lotNumber: `${line.lotNumber}-Q`,
            fromBinId: receipt.stagingBinId,
            toBinId: quarantineBin.id,
            quantityDelta: deltaQuarantined,
            referenceType: 'Receipt',
            referenceId: receipt.id,
            referenceCode: receipt.refId,
            note: `Quarantined ${deltaQuarantined} damaged units during receiving.`,
          });
          const sku = s.skus.find((x) => x.id === line.skuId);
          exceptions = [
            {
              id: genId('exc'),
              refId: nextRef('EXC', s.exceptions.length),
              type: 'Damaged',
              clientId: receipt.clientId,
              skuId: line.skuId,
              binId: quarantineBin.id,
              quantity: deltaQuarantined,
              estimatedValueInr: (sku?.unitValueInr ?? 0) * deltaQuarantined,
              slaDueDate: todayIso(),
              status: 'Open',
              description: `Auto-logged from ${receipt.refId}: ${deltaQuarantined} units quarantined/damaged.`,
              owner: ROLES[s.roleId].demoUserName,
              createdAt: ts,
              updatedAt: ts,
            },
            ...exceptions,
          ];
        }

        const updatedLines = receipt.lines.map((l) =>
          l.id === line.id
            ? {
                ...l,
                receivedQty: input.receivedQty,
                acceptedQty: input.acceptedQty,
                quarantinedQty: input.quarantinedQty,
                condition: input.condition,
                notes: input.notes ?? l.notes,
              }
            : l
        );
        const allReceived = updatedLines.every((l) => l.receivedQty > 0);
        const anyQuarantine = updatedLines.some((l) => l.quarantinedQty > 0);
        const nextStatus = allReceived
          ? anyQuarantine && updatedLines.every((l) => l.acceptedQty === 0)
            ? 'Quarantined'
            : 'Staged'
          : 'Receiving';

        return {
          inventoryLots: lots,
          ledger,
          exceptions,
          receipts: s.receipts.map((r) =>
            r.id === receipt.id
              ? {
                  ...r,
                  lines: updatedLines,
                  status: nextStatus,
                  receivedDate: r.receivedDate ?? todayIso(),
                  acceptedBy: ROLES[s.roleId].demoUserName,
                  updatedAt: ts,
                }
              : r
          ),
          activities: appendActivity(
            s.activities,
            s.roleId,
            'Receiving',
            'Recorded received qty',
            `Updated ${receipt.refId}: received ${input.receivedQty} (${input.acceptedQty} accepted, ${input.quarantinedQty} quarantined).`,
            `/receiving/${receipt.id}`
          ),
        };
      });

      return { ok: true, id: receipt.id };
    },

    putawayReceipt: (receiptId, lineTargetBins) => {
      const state = get();
      const receipt = state.receipts.find((r) => r.id === receiptId);
      if (!receipt) return { ok: false, error: 'Receipt not found.' };
      if (receipt.status === 'Putaway Complete') return { ok: false, error: 'Putaway already completed.' };
      if (receipt.status === 'Rejected') return { ok: false, error: 'Cannot put away a rejected receipt.' };

      const warnings: string[] = [];
      for (const line of receipt.lines) {
        if (line.acceptedQty <= 0) continue;
        const targetId = lineTargetBins[line.id] || line.targetBinId;
        if (!targetId) return { ok: false, error: `Select a target bin for SKU line ${line.lotNumber}.` };
        const bin = state.bins.find((b) => b.id === targetId);
        if (!bin) return { ok: false, error: 'Target bin not found.' };
        const sku = state.skus.find((x) => x.id === line.skuId);
        const occupied = getBinOccupiedQty(state.inventoryLots, bin.id);
        const check = canPlaceInBin(
          bin,
          occupied,
          line.acceptedQty,
          sku?.handlingCategory,
          state.settings.rules.blockOverCapacityPutaway
        );
        if (!check.allowed) return { ok: false, error: check.error };
        if (check.warning) warnings.push(check.warning);
      }

      const ts = nowIso();
      commit((s) => {
        let lots = [...s.inventoryLots];
        let ledger = s.ledger;

        const updatedLines = receipt.lines.map((line) => {
          if (line.acceptedQty <= 0) return line;
          const targetId = lineTargetBins[line.id] || line.targetBinId!;
          // Move from staging lot to target bin as Available
          const stagingIdx = lots.findIndex(
            (l) =>
              l.clientId === receipt.clientId &&
              l.skuId === line.skuId &&
              l.binId === receipt.stagingBinId &&
              l.lotNumber === line.lotNumber &&
              l.status === 'Quarantine'
          );
          if (stagingIdx >= 0) {
            const rem = lots[stagingIdx].quantity - line.acceptedQty;
            if (rem <= 0) lots.splice(stagingIdx, 1);
            else lots[stagingIdx] = { ...lots[stagingIdx], quantity: rem, updatedAt: ts };
          }
          const existingTarget = lots.find(
            (l) =>
              l.clientId === receipt.clientId &&
              l.skuId === line.skuId &&
              l.binId === targetId &&
              l.lotNumber === line.lotNumber &&
              l.status === 'Available'
          );
          if (existingTarget) {
            lots = lots.map((l) =>
              l.id === existingTarget.id ? { ...l, quantity: l.quantity + line.acceptedQty, updatedAt: ts } : l
            );
          } else {
            lots.push({
              id: genId('lot'),
              clientId: receipt.clientId,
              skuId: line.skuId,
              binId: targetId,
              lotNumber: line.lotNumber,
              quantity: line.acceptedQty,
              status: 'Available',
              receivedDate: receipt.receivedDate ?? todayIso(),
              updatedAt: ts,
            });
          }
          ledger = appendLedger(ledger, s.roleId, {
            action: 'PUTAWAY',
            clientId: receipt.clientId,
            skuId: line.skuId,
            lotNumber: line.lotNumber,
            fromBinId: receipt.stagingBinId,
            toBinId: targetId,
            quantityDelta: line.acceptedQty,
            referenceType: 'Receipt',
            referenceId: receipt.id,
            referenceCode: receipt.refId,
            note: `Putaway ${line.acceptedQty} accepted units to target bin.`,
          });
          return { ...line, targetBinId: targetId };
        });

        return {
          inventoryLots: lots,
          ledger,
          receipts: s.receipts.map((r) =>
            r.id === receipt.id ? { ...r, lines: updatedLines, status: 'Putaway Complete', updatedAt: ts } : r
          ),
          activities: appendActivity(
            s.activities,
            s.roleId,
            'Receiving',
            'Putaway completed',
            `Completed putaway for ${receipt.refId}. Stock is now Available.`,
            `/receiving/${receipt.id}`
          ),
        };
      });

      return { ok: true, id: receipt.id, warning: warnings.join(' ') || undefined };
    },

    rejectReceipt: (receiptId, reason) => {
      const state = get();
      const receipt = state.receipts.find((r) => r.id === receiptId);
      if (!receipt) return { ok: false, error: 'Receipt not found.' };
      if (receipt.status === 'Putaway Complete') return { ok: false, error: 'Cannot reject a receipt already put away.' };
      commit((s) => ({
        receipts: s.receipts.map((r) =>
          r.id === receiptId ? { ...r, status: 'Rejected', notes: `${r.notes ? r.notes + ' | ' : ''}Rejected: ${reason}`, updatedAt: nowIso() } : r
        ),
        activities: appendActivity(s.activities, s.roleId, 'Receiving', 'Rejected receipt', `Rejected ${receipt.refId}: ${reason}`, `/receiving/${receiptId}`),
      }));
      return { ok: true, id: receiptId };
    },

    // ===== FULFILMENT ORDERS =====
    createOrder: (input) => {
      const state = get();
      const client = state.clients.find((c) => c.id === input.clientId);
      if (!client) return { ok: false, error: 'Valid client is required.' };
      if (!input.recipientAlias.trim()) return { ok: false, error: 'Recipient alias is required.' };
      if (input.lines.length === 0) return { ok: false, error: 'Add at least one order line.' };
      for (const l of input.lines) {
        if (l.requestedQty <= 0) return { ok: false, error: 'Requested quantity must be positive.' };
        const sku = state.skus.find((x) => x.id === l.skuId);
        if (!sku || sku.clientId !== input.clientId) {
          return { ok: false, error: 'Cross-client SKU blocked: all order SKUs must belong to the selected client.' };
        }
      }
      const id = genId('ord');
      const refId = nextRef(state.settings.numbering.orderPrefix, state.orders.length);
      const ts = nowIso();
      const order: FulfilmentOrder = {
        id,
        refId,
        orderNumber: refId,
        warehouseId: input.warehouseId,
        clientId: input.clientId,
        recipientAlias: input.recipientAlias.trim(),
        destinationCity: input.destinationCity.trim() || 'Chennai',
        priority: input.priority,
        dueDate: input.dueDate,
        status: 'Pending Allocation',
        handlingFeeSnapshotInr: client.handlingFeePerOrder,
        lines: input.lines.map((l) => ({
          id: genId('ol'),
          skuId: l.skuId,
          requestedQty: l.requestedQty,
          allocatedQty: 0,
          pickedQty: 0,
          packedQty: 0,
          backorderQty: 0,
          lotAllocations: [],
        })),
        notes: input.notes,
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      };
      commit((s) => ({
        orders: [order, ...s.orders],
        activities: appendActivity(s.activities, s.roleId, 'Orders', 'Created order', `Created ${order.orderNumber} for ${client.alias}.`, `/orders/${id}`),
      }));
      return { ok: true, id };
    },

    allocateOrder: (orderId) => {
      const state = get();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (!['Draft', 'Pending Allocation', 'Backordered'].includes(order.status)) {
        return { ok: false, error: `Order ${order.orderNumber} is already ${order.status}.` };
      }

      const ts = nowIso();
      let totalShortage = 0;

      commit((s) => {
        let lots = s.inventoryLots.map((l) => ({ ...l }));
        let ledger = s.ledger;
        const newPickTasks = [...s.pickTasks];

        const updatedLines = order.lines.map((line) => {
          const need = line.requestedQty - line.allocatedQty;
          if (need <= 0) return line;

          const allocatable = getAllocatableLots(lots, s.bins, order.clientId, line.skuId);
          let remaining = need;
          let addedAllocated = 0;
          const newAllocs = [...line.lotAllocations];

          for (const candidate of allocatable) {
            if (remaining <= 0) break;
            const take = Math.min(candidate.quantity, remaining);
            if (take <= 0) continue;

            // Decrease Available lot
            const idx = lots.findIndex((l) => l.id === candidate.id);
            if (idx < 0) continue;
            lots[idx].quantity -= take;
            lots[idx].updatedAt = ts;

            // Create / increment Reserved lot
            let reservedLot = lots.find(
              (l) =>
                l.clientId === order.clientId &&
                l.skuId === line.skuId &&
                l.binId === candidate.binId &&
                l.lotNumber === candidate.lotNumber &&
                l.status === 'Reserved'
            );
            if (reservedLot) {
              reservedLot.quantity += take;
              reservedLot.updatedAt = ts;
            } else {
              reservedLot = {
                id: genId('lot'),
                clientId: order.clientId,
                skuId: line.skuId,
                binId: candidate.binId,
                lotNumber: candidate.lotNumber,
                quantity: take,
                status: 'Reserved',
                receivedDate: candidate.receivedDate,
                updatedAt: ts,
              };
              lots.push(reservedLot);
            }

            newAllocs.push({
              lotId: reservedLot.id,
              lotNumber: candidate.lotNumber,
              binId: candidate.binId,
              qty: take,
            });

            // Create Pick Task
            const taskRef = nextRef(s.settings.numbering.pickPrefix, newPickTasks.length);
            newPickTasks.push({
              id: genId('pck'),
              refId: taskRef,
              taskCode: taskRef,
              orderId: order.id,
              orderLineId: line.id,
              clientId: order.clientId,
              skuId: line.skuId,
              lotId: reservedLot.id,
              lotNumber: candidate.lotNumber,
              binId: candidate.binId,
              assignedTo: ROLES.picker.demoUserName,
              expectedQty: take,
              pickedQty: 0,
              status: 'Pending',
              createdAt: ts,
              updatedAt: ts,
            });

            ledger = appendLedger(ledger, s.roleId, {
              action: 'RESERVE',
              clientId: order.clientId,
              skuId: line.skuId,
              lotNumber: candidate.lotNumber,
              fromBinId: candidate.binId,
              quantityDelta: take,
              referenceType: 'Order',
              referenceId: order.id,
              referenceCode: order.orderNumber,
              note: `Reserved ${take} units for ${order.orderNumber} (client-isolated).`,
            });

            remaining -= take;
            addedAllocated += take;
          }

          const finalAllocated = line.allocatedQty + addedAllocated;
          const backorderQty = Math.max(0, line.requestedQty - finalAllocated);
          totalShortage += backorderQty;
          return {
            ...line,
            allocatedQty: finalAllocated,
            backorderQty,
            lotAllocations: newAllocs,
          };
        });

        // Clean up empty zeroed available lots
        lots = lots.filter((l) => l.quantity > 0);
        const nextStatus = totalShortage > 0 ? 'Backordered' : 'Allocated';

        return {
          inventoryLots: lots,
          ledger,
          pickTasks: newPickTasks,
          orders: s.orders.map((o) =>
            o.id === order.id ? { ...o, lines: updatedLines, status: nextStatus, updatedAt: ts } : o
          ),
          activities: appendActivity(
            s.activities,
            s.roleId,
            'Orders',
            totalShortage > 0 ? 'Allocated (backorder)' : 'Fully allocated',
            `${order.orderNumber} ${totalShortage > 0 ? `backordered ${totalShortage} units` : 'reserved & pick tasks generated'}.`,
            `/orders/${order.id}`
          ),
        };
      });

      return {
        ok: true,
        id: order.id,
        warning: totalShortage > 0 ? `${totalShortage} units could not be allocated and are backordered.` : undefined,
      };
    },

    cancelOrder: (orderId, reason) => {
      const state = get();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.status === 'Dispatched') return { ok: false, error: 'Dispatched orders cannot be cancelled.' };
      if (order.status === 'Cancelled') return { ok: false, error: 'Order is already cancelled.' };

      const ts = nowIso();
      commit((s) => {
        let lots = s.inventoryLots.map((l) => ({ ...l }));
        let ledger = s.ledger;

        // Return unpicked reserved quantities to Available
        for (const line of order.lines) {
          for (const alloc of line.lotAllocations) {
            const resIdx = lots.findIndex((l) => l.id === alloc.lotId);
            if (resIdx >= 0) {
              const releaseQty = Math.min(lots[resIdx].quantity, alloc.qty);
              if (releaseQty > 0) {
                lots[resIdx].quantity -= releaseQty;
                const avail = lots.find(
                  (l) =>
                    l.clientId === order.clientId &&
                    l.skuId === line.skuId &&
                    l.binId === alloc.binId &&
                    l.lotNumber === alloc.lotNumber &&
                    l.status === 'Available'
                );
                if (avail) {
                  avail.quantity += releaseQty;
                  avail.updatedAt = ts;
                } else {
                  lots.push({
                    id: genId('lot'),
                    clientId: order.clientId,
                    skuId: line.skuId,
                    binId: alloc.binId,
                    lotNumber: alloc.lotNumber,
                    quantity: releaseQty,
                    status: 'Available',
                    receivedDate: todayIso(),
                    updatedAt: ts,
                  });
                }
                ledger = appendLedger(ledger, s.roleId, {
                  action: 'UNRESERVE',
                  clientId: order.clientId,
                  skuId: line.skuId,
                  lotNumber: alloc.lotNumber,
                  toBinId: alloc.binId,
                  quantityDelta: releaseQty,
                  referenceType: 'Order',
                  referenceId: order.id,
                  referenceCode: order.orderNumber,
                  note: `Released reservation on cancel${reason ? `: ${reason}` : ''}.`,
                });
              }
            }
          }
        }
        lots = lots.filter((l) => l.quantity > 0);

        return {
          inventoryLots: lots,
          ledger,
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, status: 'Cancelled', notes: `${o.notes ? o.notes + ' | ' : ''}Cancelled${reason ? `: ${reason}` : ''}`, updatedAt: ts } : o
          ),
          pickTasks: s.pickTasks.map((p) =>
            p.orderId === orderId && p.status !== 'Dispatched' ? { ...p, status: 'Cancelled', updatedAt: ts } : p
          ),
          activities: appendActivity(s.activities, s.roleId, 'Orders', 'Cancelled order', `Cancelled ${order.orderNumber} and released reserved stock.`, `/orders/${orderId}`),
        };
      });
      return { ok: true, id: orderId };
    },

    // ===== PICK, PACK & DISPATCH =====
    confirmPick: (taskId, pickedQty, exceptionNote) => {
      const state = get();
      const task = state.pickTasks.find((p) => p.id === taskId);
      if (!task) return { ok: false, error: 'Pick task not found.' };
      if (['Picked', 'Packed', 'Dispatched', 'Cancelled'].includes(task.status)) {
        return { ok: false, error: `Double-pick prevented: ${task.taskCode} is already ${task.status}.` };
      }
      if (pickedQty < 0 || pickedQty > task.expectedQty) {
        return { ok: false, error: `Picked quantity must be between 0 and ${task.expectedQty}.` };
      }
      const ts = nowIso();
      const isComplete = pickedQty === task.expectedQty;
      const nextTaskStatus: PickTaskStatus = isComplete ? 'Picked' : exceptionNote ? 'Exception' : 'In Progress';

      commit((s) => {
        const nextPickTasks = s.pickTasks.map((p) =>
          p.id === taskId
            ? {
                ...p,
                pickedQty,
                status: nextTaskStatus,
                exceptionNote: exceptionNote || p.exceptionNote,
                pickedAt: isComplete ? ts : p.pickedAt,
                updatedAt: ts,
              }
            : p
        );
        const orderTasks = nextPickTasks.filter((p) => p.orderId === task.orderId && p.status !== 'Cancelled');
        const nextOrders = s.orders.map((o) => {
          if (o.id !== task.orderId) return o;
          const updatedLines = o.lines.map((l) => {
            if (l.id !== task.orderLineId) return l;
            const totalPicked = orderTasks
              .filter((pt) => pt.orderLineId === l.id)
              .reduce((sum, pt) => sum + pt.pickedQty, 0);
            return { ...l, pickedQty: totalPicked };
          });
          return { ...o, lines: updatedLines, status: o.status === 'Allocated' ? 'Picking' : o.status, updatedAt: ts };
        });

        const delta = pickedQty - task.pickedQty;
        const ledger =
          delta !== 0
            ? appendLedger(s.ledger, s.roleId, {
                action: 'PICK',
                clientId: task.clientId,
                skuId: task.skuId,
                lotNumber: task.lotNumber,
                fromBinId: task.binId,
                quantityDelta: -delta,
                referenceType: 'PickTask',
                referenceId: task.id,
                referenceCode: task.taskCode,
                note: `Picked ${pickedQty}/${task.expectedQty} units.${exceptionNote ? ` Note: ${exceptionNote}` : ''}`,
              })
            : s.ledger;

        return {
          pickTasks: nextPickTasks,
          orders: nextOrders,
          ledger,
          activities: appendActivity(s.activities, s.roleId, 'Pick & Pack', isComplete ? 'Pick confirmed' : 'Pick updated', `${task.taskCode}: picked ${pickedQty}/${task.expectedQty}.`, '/pick-pack'),
        };
      });
      return { ok: true, id: taskId };
    },

    createPackManifest: (input) => {
      const state = get();
      const order = state.orders.find((o) => o.id === input.orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.status === 'Packed' || order.status === 'Dispatched') {
        return { ok: false, error: `Order ${order.orderNumber} already has a pack manifest.` };
      }
      const orderTasks = state.pickTasks.filter((p) => p.orderId === order.id && p.status !== 'Cancelled');
      const totalPicked = orderTasks.reduce((s, p) => s + p.pickedQty, 0);
      if (totalPicked <= 0) {
        return { ok: false, error: 'Pick at least one unit before packing.' };
      }
      const skuMap = new Map(state.skus.map((s) => [s.id, s]));
      const contentsSummary = order.lines
        .filter((l) => l.pickedQty > 0)
        .map((l) => `${l.pickedQty} x ${skuMap.get(l.skuId)?.skuCode ?? 'SKU'}`)
        .join(', ');
      const totalWeightKg = Math.round(
        order.lines.reduce((s, l) => s + l.pickedQty * (skuMap.get(l.skuId)?.weightKg ?? 0.3), 0) * 10
      ) / 10;

      const id = genId('pkg');
      const packRef = nextRef(state.settings.numbering.packPrefix, state.packManifests.length);
      const ts = nowIso();
      const manifest = {
        id,
        refId: packRef,
        packId: packRef,
        orderId: order.id,
        clientId: order.clientId,
        warehouseId: order.warehouseId,
        contentsSummary: `${contentsSummary} (${input.cartonCount} carton${input.cartonCount > 1 ? 's' : ''})`,
        cartonCount: Math.max(1, input.cartonCount),
        totalWeightKg,
        carrierLabel: input.carrierLabel,
        trackingRef: `SIM-${packRef.replace('-', '')}-${Math.floor(100 + Math.random() * 899)}`,
        status: 'Ready to Dispatch' as const,
        exceptionNote: input.exceptionNote,
        createdAt: ts,
        updatedAt: ts,
      };

      commit((s) => ({
        packManifests: [manifest, ...s.packManifests],
        pickTasks: s.pickTasks.map((p) =>
          p.orderId === order.id && p.status === 'Picked' ? { ...p, status: 'Packed', packId: packRef, updatedAt: ts } : p
        ),
        orders: s.orders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: 'Packed',
                lines: o.lines.map((l) => ({ ...l, packedQty: l.pickedQty })),
                updatedAt: ts,
              }
            : o
        ),
        ledger: appendLedger(s.ledger, s.roleId, {
          action: 'PACK',
          clientId: order.clientId,
          skuId: order.lines[0].skuId,
          lotNumber: orderTasks[0]?.lotNumber ?? 'MIXED',
          quantityDelta: totalPicked,
          referenceType: 'PackManifest',
          referenceId: id,
          referenceCode: packRef,
          note: `Packed ${totalPicked} units for ${order.orderNumber} (${input.carrierLabel}).`,
        }),
        activities: appendActivity(s.activities, s.roleId, 'Pick & Pack', 'Created pack manifest', `Created ${packRef} for ${order.orderNumber}.`, '/pick-pack'),
      }));
      return { ok: true, id };
    },

    dispatchManifest: (manifestId, carrierLabel) => {
      const state = get();
      const manifest = state.packManifests.find((m) => m.id === manifestId);
      if (!manifest) return { ok: false, error: 'Pack manifest not found.' };
      if (manifest.status === 'Dispatched (Simulated)') {
        return { ok: false, error: `${manifest.packId} is already dispatched.` };
      }
      const order = state.orders.find((o) => o.id === manifest.orderId);
      const ts = nowIso();

      commit((s) => {
        let lots = s.inventoryLots.map((l) => ({ ...l }));
        let ledger = s.ledger;

        if (order) {
          for (const line of order.lines) {
            for (const alloc of line.lotAllocations) {
              const idx = lots.findIndex((l) => l.id === alloc.lotId);
              if (idx >= 0) {
                const deduct = Math.min(lots[idx].quantity, line.packedQty || alloc.qty);
                lots[idx].quantity -= deduct;
                lots[idx].updatedAt = ts;
                if (deduct > 0) {
                  ledger = appendLedger(ledger, s.roleId, {
                    action: 'DISPATCH',
                    clientId: order.clientId,
                    skuId: line.skuId,
                    lotNumber: alloc.lotNumber,
                    fromBinId: alloc.binId,
                    quantityDelta: -deduct,
                    referenceType: 'PackManifest',
                    referenceId: manifest.id,
                    referenceCode: manifest.packId,
                    note: `Simulated dispatch via ${carrierLabel || manifest.carrierLabel} (demo only).`,
                  });
                }
              }
            }
          }
          lots = lots.filter((l) => l.quantity > 0);
        }

        return {
          inventoryLots: lots,
          ledger,
          packManifests: s.packManifests.map((m) =>
            m.id === manifestId
              ? {
                  ...m,
                  carrierLabel: carrierLabel || m.carrierLabel,
                  dispatchDate: todayIso(),
                  dispatchedBy: ROLES[s.roleId].demoUserName,
                  status: 'Dispatched (Simulated)',
                  updatedAt: ts,
                }
              : m
          ),
          pickTasks: s.pickTasks.map((p) =>
            p.orderId === manifest.orderId && p.status !== 'Cancelled' ? { ...p, status: 'Dispatched', updatedAt: ts } : p
          ),
          orders: s.orders.map((o) =>
            o.id === manifest.orderId ? { ...o, status: 'Dispatched', updatedAt: ts } : o
          ),
          activities: appendActivity(
            s.activities,
            s.roleId,
            'Dispatch',
            'Dispatched (simulated)',
            `Dispatched ${manifest.packId} for ${order?.orderNumber ?? 'order'} — local simulation only.`,
            '/pick-pack'
          ),
        };
      });
      return { ok: true, id: manifestId };
    },

    // ===== CYCLE COUNTS & EXCEPTIONS =====
    createCycleCount: (input) => {
      const state = get();
      const sku = state.skus.find((x) => x.id === input.skuId);
      if (!sku) return { ok: false, error: 'SKU not found.' };
      if (input.countedQty < 0) return { ok: false, error: 'Counted quantity cannot be negative.' };
      const matchingLot = state.inventoryLots.find(
        (l) => l.binId === input.binId && l.skuId === input.skuId && l.status === 'Available'
      );
      const systemQty = matchingLot?.quantity ?? 0;
      const variance = calculateCycleCountVariance(systemQty, input.countedQty);
      const id = genId('cnt');
      const countNumber = nextRef(state.settings.numbering.countPrefix, state.cycleCounts.length);
      const ts = nowIso();
      const record: CycleCountRecord = {
        id,
        refId: countNumber,
        countNumber,
        warehouseId: input.warehouseId,
        binId: input.binId,
        skuId: input.skuId,
        clientId: sku.clientId,
        lotNumber: input.lotNumber || matchingLot?.lotNumber || 'COUNT-LOT',
        systemQty,
        countedQty: input.countedQty,
        variance,
        reason: input.reason || 'Scheduled cycle count',
        reviewer: ROLES.warehouse_manager.demoUserName,
        status: variance === 0 ? 'Pending Review' : 'Pending Review',
        adjustmentApplied: false,
        scheduledDate: input.scheduledDate || todayIso(),
        createdAt: ts,
        updatedAt: ts,
      };
      commit((s) => ({
        cycleCounts: [record, ...s.cycleCounts],
        activities: appendActivity(
          s.activities,
          s.roleId,
          'Cycle Counts',
          'Created cycle count',
          `${countNumber} logged (Sys: ${systemQty}, Count: ${input.countedQty}, Var: ${variance >= 0 ? '+' : ''}${variance}).`,
          '/cycle-counts'
        ),
      }));
      return { ok: true, id };
    },

    submitCycleCount: (countId, countedQty, reason) => {
      const state = get();
      const cc = state.cycleCounts.find((c) => c.id === countId);
      if (!cc) return { ok: false, error: 'Cycle count not found.' };
      if (cc.status === 'Approved') return { ok: false, error: 'Cannot edit an approved cycle count.' };
      const variance = calculateCycleCountVariance(cc.systemQty, countedQty);
      commit((s) => ({
        cycleCounts: s.cycleCounts.map((c) =>
          c.id === countId ? { ...c, countedQty, variance, reason, status: 'Pending Review', updatedAt: nowIso() } : c
        ),
        activities: appendActivity(s.activities, s.roleId, 'Cycle Counts', 'Submitted count', `${cc.countNumber} submitted with variance ${variance >= 0 ? '+' : ''}${variance}.`, '/cycle-counts'),
      }));
      return { ok: true, id: countId };
    },

    reviewCycleCount: (countId, decision, reviewNote) => {
      const state = get();
      const cc = state.cycleCounts.find((c) => c.id === countId);
      if (!cc) return { ok: false, error: 'Cycle count not found.' };
      if (cc.status === 'Approved' || cc.status === 'Rejected') {
        return { ok: false, error: `Cycle count ${cc.countNumber} is already ${cc.status}.` };
      }
      if (!ROLES[state.roleId].permissions.canApproveCycleCount) {
        return { ok: false, error: 'Only a Warehouse Manager can approve or reject cycle count adjustments.' };
      }
      const ts = nowIso();
      commit((s) => {
        let lots = s.inventoryLots.map((l) => ({ ...l }));
        let ledger = s.ledger;
        let adjustmentApplied = false;

        if (decision === 'Approved' && cc.variance !== 0) {
          const idx = lots.findIndex(
            (l) => l.binId === cc.binId && l.skuId === cc.skuId && l.status === 'Available'
          );
          if (idx >= 0) {
            lots[idx].quantity = Math.max(0, lots[idx].quantity + cc.variance);
            lots[idx].updatedAt = ts;
          } else if (cc.variance > 0) {
            lots.push({
              id: genId('lot'),
              clientId: cc.clientId,
              skuId: cc.skuId,
              binId: cc.binId,
              lotNumber: cc.lotNumber,
              quantity: cc.variance,
              status: 'Available',
              receivedDate: todayIso(),
              updatedAt: ts,
            });
          }
          lots = lots.filter((l) => l.quantity > 0);
          adjustmentApplied = true;
          ledger = appendLedger(ledger, s.roleId, {
            action: 'ADJUST_APPROVE',
            clientId: cc.clientId,
            skuId: cc.skuId,
            lotNumber: cc.lotNumber,
            toBinId: cc.binId,
            quantityDelta: cc.variance,
            referenceType: 'CycleCount',
            referenceId: cc.id,
            referenceCode: cc.countNumber,
            note: `Approved adjustment (${cc.variance >= 0 ? '+' : ''}${cc.variance}). ${reviewNote || ''}`.trim(),
          });
        }

        return {
          inventoryLots: lots,
          ledger,
          cycleCounts: s.cycleCounts.map((c) =>
            c.id === countId
              ? {
                  ...c,
                  status: decision,
                  adjustmentApplied,
                  reviewer: ROLES[s.roleId].demoUserName,
                  reviewedAt: ts,
                  reviewNote,
                  updatedAt: ts,
                }
              : c
          ),
          activities: appendActivity(
            s.activities,
            s.roleId,
            'Cycle Counts',
            `Count ${decision.toLowerCase()}`,
            `${cc.countNumber} ${decision.toLowerCase()}${adjustmentApplied ? ` (stock adjusted ${cc.variance >= 0 ? '+' : ''}${cc.variance})` : ''}.`,
            '/cycle-counts'
          ),
        };
      });
      return { ok: true, id: countId };
    },

    createException: (input) => {
      const state = get();
      const id = genId('exc');
      const refId = nextRef('EXC', state.exceptions.length);
      const ts = nowIso();
      const exc: ExceptionRecord = { ...input, id, refId, createdAt: ts, updatedAt: ts };
      commit((s) => ({
        exceptions: [exc, ...s.exceptions],
        activities: appendActivity(s.activities, s.roleId, 'Exceptions', 'Logged exception', `${refId}: ${exc.type} (${exc.quantity} units).`, '/cycle-counts'),
      }));
      return { ok: true, id };
    },

    updateExceptionStatus: (id, status, resolutionNote) => {
      commit((s) => ({
        exceptions: s.exceptions.map((e) =>
          e.id === id ? { ...e, status, resolutionNote: resolutionNote ?? e.resolutionNote, updatedAt: nowIso() } : e
        ),
        activities: appendActivity(s.activities, s.roleId, 'Exceptions', `Status → ${status}`, `Updated exception status to ${status}.`, '/cycle-counts'),
      }));
      return { ok: true, id };
    },

    // ===== SETTINGS & DATA =====
    updateSettings: (patch) => {
      commit((s) => ({
        settings: { ...s.settings, ...patch },
        activities: appendActivity(s.activities, s.roleId, 'Settings', 'Updated settings', 'Saved workspace configuration changes.', '/settings'),
      }));
      return { ok: true };
    },

    restoreSnapshot: (snapshot) => {
      savePersistedState(snapshot);
      set({ ...snapshot });
      return { ok: true };
    },

    resetDemoData: () => {
      const seed = createSeedState();
      savePersistedState(seed);
      set({ ...seed });
      get().pushToast({
        type: 'info',
        title: 'Demo data reset',
        description: 'Workspace restored to the default synthetic dataset.',
      });
    },
  };
});
