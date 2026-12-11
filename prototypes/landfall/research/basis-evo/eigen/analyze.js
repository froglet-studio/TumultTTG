/* Eigen body plans: principal components of creature outlines, as eigenfaces are of faces.
   node analyze.js  -> eigen-data.js (what the page loads) and a summary on stdout.

   An outline is a closed curve z(t) = sum_n c_n e^{int}, traced at constant speed, centred and scaled to unit RMS
   radius. Its coefficients for 1 <= |n| <= N, as 4N real numbers, are its point in shape space. Start points are
   matched by generalised Procrustes on the cyclic shift alone (creatures already face right and stand upright).
   PCA of the training creatures gives an orthonormal basis of that 4N-dimensional band, ordered by variance:
   the first few are the eigen body plans. Because it is only a rotation of the Fourier band, eigen modes for
   |n| <= N plus circles for |n| > N are an orthonormal basis of every closed curve: completeness costs nothing. */
'use strict';
const C = require('./creatures.js');
const fs = require('fs');
const TAU = Math.PI * 2, S = 512, N = 32, D = 4 * N, PER = 30, TRAIN = 24, KEEP = 40;

/* full DFT of S samples: c[n] for n in [-S/2+1, S/2], as Map-like arrays indexed n + S/2 */
function dft(pts) {
  const re = new Float64Array(S), im = new Float64Array(S);
  for (let k = 0; k < S; k++) {
    const n = k - S / 2 + 1;
    let sr = 0, si = 0;
    for (let j = 0; j < S; j++) { const t = (-n * TAU * j) / S, c = Math.cos(t), s = Math.sin(t); sr += pts[j][0] * c - pts[j][1] * s; si += pts[j][0] * s + pts[j][1] * c; }
    re[k] = sr / S; im[k] = si / S;
  }
  return { re, im };
}
const ix = (n) => n + S / 2 - 1;
/* in-band vector: for n = -N..-1, 1..N: [re, im] */
function band(F) { const v = new Float64Array(D); let p = 0; for (let n = -N; n <= N; n++) { if (!n) continue; v[p++] = F.re[ix(n)]; v[p++] = F.im[ix(n)]; } return v; }
function bandN(p) { const q = p >> 1; return q < N ? q - N : q - N + 1; } // harmonic of vector slot p
function shift(v, phi) { // start point moved by phi: c_n -> c_n e^{i n phi}
  const o = new Float64Array(D);
  for (let p = 0; p < D; p += 2) { const n = bandN(p), c = Math.cos(n * phi), s = Math.sin(n * phi); o[p] = v[p] * c - v[p + 1] * s; o[p + 1] = v[p] * s + v[p + 1] * c; }
  return o;
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/* ---------- corpus */
const items = [];
for (const plan of C.PLANS) for (let seed = 0; seed < PER; seed++) {
  let pts = C.outline(C.make(plan, seed), S);
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p[0]; cy += p[1]; }
  cx /= S; cy /= S;
  let r2 = 0;
  for (const p of pts) { p[0] -= cx; p[1] -= cy; r2 += p[0] ** 2 + p[1] ** 2; }
  const k = 1 / Math.sqrt(r2 / S);
  for (const p of pts) { p[0] *= k; p[1] *= k; }
  // first guess at the start: the frontmost point (nose, beak, claw)
  let s0 = 0;
  pts.forEach((p, j) => { if (p[0] > pts[s0][0]) s0 = j; });
  pts = pts.slice(s0).concat(pts.slice(0, s0));
  const F = dft(pts);
  let tot = 0, inb = 0;
  for (let n = -S / 2 + 1; n <= S / 2; n++) { if (!n) continue; const e = F.re[ix(n)] ** 2 + F.im[ix(n)] ** 2; tot += e; if (Math.abs(n) <= N) inb += e; }
  items.push({ plan, seed, train: seed < TRAIN, F, v: band(F), out: tot - inb, tot });
}
/* ---------- start-point Procrustes: align every creature's start to the running mean */
const PHI = 256;
let mean = new Float64Array(D);
for (let it = 0; it < 8; it++) {
  mean = new Float64Array(D);
  const tr = items.filter((x) => x.train);
  for (const x of tr) for (let i = 0; i < D; i++) mean[i] += x.v[i] / tr.length;
  let moved = 0;
  for (const x of items) {
    let best = -1e9, bp = 0;
    for (let k = 0; k < PHI; k++) { const phi = (TAU * k) / PHI, d = dot(shift(x.v, phi), mean); if (d > best) { best = d; bp = phi; } }
    if (bp) { x.v = shift(x.v, bp); x.phi = (x.phi || 0) + bp; moved++; }
  }
  if (!moved) break;
}
mean = new Float64Array(D);
const tr = items.filter((x) => x.train), te = items.filter((x) => !x.train);
for (const x of tr) for (let i = 0; i < D; i++) mean[i] += x.v[i] / tr.length;

/* ---------- PCA (cyclic Jacobi on the D x D covariance) */
const Cv = Array.from({ length: D }, () => new Float64Array(D));
for (const x of tr) { const d = x.v.map((v, i) => v - mean[i]); for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) Cv[i][j] += (d[i] * d[j]) / (tr.length - 1); }
function jacobi(A) {
  const n = A.length, V = Array.from({ length: n }, (_, i) => { const r = new Float64Array(n); r[i] = 1; return r; });
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-15) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  const ev = A.map((r, i) => r[i]), ord = ev.map((_, i) => i).sort((a, b) => ev[b] - ev[a]);
  return { val: ord.map((i) => ev[i]), vec: ord.map((i) => Float64Array.from(V.map((r) => r[i]))) };
}
const { val, vec } = jacobi(Cv.map((r) => Float64Array.from(r)));
// sign convention: each mode's largest entry positive
for (const u of vec) { let m = 0; for (let i = 0; i < D; i++) if (Math.abs(u[i]) > Math.abs(u[m])) m = i; if (u[m] < 0) for (let i = 0; i < D; i++) u[i] = -u[i]; }
const totVar = val.reduce((a, b) => a + Math.max(0, b), 0);

/* ---------- compaction on held-out creatures: relative error (outlines have unit RMS radius) */
const Ks = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64];
function eigenErr(x, K) {
  const d = x.v.map((v, i) => v - mean[i]);
  let e = dot(d, d);
  for (let k = 0; k < K; k++) { const w = dot(d, vec[k]); e -= w * w; }
  return Math.sqrt(Math.max(0, e) + x.out);
}
function allNums(x, base) { // every real Fourier number of x minus base (in band), squared
  const sh = x.phi || 0, nums = [];
  for (let n = -S / 2 + 1; n <= S / 2; n++) {
    if (!n) continue;
    const c = Math.cos(n * sh), s = Math.sin(n * sh);
    let r = x.F.re[ix(n)] * c - x.F.im[ix(n)] * s, i = x.F.re[ix(n)] * s + x.F.im[ix(n)] * c;
    if (base && Math.abs(n) <= N) { const p = 2 * (n < 0 ? n + N : n + N - 1); r -= base[p]; i -= base[p + 1]; }
    nums.push(r * r, i * i);
  }
  return nums.sort((a, b) => b - a);
}
function fourierErr(x, K, base) { const s = allNums(x, base); let e = 0; for (let i = K; i < s.length; i++) e += s[i]; return Math.sqrt(e); }
function eigenBest(x, K) { // the K largest eigen coefficients of this creature, not the first K
  const d = x.v.map((v, i) => v - mean[i]), w = vec.map((u) => dot(d, u) ** 2).sort((a, b) => b - a);
  let e = dot(d, d); for (let k = 0; k < K; k++) e -= w[k];
  return Math.sqrt(Math.max(0, e) + x.out);
}
function lowpass(x, K) { // Fourier's first K numbers in order of frequency
  const h = Math.floor(K / 4); let e = 0;
  for (let n = -S / 2 + 1; n <= S / 2; n++) if (n && Math.abs(n) > h) e += x.F.re[ix(n)] ** 2 + x.F.im[ix(n)] ** 2;
  return Math.sqrt(e);
}
/* one PCA per body plan (a mixture of PCAs): the plan is a label, its own modes do the rest */
const perPlan = {};
for (const p of C.PLANS) {
  const xs = tr.filter((x) => x.plan === p), m = new Float64Array(D);
  for (const x of xs) for (let i = 0; i < D; i++) m[i] += x.v[i] / xs.length;
  const A = Array.from({ length: D }, () => new Float64Array(D));
  for (const x of xs) { const d = x.v.map((v, i) => v - m[i]); for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) A[i][j] += d[i] * d[j]; }
  perPlan[p] = { m, ...jacobi(A) };
}
/* pooled within-plan PCA: one set of shared modes on top of each plan's own mean ("give the crab a longer neck") */
const Wc = Array.from({ length: D }, () => new Float64Array(D));
for (const x of tr) { const m = perPlan[x.plan].m, d = x.v.map((v, i) => v - m[i]); for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) Wc[i][j] += (d[i] * d[j]) / (tr.length - C.PLANS.length); }
const pooled = jacobi(Wc);
for (const u of pooled.vec) { let m = 0; for (let i = 0; i < D; i++) if (Math.abs(u[i]) > Math.abs(u[m])) m = i; if (u[m] < 0) for (let i = 0; i < D; i++) u[i] = -u[i]; }
function pooledErr(x, K) {
  return Math.min(...C.PLANS.map((p) => { const d = x.v.map((v, i) => v - perPlan[p].m[i]); let e = dot(d, d); for (let k = 0; k < K; k++) { const w = dot(d, pooled.vec[k]); e -= w * w; } return Math.sqrt(Math.max(0, e) + x.out); }));
}
function planErr(x, K, p) { const P = perPlan[p], d = x.v.map((v, i) => v - P.m[i]); let e = dot(d, d); for (let k = 0; k < K; k++) { const w = dot(d, P.vec[k]); e -= w * w; } return Math.sqrt(Math.max(0, e) + x.out); }
function mixErr(x, K) { return Math.min(...C.PLANS.map((p) => planErr(x, K, p))); }
const avg = (f) => te.reduce((a, x) => a + f(x), 0) / te.length;
const curves = Ks.map((K) => ({ K, eigen: avg((x) => eigenErr(x, K)), best: avg((x) => eigenBest(x, K)), low: avg((x) => lowpass(x, K)), mix: avg((x) => mixErr(x, K)), pool: avg((x) => pooledErr(x, K)), fourier: avg((x) => fourierErr(x, K)), meanFourier: avg((x) => fourierErr(x, K, mean)) }));
const bandFloor = avg((x) => Math.sqrt(x.out));

/* ---------- certificate: sum_{|m|>=2} |a_m| over min |a_1 +- a_-1| */
function cert(v) {
  const g = (n) => { const p = 2 * (n < 0 ? n + N : n + N - 1); return [v[p], v[p + 1]]; };
  const a1 = g(1), am = g(-1), D0 = Math.min(Math.hypot(a1[0] + am[0], a1[1] + am[1]), Math.hypot(a1[0] - am[0], a1[1] - am[1]));
  let T = 0;
  for (let n = -N; n <= N; n++) if (Math.abs(n) >= 2) T += Math.hypot(...g(n));
  return T / D0;
}
const certs = items.map((x) => cert(x.v)).sort((a, b) => a - b);

/* ---------- per-plan centroids in eigen space (for "closest body plan") */
const coord = (x, K) => { const d = x.v.map((v, i) => v - mean[i]); return vec.slice(0, K).map((u) => dot(d, u)); };
const plans = {};
for (const p of C.PLANS) { const xs = tr.filter((x) => x.plan === p).map((x) => coord(x, 8)); plans[p] = xs[0].map((_, k) => xs.reduce((a, c) => a + c[k], 0) / xs.length); }

/* ---------- report */
console.log('creatures', items.length, 'train', tr.length, 'held out', te.length, 'band |n| <=', N, '(', D, 'numbers ), band floor', bandFloor.toFixed(4));
console.log('variance explained, first 12:', val.slice(0, 12).map((v) => ((100 * v) / totVar).toFixed(1)).join(' '));
let cum = 0; const cumv = val.map((v) => (cum += Math.max(0, v)) / totVar);
console.log('cumulative at 4/8/12/16/24:', [4, 8, 12, 16, 24].map((k) => (100 * cumv[k - 1]).toFixed(1)).join(' '));
console.log('held-out error  K   eigen  eig-best  mixture  pooled  fourier-best  lowpass  mean+fourier');
for (const c of curves) console.log(String(c.K).padStart(17), ...[c.eigen, c.best, c.mix, c.pool, c.fourier, c.low, c.meanFourier].map((v) => v.toFixed(3).padStart(9)));
console.log('certificate of the mean', cert(mean).toFixed(3), '; corpus quartiles', [0.1, 0.25, 0.5, 0.75].map((q) => certs[Math.floor(q * certs.length)].toFixed(2)).join(' '));

/* ---------- eigen-data.js */
const r4 = (a) => [...a].map((v) => +v.toFixed(4));
const show = items.filter((x) => x.seed % 3 === 0 || !x.train).filter((x, i, A) => A.filter((y) => y.plan === x.plan).indexOf(x) < 12);
const out = {
  N, D, plans: C.PLANS, mean: r4(mean), sigma: val.slice(0, KEEP).map((v) => +Math.sqrt(v).toFixed(4)), varFrac: val.slice(0, KEEP).map((v) => +(v / totVar).toFixed(4)),
  modes: vec.slice(0, KEEP).map(r4), curves: curves.map((c) => ({ K: c.K, e: +c.eigen.toFixed(4), b: +c.best.toFixed(4), x: +c.mix.toFixed(4), pl: +c.pool.toFixed(4), f: +c.fourier.toFixed(4), l: +c.low.toFixed(4), mf: +c.meanFourier.toFixed(4) })), bandFloor: +bandFloor.toFixed(4),
  planCentroids: Object.fromEntries(Object.entries(plans).map(([k, v]) => [k, v.map((x) => +x.toFixed(3))])),
  corpus: show.map((x) => ({ p: x.plan, h: !x.train, w: coord(x, KEEP).map((v) => +v.toFixed(3)) })),
  certMean: +cert(mean).toFixed(4), certQuartiles: [0.1, 0.25, 0.5, 0.75].map((q) => +certs[Math.floor(q * certs.length)].toFixed(3)),
  planMeans: Object.fromEntries(C.PLANS.map((p) => [p, r4(perPlan[p].m)])), pooled: pooled.vec.slice(0, 16).map(r4), pooledSigma: pooled.val.slice(0, 16).map((v) => +Math.sqrt(v).toFixed(4)),
  pooledFrac: pooled.val.slice(0, 16).map((v) => +(v / pooled.val.reduce((a, b) => a + Math.max(0, b), 0)).toFixed(4)),
  counts: { all: items.length, train: tr.length, test: te.length },
};
fs.writeFileSync(__dirname + '/eigen-data.js', '/* written by analyze.js */\nvar EIG = ' + JSON.stringify(out) + ';\n');
console.log('wrote eigen-data.js', (fs.statSync(__dirname + '/eigen-data.js').size / 1024).toFixed(0), 'KB');
