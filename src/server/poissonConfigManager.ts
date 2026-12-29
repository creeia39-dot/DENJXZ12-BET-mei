import fs from 'fs';
import path from 'path';
import { PoissonAdvancedConfig } from '../types';

const DATA_DIR = path.join(process.cwd(), 'data');
const POISSON_CONFIG_FILE = path.join(DATA_DIR, 'poisson_config.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DEFAULT_SERVER_POISSON_CONFIG: PoissonAdvancedConfig = {
  shotsOnTargetWeight: 1.25,
  foulsWeight: 1.15,
  penaltySensitivity: 1.10,
  boxDominanceBoost: 0.85,
  updatedAt: new Date().toISOString(),
};

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return parseFloat(Math.max(min, Math.min(max, num)).toFixed(2));
}

export function sanitizePoissonServerConfig(raw: Partial<PoissonAdvancedConfig>): PoissonAdvancedConfig {
  return {
    shotsOnTargetWeight: clampNumber(
      raw.shotsOnTargetWeight,
      0,
      2.5,
      DEFAULT_SERVER_POISSON_CONFIG.shotsOnTargetWeight
    ),
    foulsWeight: clampNumber(
      raw.foulsWeight,
      0,
      2.5,
      DEFAULT_SERVER_POISSON_CONFIG.foulsWeight
    ),
    penaltySensitivity: clampNumber(
      raw.penaltySensitivity,
      0.5,
      2.0,
      DEFAULT_SERVER_POISSON_CONFIG.penaltySensitivity
    ),
    boxDominanceBoost: clampNumber(
      raw.boxDominanceBoost,
      0,
      1.5,
      DEFAULT_SERVER_POISSON_CONFIG.boxDominanceBoost
    ),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export function readPoissonConfig(): PoissonAdvancedConfig {
  try {
    if (fs.existsSync(POISSON_CONFIG_FILE)) {
      const raw = fs.readFileSync(POISSON_CONFIG_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return sanitizePoissonServerConfig(parsed);
    }
  } catch (e) {
    console.error('[PoissonConfigManager] Error reading poisson_config.json:', e);
  }
  savePoissonConfig(DEFAULT_SERVER_POISSON_CONFIG);
  return DEFAULT_SERVER_POISSON_CONFIG;
}

export function savePoissonConfig(update: Partial<PoissonAdvancedConfig>): PoissonAdvancedConfig {
  const current = fs.existsSync(POISSON_CONFIG_FILE)
    ? (() => {
        try {
          return JSON.parse(fs.readFileSync(POISSON_CONFIG_FILE, 'utf-8'));
        } catch {
          return DEFAULT_SERVER_POISSON_CONFIG;
        }
      })()
    : DEFAULT_SERVER_POISSON_CONFIG;

  const next = sanitizePoissonServerConfig({
    ...current,
    ...update,
    updatedAt: new Date().toISOString(),
  });

  try {
    fs.writeFileSync(POISSON_CONFIG_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch (e) {
    console.error('[PoissonConfigManager] Error writing poisson_config.json:', e);
  }

  return next;
}
