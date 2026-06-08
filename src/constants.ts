/**
 * Países latinoamericanos y moneda solo para presentación (alineado con plantilla 5Coin).
 * Fuente única para selector en Configuración y para `currencyDisplay`.
 */
export interface CountryConfig {
  name: string;
  code: string;
  currency: string;
  symbol: string;
  locale: string;
}

export const LATAM_COUNTRIES = [
  { name: "Perú", code: "PE", currency: "PEN", symbol: "S/", locale: "es-PE" },
  { name: "México", code: "MX", currency: "MXN", symbol: "$", locale: "es-MX" },
  { name: "Argentina", code: "AR", currency: "ARS", symbol: "$", locale: "es-AR" },
  { name: "Colombia", code: "CO", currency: "COP", symbol: "$", locale: "es-CO" },
  { name: "Chile", code: "CL", currency: "CLP", symbol: "$", locale: "es-CL" },
  { name: "Ecuador", code: "EC", currency: "USD", symbol: "$", locale: "es-EC" },
  { name: "Bolivia", code: "BO", currency: "BOB", symbol: "Bs.", locale: "es-BO" },
  { name: "Paraguay", code: "PY", currency: "PYG", symbol: "₲", locale: "es-PY" },
  { name: "Uruguay", code: "UY", currency: "UYU", symbol: "$", locale: "es-UY" },
  { name: "Brasil", code: "BR", currency: "BRL", symbol: "R$", locale: "pt-BR" },
  { name: "Costa Rica", code: "CR", currency: "CRC", symbol: "₡", locale: "es-CR" },
  { name: "Panamá", code: "PA", currency: "USD", symbol: "$", locale: "es-PA" },
  { name: "Guatemala", code: "GT", currency: "GTQ", symbol: "Q", locale: "es-GT" },
  { name: "Honduras", code: "HN", currency: "HNL", symbol: "L", locale: "es-HN" },
  { name: "El Salvador", code: "SV", currency: "USD", symbol: "$", locale: "es-SV" },
  { name: "Nicaragua", code: "NI", currency: "NIO", symbol: "C$", locale: "es-NI" },
  { name: "Rep. Dominicana", code: "DO", currency: "DOP", symbol: "RD$", locale: "es-DO" },
  { name: "Puerto Rico", code: "PR", currency: "USD", symbol: "$", locale: "es-PR" },
  { name: "Venezuela", code: "VE", currency: "VES", symbol: "Bs.", locale: "es-VE" },
] as const;

export type DisplayCountryCode = (typeof LATAM_COUNTRIES)[number]["code"];
