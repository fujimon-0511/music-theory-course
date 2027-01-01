/* mt-core.js - 作曲・編曲のための音楽理論講座 共通ライブラリ (UMD) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MT = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* =========================================================
   * LESSONS (全14回・SPEC 2 の表に準拠)
   * ========================================================= */
  var LESSONS = [
    { id: 1,  nn: '01', slug: 'notes',        title: '音名・鍵盤・オクターブ',                 game: '鍵盤ハンター',           goal: '鍵盤上で音名を見つけ、オクターブ・半音／全音・♯♭を説明できる' },
    { id: 2,  nn: '02', slug: 'rhythm',       title: 'リズム・拍子・BPM',                      game: 'リズムタップ',           goal: '拍・小節・拍子（4/4, 3/4, 6/8）・音符の長さ・BPM・シンコペーションがわかる' },
    { id: 3,  nn: '03', slug: 'intervals',    title: '音程（インターバル）',                   game: '音程スナイパー',         goal: '長短の音程を半音数で数え、聞いて大まかに区別できる' },
    { id: 4,  nn: '04', slug: 'scales',       title: 'スケールとキー',                         game: 'スケールビルダー',       goal: 'メジャー／マイナースケールを作れ、キーと調号の関係がわかる' },
    { id: 5,  nn: '05', slug: 'chords',       title: 'コード（三和音・セブンス）',             game: 'コードクラフト',         goal: '三和音・セブンスの仕組みがわかり、構成音を作れる' },
    { id: 6,  nn: '06', slug: 'diatonic',     title: 'ダイアトニックコードと度数',             game: '度数カードバトル',       goal: 'ダイアトニックコードを度数で言え、キーが変わっても置き換えられる' },
    { id: 7,  nn: '07', slug: 'progressions', title: '定番コード進行',                         game: '進行あてクイズ',         goal: '定番進行の度数と雰囲気を知り、自分の曲に使える' },
    { id: 8,  nn: '08', slug: 'borrowed',     title: '借用和音・セカンダリードミナント・転調', game: '借りものコードをさがせ', goal: 'ダイアトニック外のコードの役割（借用・セカンダリードミナント）と転調の種類がわかる' },
    { id: 9,  nn: '09', slug: 'melody',       title: 'メロディ作り',                           game: 'コードトーン・ラン',     goal: 'コードトーンと経過音、モチーフの反復・変化でメロディを作れる' },
    { id: 10, nn: '10', slug: 'lyrics',       title: '作詞と譜割り',                           game: '譜割りパズル',           goal: '日本語のモーラと拍の関係、譜割り、韻、サビの言葉選びを理解する' },
    { id: 11, nn: '11', slug: 'structure',    title: '曲の構成',                               game: '構成ビルダー',           goal: 'セクションの役割と、配信・ショート動画時代の構成（短いイントロ・サビ始まり・15〜60秒の切り抜き）を設計できる' },
    { id: 12, nn: '12', slug: 'arrange',      title: '編曲の基本',                             game: 'バンドミキサー',         goal: 'ドラム・ベース・コード楽器・上モノの役割、ボイシング、音域のすみ分けがわかる' },
    { id: 13, nn: '13', slug: 'genres',       title: 'ジャンル別アレンジ',                     game: 'ジャンル当てDJ',         goal: '主要ジャンル（ボカロ・シティポップ・Lo-fi・K-POP・EDM・ロック・バラード）の BPM・リズム・コード・音色の特徴を説明できる' },
    { id: 14, nn: '14', slug: 'final',        title: 'まとめ：1曲を作る',                      game: '8小節メーカー',          goal: '学んだことを組み合わせ、8小節の曲を企画→コード→メロディ→歌詞→アレンジまで作れる' }
  ];

  /* =========================================================
   * theory（純粋関数）
   * ========================================================= */
  var NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var NOTE_NAMES_FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var DOREMI           = ['ド', 'ド♯', 'レ', 'レ♯', 'ミ', 'ファ', 'ファ♯', 'ソ', 'ソ♯', 'ラ', 'ラ♯', 'シ'];
  var DOREMI_FLAT      = ['ド', 'レ♭', 'レ', 'ミ♭', 'ミ', 'ファ', 'ソ♭', 'ソ', 'ラ♭', 'ラ', 'シ♭', 'シ'];
  var LETTERS          = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var LETTER_PC        = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  var FLAT_MAJOR_KEYS = { F: true, Bb: true, Eb: true, Ab: true, Db: true, Gb: true, Cb: true };
  var FLAT_MINOR_KEYS = { D: true, G: true, C: true, F: true, Bb: true, Eb: true, Ab: true };

  var INTERVALS = {
    0:  { short: 'P1', ja: '完全1度' },
    1:  { short: 'm2', ja: '短2度' },
    2:  { short: 'M2', ja: '長2度' },
    3:  { short: 'm3', ja: '短3度' },
    4:  { short: 'M3', ja: '長3度' },
    5:  { short: 'P4', ja: '完全4度' },
    6:  { short: 'TT', ja: '増4度／減5度（トライトーン）' },
    7:  { short: 'P5', ja: '完全5度' },
    8:  { short: 'm6', ja: '短6度' },
    9:  { short: 'M6', ja: '長6度' },
    10: { short: 'm7', ja: '短7度' },
    11: { short: 'M7', ja: '長7度' },
    12: { short: 'P8', ja: '完全8度（オクターブ）' }
  };

  var SCALES = {
    major:           [0, 2, 4, 5, 7, 9, 11],
    minor:           [0, 2, 3, 5, 7, 8, 10],
    harmonicMinor:   [0, 2, 3, 5, 7, 8, 11],
    melodicMinor:    [0, 2, 3, 5, 7, 9, 11],
    majorPentatonic: [0, 2, 4, 7, 9],
    minorPentatonic: [0, 3, 5, 7, 10],
    blues:           [0, 3, 5, 6, 7, 10],
    dorian:          [0, 2, 3, 5, 7, 9, 10],
    mixolydian:      [0, 2, 4, 5, 7, 9, 10],
    lydian:          [0, 2, 4, 6, 7, 9, 11]
  };

  var CHORD_TYPES = {
    '':      [0, 4, 7],
    'm':     [0, 3, 7],
    'dim':   [0, 3, 6],
    'aug':   [0, 4, 8],
    'sus2':  [0, 2, 7],
    'sus4':  [0, 5, 7],
    '6':     [0, 4, 7, 9],
    'm6':    [0, 3, 7, 9],
    '7':     [0, 4, 7, 10],
    'maj7':  [0, 4, 7, 11],
    'm7':    [0, 3, 7, 10],
    'm7b5':  [0, 3, 6, 10],
    'dim7':  [0, 3, 6, 9],
    'mM7':   [0, 3, 7, 11],
    'add9':  [0, 4, 7, 14],
    '9':     [0, 4, 7, 10, 14],
    'maj9':  [0, 4, 7, 11, 14],
    'm9':    [0, 3, 7, 10, 14],
    '7sus4': [0, 5, 7, 10]
  };

  var CHORD_ALIASES = {
    'M':       '',
    'maj':     '',
    'M7':      'maj7',
    'Δ7':      'maj7',
    'min':     'm',
    'min7':    'm7',
    'm7(b5)':  'm7b5',
    'm7(♭5)':  'm7b5',
    'm7♭5':    'm7b5',
    'ø':       'm7b5',
    'ø7':      'm7b5',
    '°':       'dim',
    '°7':      'dim7',
    '+':       'aug',
    'M9':      'maj9',
    'm(maj7)': 'mM7',
    'mmaj7':   'mM7'
  };

  var CHORD_IDENTIFY_ORDER = [
    '', 'm', 'dim', 'aug',
    '7', 'maj7', 'm7', 'm7b5', 'dim7',
    '6', 'm6', 'sus4', 'sus2', 'mM7',
    'add9', '7sus4', '9', 'maj9', 'm9'
  ];

  var ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  var ROMAN_INDEX = { I: 0, II: 1, III: 2, IV: 3, V: 4, VI: 5, VII: 6 };

  var MAJOR_TRIADS   = ['', 'm', 'm', '', '', 'm', 'dim'];
  var MAJOR_DEG_3    = ['I', 'IIm', 'IIIm', 'IV', 'V', 'VIm', 'VIIm(♭5)'];
  var MAJOR_SEVENTHS = ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'];
  var MAJOR_DEG_7    = ['IM7', 'IIm7', 'IIIm7', 'IVM7', 'V7', 'VIm7', 'VIIm7(♭5)'];

  var MINOR_TRIADS   = ['m', 'dim', '', 'm', 'm', '', ''];
  var MINOR_DEG_3    = ['Im', 'IIm(♭5)', '♭III', 'IVm', 'Vm', '♭VI', '♭VII'];
  var MINOR_SEVENTHS = ['m7', 'm7b5', 'maj7', 'm7', 'm7', 'maj7', '7'];
  var MINOR_DEG_7    = ['Im7', 'IIm7(♭5)', '♭IIIM7', 'IVm7', 'Vm7', '♭VIM7', '♭VII7'];

  var PROGRESSIONS = [
    { id: 'oudou',  name: '王道進行',         degrees: ['IVM7', 'V7', 'IIIm7', 'VIm'] },
    { id: 'canon',  name: 'カノン進行',       degrees: ['I', 'V', 'VIm', 'IIIm', 'IV', 'I', 'IV', 'V'] },
    { id: 'marusa', name: '丸サ進行',         degrees: ['IVM7', 'III7', 'VIm7', 'Vm7', 'I7'] },
    { id: 'komuro', name: '小室進行',         degrees: ['VIm', 'IV', 'V', 'I'] },
    { id: '1625',   name: 'イチロクニーゴー', degrees: ['I', 'VIm', 'IIm', 'V'] },
    { id: '251',    name: 'ツーファイブ',     degrees: ['IIm7', 'V7', 'I'] }
  ];

  function pc(midi) {
    return ((Math.round(midi) % 12) + 12) % 12;
  }

  function normalizeAcc(str) {
    return String(str).replace(/♯/g, '#').replace(/♭/g, 'b');
  }

  function parseRoot(name) {
    if (typeof name !== 'string') return null;
    var s = normalizeAcc(name.trim());
    var m = /^([A-Ga-g])([#b]{0,2})$/.exec(s);
    if (!m) return null;
    var letter = m[1].toUpperCase();
    var accStr = m[2];
    var acc = 0;
    for (var i = 0; i < accStr.length; i++) {
      acc += accStr[i] === '#' ? 1 : -1;
    }
    var pitchClass = pc(LETTER_PC[letter] + acc);
    return {
      letter: letter,
      letterIdx: LETTERS.indexOf(letter),
      acc: acc,
      name: letter + accStr,
      pc: pitchClass
    };
  }

  function noteToMidi(name) {
    if (typeof name !== 'string') return null;
    var s = normalizeAcc(name.trim());
    var m = /^([A-Ga-g])([#b]{0,2})(-?\d+)$/.exec(s);
    if (!m) return null;
    var letter = m[1].toUpperCase();
    var accStr = m[2];
    var oct = parseInt(m[3], 10);
    var acc = 0;
    for (var i = 0; i < accStr.length; i++) {
      acc += accStr[i] === '#' ? 1 : -1;
    }
    var midi = (oct + 1) * 12 + LETTER_PC[letter] + acc;
    if (midi < 0 || midi > 127) return null;
    return midi;
  }

  function midiToName(midi, opts) {
    opts = opts || {};
    var n = Math.round(midi);
    var names = opts.flat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
    var note = names[pc(n)];
    if (opts.octave === false) return note;
    var oct = Math.floor(n / 12) - 1;
    return note + oct;
  }

  function pretty(str) {
    if (str == null) return '';
    return String(str)
      .replace(/m7\(b5\)/g, 'm7(♭5)')
      .replace(/m7b5/g, 'm7(♭5)')
      .replace(/m7♭5/g, 'm7(♭5)')
      .replace(/#/g, '♯')
      .replace(/b/g, '♭');
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function intervalName(semitones) {
    var abs = Math.abs(Math.round(semitones));
    if (INTERVALS[abs]) return INTERVALS[abs];
    var mod = abs % 12;
    return mod === 0 ? INTERVALS[12] : INTERVALS[mod];
  }

  function spellWithLetter(letterIdx, targetPc) {
    var idx = ((letterIdx % 7) + 7) % 7;
    var letter = LETTERS[idx];
    var diff = pc(targetPc) - LETTER_PC[letter];
    if (diff > 6) diff -= 12;
    if (diff < -6) diff += 12;
    if (diff === 0) return letter;
    if (diff > 0) return letter + new Array(diff + 1).join('#');
    return letter + new Array(-diff + 1).join('b');
  }

  function isFlatKey(rootName, scaleName) {
    var r = parseRoot(rootName);
    if (!r) return false;
    if (r.name.indexOf('b') !== -1) return true;
    if (r.name.indexOf('#') !== -1) return false;
    var isMinor = scaleName === 'minor' || scaleName === 'harmonicMinor' ||
                  scaleName === 'melodicMinor' || scaleName === 'minorPentatonic' ||
                  scaleName === 'blues' || scaleName === 'dorian';
    return isMinor ? !!FLAT_MINOR_KEYS[r.name] : !!FLAT_MAJOR_KEYS[r.name];
  }

  function scaleNotes(root, scaleName, octave) {
    var r = parseRoot(root);
    var intervals = SCALES[scaleName || 'major'];
    if (!r || !intervals) return [];
    var oct = octave === undefined ? 4 : octave;
    var base = (oct + 1) * 12 + r.pc;
    return intervals.map(function (semi) { return base + semi; });
  }

  function scaleNoteNames(root, scaleName) {
    var r = parseRoot(root);
    var name = scaleName || 'major';
    var intervals = SCALES[name];
    if (!r || !intervals) return [];

    if (name === 'majorPentatonic') {
      var maj = scaleNoteNames(r.name, 'major');
      return [maj[0], maj[1], maj[2], maj[4], maj[5]];
    }
    if (name === 'minorPentatonic') {
      var min = scaleNoteNames(r.name, 'minor');
      return [min[0], min[2], min[3], min[4], min[6]];
    }
    if (name === 'blues') {
      var mp = scaleNoteNames(r.name, 'minor');
      // ブルーノートは ♭5 として綴る（例：A ブルースは E♭）。重フラットになるときだけ ♯4 にする
      var blueNote = spellWithLetter(r.letterIdx + 4, r.pc + 6);
      if (/bb/.test(blueNote)) blueNote = spellWithLetter(r.letterIdx + 3, r.pc + 6);
      return [mp[0], mp[2], mp[3], blueNote, mp[4], mp[6]];
    }
    return intervals.map(function (semi, i) {
      return spellWithLetter(r.letterIdx + i, r.pc + semi);
    });
  }

  function resolveChordType(rawSuffix) {
    if (Object.prototype.hasOwnProperty.call(CHORD_TYPES, rawSuffix)) {
      return rawSuffix;
    }
    if (Object.prototype.hasOwnProperty.call(CHORD_ALIASES, rawSuffix)) {
      return CHORD_ALIASES[rawSuffix];
    }
    return null;
  }

  function parseChord(chordName) {
    if (typeof chordName !== 'string') return null;
    var s = normalizeAcc(chordName.trim());
    if (!s) return null;
    var parts = s.split('/');
    if (parts.length > 2) return null;

    var main = /^([A-G])([#b]?)(.*)$/.exec(parts[0]);
    if (!main) return null;
    var root = main[1] + main[2];
    var r = parseRoot(root);
    if (!r) return null;

    var type = resolveChordType(main[3]);
    if (type === null) return null;

    var bass = null;
    var bassPc = r.pc;
    if (parts.length === 2) {
      var bParsed = parseRoot(parts[1]);
      if (!bParsed) return null;
      bass = bParsed.name;
      bassPc = bParsed.pc;
    }

    return {
      root: r.name,
      type: type,
      bass: bass,
      rootPc: r.pc,
      bassPc: bassPc,
      intervals: CHORD_TYPES[type].slice()
    };
  }

  function chordNotes(chordName, opts) {
    opts = opts || {};
    var parsed = parseChord(chordName);
    if (!parsed) return [];
    var oct = opts.octave === undefined ? 4 : opts.octave;
    var inv = opts.inversion || 0;
    var base = (oct + 1) * 12 + parsed.rootPc;
    var notes = parsed.intervals.map(function (semi) { return base + semi; });

    for (var i = 0; i < inv; i++) {
      notes[i % notes.length] += 12;
    }
    if (inv > 0) {
      notes.sort(function (a, b) { return a - b; });
    }
    if (parsed.bass !== null) {
      var bassMidi = oct * 12 + parsed.bassPc;
      while (bassMidi >= notes[0]) bassMidi -= 12;
      notes.unshift(bassMidi);
    }
    return notes;
  }

  function identifyChord(midis, opts) {
    opts = opts || {};
    if (!Array.isArray(midis) || midis.length === 0) return null;
    var seen = {};
    var uniq = [];
    var lowest = midis[0];
    for (var i = 0; i < midis.length; i++) {
      var m = midis[i];
      if (m < lowest) lowest = m;
      var p = pc(m);
      if (!seen[p]) {
        seen[p] = true;
        uniq.push(p);
      }
    }
    uniq.sort(function (a, b) { return a - b; });
    var lowestPc = pc(lowest);
    var names = opts.flat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;

    var candidates = [];
    for (var t = 0; t < CHORD_IDENTIFY_ORDER.length; t++) {
      var type = CHORD_IDENTIFY_ORDER[t];
      var intervals = CHORD_TYPES[type];
      for (var rootPc = 0; rootPc < 12; rootPc++) {
        var cSeen = {};
        var cUniq = [];
        for (var k = 0; k < intervals.length; k++) {
          var cp = pc(rootPc + intervals[k]);
          if (!cSeen[cp]) {
            cSeen[cp] = true;
            cUniq.push(cp);
          }
        }
        if (cUniq.length !== uniq.length) continue;
        cUniq.sort(function (a, b) { return a - b; });
        var match = true;
        for (var j = 0; j < uniq.length; j++) {
          if (uniq[j] !== cUniq[j]) { match = false; break; }
        }
        if (match) {
          candidates.push({ rootPc: rootPc, type: type, typeOrder: t });
        }
      }
    }
    if (candidates.length === 0) return null;

    candidates.sort(function (a, b) {
      var aBass = a.rootPc === lowestPc ? 0 : 1;
      var bBass = b.rootPc === lowestPc ? 0 : 1;
      if (aBass !== bBass) return aBass - bBass;
      return a.typeOrder - b.typeOrder;
    });
    var best = candidates[0];
    return names[best.rootPc] + best.type;
  }

  function qualityFromThirds(intervals, idx, seventh) {
    var len = intervals.length;
    var root = intervals[idx];
    var third = intervals[(idx + 2) % len] + (idx + 2 >= len ? 12 : 0) - root;
    var fifth = intervals[(idx + 4) % len] + (idx + 4 >= len ? 12 : 0) - root;
    if (!seventh) {
      if (third === 4 && fifth === 7) return '';
      if (third === 3 && fifth === 7) return 'm';
      if (third === 3 && fifth === 6) return 'dim';
      if (third === 4 && fifth === 8) return 'aug';
      return '';
    }
    var sev = intervals[(idx + 6) % len] + (idx + 6 >= len ? 12 : 0) - root;
    if (third === 4 && fifth === 7 && sev === 11) return 'maj7';
    if (third === 4 && fifth === 7 && sev === 10) return '7';
    if (third === 3 && fifth === 7 && sev === 10) return 'm7';
    if (third === 3 && fifth === 6 && sev === 10) return 'm7b5';
    if (third === 3 && fifth === 6 && sev === 9)  return 'dim7';
    if (third === 3 && fifth === 7 && sev === 11) return 'mM7';
    return '';
  }

  function degreeLabelFromParts(roman, acc, type) {
    var suffix = type;
    if (type === 'dim') suffix = 'm(♭5)';
    else if (type === 'maj7') suffix = 'M7';
    else if (type === 'm7b5') suffix = 'm7(♭5)';
    return acc + roman + suffix;
  }

  function diatonicChords(keyRoot, scaleName, opts) {
    opts = opts || {};
    var sName = scaleName || 'major';
    var seventh = !!opts.seventh;
    var octave = opts.octave === undefined ? 4 : opts.octave;
    var names = scaleNoteNames(keyRoot, sName);
    var intervals = SCALES[sName];
    if (!names.length || !intervals || intervals.length !== 7) return [];

    var result = [];
    for (var i = 0; i < 7; i++) {
      var type, deg;
      if (sName === 'major') {
        type = seventh ? MAJOR_SEVENTHS[i] : MAJOR_TRIADS[i];
        deg = seventh ? MAJOR_DEG_7[i] : MAJOR_DEG_3[i];
      } else if (sName === 'minor') {
        type = seventh ? MINOR_SEVENTHS[i] : MINOR_TRIADS[i];
        deg = seventh ? MINOR_DEG_7[i] : MINOR_DEG_3[i];
      } else {
        type = qualityFromThirds(intervals, i, seventh);
        var majDiff = intervals[i] - SCALES.major[i];
        var acc = majDiff < 0 ? '♭' : (majDiff > 0 ? '♯' : '');
        deg = degreeLabelFromParts(ROMANS[i], acc, type);
      }
      var chordName = names[i] + type;
      result.push({
        degree: deg,
        name: chordName,
        notes: chordNotes(chordName, { octave: octave })
      });
    }
    return result;
  }

  function degreeToChord(keyRoot, degreeStr) {
    var r = parseRoot(keyRoot);
    if (!r || typeof degreeStr !== 'string') return null;
    var s = normalizeAcc(degreeStr.trim());
    var slashParts = s.split('/');
    var m = /^([b#]?)((?:VII|VI|IV|V|III|II|I))(.*)$/.exec(slashParts[0]);
    if (!m) return null;

    var accChar = m[1];
    var roman = m[2];
    var rawSuffix = m[3];
    var degIdx = ROMAN_INDEX[roman];
    var accShift = accChar === '#' ? 1 : (accChar === 'b' ? -1 : 0);
    var targetPc = pc(r.pc + SCALES.major[degIdx] + accShift);
    var rootName = spellWithLetter(r.letterIdx + degIdx, targetPc);

    var type;
    if (rawSuffix === 'm(b5)' || rawSuffix === 'm(♭5)') {
      type = 'dim';
    } else {
      type = resolveChordType(rawSuffix);
    }
    if (type === null) return null;

    var result = rootName + type;
    if (slashParts.length === 2) {
      var bm = /^([b#]?)((?:VII|VI|IV|V|III|II|I))$/.exec(slashParts[1]);
      if (bm) {
        var bIdx = ROMAN_INDEX[bm[2]];
        var bShift = bm[1] === '#' ? 1 : (bm[1] === 'b' ? -1 : 0);
        var bPc = pc(r.pc + SCALES.major[bIdx] + bShift);
        result += '/' + spellWithLetter(r.letterIdx + bIdx, bPc);
      }
    }
    return result;
  }

  var SEMI_TO_DEGREE = {
    0:  { acc: '',  roman: 'I' },
    1:  { acc: '♭', roman: 'II' },
    2:  { acc: '',  roman: 'II' },
    3:  { acc: '♭', roman: 'III' },
    4:  { acc: '',  roman: 'III' },
    5:  { acc: '',  roman: 'IV' },
    6:  { acc: '♯', roman: 'IV' },
    7:  { acc: '',  roman: 'V' },
    8:  { acc: '♭', roman: 'VI' },
    9:  { acc: '',  roman: 'VI' },
    10: { acc: '♭', roman: 'VII' },
    11: { acc: '',  roman: 'VII' }
  };

  function chordToDegree(keyRoot, chordName) {
    var r = parseRoot(keyRoot);
    var parsed = parseChord(chordName);
    if (!r || !parsed) return null;
    var semi = pc(parsed.rootPc - r.pc);
    var info = SEMI_TO_DEGREE[semi];
    var deg = degreeLabelFromParts(info.roman, info.acc, parsed.type);
    if (parsed.bass !== null) {
      var bSemi = pc(parsed.bassPc - r.pc);
      var bInfo = SEMI_TO_DEGREE[bSemi];
      deg += '/' + bInfo.acc + bInfo.roman;
    }
    return deg;
  }

  function transpose(chordName, semitones, keyRoot) {
    var parsed = parseChord(chordName);
    if (!parsed) return chordName;
    var useFlat = keyRoot ? isFlatKey(keyRoot, 'major') : false;
    var names = useFlat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
    var newRoot = names[pc(parsed.rootPc + semitones)];
    var out = newRoot + parsed.type;
    if (parsed.bass !== null) {
      out += '/' + names[pc(parsed.bassPc + semitones)];
    }
    return out;
  }

  var SMALL_KANA_RE = /^[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]$/;
  var KANA_RE = /^[\u3041-\u3096\u30A1-\u30F6\u30FC]$/;
  var STANDALONE_MORA_RE = /^[っッんンー]$/;

  function splitMora(text) {
    if (typeof text !== 'string') return [];
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (!KANA_RE.test(ch)) continue;
      if (SMALL_KANA_RE.test(ch) && out.length > 0 && !STANDALONE_MORA_RE.test(out[out.length - 1])) {
        out[out.length - 1] += ch;
      } else {
        out.push(ch);
      }
    }
    return out;
  }

  function moraCount(text) {
    return splitMora(text).length;
  }

  function makeRng(seed) {
    var a = (seed === undefined ? Date.now() : seed) >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rand) {
    var rng = rand || Math.random;
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function pick(arr, rand) {
    if (!arr || arr.length === 0) return undefined;
    var rng = rand || Math.random;
    return arr[Math.floor(rng() * arr.length)];
  }

  var theory = {
    NOTE_NAMES_SHARP: NOTE_NAMES_SHARP,
    NOTE_NAMES_FLAT: NOTE_NAMES_FLAT,
    DOREMI: DOREMI,
    DOREMI_FLAT: DOREMI_FLAT,
    INTERVALS: INTERVALS,
    SCALES: SCALES,
    CHORD_TYPES: CHORD_TYPES,
    PROGRESSIONS: PROGRESSIONS,
    pc: pc,
    noteToMidi: noteToMidi,
    midiToName: midiToName,
    pretty: pretty,
    midiToFreq: midiToFreq,
    intervalName: intervalName,
    scaleNotes: scaleNotes,
    scaleNoteNames: scaleNoteNames,
    parseChord: parseChord,
    chordNotes: chordNotes,
    identifyChord: identifyChord,
    diatonicChords: diatonicChords,
    degreeToChord: degreeToChord,
    chordToDegree: chordToDegree,
    transpose: transpose,
    splitMora: splitMora,
    moraCount: moraCount,
    shuffle: shuffle,
    pick: pick,
    makeRng: makeRng
  };

  /* =========================================================
   * audio（Web Audio 合成音・ブラウザのみ）
   * ========================================================= */
  var audioCtx = null;
  var masterGain = null;
  var compressor = null;
  var noiseBuffer = null;
  var masterVolume = 0.6;
  var activeSources = [];

  function isAudioSupported() {
    return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  function ensureAudioCtx() {
    if (!isAudioSupported()) return null;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;
      masterGain = audioCtx.createGain();
      masterGain.gain.value = masterVolume;
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);
    }
    return audioCtx;
  }

  function unlockAudio() {
    var ctx = ensureAudioCtx();
    if (!ctx) return null;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(function () {});
    }
    try {
      var buf = ctx.createBuffer(1, 1, ctx.sampleRate);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch (e) {}
    return ctx;
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
    var len = Math.floor(ctx.sampleRate * 1.5);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buf;
    return buf;
  }

  function trackSource(src, list) {
    activeSources.push(src);
    if (list) list.push(src);
    src.onended = function () {
      var idx = activeSources.indexOf(src);
      if (idx !== -1) activeSources.splice(idx, 1);
    };
  }

  function safeStop(src) {
    try { src.stop(); } catch (e) {}
  }

  function playNote(midi, opts, _bucket) {
    var ctx = ensureAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(function () {});
    }
    opts = opts || {};
    var dur = opts.dur === undefined ? 0.5 : Math.max(0.03, opts.dur);
    var vel = opts.vel === undefined ? 0.8 : Math.max(0, Math.min(1, opts.vel));
    var inst = opts.inst || 'piano';
    var t0 = opts.absTime !== undefined ? opts.absTime : (ctx.currentTime + Math.max(0, opts.when || 0));
    var freq = midiToFreq(midi);

    var outGain = ctx.createGain();
    outGain.gain.setValueAtTime(0.0001, t0);
    outGain.connect(masterGain);

    var osc, osc2, osc3, filter, g, stopAt;

    if (inst === 'piano') {
      // 倍音合成（基本波＋2・3・4倍音）＋速いアタック・指数減衰
      var harmonics = [
        { mul: 1, type: 'triangle', gain: 0.56 },
        { mul: 2, type: 'sine',     gain: 0.24 },
        { mul: 3, type: 'sine',     gain: 0.11 },
        { mul: 4, type: 'sine',     gain: 0.045 }
      ];
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(8000, freq * 7), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(420, Math.min(4200, freq * 2.4)), t0 + Math.min(0.6, dur * 0.9));
      filter.connect(outGain);

      var decayDur = Math.max(dur * 1.45, 0.35);
      stopAt = t0 + decayDur + 0.08;
      var peak = Math.max(0.001, vel * 0.55);
      outGain.gain.linearRampToValueAtTime(peak, t0 + 0.008);
      outGain.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.36), t0 + Math.min(0.18, decayDur * 0.35));
      outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + decayDur);

      for (var i = 0; i < harmonics.length; i++) {
        var h = harmonics[i];
        osc = ctx.createOscillator();
        osc.type = h.type;
        osc.frequency.setValueAtTime(freq * h.mul, t0);
        if (i === 1) osc.detune.setValueAtTime(2.2, t0);
        g = ctx.createGain();
        g.gain.setValueAtTime(h.gain, t0);
        osc.connect(g);
        g.connect(filter);
        osc.start(t0);
        osc.stop(stopAt);
        trackSource(osc, _bucket);
      }
    } else if (inst === 'bass') {
      // 低域サイン＋少し矩形波
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(360, freq * 4.5), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 2.2), t0 + dur * 0.85);
      filter.connect(outGain);

      stopAt = t0 + dur + 0.08;
      var bPeak = Math.max(0.001, vel * 0.65);
      outGain.gain.linearRampToValueAtTime(bPeak, t0 + 0.01);
      outGain.gain.exponentialRampToValueAtTime(Math.max(0.0008, bPeak * 0.65), t0 + dur * 0.6);
      outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.06);

      osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.82, t0);
      osc.connect(g);
      g.connect(filter);

      osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(freq, t0);
      var g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.18, t0);
      osc2.connect(g2);
      g2.connect(filter);

      osc.start(t0); osc2.start(t0);
      osc.stop(stopAt); osc2.stop(stopAt);
      trackSource(osc, _bucket);
      trackSource(osc2, _bucket);
    } else if (inst === 'epiano') {
      stopAt = t0 + dur + 0.3;
      var ePeak = Math.max(0.001, vel * 0.45);
      outGain.gain.linearRampToValueAtTime(ePeak, t0 + 0.01);
      outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.25);

      osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.connect(outGain);

      osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, t0);
      var tineG = ctx.createGain();
      tineG.gain.setValueAtTime(0.24, t0);
      tineG.gain.exponentialRampToValueAtTime(0.001, t0 + Math.min(0.22, dur));
      osc2.connect(tineG);
      tineG.connect(outGain);

      osc.start(t0); osc2.start(t0);
      osc.stop(stopAt); osc2.stop(stopAt);
      trackSource(osc, _bucket);
      trackSource(osc2, _bucket);
    } else if (inst === 'synth') {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(2.5, t0);
      filter.frequency.setValueAtTime(Math.min(7000, freq * 8), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(300, freq * 1.8), t0 + dur);
      filter.connect(outGain);

      stopAt = t0 + dur + 0.1;
      var sPeak = Math.max(0.001, vel * 0.3);
      outGain.gain.linearRampToValueAtTime(sPeak, t0 + 0.015);
      outGain.gain.exponentialRampToValueAtTime(Math.max(0.0008, sPeak * 0.6), t0 + dur * 0.5);
      outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.07);

      osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);
      osc.detune.setValueAtTime(-6, t0);
      osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, t0);
      osc2.detune.setValueAtTime(6, t0);
      osc.connect(filter);
      osc2.connect(filter);
      osc.start(t0); osc2.start(t0);
      osc.stop(stopAt); osc2.stop(stopAt);
      trackSource(osc, _bucket);
      trackSource(osc2, _bucket);
    } else if (inst === 'pad') {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(2600, freq * 3.5), t0);
      filter.connect(outGain);

      var attack = Math.min(0.22, dur * 0.35);
      stopAt = t0 + dur + 0.35;
      var pPeak = Math.max(0.001, vel * 0.22);
      outGain.gain.linearRampToValueAtTime(pPeak, t0 + attack);
      outGain.gain.setValueAtTime(pPeak, t0 + Math.max(attack, dur * 0.85));
      outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.3);

      var detunes = [-8, 0, 8];
      for (var d = 0; d < detunes.length; d++) {
        osc3 = ctx.createOscillator();
        osc3.type = d === 1 ? 'triangle' : 'sawtooth';
        osc3.frequency.setValueAtTime(freq, t0);
        osc3.detune.setValueAtTime(detunes[d], t0);
        var dg = ctx.createGain();
        dg.gain.setValueAtTime(d === 1 ? 0.5 : 0.25, t0);
        osc3.connect(dg);
        dg.connect(filter);
        osc3.start(t0);
        osc3.stop(stopAt);
        trackSource(osc3, _bucket);
      }
    } else if (inst === 'pluck') {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(6000, freq * 9), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(250, freq * 1.4), t0 + Math.min(0.25, dur));
      filter.connect(outGain);

      stopAt = t0 + dur + 0.08;
      var plPeak = Math.max(0.001, vel * 0.45);
      outGain.gain.linearRampToValueAtTime(plPeak, t0 + 0.004);
      outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.15, dur));

      osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, t0);
      var sg = ctx.createGain();
      sg.gain.setValueAtTime(0.35, t0);
      osc.connect(filter);
      osc2.connect(sg);
      sg.connect(filter);
      osc.start(t0); osc2.start(t0);
      osc.stop(stopAt); osc2.stop(stopAt);
      trackSource(osc, _bucket);
      trackSource(osc2, _bucket);
    } else {
      // lead
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(5500, freq * 6), t0);
      filter.connect(outGain);

      stopAt = t0 + dur + 0.1;
      var lPeak = Math.max(0.001, vel * 0.3);
      outGain.gain.linearRampToValueAtTime(lPeak, t0 + 0.015);
      outGain.gain.exponentialRampToValueAtTime(Math.max(0.0008, lPeak * 0.72), t0 + dur * 0.75);
      outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.07);

      osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t0);
      osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, t0);
      osc2.detune.setValueAtTime(5, t0);
      var lg = ctx.createGain();
      lg.gain.setValueAtTime(0.4, t0);
      osc.connect(lg);
      lg.connect(filter);
      osc2.connect(filter);
      osc.start(t0); osc2.start(t0);
      osc.stop(stopAt); osc2.stop(stopAt);
      trackSource(osc, _bucket);
      trackSource(osc2, _bucket);
    }
  }

  function playChord(midis, opts, _bucket) {
    if (!Array.isArray(midis) || midis.length === 0) return;
    opts = opts || {};
    var baseVel = opts.vel === undefined ? 0.8 : opts.vel;
    var scaledVel = baseVel / Math.sqrt(Math.max(1, midis.length * 0.75));
    for (var i = 0; i < midis.length; i++) {
      var o = {};
      for (var k in opts) { if (Object.prototype.hasOwnProperty.call(opts, k)) o[k] = opts[k]; }
      o.vel = scaledVel;
      playNote(midis[i], o, _bucket);
    }
  }

  function playArp(midis, opts) {
    if (!Array.isArray(midis) || midis.length === 0) return;
    opts = opts || {};
    var step = opts.step === undefined ? 0.15 : opts.step;
    var when = opts.when || 0;
    for (var i = 0; i < midis.length; i++) {
      var o = {};
      for (var k in opts) { if (Object.prototype.hasOwnProperty.call(opts, k)) o[k] = opts[k]; }
      o.when = when + i * step;
      playNote(midis[i], o);
    }
  }

  function drum(kind, opts, _bucket) {
    var ctx = ensureAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(function () {});
    }
    opts = opts || {};
    var vel = opts.vel === undefined ? 0.85 : Math.max(0, Math.min(1, opts.vel));
    var t0 = opts.absTime !== undefined ? opts.absTime : (ctx.currentTime + Math.max(0, opts.when || 0));
    var osc, src, filter, g;

    if (kind === 'kick') {
      osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, t0);
      osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.11);
      g = ctx.createGain();
      g.gain.setValueAtTime(vel * 0.95, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.36);
      trackSource(osc, _bucket);

      // 短いアタッククリック
      var click = ctx.createOscillator();
      click.type = 'triangle';
      click.frequency.setValueAtTime(320, t0);
      click.frequency.exponentialRampToValueAtTime(90, t0 + 0.02);
      var cg = ctx.createGain();
      cg.gain.setValueAtTime(vel * 0.25, t0);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);
      click.connect(cg);
      cg.connect(masterGain);
      click.start(t0);
      click.stop(t0 + 0.03);
      trackSource(click, _bucket);
    } else if (kind === 'snare') {
      src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, t0);
      filter.Q.setValueAtTime(0.7, t0);
      g = ctx.createGain();
      g.gain.setValueAtTime(vel * 0.6, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      src.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      src.start(t0);
      src.stop(t0 + 0.2);
      trackSource(src, _bucket);

      osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, t0);
      osc.frequency.exponentialRampToValueAtTime(105, t0 + 0.09);
      var bg = ctx.createGain();
      bg.gain.setValueAtTime(vel * 0.42, t0);
      bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
      osc.connect(bg);
      bg.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.12);
      trackSource(osc, _bucket);
    } else if (kind === 'hat' || kind === 'openhat') {
      var isOpen = kind === 'openhat';
      src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(isOpen ? 6200 : 7500, t0);
      g = ctx.createGain();
      g.gain.setValueAtTime(vel * (isOpen ? 0.34 : 0.28), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (isOpen ? 0.28 : 0.055));
      src.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      src.start(t0);
      src.stop(t0 + (isOpen ? 0.3 : 0.07));
      trackSource(src, _bucket);
    } else if (kind === 'clap') {
      var offsets = [0, 0.012, 0.024];
      for (var i = 0; i < offsets.length; i++) {
        var st = t0 + offsets[i];
        src = ctx.createBufferSource();
        src.buffer = getNoiseBuffer(ctx);
        filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, st);
        filter.Q.setValueAtTime(1.1, st);
        g = ctx.createGain();
        var tail = i === offsets.length - 1 ? 0.17 : 0.03;
        g.gain.setValueAtTime(vel * (i === offsets.length - 1 ? 0.5 : 0.32), st);
        g.gain.exponentialRampToValueAtTime(0.0001, st + tail);
        src.connect(filter);
        filter.connect(g);
        g.connect(masterGain);
        src.start(st);
        src.stop(st + tail + 0.02);
        trackSource(src, _bucket);
      }
    } else if (kind === 'rim') {
      var freqs = [1650, 840];
      for (var r = 0; r < freqs.length; r++) {
        osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freqs[r], t0);
        g = ctx.createGain();
        g.gain.setValueAtTime(vel * (r === 0 ? 0.3 : 0.22), t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.032);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(t0);
        osc.stop(t0 + 0.04);
        trackSource(osc, _bucket);
      }
    }
  }

  function playSequence(events, opts) {
    var ctx = ensureAudioCtx();
    var bucket = [];
    if (!ctx || !Array.isArray(events)) {
      return { stop: function () {} };
    }
    opts = opts || {};
    var bpm = opts.bpm || 100;
    var secPerBeat = 60 / bpm;
    var startAt = opts.absTime !== undefined ? opts.absTime : (ctx.currentTime + Math.max(0, opts.when || 0.02));

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (!ev) continue;
      var absTime = startAt + (ev.beat || 0) * secPerBeat;
      if (ev.drum) {
        drum(ev.drum, { absTime: absTime, vel: ev.vel === undefined ? 0.8 : ev.vel }, bucket);
      }
      if (ev.notes) {
        var notes = Array.isArray(ev.notes) ? ev.notes : [ev.notes];
        var dur = (ev.len === undefined ? 1 : ev.len) * secPerBeat * 0.95;
        playChord(notes, {
          absTime: absTime,
          dur: dur,
          vel: ev.vel === undefined ? 0.8 : ev.vel,
          inst: ev.inst || opts.inst || 'piano'
        }, bucket);
      }
    }

    return {
      stop: function () {
        for (var j = 0; j < bucket.length; j++) safeStop(bucket[j]);
        bucket.length = 0;
      }
    };
  }

  function metronome(opts) {
    var ctx = ensureAudioCtx();
    if (!ctx) return 0;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(function () {});
    }
    opts = opts || {};
    var bpm = opts.bpm || 100;
    var beats = opts.beats || 4;
    var bars = opts.bars || 1;
    var accent = opts.accent !== false;
    var startTime = ctx.currentTime + Math.max(0, opts.when || 0);
    var secPerBeat = 60 / bpm;
    var total = beats * bars;

    for (var i = 0; i < total; i++) {
      var isAccent = accent && (i % beats === 0);
      var t = startTime + i * secPerBeat;
      var osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isAccent ? 1200 : 880, t);
      var g = ctx.createGain();
      g.gain.setValueAtTime(isAccent ? 0.42 : 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.05);
      trackSource(osc);
    }
    return startTime;
  }

  function stopAll() {
    var list = activeSources.slice();
    activeSources.length = 0;
    for (var i = 0; i < list.length; i++) safeStop(list[i]);
  }

  function setVolume(v) {
    masterVolume = Math.max(0, Math.min(1, Number(v) || 0));
    if (masterGain && audioCtx) {
      masterGain.gain.setValueAtTime(masterVolume, audioCtx.currentTime);
    }
  }

  var audio = {
    unlock: unlockAudio,
    playNote: playNote,
    playChord: playChord,
    playArp: playArp,
    playSequence: playSequence,
    drum: drum,
    metronome: metronome,
    now: function () { return audioCtx ? audioCtx.currentTime : 0; },
    stopAll: stopAll,
    setVolume: setVolume,
    isSupported: isAudioSupported
  };

  /* =========================================================
   * progress（localStorage + メモリフォールバック）
   * ========================================================= */
  var STORAGE_KEY = 'mtc-progress-v1';
  var memoryStore = null;

  var BADGES = [
    { id: 'first-step', name: 'はじめの一歩',   desc: '初めてミニゲームをクリアした' },
    { id: 'half',       name: '折り返し',       desc: '7回のミニゲームをクリアした' },
    { id: 'all-clear',  name: '全回制覇',       desc: '14回すべてのミニゲームをクリアした' },
    { id: 'perfect',    name: 'パーフェクト',   desc: 'いずれかのミニゲームで満点を取った' },
    { id: 'reader',     name: '読破マスター',   desc: '14回すべての本文を読了した' },
    { id: 'harmony',    name: 'コードマスター', desc: '第5〜8回のミニゲームをすべてクリアした' },
    { id: 'producer',   name: '1曲完成',        desc: '第14回のミニゲームをクリアした' }
  ];

  function padNN(nn) {
    var n = String(nn);
    return n.length === 1 ? '0' + n : n;
  }

  function emptyState() {
    return {
      lessons: {},
      xp: 0,
      badges: [],
      updated: new Date().toISOString()
    };
  }

  function ensureLesson(state, nn) {
    var key = padNN(nn);
    if (!state.lessons[key]) {
      state.lessons[key] = { read: false, best: 0, max: 0, plays: 0, cleared: false, xp: 0 };
    }
    return state.lessons[key];
  }

  function normalizeState(raw) {
    var s = emptyState();
    if (!raw || typeof raw !== 'object') return s;
    s.xp = typeof raw.xp === 'number' && isFinite(raw.xp) ? Math.max(0, raw.xp) : 0;
    s.badges = Array.isArray(raw.badges) ? raw.badges.slice() : [];
    s.updated = typeof raw.updated === 'string' ? raw.updated : s.updated;
    if (raw.lessons && typeof raw.lessons === 'object') {
      for (var k in raw.lessons) {
        if (Object.prototype.hasOwnProperty.call(raw.lessons, k)) {
          var l = raw.lessons[k] || {};
          s.lessons[padNN(k)] = {
            read: !!l.read,
            best: Number(l.best) || 0,
            max: Number(l.max) || 0,
            plays: Number(l.plays) || 0,
            cleared: !!l.cleared,
            xp: Number(l.xp) || 0
          };
        }
      }
    }
    return s;
  }

  function loadState() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        var raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) return normalizeState(JSON.parse(raw));
        return emptyState();
      }
    } catch (e) {}
    return memoryStore ? normalizeState(memoryStore) : emptyState();
  }

  function saveState(state) {
    state.updated = new Date().toISOString();
    var copy = JSON.parse(JSON.stringify(state));
    memoryStore = copy;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
      }
    } catch (e) {}
  }

  function level(xp) {
    return 1 + Math.floor(Math.sqrt(Math.max(0, Number(xp) || 0) / 50));
  }

  function titleForLevel(lv) {
    if (lv <= 2) return '見習い';
    if (lv <= 4) return 'ビートメイカー';
    if (lv <= 6) return 'コード職人';
    if (lv <= 8) return 'アレンジャー';
    return 'プロデューサー';
  }

  function levelInfo(xp) {
    var cur = Math.max(0, Number(xp) || 0);
    var lv = level(cur);
    var prevXp = 50 * (lv - 1) * (lv - 1);
    var nextXp = 50 * lv * lv;
    var span = Math.max(1, nextXp - prevXp);
    return {
      level: lv,
      title: titleForLevel(lv),
      xp: cur,
      prevLevelXp: prevXp,
      nextLevelXp: nextXp,
      ratio: Math.max(0, Math.min(1, (cur - prevXp) / span))
    };
  }

  function evaluateBadges(state, extraPerfect) {
    var have = {};
    for (var i = 0; i < state.badges.length; i++) have[state.badges[i]] = true;

    var clearedCount = 0;
    var readCount = 0;
    var hasPerfect = !!extraPerfect;
    for (var idx = 0; idx < LESSONS.length; idx++) {
      var l = state.lessons[LESSONS[idx].nn];
      if (!l) continue;
      if (l.cleared) clearedCount++;
      if (l.read) readCount++;
      if (l.max > 0 && l.best >= l.max) hasPerfect = true;
    }

    var harmonyDone = ['05', '06', '07', '08'].every(function (k) {
      return state.lessons[k] && state.lessons[k].cleared;
    });
    var producerDone = !!(state.lessons['14'] && state.lessons['14'].cleared);

    var conditions = [
      { id: 'first-step', ok: clearedCount >= 1 },
      { id: 'half',       ok: clearedCount >= 7 },
      { id: 'all-clear',  ok: clearedCount >= 14 },
      { id: 'perfect',    ok: hasPerfect },
      { id: 'reader',     ok: readCount >= 14 },
      { id: 'harmony',    ok: harmonyDone },
      { id: 'producer',   ok: producerDone }
    ];

    var newly = [];
    for (var c = 0; c < conditions.length; c++) {
      var cond = conditions[c];
      if (cond.ok && !have[cond.id]) {
        state.badges.push(cond.id);
        have[cond.id] = true;
        for (var b = 0; b < BADGES.length; b++) {
          if (BADGES[b].id === cond.id) { newly.push(BADGES[b]); break; }
        }
      }
    }
    return newly;
  }

  function markRead(nn) {
    var state = loadState();
    var entry = ensureLesson(state, nn);
    var gainedXp = 0;
    if (!entry.read) {
      entry.read = true;
      gainedXp = 20;
      state.xp += gainedXp;
    }
    var newBadges = evaluateBadges(state, false);
    saveState(state);
    return { gainedXp: gainedXp, newBadges: newBadges, xp: state.xp };
  }

  function recordGame(nn, score, max) {
    var state = loadState();
    var entry = ensureLesson(state, nn);
    var safeMax = Math.max(1, Number(max) || 1);
    var safeScore = Math.max(0, Math.min(safeMax, Number(score) || 0));

    entry.plays += 1;
    var newBest = false;
    var prevRatio = entry.max > 0 ? entry.best / entry.max : -1;
    var curRatio = safeScore / safeMax;
    if (entry.plays === 1 || safeScore > entry.best || (safeScore === entry.best && curRatio > prevRatio)) {
      entry.best = safeScore;
      entry.max = safeMax;
      newBest = safeScore > 0;
    }

    var clearedNow = curRatio >= 0.7;
    if (clearedNow) entry.cleared = true;

    var rawGain = Math.min(100, Math.round(safeScore * 10));
    var room = Math.max(0, 500 - entry.xp);
    var gainedXp = Math.min(rawGain, room);
    entry.xp += gainedXp;
    state.xp += gainedXp;

    var newBadges = evaluateBadges(state, safeScore === safeMax);
    saveState(state);

    return {
      gainedXp: gainedXp,
      newBest: newBest,
      cleared: clearedNow,
      newBadges: newBadges
    };
  }

  function getProgress() {
    return loadState();
  }

  function resetProgress() {
    memoryStore = emptyState();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(STORAGE_KEY);
        window.localStorage.removeItem('mtc-stages-v1'); // ゲームのステージ記録も消す
        window.localStorage.removeItem('mtc-slides-v1'); // スライドの閲覧位置も消す
      }
    } catch (e) {}
    return emptyState();
  }

  function exportJson() {
    return JSON.stringify(loadState(), null, 2);
  }

  var progress = {
    STORAGE_KEY: STORAGE_KEY,
    BADGES: BADGES,
    get: getProgress,
    markRead: markRead,
    recordGame: recordGame,
    level: level,
    title: titleForLevel,
    levelInfo: levelInfo,
    reset: resetProgress,
    exportJson: exportJson
  };

  /* =========================================================
   * ui（ブラウザのみ）
   * ========================================================= */
  var BLACK_PCS = { 1: true, 3: true, 6: true, 8: true, 10: true };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v !== null && v !== undefined && v !== false) {
          node.setAttribute(k, v === true ? '' : String(v));
        }
      }
    }
    if (children) {
      for (var i = 0; i < children.length; i++) {
        var c = children[i];
        if (c == null) continue;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    }
    return node;
  }

  function findLesson(nn) {
    var key = padNN(nn);
    for (var i = 0; i < LESSONS.length; i++) {
      if (LESSONS[i].nn === key) return LESSONS[i];
    }
    return null;
  }

  function ensureToastWrap() {
    var wrap = document.querySelector('.mt-toast-wrap');
    if (!wrap) {
      wrap = el('div', { class: 'mt-toast-wrap', 'aria-live': 'polite', role: 'status' });
      document.body.appendChild(wrap);
    }
    return wrap;
  }

  function toast(msg) {
    if (typeof document === 'undefined') return;
    var wrap = ensureToastWrap();
    var node = el('div', { class: 'mt-toast', text: msg });
    wrap.appendChild(node);
    setTimeout(function () {
      node.classList.add('is-leaving');
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 300);
    }, 2600);
  }

  function badgeToast(badge) {
    if (typeof document === 'undefined' || !badge) return;
    var wrap = ensureToastWrap();
    var node = el('div', { class: 'mt-toast mt-toast--badge' }, [
      el('span', { class: 'mt-toast-badge-icon', text: '★' }),
      el('span', {}, [
        el('strong', { text: 'バッジ獲得：' + badge.name }),
        el('span', { class: 'mt-toast-sub', text: badge.desc })
      ])
    ]);
    wrap.appendChild(node);
    setTimeout(function () {
      node.classList.add('is-leaving');
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 300);
    }, 3600);
  }

  function header(nn, opts) {
    if (typeof document === 'undefined') return null;
    opts = opts || {};
    var lesson = findLesson(nn);
    var st = getProgress();
    var info = levelInfo(st.xp);
    var pathname = typeof location !== 'undefined' && location.pathname ? location.pathname : '';
    var mode = opts.mode;
    if (!mode) {
      if (pathname.indexOf('/games/') !== -1) mode = 'game';
      else if (pathname.indexOf('/slides/') !== -1) mode = 'slides';
      else mode = 'lesson';
    }
    var isGame = mode === 'game';
    var isSlides = mode === 'slides';
    var isLesson = !isGame && !isSlides;

    var target = opts.el || document.getElementById('mt-header');
    var hdr = el('header', { class: 'mt-header' });
    var inner = el('div', { class: 'mt-header__inner' });

    inner.appendChild(el('a', { class: 'mt-header__home', href: '../index.html', text: '← トップ' }));

    if (lesson) {
      inner.appendChild(el('div', { class: 'mt-header__title' }, [
        el('span', { class: 'mt-header__num', text: '第' + lesson.nn + '回' }),
        el('span', { class: 'mt-header__name', text: isGame ? lesson.game : lesson.title })
      ]));
      var tabs = el('nav', { class: 'mt-header__tabs', 'aria-label': '本文・スライド・ゲームの切り替え' }, [
        el('a', {
          class: 'mt-header__tab' + (isLesson ? ' is-current' : ''),
          href: '../lessons/' + lesson.nn + '-' + lesson.slug + '.html',
          text: '本文'
        }),
        el('a', {
          class: 'mt-header__tab' + (isSlides ? ' is-current' : ''),
          href: '../slides/' + lesson.nn + '-' + lesson.slug + '.html',
          text: 'スライド'
        }),
        el('a', {
          class: 'mt-header__tab' + (isGame ? ' is-current' : ''),
          href: '../games/' + lesson.nn + '-' + lesson.slug + '.html',
          text: 'ゲーム'
        })
      ]);
      inner.appendChild(tabs);
    }

    var xpBadge = el('span', {
      class: 'mt-header__xp',
      'data-mt-xp': '1',
      text: 'Lv.' + info.level + ' · ' + info.xp + ' XP'
    });
    inner.appendChild(xpBadge);
    hdr.appendChild(inner);

    if (target) {
      target.innerHTML = '';
      target.appendChild(hdr);
    } else {
      document.body.insertBefore(hdr, document.body.firstChild);
    }
    return hdr;
  }

  function refreshHeaderXp() {
    if (typeof document === 'undefined') return;
    var st = getProgress();
    var info = levelInfo(st.xp);
    var nodes = document.querySelectorAll('[data-mt-xp]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = 'Lv.' + info.level + ' · ' + info.xp + ' XP';
    }
  }

  function keyboard(container, opts) {
    if (typeof document === 'undefined' || !container) {
      return { highlight: function () {}, clear: function () {}, setLabels: function () {}, destroy: function () {} };
    }
    opts = opts || {};
    var from = opts.from === undefined ? 48 : opts.from;
    var to = opts.to === undefined ? 72 : opts.to;
    var labelMode = opts.labels || 'name';
    var playSound = opts.playSound !== false;
    var onPress = typeof opts.onPress === 'function' ? opts.onPress : null;

    var wrap = el('div', { class: 'mt-kbd', role: 'group', 'aria-label': 'ピアノ鍵盤' });
    var keyMap = {};
    var whiteKeys = [];
    var blackKeys = [];

    for (var m = from; m <= to; m++) {
      var p = pc(m);
      if (!BLACK_PCS[p]) whiteKeys.push(m);
      else blackKeys.push(m);
    }
    var whiteCount = Math.max(1, whiteKeys.length);

    function keyLabel(midi, mode) {
      if (mode === 'none') return '';
      if (mode === 'doremi') return DOREMI[pc(midi)];
      return pretty(midiToName(midi, { octave: false })) + (pc(midi) === 0 ? (Math.floor(midi / 12) - 1) : '');
    }

    function keyAriaLabel(midi) {
      return pretty(midiToName(midi, { octave: true })) + '（' + DOREMI[pc(midi)] + '）';
    }

    function press(midi) {
      var btn = keyMap[midi];
      if (btn) {
        btn.classList.add('is-pressed');
        setTimeout(function () { btn.classList.remove('is-pressed'); }, 150);
      }
      if (playSound) {
        unlockAudio();
        playNote(midi, { dur: 0.45, vel: 0.8, inst: opts.inst || 'piano' });
      }
      if (onPress) onPress(midi);
    }

    var whiteIndexByMidi = {};
    var whiteLayer = el('div', { class: 'mt-kbd__whites' });
    for (var w = 0; w < whiteKeys.length; w++) {
      (function (midi, idx) {
        whiteIndexByMidi[midi] = idx;
        var btn = el('button', {
          type: 'button',
          class: 'mt-key mt-key--white',
          'data-midi': String(midi),
          'aria-label': keyAriaLabel(midi),
          onClick: function () { press(midi); }
        }, [el('span', { class: 'mt-key__label', text: keyLabel(midi, labelMode) })]);
        keyMap[midi] = btn;
        whiteLayer.appendChild(btn);
      })(whiteKeys[w], w);
    }
    wrap.appendChild(whiteLayer);

    var blackLayer = el('div', { class: 'mt-kbd__blacks' });
    for (var b = 0; b < blackKeys.length; b++) {
      (function (midi) {
        // 直前の白鍵インデックスを探す
        var prevWhiteIdx = whiteIndexByMidi[midi - 1];
        if (prevWhiteIdx === undefined) {
          var nextWhiteIdx = whiteIndexByMidi[midi + 1];
          if (nextWhiteIdx === undefined) return;
          prevWhiteIdx = nextWhiteIdx - 1;
        }
        var leftPct = ((prevWhiteIdx + 1) / whiteCount) * 100;
        var widthPct = (0.64 / whiteCount) * 100;
        var btn = el('button', {
          type: 'button',
          class: 'mt-key mt-key--black',
          'data-midi': String(midi),
          'aria-label': keyAriaLabel(midi),
          style: 'left:' + leftPct.toFixed(3) + '%;width:' + widthPct.toFixed(3) + '%;',
          onClick: function (ev) { ev.stopPropagation(); press(midi); }
        }, [el('span', { class: 'mt-key__label', text: labelMode === 'none' ? '' : keyLabel(midi, labelMode) })]);
        keyMap[midi] = btn;
        blackLayer.appendChild(btn);
      })(blackKeys[b]);
    }
    wrap.appendChild(blackLayer);

    container.innerHTML = '';
    container.appendChild(wrap);

    return {
      highlight: function (midis, cls) {
        var c = cls || 'is-active';
        if (!Array.isArray(midis)) midis = [midis];
        for (var i = 0; i < midis.length; i++) {
          var k = keyMap[midis[i]];
          if (k) k.classList.add(c);
        }
      },
      clear: function (cls) {
        var classes = cls ? [cls] : ['is-active', 'is-correct', 'is-wrong', 'is-hint'];
        for (var mStr in keyMap) {
          if (!Object.prototype.hasOwnProperty.call(keyMap, mStr)) continue;
          for (var c = 0; c < classes.length; c++) keyMap[mStr].classList.remove(classes[c]);
        }
      },
      setLabels: function (mode) {
        labelMode = mode;
        for (var mStr in keyMap) {
          if (!Object.prototype.hasOwnProperty.call(keyMap, mStr)) continue;
          var span = keyMap[mStr].querySelector('.mt-key__label');
          if (span) span.textContent = keyLabel(Number(mStr), mode);
        }
      },
      destroy: function () {
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      }
    };
  }

  function choices(container, options, onPick) {
    if (typeof document === 'undefined' || !container) {
      return { mark: function () {}, disable: function () {}, reset: function () {}, getButtons: function () { return []; } };
    }
    var grid = el('div', { class: 'mt-choices' });
    var buttons = [];
    var rawLabels = [];
    var locked = false;

    for (var i = 0; i < options.length; i++) {
      (function (opt, idx) {
        var label = typeof opt === 'object' && opt !== null ? opt.label : String(opt);
        var value = typeof opt === 'object' && opt !== null && 'value' in opt ? opt.value : opt;
        var sub = typeof opt === 'object' && opt !== null ? opt.sub : null;
        rawLabels.push(label);

        var labelSpan = el('span', { class: 'mt-choice__label', text: label });
        var children = [el('span', { class: 'mt-choice__mark', 'aria-hidden': 'true' }), labelSpan];
        if (sub) children.push(el('span', { class: 'mt-choice__sub', text: sub }));

        var btn = el('button', {
          type: 'button',
          class: 'mt-choice',
          onClick: function () {
            if (locked) return;
            if (typeof onPick === 'function') onPick(idx, value, btn);
          }
        }, children);
        buttons.push(btn);
        grid.appendChild(btn);
      })(options[i], i);
    }

    container.innerHTML = '';
    container.appendChild(grid);

    return {
      mark: function (index, ok) {
        var btn = buttons[index];
        if (!btn) return;
        btn.classList.remove('is-correct', 'is-wrong');
        btn.classList.add(ok ? 'is-correct' : 'is-wrong');
        var markSpan = btn.querySelector('.mt-choice__mark');
        if (markSpan) markSpan.textContent = ok ? '✓' : '✗';
      },
      disable: function (flag) {
        locked = flag !== false;
        for (var j = 0; j < buttons.length; j++) buttons[j].disabled = locked;
      },
      reset: function () {
        locked = false;
        for (var j = 0; j < buttons.length; j++) {
          buttons[j].disabled = false;
          buttons[j].classList.remove('is-correct', 'is-wrong');
          var markSpan = buttons[j].querySelector('.mt-choice__mark');
          if (markSpan) markSpan.textContent = '';
        }
      },
      getButtons: function () { return buttons.slice(); }
    };
  }

  function renderResult(opts) {
    if (typeof document === 'undefined' || !opts || !opts.el) return null;
    var container = opts.el;
    var score = Math.max(0, Number(opts.score) || 0);
    var max = Math.max(1, Number(opts.max) || 1);
    var rate = Math.round((score / max) * 100);

    var res;
    if (opts.gainedXp === undefined && opts.nn) {
      res = recordGame(opts.nn, score, max);
    } else {
      res = {
        gainedXp: opts.gainedXp || 0,
        newBest: !!opts.newBest,
        cleared: opts.cleared !== undefined ? !!opts.cleared : (score / max >= 0.7),
        newBadges: opts.newBadges || []
      };
    }

    refreshHeaderXp();
    for (var b = 0; b < res.newBadges.length; b++) {
      badgeToast(res.newBadges[b]);
    }

    var box = el('section', { class: 'mt-card mt-result' });
    box.appendChild(el('div', {
      class: 'mt-result__badge ' + (res.cleared ? 'is-clear' : 'is-retry'),
      text: res.cleared ? '✓ クリア！' : '✗ もう少し！'
    }));
    box.appendChild(el('div', { class: 'mt-result__score' }, [
      el('strong', { text: score + ' / ' + max }),
      el('span', { class: 'mt-result__rate', text: '正答率 ' + rate + '%' })
    ]));

    var meta = el('div', { class: 'mt-result__meta' });
    meta.appendChild(el('span', { class: 'mt-pill mt-pill--xp', text: '+' + res.gainedXp + ' XP' }));
    if (res.newBest) meta.appendChild(el('span', { class: 'mt-pill mt-pill--best', text: '★ ベスト更新！' }));
    box.appendChild(meta);

    if (res.newBadges.length > 0) {
      var bWrap = el('div', { class: 'mt-result__newbadges' });
      for (var nb = 0; nb < res.newBadges.length; nb++) {
        bWrap.appendChild(el('div', { class: 'mt-badge-mini', text: '★ バッジ獲得：' + res.newBadges[nb].name }));
      }
      box.appendChild(bWrap);
    }

    var review = Array.isArray(opts.review) ? opts.review : [];
    if (review.length > 0) {
      var revSec = el('div', { class: 'mt-result__review' }, [
        el('h3', { text: '間違えた問題の振り返り' })
      ]);
      var list = el('ul', { class: 'mt-review-list' });
      for (var i = 0; i < review.length; i++) {
        var r = review[i];
        var item = el('li', { class: 'mt-review-item' }, [
          el('div', { class: 'mt-review-q', text: '✗ ' + (r.prompt || '') }),
          el('div', { class: 'mt-review-a', text: 'あなたの回答：' + (r.yours || '-') + ' ／ 正解：' + (r.correct || '-') })
        ]);
        if (r.explain) item.appendChild(el('div', { class: 'mt-review-exp', text: r.explain }));
        list.appendChild(item);
      }
      revSec.appendChild(list);
      box.appendChild(revSec);
    }

    var actions = el('div', { class: 'mt-actions' });
    if (typeof opts.onRetry === 'function') {
      actions.appendChild(el('button', {
        type: 'button',
        class: 'mt-btn mt-btn--primary',
        text: 'もう一度あそぶ',
        onClick: opts.onRetry
      }));
    }
    actions.appendChild(el('a', { class: 'mt-btn mt-btn--secondary', href: '../index.html', text: 'トップへ戻る' }));
    box.appendChild(actions);

    container.innerHTML = '';
    container.appendChild(box);
    return res;
  }

  function game(config) {
    if (typeof document === 'undefined' || !config || !config.el) return null;
    var container = config.el;
    var lesson = config.nn ? findLesson(config.nn) : null;
    var totalRounds = config.rounds || 10;
    var diffs = config.difficulties || [
      { id: 'easy',   label: 'やさしい' },
      { id: 'normal', label: 'ふつう' },
      { id: 'hard',   label: 'むずかしい' }
    ];
    var selectedDiff = config.defaultDifficulty || diffs[0].id;
    var state = {
      index: 0,
      score: 0,
      mistakes: [],
      rng: null,
      currentRound: null
    };

    function renderStart() {
      var card = el('section', { class: 'mt-card mt-game-start' });
      card.appendChild(el('h1', { class: 'mt-game-title', text: config.title || (lesson ? lesson.game : 'ミニゲーム') }));
      if (config.description) {
        var descLines = Array.isArray(config.description) ? config.description : [config.description];
        var dWrap = el('div', { class: 'mt-game-desc' });
        for (var i = 0; i < descLines.length; i++) {
          dWrap.appendChild(el('p', { text: descLines[i] }));
        }
        card.appendChild(dWrap);
      }

      if (diffs.length > 1) {
        var diffGroup = el('div', { class: 'mt-diffs', role: 'radiogroup', 'aria-label': '難易度選択' });
        for (var d = 0; d < diffs.length; d++) {
          (function (df) {
            var btn = el('button', {
              type: 'button',
              class: 'mt-diff-btn' + (df.id === selectedDiff ? ' is-selected' : ''),
              'aria-pressed': df.id === selectedDiff ? 'true' : 'false',
              text: df.label,
              onClick: function () {
                selectedDiff = df.id;
                var all = diffGroup.querySelectorAll('.mt-diff-btn');
                for (var j = 0; j < all.length; j++) {
                  all[j].classList.remove('is-selected');
                  all[j].setAttribute('aria-pressed', 'false');
                }
                btn.classList.add('is-selected');
                btn.setAttribute('aria-pressed', 'true');
              }
            });
            diffGroup.appendChild(btn);
          })(diffs[d]);
        }
        card.appendChild(diffGroup);
      }

      card.appendChild(el('div', { class: 'mt-actions' }, [
        el('button', {
          type: 'button',
          class: 'mt-btn mt-btn--primary mt-btn--lg',
          text: 'スタート',
          onClick: function () {
            unlockAudio();
            startGame();
          }
        })
      ]));

      container.innerHTML = '';
      container.appendChild(card);
    }

    function startGame() {
      state.index = 0;
      state.score = 0;
      state.mistakes = [];
      state.rng = config.seed !== undefined ? makeRng(config.seed) : Math.random;
      renderRound();
    }

    function finishGame() {
      var res = config.nn ? recordGame(config.nn, state.score, totalRounds) : {
        gainedXp: 0, newBest: false, cleared: state.score / totalRounds >= 0.7, newBadges: []
      };
      renderResult({
        el: container,
        nn: config.nn,
        score: state.score,
        max: totalRounds,
        review: state.mistakes,
        gainedXp: res.gainedXp,
        newBest: res.newBest,
        cleared: res.cleared,
        newBadges: res.newBadges,
        onRetry: renderStart
      });
    }

    function renderRound() {
      if (state.index >= totalRounds) {
        finishGame();
        return;
      }
      var round = config.makeRound(state.index, state.rng, selectedDiff);
      state.currentRound = round;
      var answered = false;

      var card = el('section', { class: 'mt-card mt-game-play' });
      var hud = el('div', { class: 'mt-hud' }, [
        el('span', { class: 'mt-hud__round', text: (state.index + 1) + ' / ' + totalRounds }),
        el('span', { class: 'mt-hud__score', text: 'スコア ' + state.score })
      ]);
      card.appendChild(hud);

      var bar = el('div', { class: 'mt-progress' }, [
        el('div', {
          class: 'mt-progress__bar',
          style: 'width:' + Math.round((state.index / totalRounds) * 100) + '%;'
        })
      ]);
      card.appendChild(bar);

      card.appendChild(el('h2', { class: 'mt-prompt', text: round.prompt || '' }));

      var toolsRow = el('div', { class: 'mt-game-tools' });
      if (typeof round.play === 'function') {
        toolsRow.appendChild(el('button', {
          type: 'button',
          class: 'mt-btn mt-btn--secondary mt-btn--small',
          text: '▶ もう一度聞く',
          onClick: function () {
            unlockAudio();
            stopAll();
            round.play();
          }
        }));
      }
      var hintBox = null;
      if (round.hint) {
        hintBox = el('div', { class: 'mt-hint-box', hidden: true, text: round.hint });
        toolsRow.appendChild(el('button', {
          type: 'button',
          class: 'mt-btn mt-btn--ghost mt-btn--small',
          text: '💡 ヒント',
          onClick: function () {
            hintBox.hidden = !hintBox.hidden;
          }
        }));
      }
      if (toolsRow.childNodes.length > 0) card.appendChild(toolsRow);
      if (hintBox) card.appendChild(hintBox);

      var area = el('div', { class: 'mt-game-area' });
      card.appendChild(area);

      var feedback = el('div', { class: 'mt-feedback', hidden: true });
      card.appendChild(feedback);

      function labelForAnswer(ans) {
        if (round.answerLabel) return round.answerLabel;
        if (Array.isArray(round.options) && typeof ans === 'number' && round.options[ans] !== undefined) {
          var o = round.options[ans];
          return typeof o === 'object' && o !== null ? o.label : String(o);
        }
        return String(ans);
      }

      function completeRound(ok, yoursLabel) {
        if (answered) return;
        answered = true;
        if (ok) {
          state.score += 1;
        } else {
          state.mistakes.push({
            prompt: round.prompt,
            yours: yoursLabel,
            correct: labelForAnswer(round.answer),
            explain: round.explain || ''
          });
        }

        feedback.hidden = false;
        feedback.className = 'mt-feedback ' + (ok ? 'is-correct' : 'is-wrong');
        feedback.innerHTML = '';
        feedback.appendChild(el('div', {
          class: 'mt-feedback__title',
          text: ok ? '✓ 正解！' : '✗ 残念… 正解：' + labelForAnswer(round.answer)
        }));
        if (round.explain) {
          feedback.appendChild(el('div', { class: 'mt-feedback__exp', text: round.explain }));
        }
        feedback.appendChild(el('div', { class: 'mt-actions' }, [
          el('button', {
            type: 'button',
            class: 'mt-btn mt-btn--primary',
            text: state.index + 1 >= totalRounds ? '結果を見る' : '次へ →',
            onClick: function () {
              stopAll();
              state.index += 1;
              renderRound();
            }
          })
        ]));
        hud.querySelector('.mt-hud__score').textContent = 'スコア ' + state.score;
      }

      if (typeof round.custom === 'function') {
        round.custom(area, {
          submit: completeRound,
          difficulty: selectedDiff,
          round: round
        });
      } else if (Array.isArray(round.options)) {
        var ch = choices(area, round.options, function (idx, value) {
          if (answered) return;
          var ok = (idx === round.answer) || (value === round.answer);
          ch.mark(idx, ok);
          if (!ok && typeof round.answer === 'number') {
            ch.mark(round.answer, true);
          } else if (!ok) {
            for (var oi = 0; oi < round.options.length; oi++) {
              var ov = typeof round.options[oi] === 'object' ? round.options[oi].value : round.options[oi];
              if (ov === round.answer) ch.mark(oi, true);
            }
          }
          ch.disable(true);
          var picked = round.options[idx];
          var yoursText = typeof picked === 'object' && picked !== null ? picked.label : String(picked);
          completeRound(ok, yoursText);
        });
      }

      container.innerHTML = '';
      container.appendChild(card);

      if (typeof round.play === 'function') {
        setTimeout(function () {
          if (state.currentRound === round) round.play();
        }, 120);
      }
    }

    renderStart();
    return { restart: renderStart };
  }

  var ui = {
    header: header,
    keyboard: keyboard,
    choices: choices,
    game: game,
    result: renderResult,
    toast: toast,
    badgeToast: badgeToast
  };

  return {
    LESSONS: LESSONS,
    theory: theory,
    audio: audio,
    progress: progress,
    ui: ui
  };
});
