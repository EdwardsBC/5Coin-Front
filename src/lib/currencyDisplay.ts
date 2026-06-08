/**
 * Moneda / locale solo para presentación (Intl). Los montos en API siguen siendo números sin conversión.
 */
import { LATAM_COUNTRIES, type DisplayCountryCode } from "../constants";

export type { DisplayCountryCode };

/** Alias histórico — misma lista que `LATAM_COUNTRIES` en `constants.ts`. */
export const LATAM_DISPLAY_OPTIONS = LATAM_COUNTRIES;

const byCode = Object.fromEntries(LATAM_COUNTRIES.map((o) => [o.code, o])) as Record<
  DisplayCountryCode,
  (typeof LATAM_COUNTRIES)[number]
>;

const DEFAULT_CODE: DisplayCountryCode = "PE";

let active = {
  locale: byCode[DEFAULT_CODE].locale,
  currency: byCode[DEFAULT_CODE].currency,
};

export function setCurrencyDisplayFromCountry(code: string | undefined | null): void {
  if (code && code in byCode) {
    const o = byCode[code as DisplayCountryCode];
    active = { locale: o.locale, currency: o.currency };
    return;
  }
  const o = byCode[DEFAULT_CODE];
  active = { locale: o.locale, currency: o.currency };
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat(active.locale, {
    style: "currency",
    currency: active.currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Símbolo o código corto para prefijos en inputs (S/, $, R$, etc.). */
export function getCurrencySymbol(): string {
  try {
    const parts = new Intl.NumberFormat(active.locale, {
      style: "currency",
      currency: active.currency,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(0);
    const sym = parts.find((p) => p.type === "currency")?.value;
    if (sym) return sym;
  } catch {
    /* ignore */
  }
  return active.currency;
}

export function isDisplayCountryCode(s: string): s is DisplayCountryCode {
  return s in byCode;
}
