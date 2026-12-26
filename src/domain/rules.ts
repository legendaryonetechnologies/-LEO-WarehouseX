import type {
  BinLocation,
  InventoryLot,
  Sku,
  HandlingCategory,
} from './types';

export function isSkuUniqueForClient(
  skus: Sku[],
  clientId: string,
  skuCode: string,
  excludeSkuId?: string
): boolean {
  const normalized = skuCode.trim().toUpperCase();
  return !skus.some(
    (s) =>
      s.id !== excludeSkuId &&
      s.clientId === clientId &&
      s.skuCode.trim().toUpperCase() === normalized
  );
}

export function getBinOccupiedQty(inventoryLots: InventoryLot[], binId: string): number {
  return inventoryLots
    .filter((l) => l.binId === binId && l.quantity > 0)
    .reduce((sum, l) => sum + l.quantity, 0);
}

export function getBinOccupancyPct(bin: BinLocation, occupiedQty: number): number {
  if (bin.capacityUnits <= 0) return 0;
  return Math.round((occupiedQty / bin.capacityUnits) * 1000) / 10;
}

export function canPlaceInBin(
  bin: BinLocation,
  currentOccupied: number,
  addQty: number,
  itemCategory: HandlingCategory | undefined,
  blockOverCapacity: boolean
): { allowed: boolean; warning?: string; error?: string } {
  if (bin.status === 'Maintenance') {
    return { allowed: false, error: `Bin ${bin.binCode} is under maintenance.` };
  }
  if (bin.status === 'Hold' && !bin.isQuarantineBin) {
    return { allowed: false, error: `Bin ${bin.binCode} is currently on Hold.` };
  }
  if (
    itemCategory &&
    bin.allowedCategory !== 'Any' &&
    bin.allowedCategory !== itemCategory &&
    !bin.isStagingBin &&
    !bin.isQuarantineBin
  ) {
    return {
      allowed: true,
      warning: `Bin ${bin.binCode} prefers "${bin.allowedCategory}" items (got "${itemCategory}").`,
    };
  }
  const projected = currentOccupied + addQty;
  if (projected > bin.capacityUnits) {
    const msg = `Capacity exceeded for ${bin.binCode}: ${projected} / ${bin.capacityUnits} units.`;
    if (blockOverCapacity) {
      return { allowed: false, error: msg };
    }
    return { allowed: true, warning: msg };
  }
  if (projected >= bin.capacityUnits * 0.9) {
    return {
      allowed: true,
      warning: `Bin ${bin.binCode} will be at ${Math.round((projected / bin.capacityUnits) * 100)}% capacity.`,
    };
  }
  return { allowed: true };
}

/**
 * Strictly returns only Available, non-quarantined, non-damaged lots belonging to the exact client and SKU.
 * Enforces cross-client isolation.
 */
export function getAllocatableLots(
  inventoryLots: InventoryLot[],
  bins: BinLocation[],
  clientId: string,
  skuId: string
): InventoryLot[] {
  const binMap = new Map(bins.map((b) => [b.id, b]));
  return inventoryLots
    .filter((l) => {
      if (l.clientId !== clientId) return false;
      if (l.skuId !== skuId) return false;
      if (l.status !== 'Available') return false;
      if (l.quantity <= 0) return false;
      const bin = binMap.get(l.binId);
      if (bin && (bin.isQuarantineBin || bin.status === 'Hold' || bin.status === 'Maintenance')) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.receivedDate.localeCompare(b.receivedDate)); // FIFO
}

export function calculateCycleCountVariance(systemQty: number, countedQty: number): number {
  return countedQty - systemQty;
}

export function calculateOrderFillRatePct(totalRequested: number, totalAllocated: number): number {
  if (totalRequested <= 0) return 100;
  return Math.round((totalAllocated / totalRequested) * 1000) / 10;
}

export function calculateStockAccuracyPct(
  counts: Array<{ systemQty: number; countedQty: number; status: string }>
): number {
  const evaluated = counts.filter((c) =>
    c.status === 'Approved' || c.status === 'Pending Review' || c.status === 'Counted'
  );
  if (evaluated.length === 0) return 100;
  const totalSystem = evaluated.reduce((s, c) => s + Math.max(0, c.systemQty), 0);
  if (totalSystem === 0) return 100;
  const totalAbsVariance = evaluated.reduce(
    (s, c) => s + Math.abs(c.countedQty - c.systemQty),
    0
  );
  const accuracy = Math.max(0, 1 - totalAbsVariance / totalSystem) * 100;
  return Math.round(accuracy * 10) / 10;
}
