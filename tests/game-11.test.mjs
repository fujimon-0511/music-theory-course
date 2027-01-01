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

function loadGame11Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '11-structure.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/11-structure.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/11-structure.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame11Logic, 'function');
  return sandbox.createGame11Logic(MT);
}

const logic = loadGame11Logic();

test('game-11 metadata, stages, and seconds math (4/4 & 3/4) are valid', () => {
  assert.equal(logic.LESSON_NN, '11');
  assert.ok(logic.STAGES.length >= 4 && logic.STAGES.length <= 6);
  assert.equal(logic.STAGES[logic.STAGES.length - 1].boss, true, '最後のステージはボス');
  assert.ok(logic.SECTIONS.length >= 8);

  // 4/4 拍子の秒数計算（240 / BPM × 小節数）
  assert.equal(logic.barSeconds(120, 4), 2);
  assert.equal(logic.barSeconds(160, 4), 1.5);
  assert.equal(logic.sectionSeconds(28, 120, 4), 56);
  assert.equal(logic.sectionSeconds(20, 160, 4), 30);
  assert.equal(logic.sectionSeconds(28, 128, 4), 52.5);
  assert.equal(logic.barSeconds(120, 3), 1.5);

  assert.equal(logic.formatSec(30), '30.0秒');
  assert.equal(logic.formatSec(176), '2分56秒');
  assert.equal(logic.formatSec(120), '2分00秒');
});

test('game-11 music theory: section chords, degrees, transposition, and chord tones are accurate', () => {
  // サビはキーCの王道進行（IVM7→V7→IIIm7→VIm = Fmaj7, G7, Em7, Am）
  const chorus = logic.getSection('chorus');
  assert.ok(chorus);
  assert.deepEqual([...chorus.chords], ['Fmaj7', 'G7', 'Em7', 'Am']);
  const chorusDegrees = chorus.chords.map((c) => MT.theory.chordToDegree('C', c));
  assert.deepEqual([...chorusDegrees], ['IVM7', 'V7', 'IIIm7', 'VIm']);

  // ラスサビはサビから全音上（+2半音、キーD）へ移調されている
  const last = logic.getSection('last');
  assert.ok(last);
  const expectedLast = chorus.chords.map((c) => MT.theory.transpose(c, 2, 'D'));
  assert.deepEqual([...last.chords], [...expectedLast]);
  const lastDegreesInD = last.chords.map((c) => MT.theory.chordToDegree('D', c));
  assert.deepEqual([...lastDegreesInD], ['IVM7', 'V7', 'IIIm7', 'VIm']);

  // 全セクションのコードが MT.theory で解析でき、3音以上の構成音を持つ
  for (const sec of logic.SECTIONS) {
    assert.ok(sec.chords.length > 0, `chords が空: ${sec.id}`);
    for (const ch of sec.chords) {
      const parsed = MT.theory.parseChord(ch);
      assert.ok(parsed, `不正コード: ${sec.id} ${ch}`);
      const notes = MT.theory.chordNotes(ch, { octave: sec.octave });
      assert.ok(notes.length >= 3, `構成音が3音未満: ${sec.id} ${ch}`);
    }
    const evs = logic.buildSectionClipEvents(sec.id, 0, 4);
    assert.ok(evs.length > 0, `音声イベントが空: ${sec.id}`);
  }
});

test('game-11 builder stages: decks, target lanes, drop judgment, and goal evaluation', () => {
  const builderStages = logic.STAGES.filter((s) => s.mode === 'builder');
  assert.ok(builderStages.length >= 3);

  for (const st of builderStages) {
    assert.ok(st.rounds && st.rounds.length >= 1);
    for (const round of st.rounds) {
      // 模範構成がゴール条件をすべて満たす
      const solSlots = round.slots.map((s) => ({ id: s.id, bars: s.bars }));
      const evalOk = logic.evaluateStageGoal(round, solSlots);
      assert.equal(evalOk.ok, true, `模範構成が不合格: ${st.id} ${round.title}`);

      // 空状態は不合格
      const emptySlots = round.slots.map(() => null);
      const evalEmpty = logic.evaluateStageGoal(round, emptySlots);
      assert.equal(evalEmpty.ok, false, `空構成が合格している: ${st.id}`);

      // デッキを順番に targetLane へ落とすと全カード正解＆構成完成
      const rng = MT.theory.makeRng(42);
      const deck = logic.makeBuilderDeck(round, rng);
      const placed = round.slots.map(() => null);
      assert.equal(deck.length, round.slots.length + (round.trashCards ? round.trashCards.length : 0));

      for (const card of deck) {
        const lane = logic.findTargetLane(card, round.slots, placed, round.hasTrash);
        const res = logic.judgeDrop(card, lane, round.slots, placed, round.hasTrash);
        assert.equal(res.ok, true, `正解レーンが不正解になった: ${st.id} ${card.id}`);
        if (!res.isTrash) {
          placed[lane] = { id: card.id, bars: card.bars };
        }
      }

      const afterEval = logic.evaluateStageGoal(round, placed);
      assert.equal(afterEval.ok, true, `全配置後にゴール未達: ${st.id}`);
    }
  }
});

test('game-11 boss stage: 30-second short starts with chorus and totals exactly 30.0s', () => {
  const boss = logic.STAGES.find((s) => s.boss);
  assert.ok(boss);
  for (const round of boss.rounds) {
    assert.equal(round.bpm, 160);
    const stats = logic.calcStructureStats(round.slots, round.bpm, 4);
    assert.equal(stats.firstId, 'chorus', 'ボスはサビ始まり');
    assert.equal(stats.totalBars, 20);
    assert.equal(stats.totalSec, 30);
  }
});

test('game-11 listen stage (find-chorus): song generation and timing judgment', () => {
  assert.ok(logic.CHORUS_QUIZZES.length >= 5);

  for (const quiz of logic.CHORUS_QUIZZES) {
    const normalSong = logic.buildChorusSong(quiz, { quick: false });
    assert.ok(normalSong.chorusStartBeat > 0, `サビ開始拍が正: ${quiz.id}`);
    assert.ok(normalSong.totalBeats > normalSong.chorusStartBeat);
    assert.ok(normalSong.events.length > 0);

    const quickSong = logic.buildChorusSong(quiz, { quick: true });
    assert.ok(quickSong.chorusStartBeat > 0);
    assert.ok(quickSong.totalBeats < normalSong.totalBeats, 'quick モードは短縮される');
  }

  // タイミング判定（offset 補正あり）
  const p = logic.judgeChorusTap(5.05, 5.0, 0.02);
  assert.equal(p.kind, 'perfect');
  const g = logic.judgeChorusTap(5.20, 5.0, 0);
  assert.equal(g.kind, 'good');
  const early = logic.judgeChorusTap(4.2, 5.0, 0);
  assert.equal(early.kind, 'miss');
  assert.equal(early.tooEarly, true);
  const late = logic.judgeChorusTap(5.8, 5.0, 0);
  assert.equal(late.kind, 'miss');
  assert.equal(late.tooLate, true);

  // 最大スコア計算
  assert.ok(logic.calcMaxScore(4) >= 300);
});
