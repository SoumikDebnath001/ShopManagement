// Indian Rupee formatting, e.g. 1234.5 → "₹1,234.50".
export const formatMoney = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const roundMoney = (n: number) => Math.round(n * 100) / 100;

/** Most ₹ discount allowed on a line: the product's max-discount % of price × qty. */
export const lineMaxDiscount = (price: number, qty: number, pct: number | undefined) =>
  roundMoney((price * qty * (pct || 0)) / 100);
