import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { GUIDES, SIZES, guideSVG, guidesFor } from '../app/js/guides.js';
import { attitude, advise, aimPoint, brighten, meterLight } from '../app/js/level.js';
import { coverCrop, editCrop, dragBox, turnBox, wholePicture } from '../app/js/geometry.js';
import { FILMS, mix, PARAMS } from '../app/js/looks.js';

const near = (a, b, e = .01) => assert.ok(Math.abs(a - b) < e, `${a} is not near ${b}`);
const guide = id => GUIDES.find(g => g.id === id);

test('every guide is complete and draws', () => {
  assert.equal(new Set(GUIDES.map(g => g.id)).size, GUIDES.length);
  for (const g of GUIDES) { assert.ok(SIZES[g.ratio] && g.tips.length === 3 && g.key, g.id); assert.doesNotMatch(guideSVG(g), /undefined|NaN/, g.id); }
  for (const m of ['food', 'people', 'scenery']) assert.ok(guidesFor(m).length >= 6);
});
test('phone angles', () => {
  near(attitude(90, 0).down, 0); near(attitude(0, 0).down, 90); near(attitude(48, 0).down, 42); near(attitude(100, 0).down, -10);
  assert.ok(attitude(80, 30).roll > 0, 'right side down is clockwise');
});
test('instructions', () => {
  const light = { mean: 120, middle: 120, edge: 120 }, say = (b, g, id, mode = 'food') => advise({ att: attitude(b, g), guide: guide(id), light, mode });
  assert.equal(say(1, 1, 'above').ok, true);
  assert.match(say(30, 0, 'above').text, /flat, 30°/);
  assert.match(say(78, 0, 'seat').text, /down 30°/);
  assert.match(say(28, 0, 'seat').text, /up 20°/);
  assert.match(say(80, 89, 'half', 'people').text, /Turn the phone left 10/);
  assert.match(advise({ att: null, guide: guide('half'), light: { mean: 120, middle: 50, edge: 160 }, mode: 'people' }).text, /behind them/);
  assert.equal(advise({ att: null, guide: guide('half'), light, mode: 'people' }).ok, false);
});
test('aim cross meets the centre only when lined up', () => {
  const at = (b, g, id) => aimPoint(attitude(b, g), guide(id));
  near(at(0, 0, 'above').y, 0); near(at(48, 0, 'seat').y, 0); near(at(90, 0, 'half').y, 0);
  assert.ok(at(80, 0, 'seat').y > 0, 'point further down: cross is below');
  assert.ok(at(30, 0, 'seat').y < 0, 'point further up: cross is above');
  assert.ok(at(10, 0, 'above').y > 0 && at(20, 0, 'seat').y < 0);
});
test('tap to set light', () => {
  assert.ok(meterLight(30) > .3 && meterLight(230) < -.3 && meterLight(40) > meterLight(80)); near(meterLight(120), 0); assert.equal(meterLight(0), .6);
  near(meterLight(120, { now: .4, ev: 2.5 }), .4);
  near(brighten({ mean: 50 }, 1).mean, 50 * 2 ** 1.3); assert.equal(brighten(null, 1), null);
});
test('crops keep their ratio and stay inside the photo', () => {
  const [, , w, h] = coverCrop(1080, 1920, 3 / 4, 2); near(w * 1080 / (h * 1920), 3 / 4);
  for (const angle of [-20, 0, 7, 20]) for (const turns of [0, 1]) for (const ratio of [0, 1, 16 / 9]) {
    const b = editCrop(3000, 4000, { angle, turns, ratio, zoom: 1.3, x: 1, y: -1 }); near(b.w / b.h, ratio || b.W / b.H);
    const a = angle * Math.PI / 180;
    for (const [sx, sy] of [[1, 1], [1, -1]]) {
      const x = sx * b.w / 2 * Math.cos(a) - sy * b.h / 2 * Math.sin(a), y = sx * b.w / 2 * Math.sin(a) + sy * b.h / 2 * Math.cos(a);
      assert.ok(Math.abs(b.x) + Math.abs(x) <= b.W / 2 + .01 && Math.abs(b.y) + Math.abs(y) <= b.H / 2 + .01);
    }
  }
});
test('free crop', () => {
  const e = { angle: 0, turns: 0, ratio: 0, zoom: 1, x: 0, y: 0, box: [.5, 0, .5, .25] }, b = editCrop(4000, 2000, e);
  near(b.w, 2000); near(b.h, 500); near(b.x, 1000); near(b.y, -750);
  for (const angle of [-20, 9, 20]) for (const turns of [0, 1]) for (const box of [[0, 0, .3, .2], [.7, .8, .3, .2], [0, 0, 1, 1]]) {
    const c = editCrop(3000, 4000, { ...e, angle, turns, box }), a = -angle * Math.PI / 180;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const x = sx * c.w / 2, y = sy * c.h / 2;
      assert.ok(Math.abs(c.x + x * Math.cos(a) - y * Math.sin(a)) <= c.W / 2 + .01 && Math.abs(c.y + x * Math.sin(a) + y * Math.cos(a)) <= c.H / 2 + .01, 'no empty corners');
    }
  }
  const eq = (a, b) => a.forEach((v, i) => near(v, b[i], 1e-9));
  eq(dragBox([.2, .2, .5, .5], { move: true }, 9, -9), [.5, 0, .5, .5]);
  eq(dragBox([.2, .2, .5, .5], { l: true, t: true }, -.1, .1), [.1, .3, .6, .4]);
  eq(dragBox([.2, .2, .5, .5], { r: true }, -9, 0), [.2, .2, .08, .5]);
  eq(turnBox(turnBox([.1, .2, .3, .4], true), false), [.1, .2, .3, .4]);
  assert.equal(wholePicture(e).box, null);
});
test('no guide comes first', () => { for (const m of ['food', 'people', 'scenery']) assert.equal(guidesFor(m)[0].id, 'none'); });
test('films give safe values', () => { for (const f of FILMS) for (const k of PARAMS) assert.ok(Number.isFinite(mix(f.id, 1, { grain: 1, fade: 1 })[k])); });
test('no secret key in the public config', () => {
  const key = readFileSync('app/js/config.js', 'utf8').match(/SUPABASE_KEY = '(.*)'/)[1];
  assert.doesNotMatch(key, /^sb_secret_/);
  if (key.startsWith('ey')) assert.notEqual(JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role, 'service_role');
});
test('offline list matches the files', () => {
  const sw = readFileSync('app/sw.js', 'utf8');
  for (const d of ['js', 'css', 'icons', 'fonts']) for (const f of readdirSync('app/' + d)) if (f !== 'OFL.txt') assert.ok(sw.includes(`${d}/${f}'`), `${d}/${f} is missing from sw.js`);
});
