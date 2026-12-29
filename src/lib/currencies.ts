// The currencies offered in the picker. The visitor's own is added if it isn't here.
const COMMON = ["USD", "AED", "AUD", "BDT", "BRL", "CAD", "CHF", "CNY", "EGP", "EUR", "GBP", "GHS", "HKD", "IDR", "INR", "JPY", "KES", "KRW", "MYR", "NGN", "PHP", "PKR", "SAR", "SGD", "THB", "TRY", "TWD", "VND", "ZAR"];

/** Picker choices, named in the visitor's own language. */
export function currencyOptions(current: string): { value: string; label: string }[] {
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames(undefined, { type: "currency" }); } catch {}
  return [...new Set([current, ...COMMON])].filter(Boolean).map((code) => {
    const name = names?.of(code);
    return { value: code, label: name && name !== code ? `${code} · ${name}` : code };
  });
}
