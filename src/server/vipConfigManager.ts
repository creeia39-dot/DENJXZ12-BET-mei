import fs from 'fs';
import path from 'path';
import { VipCampaignConfig } from '../types';
import {
  DEFAULT_VIP_CAMPAIGN_CONFIG,
  normalizeVipCampaignConfig,
  isScheduledReactivationReached,
  computeEffectiveVipPlans,
} from '../utils/vipPricing';

const DATA_DIR = path.join(process.cwd(), 'data');
const VIP_CONFIG_FILE = path.join(DATA_DIR, 'vip_config.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function writeVipConfigAtomic(config: VipCampaignConfig): void {
  const tempPath = `${VIP_CONFIG_FILE}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(config, null, 2), 'utf-8');
    fs.renameSync(tempPath, VIP_CONFIG_FILE);
  } catch (err) {
    console.error('[VipConfigManager] Error saving vip_config.json:', err);
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // ignore cleanup failure
    }
  }
}

export function readRawVipConfig(): VipCampaignConfig {
  try {
    if (fs.existsSync(VIP_CONFIG_FILE)) {
      const raw = fs.readFileSync(VIP_CONFIG_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return normalizeVipCampaignConfig(parsed);
    }
  } catch (err) {
    console.error('[VipConfigManager] Error reading vip_config.json:', err);
  }

  const initial: VipCampaignConfig = {
    ...DEFAULT_VIP_CAMPAIGN_CONFIG,
    updatedAt: new Date().toISOString(),
  };
  writeVipConfigAtomic(initial);
  return initial;
}

/**
 * Lit la configuration VIP active et applique automatiquement la réactivation
 * si la date programmée est atteinte (fuseau Africa/Abidjan).
 */
export function getEffectiveVipConfig(nowMs: number = Date.now()): VipCampaignConfig {
  const current = readRawVipConfig();
  if (isScheduledReactivationReached(current, nowMs)) {
    const reactivated: VipCampaignConfig = normalizeVipCampaignConfig({
      ...current,
      subscriptionsEnabled: true,
      autoReactivateEnabled: false,
      reactivatedAt: new Date(nowMs).toISOString(),
      updatedAt: new Date(nowMs).toISOString(),
    });
    writeVipConfigAtomic(reactivated);
    console.log(
      `[VIP Auto-Reactivation] Abonnements VIP réactivés automatiquement à ${reactivated.reactivatedAt}.`
    );
    return reactivated;
  }
  return current;
}

export function updateVipConfig(update: Partial<VipCampaignConfig>): VipCampaignConfig {
  const current = readRawVipConfig();

  const merged: Partial<VipCampaignConfig> = {
    ...current,
    ...update,
    christmasPromo: {
      enabled: false,
      title: '',
      badgeText: '',
      description: '',
    },
    reopeningAnnouncement: {
      enabled: false,
      title: '',
      message: '',
    },
    plans: Array.isArray(update.plans) && update.plans.length > 0 ? update.plans : current.plans,
    updatedAt: new Date().toISOString(),
  };

  if (update.subscriptionsEnabled === true && !current.subscriptionsEnabled) {
    merged.reactivatedAt = new Date().toISOString();
  }
  if (update.subscriptionsEnabled === false) {
    merged.reactivatedAt = null;
  }

  const normalized = normalizeVipCampaignConfig(merged);
  writeVipConfigAtomic(normalized);
  return normalized;
}

export function buildPublicVipPayload(nowMs: number = Date.now()) {
  const config = getEffectiveVipConfig(nowMs);
  const effectivePlans = computeEffectiveVipPlans(config);
  return {
    config,
    effectivePlans,
    subscriptionsEnabled: config.subscriptionsEnabled,
    serverTime: new Date(nowMs).toISOString(),
  };
}
