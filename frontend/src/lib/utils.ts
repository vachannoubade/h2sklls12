import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/**
 * Deterministically converts a user-entered INR string (e.g. "1250", "1,250.50")
 * into integer paise without binary floating-point rounding errors.
 * Returns null if empty, negative, or invalid (more than 2 decimal places).
 */
export function parseInrToPaise(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").replace(/₹/g, "").trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart, fracPart = ""] = cleaned.split(".");
  const rupees = Number.parseInt(wholePart, 10);
  const paise = Number.parseInt(fracPart.padEnd(2, "0"), 10);
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) {
    return null;
  }
  const total = rupees * 100 + paise;
  if (!Number.isSafeInteger(total) || total < 0 || total > 100_000_000_000) {
    return null;
  }
  return total;
}

export function paiseToInrInput(paise: number): string {
  if (!Number.isFinite(paise) || paise < 0) return "0";
  const whole = Math.trunc(paise / 100);
  const rem = Math.trunc(paise % 100);
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}
