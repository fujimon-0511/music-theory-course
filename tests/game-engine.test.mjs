import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MTG = require('../assets/mt-game.js');

test('KEYMAP, keyToMidi, midiToKeyLabel, and octave shift work accurately', () => {
  // 全17キー（C〜上のE）のマッピング確認
  assert.equal(MTG.KEYMAP.KeyA, 0);
  assert.equal(MTG.KEYMAP.KeyW, 1);
  assert.equal(MTG.KEYMAP.KeyS, 2);
  assert.equal(MTG.KEYMAP.KeyE, 3);
  assert.equal(MTG.KEYMAP.KeyD, 4);
  assert.equal(MTG.KEYMAP.KeyF, 5);
  assert.equal(MTG.KEYMAP.KeyT, 6);
  assert.equal(MTG.KEYMAP.KeyG, 7);
  assert.equal(MTG.KEYMAP.KeyY, 8);
  assert.equal(MTG.KEYMAP.KeyH, 9);
  assert.equal(MTG.KEYMAP.KeyU, 10);
  assert.equal(MTG.KEYMAP.KeyJ, 11);
  assert.equal(MTG.KEYMAP.KeyK, 12);
  assert.equal(MTG.KEYMAP.KeyO, 13);
  assert.equal(MTG.KEYMAP.KeyL, 14);
  assert.equal(MTG.KEYMAP.KeyP, 15);
  assert.equal(MTG.KEYMAP.Semicolon, 16);

  // keyToMidi（既定 baseMidi=60 とカスタム baseMidi）
  assert.equal(MTG.keyToMidi('KeyA'), 60);
  assert.equal(MTG.keyToMidi('KeyW', 60), 61);
  assert.equal(MTG.keyToMidi('KeyK', 60), 72);
  assert.equal(MTG.keyToMidi('Semicolon', 60), 76);
  assert.equal(MTG.keyToMidi('KeyA', 48), 48);
  assert.equal(MTG.keyToMidi('KeyG', 48), 55);
  assert.equal(MTG.keyToMidi('KeyZ', 60), null);
  assert.equal(MTG.keyToMidi('Space', 60), null);
  assert.equal(MTG.keyToMidi('', 60), null);

  // midiToKeyLabel（範囲内と範囲外）
  assert.equal(MTG.midiToKeyLabel(60, 60), 'A');
  assert.equal(MTG.midiToKeyLabel(61, 60), 'W');
  assert.equal(MTG.midiToKeyLabel(72, 60), 'K');
  assert.equal(MTG.midiToKeyLabel(76, 60), ';');
  assert.equal(MTG.midiToKeyLabel(59, 60), '');
  assert.equal(MTG.midiToKeyLabel(77, 60), '');
  assert.equal(MTG.midiToKeyLabel(48, 48), 'A');

  // オクターブ移動（KeyZ / KeyX と範囲制限）
  assert.equal(MTG.shiftOctave(60, 'KeyZ', { min: 48, max: 72 }), 48);
  assert.equal(MTG.shiftOctave(48, 'KeyZ', { min: 48, max: 72 }), 48);
  assert.equal(MTG.shiftOctave(60, 'KeyX', { min: 48, max: 72 }), 72);
  assert.equal(MTG.shiftOctave(72, 'KeyX', { min: 48, max: 72 }), 72);
  assert.equal(MTG.shiftOctave(60, 'KeyA', { min: 48, max: 72 }), 60);
});

test('judgeTiming enforces perfect, good, and miss boundaries', () => {
  // 既定窓: perfect=0.05, good=0.12
  assert.equal(MTG.judgeTiming(0), 'perfect');
  assert.equal(MTG.judgeTiming(0.05), 'perfect');
  assert.equal(MTG.judgeTiming(-0.05), 'perfect');
  assert.equal(MTG.judgeTiming(0.0501), 'good');
  assert.equal(MTG.judgeTiming(-0.0501), 'good');
  assert.equal(MTG.judgeTiming(0.12), 'good');
  assert.equal(MTG.judgeTiming(-0.12), 'good');
  assert.equal(MTG.judgeTiming(0.1201), 'miss');
  assert.equal(MTG.judgeTiming(-0.1201), 'miss');
  assert.equal(MTG.judgeTiming(NaN), 'miss');

  // カスタム窓
  const win = { perfect: 0.03, good: 0.08 };
  assert.equal(MTG.judgeTiming(0.03, win), 'perfect');
  assert.equal(MTG.judgeTiming(0.04, win), 'good');
  assert.equal(MTG.judgeTiming(0.08, win), 'good');
  assert.equal(MTG.judgeTiming(0.09, win), 'miss');
});

test('matchTap selects nearest unjudged note in matching lane with offset', () => {
  const n0 = { t: 1.00, lane: 0, judged: false };
  const n1 = { t: 1.10, lane: 0, judged: false };
  const n2 = { t: 1.08, lane: 1, judged: false };
  const n3 = { t: 1.02, lane: 0, judged: true };
  const notes = [n0, n1, n2, n3];

  // 最寄り選択（1.07 は n0(0.07差) より n1(0.03差) が近い。n3 は judged なので除外、n2 はレーン違い）
  assert.equal(MTG.matchTap(notes, 1.07, { lane: 0 }), n1);

  // レーン違い：lane 1 なら n2 を返す
  assert.equal(MTG.matchTap(notes, 1.07, { lane: 1 }), n2);
  assert.equal(MTG.matchTap(notes, 1.07, { lane: 2 }), null);

  // 判定済み除外：n1 を judged にすると n0 が選ばれる
  n1.judged = true;
  assert.equal(MTG.matchTap(notes, 1.07, { lane: 0 }), n0);

  // offsetSec 補正：tapTime - offsetSec で判定（1.15 - 0.05 = 1.10 → n0 と 0.10 差でヒット）
  assert.equal(MTG.matchTap([n0], 1.15, { lane: 0, offsetSec: 0 }), null);
  assert.equal(MTG.matchTap([n0], 1.15, { lane: 0, offsetSec: 0.05 }), n0);

  // 空打ち：判定窓の外なら null
  assert.equal(MTG.matchTap([n0], 0.50, { lane: 0 }), null);
  assert.equal(MTG.matchTap([n0], 1.25, { lane: 0 }), null);
});

test('createScore calculates combo multiplier, lives, bonus, and game over', () => {
  const sc = MTG.createScore({ lives: 3 });
  assert.deepEqual(sc.state(), {
    score: 0,
    combo: 0,
    maxCombo: 0,
    lives: 3,
    hits: { perfect: 0, good: 0, ok: 0, miss: 0 },
    over: false
  });

  // 1回目 combo=0 → ×1.0
  assert.equal(sc.hit('perfect'), 100);
  // 2回目 combo=1 → round(60 * 1.02) = 61
  assert.equal(sc.hit('good'), 61);
  // 3回目 combo=2 → round(80 * 1.04) = 83
  assert.equal(sc.hit('ok'), 83);

  let st = sc.state();
  assert.equal(st.score, 244);
  assert.equal(st.combo, 3);
  assert.equal(st.maxCombo, 3);
  assert.deepEqual(st.hits, { perfect: 1, good: 1, ok: 1, miss: 0 });

  // bonus 加算
  sc.bonus(50);
  assert.equal(sc.state().score, 294);

  // miss でコンボ 0、ライフ −1
  sc.miss();
  st = sc.state();
  assert.equal(st.combo, 0);
  assert.equal(st.maxCombo, 3);
  assert.equal(st.lives, 2);
  assert.equal(st.over, false);

  // ライフ 0 で over: true
  sc.miss();
  sc.miss();
  st = sc.state();
  assert.equal(st.lives, 0);
  assert.equal(st.over, true);
  assert.equal(st.hits.miss, 3);

  // コンボ倍率上限（combo >= 50 で ×2.0）
  const sc2 = MTG.createScore({ lives: 3 });
  for (let i = 0; i < 50; i++) sc2.hit('perfect');
  assert.equal(sc2.state().combo, 50);
  assert.equal(sc2.hit('perfect'), 200); // ×2.0
  assert.equal(sc2.hit('perfect'), 200); // 51コンボでも上限 ×2.0
  assert.equal(sc2.hit('ok'), 160);
  assert.equal(sc2.hit('good'), 120);
});

test('createScore supports HP gauge mode with damage, heal, clamping, and game over', () => {
  const sc = MTG.createScore({ hp: 100, missDamage: 10, healPerfect: 2, healGood: 1 });
  let st = sc.state();
  assert.equal(st.hp, 100);
  assert.equal(st.over, false);

  // 最大値 100 を超えて回復しない
  sc.hit('perfect');
  assert.equal(sc.state().hp, 100);

  // miss で missDamage 分減り、コンボがリセットされる
  sc.miss();
  st = sc.state();
  assert.equal(st.hp, 90);
  assert.equal(st.combo, 0);
  assert.equal(st.over, false);

  // perfect / good で回復
  sc.hit('perfect');
  assert.equal(sc.state().hp, 92);
  sc.hit('good');
  assert.equal(sc.state().hp, 93);

  // 0 で over、0 未満にはならない
  for (let i = 0; i < 10; i++) sc.miss();
  st = sc.state();
  assert.equal(st.hp, 0);
  assert.equal(st.over, true);

  // over 後は hit で復活しない
  sc.hit('perfect');
  assert.equal(sc.state().hp, 0);
  assert.equal(sc.state().over, true);

  // カスタム初期値・ダメージ・回復量
  const sc2 = MTG.createScore({ hp: 50, missDamage: 25, healPerfect: 5, healGood: 2 });
  assert.equal(sc2.state().hp, 50);
  sc2.miss();
  assert.equal(sc2.state().hp, 25);
  assert.equal(sc2.state().over, false);
  sc2.hit('perfect');
  assert.equal(sc2.state().hp, 30);
  sc2.hit('good');
  assert.equal(sc2.state().hp, 32);
  sc2.miss();
  sc2.miss();
  assert.equal(sc2.state().hp, 0);
  assert.equal(sc2.state().over, true);

  // デフォルト値とオブジェクト形式の指定
  const sc3 = MTG.createScore({ hp: 100 });
  sc3.miss();
  assert.equal(sc3.state().hp, 90);
  sc3.hit('perfect');
  assert.equal(sc3.state().hp, 92);
  sc3.hit('good');
  assert.equal(sc3.state().hp, 93);

  const sc4 = MTG.createScore({ hp: { hp: 80, maxHp: 100, missDamage: 20, healPerfect: 5, healGood: 2 } });
  assert.equal(sc4.state().hp, 80);
  sc4.miss();
  assert.equal(sc4.state().hp, 60);
  sc4.hit('perfect');
  assert.equal(sc4.state().hp, 65);
  sc4.hit('good');
  assert.equal(sc4.state().hp, 67);
});

test('stars enforces game-over and percentage thresholds', () => {
  assert.equal(MTG.stars(1000, 1000, true), 0); // over なら常に 0
  assert.equal(MTG.stars(950, 1000, false), 3);
  assert.equal(MTG.stars(949, 1000, false), 2);
  assert.equal(MTG.stars(850, 1000, false), 2);
  assert.equal(MTG.stars(849, 1000, false), 1);
  assert.equal(MTG.stars(700, 1000, false), 1);
  assert.equal(MTG.stars(699, 1000, false), 0);
  assert.equal(MTG.stars(0, 1000, false), 0);
  assert.equal(MTG.stars(500, 0, false), 0);
});

test('stageStore keeps best results in memory and enforces unlock conditions', () => {
  MTG.stageStore.reset();
  const stages = [{ id: 's1' }, { id: 's2' }, { id: 's3' }];

  // 初期状態：idx 0 のみ開放
  assert.equal(MTG.stageStore.isUnlocked('01', stages, 0), true);
  assert.equal(MTG.stageStore.isUnlocked('01', stages, 1), false);
  assert.equal(MTG.stageStore.isUnlocked('01', stages, 2), false);

  // ★0 で保存しても次ステージは開放されない
  const r0 = MTG.stageStore.save('01', 's1', 0, 500);
  assert.deepEqual(r0, { newHi: true, newStars: false });
  assert.equal(MTG.stageStore.isUnlocked('01', stages, 1), false);

  // ★2, 900 で保存 → 次ステージ開放
  const r1 = MTG.stageStore.save('01', 's1', 2, 900);
  assert.deepEqual(r1, { newHi: true, newStars: true });
  assert.equal(MTG.stageStore.isUnlocked('01', stages, 1), true);
  assert.equal(MTG.stageStore.isUnlocked('01', stages, 2), false);

  // 低いスコア・星では上書きされない（よい方だけ残す）
  const r2 = MTG.stageStore.save('01', 's1', 1, 750);
  assert.deepEqual(r2, { newHi: false, newStars: false });
  assert.deepEqual(MTG.stageStore.get('01').s1, { stars: 2, hi: 900 });

  // スコアだけ更新、星は維持
  const r3 = MTG.stageStore.save('01', 's1', 1, 950);
  assert.deepEqual(r3, { newHi: true, newStars: false });
  assert.deepEqual(MTG.stageStore.get('01').s1, { stars: 2, hi: 950 });

  // 星だけ更新、スコアは維持
  const r4 = MTG.stageStore.save('01', 's1', 3, 880);
  assert.deepEqual(r4, { newHi: false, newStars: true });
  assert.deepEqual(MTG.stageStore.get('01').s1, { stars: 3, hi: 950 });

  MTG.stageStore.reset();
});

test('settings persists in memory and clamps offsetMs and volume', () => {
  MTG.settings.reset();
  assert.deepEqual(MTG.settings.get(), { offsetMs: 0, keyLabels: true, volume: 0.8 });

  const s1 = MTG.settings.set({ offsetMs: 350, keyLabels: false, volume: 1.5 });
  assert.deepEqual(s1, { offsetMs: 200, keyLabels: false, volume: 1 });

  const s2 = MTG.settings.set({ offsetMs: -500, volume: -0.2 });
  assert.deepEqual(s2, { offsetMs: -200, keyLabels: false, volume: 0 });

  assert.equal(typeof MTG.now(), 'number');
  assert.ok(MTG.now() >= 0);

  MTG.settings.reset();
});
