import type {
  PersistedStateV1,
  Sku,
  InventoryStatus,
  BinLocation,
} from './types';
import {
  getBinOccupiedQty,
  getBinOccupancyPct,
  calculateOrderFillRatePct,
  calculateStockAccuracyPct,
} from './rules';

export interface SkuStockBreakdown {
  available: number;
  reserved: number;
  quarantine: number;
  damaged: number;
  returned: number;
  totalOnHand: number;
  isLowStock: boolean;
}

export function getSkuStockBreakdown(
  state: PersistedStateV1,
  sku: Sku
): SkuStockBreakdown {
  const byStatus: Record<InventoryStatus, number> = {
    Available: 0,
    Reserved: 0,
    Quarantine: 0,
    Damaged: 0,
    Returned: 0,
  };
  for (const lot of state.inventoryLots) {
    if (lot.skuId === sku.id && lot.clientId === sku.clientId) {
      byStatus[lot.status] += lot.quantity;
    }
  }
  const totalOnHand =
    byStatus.Available +
    byStatus.Reserved +
    byStatus.Quarantine +
    byStatus.Damaged +
    byStatus.Returned;
  return {
    available: byStatus.Available,
    reserved: byStatus.Reserved,
    quarantine: byStatus.Quarantine,
    damaged: byStatus.Damaged,
    returned: byStatus.Returned,
    totalOnHand,
    isLowStock: sku.active && !sku.archived && byStatus.Available < sku.stockThreshold,
  };
}

export interface BinSummary {
  bin: BinLocation;
  occupiedQty: number;
  occupancyPct: number;
  lotCount: number;
  isWarning: boolean;
  isOverCapacity: boolean;
}

export function getBinSummaries(
  state: PersistedStateV1,
  warehouseId?: string
): BinSummary[] {
  const bins = warehouseId
    ? state.bins.filter((b) => b.warehouseId === warehouseId)
    : state.bins;
  return bins.map((bin) => {
    const lots = state.inventoryLots.filter((l) => l.binId === bin.id && l.quantity > 0);
    const occupiedQty = getBinOccupiedQty(state.inventoryLots, bin.id);
    const occupancyPct = getBinOccupancyPct(bin, occupiedQty);
    return {
      bin,
      occupiedQty,
      occupancyPct,
      lotCount: lots.length,
      isWarning: occupancyPct >= 85 && occupancyPct <= 100,
      isOverCapacity: occupancyPct > 100,
    };
  });
}

export interface DashboardMetrics {
  stockAccuracyPct: number;
  receivingBacklogCount: number;
  receivingBacklogUnits: number;
  pickCompletedCount: number;
  pickTotalCount: number;
  pickProgressPct: number;
  orderFillRatePct: number;
  openOrdersCount: number;
  backorderedOrdersCount: number;
  locationOccupancyPct: number;
  totalOccupiedUnits: number;
  totalCapacityUnits: number;
  openExceptionsCount: number;
  pendingCycleCountApprovals: number;
  lowStockSkuCount: number;
  dispatchedOrdersCount: number;
  totalInventoryValueInr: number;
}

export function getDashboardMetrics(
  state: PersistedStateV1,
  filter?: { warehouseId?: string; clientId?: string }
): DashboardMetrics {
  const wh = filter?.warehouseId;
  const cl = filter?.clientId;

  const counts = state.cycleCounts.filter(
    (c) => (!wh || c.warehouseId === wh) && (!cl || c.clientId === cl)
  );
  const stockAccuracyPct = calculateStockAccuracyPct(counts);

  const receipts = state.receipts.filter(
    (r) =>
      !r.archived &&
      (!wh || r.warehouseId === wh) &&
      (!cl || r.clientId === cl)
  );
  const backlogReceipts = receipts.filter(
    (r) => r.status === 'Expected' || r.status === 'Receiving' || r.status === 'Staged'
  );
  const receivingBacklogUnits = backlogReceipts.reduce(
    (sum, r) =>
      sum +
      r.lines.reduce(
        (ls, l) => ls + Math.max(0, l.expectedQty - (r.status === 'Staged' ? 0 : l.receivedQty)),
        0
      ),
    0
  );

  const orders = state.orders.filter(
    (o) =>
      !o.archived &&
      o.status !== 'Cancelled' &&
      (!wh || o.warehouseId === wh) &&
      (!cl || o.clientId === cl)
  );
  const totalRequested = orders.reduce(
    (s, o) => s + o.lines.reduce((ls, l) => ls + l.requestedQty, 0),
    0
  );
  const totalAllocated = orders.reduce(
    (s, o) => s + o.lines.reduce((ls, l) => ls + l.allocatedQty, 0),
    0
  );
  const orderFillRatePct = calculateOrderFillRatePct(totalRequested, totalAllocated);
  const openOrdersCount = orders.filter(
    (o) => o.status !== 'Dispatched' && o.status !== 'Draft'
  ).length;
  const backorderedOrdersCount = orders.filter((o) => o.status === 'Backordered').length;
  const dispatchedOrdersCount = orders.filter((o) => o.status === 'Dispatched').length;

  const orderIdSet = new Set(orders.map((o) => o.id));
  const picks = state.pickTasks.filter(
    (p) =>
      p.status !== 'Cancelled' &&
      (!cl || p.clientId === cl) &&
      (!wh || orderIdSet.has(p.orderId))
  );
  const pickCompletedCount = picks.filter(
    (p) => p.status === 'Picked' || p.status === 'Packed' || p.status === 'Dispatched'
  ).length;
  const pickTotalCount = picks.length;
  const pickProgressPct =
    pickTotalCount === 0 ? 100 : Math.round((pickCompletedCount / pickTotalCount) * 1000) / 10;

  const bins = state.bins.filter((b) => !wh || b.warehouseId === wh);
  const storageBins = bins.filter((b) => !b.isStagingBin);
  const totalCapacityUnits = storageBins.reduce((s, b) => s + b.capacityUnits, 0);
  const storageBinIds = new Set(storageBins.map((b) => b.id));
  const totalOccupiedUnits = state.inventoryLots
    .filter((l) => storageBinIds.has(l.binId) && (!cl || l.clientId === cl))
    .reduce((s, l) => s + l.quantity, 0);
  const locationOccupancyPct =
    totalCapacityUnits === 0
      ? 0
      : Math.round((totalOccupiedUnits / totalCapacityUnits) * 1000) / 10;

  const openExceptionsCount = state.exceptions.filter(
    (e) =>
      (e.status === 'Open' || e.status === 'Investigating') &&
      (!cl || e.clientId === cl)
  ).length;

  const pendingCycleCountApprovals = counts.filter(
    (c) => c.status === 'Pending Review'
  ).length;

  const skus = state.skus.filter(
    (s) => s.active && !s.archived && (!cl || s.clientId === cl)
  );
  const lowStockSkuCount = skus.filter(
    (s) => getSkuStockBreakdown(state, s).isLowStock
  ).length;

  const skuValueMap = new Map(state.skus.map((s) => [s.id, s.unitValueInr]));
  const totalInventoryValueInr = state.inventoryLots
    .filter((l) => (!cl || l.clientId === cl))
    .reduce((sum, l) => sum + l.quantity * (skuValueMap.get(l.skuId) ?? 0), 0);

  return {
    stockAccuracyPct,
    receivingBacklogCount: backlogReceipts.length,
    receivingBacklogUnits,
    pickCompletedCount,
    pickTotalCount,
    pickProgressPct,
    orderFillRatePct,
    openOrdersCount,
    backorderedOrdersCount,
    locationOccupancyPct,
    totalOccupiedUnits,
    totalCapacityUnits,
    openExceptionsCount,
    pendingCycleCountApprovals,
    lowStockSkuCount,
    dispatchedOrdersCount,
    totalInventoryValueInr,
  };
}

export function getWarehouseHierarchyTree(
  state: PersistedStateV1,
  warehouseId?: string
) {
  const warehouses = warehouseId
    ? state.warehouses.filter((w) => w.id === warehouseId)
    : state.warehouses;

  return warehouses.map((wh) => {
    const whBins = state.bins.filter((b) => b.warehouseId === wh.id);
    const zoneMap = new Map<string, BinLocation[]>();
    for (const b of whBins) {
      const arr = zoneMap.get(b.zone) ?? [];
      arr.push(b);
      zoneMap.set(b.zone, arr);
    }

    const zones = Array.from(zoneMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([zoneName, zoneBins]) => {
        const aisleMap = new Map<string, BinLocation[]>();
        for (const b of zoneBins) {
          const arr = aisleMap.get(b.aisle) ?? [];
          arr.push(b);
          aisleMap.set(b.aisle, arr);
        }

        const aisles = Array.from(aisleMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([aisleName, aisleBins]) => {
            const rackMap = new Map<string, BinLocation[]>();
            for (const b of aisleBins) {
              const arr = rackMap.get(b.rack) ?? [];
              arr.push(b);
              rackMap.set(b.rack, arr);
            }
            const racks = Array.from(rackMap.entries())
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([rackName, rackBins]) => ({
                name: rackName,
                bins: rackBins.map((bin) => {
                  const occupied = getBinOccupiedQty(state.inventoryLots, bin.id);
                  return {
                    bin,
                    occupiedQty: occupied,
                    occupancyPct: getBinOccupancyPct(bin, occupied),
                  };
                }),
              }));
            return { name: aisleName, racks };
          });

        const capacity = zoneBins.reduce((s, b) => s + b.capacityUnits, 0);
        const occupied = zoneBins.reduce(
          (s, b) => s + getBinOccupiedQty(state.inventoryLots, b.id),
          0
        );
        return {
          name: zoneName,
          capacity,
          occupied,
          occupancyPct: capacity > 0 ? Math.round((occupied / capacity) * 1000) / 10 : 0,
          aisles,
        };
      });

    const capacity = whBins.reduce((s, b) => s + b.capacityUnits, 0);
    const occupied = whBins.reduce(
      (s, b) => s + getBinOccupiedQty(state.inventoryLots, b.id),
      0
    );
    return {
      warehouse: wh,
      capacity,
      occupied,
      occupancyPct: capacity > 0 ? Math.round((occupied / capacity) * 1000) / 10 : 0,
      zones,
    };
  });
}
