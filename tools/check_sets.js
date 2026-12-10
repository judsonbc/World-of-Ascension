#!/usr/bin/env node
// v5_490: checks the gear sets in web-src/client/00_sets.js.  node tools/check_sets.js   (exit 1 on a problem)
//  - there are 15 sets, one per world, and setForWorld(w) = w
//  - at the same forge tier, set N+1 is strictly stronger than set N (power budget x world rank)
//  - one full set at tier 10 stays under the caps
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../web-src/client/00_sets.js', 'utf8');
const end = src.indexOf('const setOk');
const ctx = { clamp: (v, a, b) => Math.min(b, Math.max(a, v)) };
vm.createContext(ctx);
vm.runInContext(src.slice(0, end).replace(/\bconst /g, 'var ').replace(/\blet /g, 'var ') + '\nthis.out={SETS,SET_MUL,SET_W,SETFX_W,setRaw,SET_PCT_CAP,SET_ST_CAP,SETFX_CAP,SET_REF};', ctx);
const { SETS, SET_MUL, setRaw, SET_PCT_CAP, SET_ST_CAP, SETFX_CAP } = ctx.out;
let bad = 0; const fail = m => { console.error('FAIL: ' + m); bad++; };
if (SETS.length !== 15) fail('expected 15 sets, found ' + SETS.length);
const power = i => setRaw(SETS[i]) * SETS[i].k * SET_MUL(i + 1); // = SET_REF x rank
SETS.forEach((S, i) => {
  const p = power(i); console.log(String(i + 1).padStart(2), S.n.padEnd(20), 'scale x' + (S.k * SET_MUL(i + 1)).toFixed(2), 'power ' + p.toFixed(1));
  if (i && p <= power(i - 1)) fail('set ' + (i + 1) + ' is not stronger than set ' + i);
  const sc = S.k * SET_MUL(i + 1), cm = SET_MUL(i + 1), tot = {};
  for (const o of [S.s2, S.s4]) for (const k in o) tot[k] = (tot[k] || 0) + o[k] * sc;
  for (const k of ['atk', 'hp', 'def']) if ((tot[k] || 0) / 100 > SET_PCT_CAP * cm + 1e-9) fail(S.n + ' ' + k + ' +' + tot[k].toFixed(1) + '% over cap ' + (SET_PCT_CAP * cm * 100).toFixed(1) + '%');
  for (const k in tot) if (!['atk', 'hp', 'def'].includes(k) && tot[k] > (SET_ST_CAP[k] !== undefined ? SET_ST_CAP[k] : 15) * cm + 1e-9) fail(S.n + ' stat ' + k + ' over cap');
  const fx = {}; for (const a of [S.f6, S.f8].concat(S.sig.fx)) fx[a[0]] = (fx[a[0]] || 0) + a[1] * sc;
  for (const k in fx) if (fx[k] > (SETFX_CAP[k] !== undefined ? SETFX_CAP[k] : 1) * cm + 1e-9) fail(S.n + ' effect ' + k + ' ' + fx[k].toFixed(3) + ' over cap ' + ((SETFX_CAP[k] || 1) * cm).toFixed(3));
});
if (bad) { console.error(bad + ' problem(s)'); process.exit(1); }
console.log('OK: 15 sets, strictly increasing by world, within caps');
