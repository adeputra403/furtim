// CONTRACT_COUNT = 96 — 8 districts x 12 seeds; ranks Ghost / Shadow / Spotted, stars, and the ghosted counter the HUD chip reads
import { DISTRICTS } from '../world/districts.js';

export const CONTRACT_COUNT = 96;
export const DISTRICT_COUNT = 8;
export const SEEDS_PER_DISTRICT = 12;

// Contract n walks the gallery district by district: 12 seeds per district.
export function contractAt(n) {
  return { districtIdx: Math.floor(n / SEEDS_PER_DISTRICT), seed: n % SEEDS_PER_DISTRICT };
}

export function contractName(n) {
  const { districtIdx, seed } = contractAt(n);
  return `Contract ${n + 1} · ${DISTRICTS[districtIdx].name} ${seed + 1}`;
}

// Rank from the run: never spotted and a low peak is a Ghost.
export function rankFor({ alerts, peak, caught }) {
  if (caught) return 'CAUGHT';
  if (alerts === 0 && peak < 80) return 'GHOST';
  if (alerts === 0) return 'SHADOW';
  return 'SPOTTED';
}

export function starsFor({ rank, time, par, lootTaken, lootTotal }) {
  let stars = 1;
  if (lootTaken === lootTotal) stars++;
  if (rank === 'GHOST' || (rank === 'SHADOW' && time <= par)) stars++;
  return Math.min(3, stars);
}

export function makeProgress() {
  return { ghosted: new Set(), done: new Set(), current: 0 };
}

export function recordResult(progress, n, rank) {
  progress.done.add(n);
  if (rank === 'GHOST') progress.ghosted.add(n);
}
