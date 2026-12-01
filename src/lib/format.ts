import type { LedgerSettings } from "./validation";

export function formatCurrency(
  amount: number,
  format: LedgerSettings["currencyFormat"]
): string {
  if (format === "plain") {
    return `₹${Math.round(amount)}`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Converts a 6-digit hex color to an rgba string for subtle badge backgrounds.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(16, 185, 129, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
