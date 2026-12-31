const S = 173.7178, TAU = 0.5, DAY = 86400000;
// RD растёт за дни без игр
export function inflate({ rd, volatility }, since) {
  const t = Math.max(0, (Date.now() - new Date(since)) / DAY);
  return Math.min(350, Math.sqrt(rd ** 2 + (volatility * S) ** 2 * t));
}
export function update(p, o, score) {
  const mu = (p.rating - 1500) / S, phi = p.rd / S, muj = (o.rating - 1500) / S, phij = o.rd / S;
  const g = 1 / Math.sqrt(1 + 3 * phij ** 2 / Math.PI ** 2);
  const E = 1 / (1 + Math.exp(-g * (mu - muj)));
  const v = 1 / (g * g * E * (1 - E)), d = v * g * (score - E);
  const a = Math.log(p.volatility ** 2);
  const f = x => Math.exp(x) * (d * d - phi * phi - v - Math.exp(x)) / (2 * (phi * phi + v + Math.exp(x)) ** 2) - (x - a) / TAU ** 2;
  let A = a, B;
  if (d * d > phi * phi + v) B = Math.log(d * d - phi * phi - v);
  else { let k = 1; while (f(a - k * TAU) < 0) k++; B = a - k * TAU; }
  let fA = f(A), fB = f(B);
  while (Math.abs(B - A) > 1e-6) {
    const C = A + (A - B) * fA / (fB - fA), fC = f(C);
    if (fC * fB <= 0) { A = B; fA = fB; } else fA /= 2;
    B = C; fB = fC;
  }
  const volatility = Math.exp(A / 2);
  const phiNew = 1 / Math.sqrt(1 / (phi ** 2 + volatility ** 2) + 1 / v);
  return { rating: 1500 + S * (mu + phiNew ** 2 * g * (score - E)), rd: Math.min(350, S * phiNew), volatility };
}
