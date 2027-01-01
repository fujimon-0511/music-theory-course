import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MT = require(path.join(ROOT, 'assets', 'mt-core.js'));

function loadGame08Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '08-borrowed.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/08-borrowed.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/08-borrowed.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame08Logic, 'function');
  return sandbox.createGame08Logic(MT);
}

const logic = loadGame08Logic();

test('game-08 basic metadata and isDiatonicChord accuracy', () => {
  assert.equal(logic.LESSON_NN, '08');
  assert.equal(logic.TOTAL_ROUNDS, 10);
  assert.equal(logic.ROLE_DEFS.length, 8);
  assert.equal(logic.EASY_ROLE_IDS.length, 5);
  assert.equal(logic.MOD_TYPES.length, 6);

  // キー C のダイアトニック判定
  for (const ch of ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim', 'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5']) {
    assert.equal(logic.isDiatonicChord('C', ch), true, `${ch} はキー C のダイアトニック`);
  }
  for (const ch of ['Fm', 'Ab', 'Bb', 'Eb', 'D7', 'E7', 'A7', 'C7', 'Gm7']) {
    assert.equal(logic.isDiatonicChord('C', ch), false, `${ch} はキー C のノンダイアトニック`);
  }
});

test('game-08 every identify template in every hard key has exactly one non-diatonic chord', () => {
  const rng = MT.theory.makeRng(808);
  for (const key of [...logic.KEYS_HARD]) {
    for (const role of [...logic.ROLE_DEFS]) {
      for (let tplIdx = 0; tplIdx < role.templates.length; tplIdx++) {
        const round = logic.makeRound(0, rng, 'hard', {
          kind: 'identify',
          roleId: role.id,
          keyRoot: key,
          templateIdx: tplIdx
        });

        assert.equal(round.kind, 'identify');
        assert.equal(round.nonDiaCount, 1, `key=${key} role=${role.id} tpl=${tplIdx}`);

        const nonDia = round.chords.filter((c) => !c.isDiatonic);
        assert.equal(nonDia.length, 1);

        const step1Hits = [];
        for (let i = 0; i < round.chords.length; i++) {
          assert.ok(MT.theory.parseChord(round.chords[i].chord), `parseChord失敗: ${round.chords[i].chord}`);
          assert.ok(round.chords[i].notes.length >= 3, `chordNotes不足: ${round.chords[i].chord}`);
          if (logic.judgeStep1(round, i).ok) step1Hits.push(i);
        }
        assert.deepEqual([...step1Hits], [round.targetIndex], `key=${key} role=${role.id} tpl=${tplIdx}`);

        const optionValues = round.options.map((o) => o.value);
        assert.equal(new Set(optionValues).size, 4, '選択肢は4つ重複なし');
        const step2Hits = optionValues.filter((v) => logic.judgeStep2(round, v).ok);
        assert.deepEqual([...step2Hits], [role.id]);

        assert.equal(logic.judgeAnswer(round, { step1FirstOk: true, roleId: role.id }).ok, true);
        assert.equal(logic.judgeAnswer(round, { step1FirstOk: false, roleId: role.id }).ok, false);
        assert.equal(logic.judgeAnswer(round, { step1FirstOk: true, roleId: 'invalid' }).ok, false);
      }
    }
  }
});

test('game-08 modulation targets are distinct and every round has exactly one correct answer', () => {
  const rng = MT.theory.makeRng(2026);
  for (const fromKey of [...logic.KEYS_HARD]) {
    const keyIds = logic.MOD_TYPES.map((m) => logic.computeModTarget(fromKey, m.id).keyId);
    assert.equal(new Set(keyIds).size, logic.MOD_TYPES.length, `fromKey=${fromKey} で転調先が重複`);

    for (const mod of [...logic.MOD_TYPES]) {
      const round = logic.makeRound(1, rng, 'hard', {
        kind: 'modulation',
        modTypeId: mod.id,
        fromKey
      });

      assert.equal(round.kind, 'modulation');
      assert.equal(round.partA.length, 4);
      assert.equal(round.partB.length, 4);
      for (const ch of round.chords) {
        assert.ok(MT.theory.parseChord(ch.chord), `parseChord失敗: ${ch.chord}`);
        assert.ok(ch.notes.length >= 3, `chordNotes不足: ${ch.chord}`);
      }
      for (const ch of round.partA) {
        assert.equal(ch.isDiatonic, true, `partA は転調前キー ${fromKey} のダイアトニック: ${ch.chord}`);
      }

      const optionValues = round.options.map((o) => o.value);
      assert.equal(new Set(optionValues).size, 4, '転調の選択肢は4つ重複なし');
      const hits = optionValues.filter((v) => logic.judgeModulation(round, v).ok);
      assert.deepEqual([...hits], [round.toKeyId], `fromKey=${fromKey} mod=${mod.id}`);
      assert.equal(logic.judgeAnswer(round, round.toKeyId).ok, true);
      assert.equal(logic.judgeAnswer(round, 'invalid:major').ok, false);
      assert.ok(round.hint.includes(round.partB[3].chordPretty), 'ヒントに着地コードが含まれる');
    }
  }
});

test('game-08 makeDeck structure and coverage for all difficulties', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const easyDeck = logic.makeDeck('easy', logic.TOTAL_ROUNDS, MT.theory.makeRng(seed * 17));
    assert.equal(easyDeck.length, 10);
    assert.ok(easyDeck.every((d) => d.kind === 'identify' && d.keyRoot === 'C'));
    assert.equal(new Set(easyDeck.map((d) => d.roleId)).size, logic.EASY_ROLE_IDS.length);
    for (let i = 1; i < easyDeck.length; i++) {
      assert.notEqual(easyDeck[i].roleId, easyDeck[i - 1].roleId);
    }

    const normalDeck = logic.makeDeck('normal', logic.TOTAL_ROUNDS, MT.theory.makeRng(seed * 29));
    assert.equal(normalDeck.length, 10);
    assert.ok(normalDeck.every((d) => d.kind === 'identify' && logic.KEYS_NORMAL.includes(d.keyRoot)));
    assert.equal(new Set(normalDeck.map((d) => d.roleId)).size, logic.ALL_ROLE_IDS.length);
    for (let i = 1; i < normalDeck.length; i++) {
      assert.notEqual(normalDeck[i].roleId, normalDeck[i - 1].roleId);
    }

    const hardDeck = logic.makeDeck('hard', logic.TOTAL_ROUNDS, MT.theory.makeRng(seed * 41));
    assert.equal(hardDeck.length, 10);
    const idItems = hardDeck.filter((d) => d.kind === 'identify');
    const modItems = hardDeck.filter((d) => d.kind === 'modulation');
    assert.equal(idItems.length, 5);
    assert.equal(modItems.length, 5);
    assert.equal(new Set(modItems.map((d) => d.modTypeId)).size, 5);
  }
});

test('game-08 makeRound works standalone without deckItem', () => {
  const rng = MT.theory.makeRng(777);
  for (const diff of ['easy', 'normal', 'hard']) {
    const r0 = logic.makeRound(0, rng, diff);
    assert.equal(r0.kind, 'identify');
    assert.equal(r0.nonDiaCount, 1);
    assert.ok(logic.judgeStep1(r0, r0.targetIndex).ok);
    assert.ok(logic.judgeStep2(r0, r0.roleId).ok);
  }
  const rHardMod = logic.makeRound(1, rng, 'hard');
  assert.equal(rHardMod.kind, 'modulation');
  assert.ok(logic.judgeModulation(rHardMod, rHardMod.toKeyId).ok);
});
