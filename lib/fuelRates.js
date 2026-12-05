/*
  Fuel rates for bills (Owner 5 Dec 2026). Pump prices in OMR per litre, VAT included.
  From 1 Dec 2026 diesel has two prices: with the National Diesel Subsidy Card (NSS) 0.258, without it (Normal) 0.444.
  Petrol for company cars: M91 (Regular) 0.229, M95 (Super) 0.239.
  Bills dated before RATE_FROM are not touched: no Rate, no Litres.
  Kept on the bill in company_docs.scan.rate ('NSS' | 'Normal' | 'M91' | 'M95').
  Monthly change: edit the numbers below (and fuel_rates in the database for diesel).
*/
export const RATE_FROM = '2026-12-01';

export const RATE_OPTS = {
  Diesel: [['NSS', 0.258, 'NSS card'], ['Normal', 0.444, 'Normal']],
  Petrol: [['M91', 0.229, 'M91 Regular'], ['M95', 0.239, 'M95 Super']]
};

export const rateApplies = (date) => !!date && String(date) >= RATE_FROM;
export const rateOptsFor = (fuel) => RATE_OPTS[fuel] || [];
export const rateValue = (fuel, key) => rateOptsFor(fuel).find((o) => o[0] === key)?.[1] ?? null;
export const rateText = (fuel, key) => {
  const o = rateOptsFor(fuel).find((x) => x[0] === key);
  return o ? `${o[2]} ${o[1].toFixed(3)}` : '';
};
/* litres = amount paid (with VAT) / price per litre */
export const litresOf = (total, fuel, key) => {
  const r = rateValue(fuel, key);
  return r && Number(total) > 0 ? Number(total) / r : null;
};
/* extra money paid because the diesel card was not used */
export const extraPaid = (total, fuel, key) => {
  if (fuel !== 'Diesel' || key !== 'Normal') return 0;
  const l = litresOf(total, fuel, key);
  return l ? l * (0.444 - 0.258) : 0;
};
/* guess the rate from a scanned unit price (e.g. 0.258 -> NSS) */
export function rateFromPrice(fuel, price) {
  const p = Number(price);
  if (!(p > 0)) return '';
  const hit = rateOptsFor(fuel).find((o) => Math.abs(o[1] - p) < 0.0015);
  return hit ? hit[0] : '';
}
