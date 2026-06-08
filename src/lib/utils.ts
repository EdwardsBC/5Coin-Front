import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export { formatCurrency, getCurrencySymbol, setCurrencyDisplayFromCountry, LATAM_DISPLAY_OPTIONS } from "./currencyDisplay";
export type { DisplayCountryCode } from "./currencyDisplay";
export { LATAM_COUNTRIES, type CountryConfig } from "../constants";
