import { describe, it, expect } from 'vitest';
import {
  isSkuUniqueForClient,
  canPlaceInBin,
  getAllocatableLots,
  calculateCycleCountVariance,
  calculateOrderFillRatePct,
  calculateStockAccuracyPct,
} from '../rules';
import { createSeedState } from '../../data/seed';
import { validateStateSnapshot } from '../../data/storage';

describe('LEO WarehouseX domain rules', () => {
  it('enforces unique SKU per client while allowing same code for another client', () => {
    const seed = createSeedState();
    expect(isSkuUniqueForClient(seed.skus, 'cli-kaveri', 'KAV-PWR-65W')).toBe(false);
    expect(isSkuUniqueForClient(seed.skus, 'cli-kaveri', 'kav-pwr-65w')).toBe(false);
    expect(isSkuUniqueForClient(seed.skus, 'cli-madurai', 'KAV-PWR-65W')).toBe(true);
    expect(isSkuUniqueForClient(seed.skus, 'cli-kaveri', 'KAV-PWR-65W', 'sku-kav-01')).toBe(true);
  });

  it('blocks putaway when bin capacity is exceeded and blockOverCapacity is enabled', () => {
    const seed = createSeedState();
    const bin = seed.bins.find((b) => b.id === 'bin-maa-b02')!;
    const blocked = canPlaceInBin(bin, 240, 20, 'ESD / Electronics', true);
    expect(blocked.allowed).toBe(false);
    expect(blocked.error).toContain('Capacity exceeded');

    const warned = canPlaceInBin(bin, 240, 20, 'ESD / Electronics', false);
    expect(warned.allowed).toBe(true);
    expect(warned.warning).toBeTruthy();
  });

  it('isolates allocatable lots strictly by client and excludes quarantine/hold bins', () => {
    const seed = createSeedState();
    const kaveriLots = getAllocatableLots(seed.inventoryLots, seed.bins, 'cli-kaveri', 'sku-kav-03');
    expect(kaveriLots.length).toBeGreaterThan(0);
    expect(kaveriLots.every((l) => l.clientId === 'cli-kaveri' && l.status === 'Available')).toBe(true);
    expect(kaveriLots.some((l) => l.binId === 'bin-maa-q01')).toBe(false);

    // Cross-client request must return zero lots
    const crossClient = getAllocatableLots(seed.inventoryLots, seed.bins, 'cli-madurai', 'sku-kav-03');
    expect(crossClient.length).toBe(0);
  });

  it('calculates cycle count variance, order fill rate, and stock accuracy accurately', () => {
    expect(calculateCycleCountVariance(42, 40)).toBe(-2);
    expect(calculateCycleCountVariance(260, 262)).toBe(2);
    expect(calculateOrderFillRatePct(100, 75)).toBe(75);
    expect(calculateOrderFillRatePct(0, 0)).toBe(100);
    expect(
      calculateStockAccuracyPct([
        { systemQty: 100, countedQty: 98, status: 'Approved' },
        { systemQty: 100, countedQty: 100, status: 'Approved' },
      ])
    ).toBe(99);
  });

  it('validates seed state snapshot and rejects corrupted foreign keys', () => {
    const seed = createSeedState();
    expect(validateStateSnapshot(seed).ok).toBe(true);

    const broken = structuredClone(seed);
    broken.skus[0].clientId = 'cli-nonexistent';
    const res = validateStateSnapshot(broken);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes('missing clientId'))).toBe(true);
  });
});
