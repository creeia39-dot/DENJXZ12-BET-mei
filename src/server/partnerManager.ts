import fs from 'fs';
import path from 'path';
import { PartnerConfig } from '../types';

const DATA_DIR = path.join(process.cwd(), 'data');
const PARTNER_FILE = path.join(DATA_DIR, 'partner_config.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DEFAULT_PARTNER_CONFIG: PartnerConfig = {
  partnerUserId: '...........',
  promoCode: 'DENJXZ12',
  minDeposit: '1 $',
  status: 'Actif',
  registrationUrl: 'https://1xbet.com',
  conditions:
    'Inscrivez-vous sur 1XBET avec le code partenaire DENJXZ12 et effectuez un dépôt minimum de 1 $ pour bénéficier des avantages partenaires.',
  updatedAt: new Date().toISOString(),
};

export function readPartnerConfig(): PartnerConfig {
  try {
    if (fs.existsSync(PARTNER_FILE)) {
      const raw = fs.readFileSync(PARTNER_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        partnerUserId:
          typeof parsed.partnerUserId === 'string' && parsed.partnerUserId.length > 0
            ? parsed.partnerUserId
            : DEFAULT_PARTNER_CONFIG.partnerUserId,
        promoCode:
          typeof parsed.promoCode === 'string' && parsed.promoCode.trim().length > 0
            ? parsed.promoCode.trim()
            : DEFAULT_PARTNER_CONFIG.promoCode,
        minDeposit:
          typeof parsed.minDeposit === 'string' && parsed.minDeposit.trim().length > 0
            ? parsed.minDeposit.trim()
            : DEFAULT_PARTNER_CONFIG.minDeposit,
        status:
          typeof parsed.status === 'string' && parsed.status.trim().length > 0
            ? parsed.status.trim()
            : DEFAULT_PARTNER_CONFIG.status,
        registrationUrl:
          typeof parsed.registrationUrl === 'string' && parsed.registrationUrl.trim().length > 0
            ? parsed.registrationUrl.trim()
            : DEFAULT_PARTNER_CONFIG.registrationUrl,
        conditions:
          typeof parsed.conditions === 'string'
            ? parsed.conditions
            : DEFAULT_PARTNER_CONFIG.conditions,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch (e) {
    console.error('[PartnerManager] Error reading partner_config.json:', e);
  }

  savePartnerConfig(DEFAULT_PARTNER_CONFIG);
  return DEFAULT_PARTNER_CONFIG;
}

export function savePartnerConfig(update: Partial<PartnerConfig>): PartnerConfig {
  const current = fs.existsSync(PARTNER_FILE)
    ? (() => {
        try {
          return JSON.parse(fs.readFileSync(PARTNER_FILE, 'utf-8'));
        } catch {
          return DEFAULT_PARTNER_CONFIG;
        }
      })()
    : DEFAULT_PARTNER_CONFIG;

  const next: PartnerConfig = {
    partnerUserId:
      update.partnerUserId !== undefined
        ? String(update.partnerUserId).trim() || DEFAULT_PARTNER_CONFIG.partnerUserId
        : current.partnerUserId || DEFAULT_PARTNER_CONFIG.partnerUserId,
    promoCode:
      update.promoCode !== undefined
        ? String(update.promoCode).trim().toUpperCase() || DEFAULT_PARTNER_CONFIG.promoCode
        : current.promoCode || DEFAULT_PARTNER_CONFIG.promoCode,
    minDeposit:
      update.minDeposit !== undefined
        ? String(update.minDeposit).trim() || DEFAULT_PARTNER_CONFIG.minDeposit
        : current.minDeposit || DEFAULT_PARTNER_CONFIG.minDeposit,
    status:
      update.status !== undefined
        ? String(update.status).trim() || DEFAULT_PARTNER_CONFIG.status
        : current.status || DEFAULT_PARTNER_CONFIG.status,
    registrationUrl:
      update.registrationUrl !== undefined
        ? String(update.registrationUrl).trim() || DEFAULT_PARTNER_CONFIG.registrationUrl
        : current.registrationUrl || DEFAULT_PARTNER_CONFIG.registrationUrl,
    conditions:
      update.conditions !== undefined
        ? String(update.conditions)
        : current.conditions ?? DEFAULT_PARTNER_CONFIG.conditions,
    updatedAt: new Date().toISOString(),
  };

  try {
    fs.writeFileSync(PARTNER_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch (e) {
    console.error('[PartnerManager] Error writing partner_config.json:', e);
  }

  return next;
}
