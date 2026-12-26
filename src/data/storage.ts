import { z } from 'zod';
import type { PersistedStateV1 } from '../domain/types';
import { createSeedState } from './seed';

export const STORAGE_KEY = 'leo_warehousex_state_v1';
export const PREFS_KEY = 'leo_warehousex_prefs_v1';

const persistedStateSchema = z.object({
  schemaVersion: z.literal(1),
  seededAt: z.string(),
  clients: z.array(z.object({ id: z.string(), alias: z.string() }).passthrough()),
  skus: z.array(z.object({ id: z.string(), clientId: z.string(), skuCode: z.string() }).passthrough()),
  warehouses: z.array(z.object({ id: z.string(), name: z.string(), code: z.string() }).passthrough()),
  bins: z.array(z.object({ id: z.string(), warehouseId: z.string(), binCode: z.string(), capacityUnits: z.number().nonnegative() }).passthrough()),
  inventoryLots: z.array(z.object({ id: z.string(), clientId: z.string(), skuId: z.string(), binId: z.string(), quantity: z.number().nonnegative() }).passthrough()),
  receipts: z.array(z.object({ id: z.string(), refId: z.string(), clientId: z.string() }).passthrough()),
  orders: z.array(z.object({ id: z.string(), refId: z.string(), clientId: z.string() }).passthrough()),
  pickTasks: z.array(z.object({ id: z.string(), orderId: z.string(), skuId: z.string() }).passthrough()),
  packManifests: z.array(z.object({ id: z.string(), orderId: z.string(), packId: z.string() }).passthrough()),
  cycleCounts: z.array(z.object({ id: z.string(), binId: z.string(), skuId: z.string() }).passthrough()),
  exceptions: z.array(z.object({ id: z.string(), refId: z.string(), clientId: z.string() }).passthrough()),
  ledger: z.array(z.object({ id: z.string(), action: z.string(), skuId: z.string() }).passthrough()),
  activities: z.array(z.object({ id: z.string(), summary: z.string() }).passthrough()),
  settings: z.object({ companyName: z.string(), currency: z.string() }).passthrough(),
});

export function validateStateSnapshot(data: unknown): {
  ok: boolean;
  errors: string[];
  state?: PersistedStateV1;
} {
  const parsed = persistedStateSchema.safeParse(data);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  const candidate = data as PersistedStateV1;
  const errors: string[] = [];

  const clientIds = new Set(candidate.clients.map((c) => c.id));
  const whIds = new Set(candidate.warehouses.map((w) => w.id));
  const skuIds = new Set(candidate.skus.map((s) => s.id));
  const binIds = new Set(candidate.bins.map((b) => b.id));

  for (const s of candidate.skus) {
    if (!clientIds.has(s.clientId)) {
      errors.push(`SKU ${s.skuCode} references missing clientId "${s.clientId}"`);
    }
  }
  for (const b of candidate.bins) {
    if (!whIds.has(b.warehouseId)) {
      errors.push(`Bin ${b.binCode} references missing warehouseId "${b.warehouseId}"`);
    }
  }
  for (const lot of candidate.inventoryLots) {
    if (!clientIds.has(lot.clientId)) errors.push(`Lot ${lot.id} missing clientId "${lot.clientId}"`);
    if (!skuIds.has(lot.skuId)) errors.push(`Lot ${lot.id} missing skuId "${lot.skuId}"`);
    if (!binIds.has(lot.binId)) errors.push(`Lot ${lot.id} missing binId "${lot.binId}"`);
  }

  if (errors.length > 0) {
    return { ok: false, errors: errors.slice(0, 10) };
  }
  return { ok: true, errors: [], state: candidate };
}

export function loadPersistedState(): PersistedStateV1 {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      savePersistedState(seed);
      return seed;
    }
    const json = JSON.parse(raw);
    const validated = validateStateSnapshot(json);
    if (validated.ok && validated.state) {
      return validated.state;
    }
    console.warn('Invalid stored state detected; falling back to seed.', validated.errors);
    const seed = createSeedState();
    savePersistedState(seed);
    return seed;
  } catch {
    const seed = createSeedState();
    savePersistedState(seed);
    return seed;
  }
}

export function savePersistedState(state: PersistedStateV1): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist state to localStorage:', err);
  }
}

export interface UiPrefs {
  theme: 'light' | 'dark';
  roleId: 'warehouse_manager' | 'receiving_clerk' | 'picker' | 'packer' | 'dispatch_lead' | 'client_account';
  sidebarCollapsed: boolean;
}

export function loadUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { theme: 'light', roleId: 'warehouse_manager', sidebarCollapsed: false };
    const parsed = JSON.parse(raw);
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      roleId: parsed.roleId || 'warehouse_manager',
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
    };
  } catch {
    return { theme: 'light', roleId: 'warehouse_manager', sidebarCollapsed: false };
  }
}

export function saveUiPrefs(prefs: UiPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors for prefs
  }
}
