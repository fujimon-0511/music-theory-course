/* mt-game.js - 作曲・編曲のための音楽理論講座 共通ゲームエンジン (UMD) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.MTG = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function getMT() {
    if (root && root.MT) return root.MT;
    if (typeof window !== 'undefined' && window.MT) return window.MT;
    return null;
  }

  function padNN(nn) {
    var s = String(nn == null ? '' : nn);
    return s.length === 1 ? '0' + s : s;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  /* =========================================================
   * 時計（AudioContext 優先、0 のままなら performance.now() 予備時計）
   * ========================================================= */
  var clockEpochMs = (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
  var lastRawAudio = -1;
  var lastRawPerf = 0;

  function perfSec() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return (performance.now() - clockEpochMs) / 1000;
    }
    return (Date.now() - clockEpochMs) / 1000;
  }

  function clockNow() {
    var p = perfSec();
    var mt = getMT();
    var t = 0;
    if (mt && mt.audio && typeof mt.audio.now === 'function') {
      t = mt.audio.now();
    }
    if (typeof t === 'number' && isFinite(t) && t > 0) {
      if (t !== lastRawAudio) {
        lastRawAudio = t;
        lastRawPerf = p;
        return t;
      }
      if (p - lastRawPerf > 0.2) {
        return t + (p - lastRawPerf);
      }
      return t;
    }
    return p;
  }

  /* =========================================================
   * 1. KEYMAP / keyToMidi / midiToKeyLabel / オクターブ移動（純粋関数）
   * ========================================================= */
  var KEYMAP = {
    KeyA: 0,
    KeyW: 1,
    KeyS: 2,
    KeyE: 3,
    KeyD: 4,
    KeyF: 5,
    KeyT: 6,
    KeyG: 7,
    KeyY: 8,
    KeyH: 9,
    KeyU: 10,
    KeyJ: 11,
    KeyK: 12,
    KeyO: 13,
    KeyL: 14,
    KeyP: 15,
    Semicolon: 16
  };

  var KEY_CODES_BY_OFFSET = [
    'KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG',
    'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'
  ];

  var KEY_LABELS_BY_OFFSET = [
    'A', 'W', 'S', 'E', 'D', 'F', 'T', 'G',
    'Y', 'H', 'U', 'J', 'K', 'O', 'L', 'P', ';'
  ];

  function keyToMidi(code, baseMidi) {
    if (typeof code !== 'string') return null;
    if (!Object.prototype.hasOwnProperty.call(KEYMAP, code)) return null;
    var base = baseMidi === undefined ? 60 : Math.round(Number(baseMidi));
    if (!isFinite(base)) return null;
    return base + KEYMAP[code];
  }

  function midiToKeyLabel(midi, baseMidi) {
    if (typeof midi !== 'number' || !isFinite(midi)) return '';
    var base = baseMidi === undefined ? 60 : Math.round(Number(baseMidi));
    if (!isFinite(base)) return '';
    var diff = Math.round(midi) - base;
    if (diff < 0 || diff >= KEY_LABELS_BY_OFFSET.length) return '';
    return KEY_LABELS_BY_OFFSET[diff];
  }

  function midiToKeyCode(midi, baseMidi) {
    if (typeof midi !== 'number' || !isFinite(midi)) return null;
    var base = baseMidi === undefined ? 60 : Math.round(Number(baseMidi));
    if (!isFinite(base)) return null;
    var diff = Math.round(midi) - base;
    if (diff < 0 || diff >= KEY_CODES_BY_OFFSET.length) return null;
    return KEY_CODES_BY_OFFSET[diff];
  }

  function shiftOctave(baseMidi, codeOrDir, opts) {
    opts = opts || {};
    var base = baseMidi === undefined ? 60 : Math.round(Number(baseMidi));
    var min = opts.min !== undefined ? Math.round(Number(opts.min)) : 36;
    var max = opts.max !== undefined ? Math.round(Number(opts.max)) : 84;
    if (min > max) {
      var tmp = min; min = max; max = tmp;
    }
    var dir = 0;
    if (codeOrDir === 'KeyZ' || codeOrDir === -1) dir = -1;
    else if (codeOrDir === 'KeyX' || codeOrDir === 1) dir = 1;
    return clamp(base + dir * 12, min, max);
  }

  function codeToLabel(code) {
    if (typeof code !== 'string') return '';
    if (code === 'Space') return 'Space';
    if (code === 'Enter') return 'Enter';
    if (code === 'Escape') return 'Esc';
    if (code === 'Semicolon') return ';';
    if (code === 'ArrowLeft') return '←';
    if (code === 'ArrowRight') return '→';
    if (code === 'ArrowUp') return '↑';
    if (code === 'ArrowDown') return '↓';
    if (code.indexOf('Key') === 0 && code.length === 4) return code.slice(3);
    if (code.indexOf('Digit') === 0 && code.length === 6) return code.slice(5);
    return code;
  }

  /* =========================================================
   * 2. タイミング判定・タップ照合（純粋関数）
   * ========================================================= */
  var DEFAULT_TIMING_WIN = { perfect: 0.05, good: 0.12 };

  function judgeTiming(deltaSec, win) {
    if (typeof deltaSec !== 'number' || !isFinite(deltaSec)) return 'miss';
    var w = win || DEFAULT_TIMING_WIN;
    var p = w.perfect !== undefined ? Number(w.perfect) : DEFAULT_TIMING_WIN.perfect;
    var g = w.good !== undefined ? Number(w.good) : DEFAULT_TIMING_WIN.good;
    var abs = Math.abs(deltaSec);
    if (abs <= p) return 'perfect';
    if (abs <= g) return 'good';
    return 'miss';
  }

  function matchTap(notes, tapTime, opts) {
    if (!Array.isArray(notes) || typeof tapTime !== 'number' || !isFinite(tapTime)) {
      return null;
    }
    opts = opts || {};
    var offsetSec = Number(opts.offsetSec) || 0;
    var adjTime = tapTime - offsetSec;
    var win = opts.win || DEFAULT_TIMING_WIN;
    var good = win.good !== undefined ? Number(win.good) : DEFAULT_TIMING_WIN.good;
    var hasLane = opts.lane !== undefined && opts.lane !== null;

    var best = null;
    var bestAbs = Infinity;

    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n || n.judged) continue;
      if (typeof n.t !== 'number' || !isFinite(n.t)) continue;
      if (hasLane) {
        var nl = n.lane === undefined ? 0 : n.lane;
        if (nl !== opts.lane) continue;
      }
      var abs = Math.abs(adjTime - n.t);
      if (abs <= good) {
        if (abs < bestAbs || (abs === bestAbs && best && n.t < best.t)) {
          bestAbs = abs;
          best = n;
        }
      }
    }
    return best;
  }

  /* =========================================================
   * 3. スコア・コンボ・ライフ・星（純粋関数）
   * ========================================================= */
  var HIT_BASE_POINTS = {
    perfect: 100,
    good: 60,
    ok: 80
  };

  function createScore(opts) {
    opts = opts || {};
    var hpCfg = null;
    if (opts.hp !== undefined && opts.hp !== null && opts.hp !== false) {
      hpCfg = typeof opts.hp === 'object' ? opts.hp : opts;
    }
    var useHp = hpCfg !== null;
    var maxHp = 100;
    var hp = 100;
    var missDamage = 10;
    var healPerfect = 2;
    var healGood = 1;
    var healOk = 0;

    if (useHp) {
      var rawMax = hpCfg.maxHp !== undefined ? hpCfg.maxHp
        : (hpCfg.max !== undefined ? hpCfg.max : 100);
      maxHp = isFinite(Number(rawMax)) && Number(rawMax) > 0 ? Number(rawMax) : 100;
      var rawHp = typeof opts.hp === 'number'
        ? opts.hp
        : (hpCfg.hp !== undefined ? hpCfg.hp : (hpCfg.initial !== undefined ? hpCfg.initial : maxHp));
      hp = clamp(isFinite(Number(rawHp)) ? Number(rawHp) : maxHp, 0, maxHp);
      missDamage = hpCfg.missDamage !== undefined ? Math.max(0, Number(hpCfg.missDamage) || 0) : 10;
      healPerfect = hpCfg.healPerfect !== undefined ? Math.max(0, Number(hpCfg.healPerfect) || 0) : 2;
      healGood = hpCfg.healGood !== undefined ? Math.max(0, Number(hpCfg.healGood) || 0) : 1;
      healOk = hpCfg.healOk !== undefined ? Math.max(0, Number(hpCfg.healOk) || 0) : 0;
    }

    var initLives = opts.lives === undefined ? 3 : Number(opts.lives);
    var score = 0;
    var combo = 0;
    var maxCombo = 0;
    var lives = isFinite(initLives) ? Math.max(0, Math.floor(initLives)) : initLives;
    var hits = { perfect: 0, good: 0, ok: 0, miss: 0 };

    function hit(kind) {
      var k = Object.prototype.hasOwnProperty.call(HIT_BASE_POINTS, kind) ? kind : 'ok';
      var base = HIT_BASE_POINTS[k];
      var mult = 1 + Math.min(combo, 50) / 50;
      var pts = Math.round(base * mult);
      score += pts;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      hits[k] += 1;
      if (useHp && hp > 0) {
        var heal = k === 'perfect' ? healPerfect : (k === 'good' ? healGood : healOk);
        if (heal > 0) {
          hp = clamp(hp + heal, 0, maxHp);
        }
      }
      return pts;
    }

    function miss() {
      combo = 0;
      if (useHp) {
        hp = clamp(hp - missDamage, 0, maxHp);
      } else if (isFinite(lives)) {
        lives = Math.max(0, lives - 1);
      }
      hits.miss += 1;
      return state();
    }

    function bonus(n) {
      var add = Math.round(Number(n) || 0);
      if (add !== 0) {
        score = Math.max(0, score + add);
      }
      return score;
    }

    function state() {
      var res = {
        score: score,
        combo: combo,
        maxCombo: maxCombo,
        lives: lives,
        hits: {
          perfect: hits.perfect,
          good: hits.good,
          ok: hits.ok,
          miss: hits.miss
        },
        over: useHp ? (hp <= 0) : (lives <= 0)
      };
      if (useHp) {
        res.hp = hp;
      }
      return res;
    }

    return {
      hit: hit,
      miss: miss,
      bonus: bonus,
      state: state
    };
  }

  function stars(score, max, over) {
    if (over) return 0;
    var m = Number(max);
    if (!isFinite(m) || m <= 0) return 0;
    var s = Math.max(0, Number(score) || 0);
    var ratio = s / m;
    if (ratio >= 0.95) return 3;
    if (ratio >= 0.85) return 2;
    if (ratio >= 0.70) return 1;
    return 0;
  }

  /* =========================================================
   * 4. stageStore（localStorage + メモリフォールバック）
   * ========================================================= */
  var STAGES_STORAGE_KEY = 'mtc-stages-v1';
  var memoryStages = {};

  function loadAllStages() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        var raw = window.localStorage.getItem(STAGES_STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
        return {};
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(memoryStages));
  }

  function saveAllStages(data) {
    var copy = JSON.parse(JSON.stringify(data || {}));
    memoryStages = copy;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STAGES_STORAGE_KEY, JSON.stringify(copy));
      }
    } catch (e) {}
  }

  var stageStore = {
    STORAGE_KEY: STAGES_STORAGE_KEY,
    get: function (nn) {
      var all = loadAllStages();
      var key = padNN(nn);
      var entry = all[key];
      if (!entry || typeof entry !== 'object') return {};
      return JSON.parse(JSON.stringify(entry));
    },
    save: function (nn, stageId, st, score) {
      var all = loadAllStages();
      var key = padNN(nn);
      if (!all[key] || typeof all[key] !== 'object') all[key] = {};
      var id = String(stageId);
      var prev = all[key][id] || { stars: 0, hi: 0 };
      var prevStars = Math.max(0, Math.floor(Number(prev.stars) || 0));
      var prevHi = Math.max(0, Math.round(Number(prev.hi) || 0));
      var nextStars = clamp(Math.floor(Number(st) || 0), 0, 3);
      var nextScore = Math.max(0, Math.round(Number(score) || 0));

      var newStars = nextStars > prevStars;
      var newHi = nextScore > prevHi;

      all[key][id] = {
        stars: newStars ? nextStars : prevStars,
        hi: newHi ? nextScore : prevHi
      };
      saveAllStages(all);
      return { newHi: newHi, newStars: newStars };
    },
    isUnlocked: function (nn, stages, idx) {
      var i = Math.floor(Number(idx) || 0);
      if (i <= 0) return true;
      if (!Array.isArray(stages) || !stages[i - 1]) return false;
      var prevStage = stages[i - 1];
      var prevId = typeof prevStage === 'string' ? prevStage : prevStage.id;
      var saved = stageStore.get(nn);
      var rec = saved[String(prevId)];
      return !!(rec && Number(rec.stars) >= 1);
    },
    reset: function (nn) {
      if (nn === undefined) {
        memoryStages = {};
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.removeItem(STAGES_STORAGE_KEY);
          }
        } catch (e) {}
        return;
      }
      var all = loadAllStages();
      delete all[padNN(nn)];
      saveAllStages(all);
    }
  };

  /* =========================================================
   * 5. settings（localStorage + メモリフォールバック）
   * ========================================================= */
  var SETTINGS_STORAGE_KEY = 'mtc-settings-v1';
  var DEFAULT_SETTINGS = { offsetMs: 0, keyLabels: true, volume: 0.8 };
  var memorySettings = null;

  function normalizeSettings(raw) {
    var s = raw && typeof raw === 'object' ? raw : {};
    var offsetMs = Math.round(Number(s.offsetMs));
    if (!isFinite(offsetMs)) offsetMs = DEFAULT_SETTINGS.offsetMs;
    offsetMs = clamp(offsetMs, -200, 200);

    var keyLabels = s.keyLabels === undefined ? DEFAULT_SETTINGS.keyLabels : !!s.keyLabels;

    var volume = Number(s.volume);
    if (!isFinite(volume)) volume = DEFAULT_SETTINGS.volume;
    volume = clamp(Math.round(volume * 100) / 100, 0, 1);

    return { offsetMs: offsetMs, keyLabels: keyLabels, volume: volume };
  }

  var settings = {
    STORAGE_KEY: SETTINGS_STORAGE_KEY,
    DEFAULTS: { offsetMs: 0, keyLabels: true, volume: 0.8 },
    get: function () {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          var raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
          if (raw) return normalizeSettings(JSON.parse(raw));
        }
      } catch (e) {}
      return normalizeSettings(memorySettings || DEFAULT_SETTINGS);
    },
    set: function (partial) {
      var cur = settings.get();
      var merged = {
        offsetMs: partial && 'offsetMs' in partial ? partial.offsetMs : cur.offsetMs,
        keyLabels: partial && 'keyLabels' in partial ? partial.keyLabels : cur.keyLabels,
        volume: partial && 'volume' in partial ? partial.volume : cur.volume
      };
      var norm = normalizeSettings(merged);
      memorySettings = norm;
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(norm));
        }
      } catch (e) {}
      var mt = getMT();
      if (mt && mt.audio && typeof mt.audio.setVolume === 'function') {
        mt.audio.setVolume(norm.volume);
      }
      return norm;
    },
    reset: function () {
      memorySettings = normalizeSettings(DEFAULT_SETTINGS);
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
        }
      } catch (e) {}
      return settings.get();
    }
  };

  /* =========================================================
   * 6. URL パラメータ / デバッグ・自動プレイ状態
   * ========================================================= */
  function readUrlFlag(name) {
    if (typeof location === 'undefined' || !location.search) return null;
    try {
      var params = new URLSearchParams(location.search);
      return params.get(name);
    } catch (e) {
      var re = new RegExp('[?&]' + name + '=([^&]*)');
      var m = re.exec(location.search);
      return m ? decodeURIComponent(m[1]) : null;
    }
  }

  var activeRunner = null;

  var debug = {
    autoplay: readUrlFlag('autoplay') === '1',
    quick: readUrlFlag('quick') === '1',
    playAll: function () {
      if (!activeRunner) {
        return Promise.resolve([]);
      }
      return activeRunner.playAll();
    },
    playStage: function (idx) {
      if (!activeRunner) {
        return Promise.resolve(null);
      }
      return activeRunner.playStageAuto(idx);
    }
  };

  function isAutoplay() {
    return !!(debug.autoplay || readUrlFlag('autoplay') === '1');
  }

  function isQuick() {
    return !!(debug.quick || readUrlFlag('quick') === '1');
  }

  /* =========================================================
   * 7. DOM ユーティリティ
   * ========================================================= */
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

  function isEditableTarget(target) {
    if (!target || !target.tagName) return false;
    var tag = target.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target.isContentEditable;
  }

  function prefersReducedMotion() {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* =========================================================
   * 8. MTG.sfx（短い合成効果音）
   * ========================================================= */
  function sfx(name) {
    var mt = getMT();
    if (!mt || !mt.audio || !mt.audio.isSupported()) return;
    try {
      if (name === 'ok') {
        mt.audio.playArp([76, 83], { step: 0.05, dur: 0.14, vel: 0.52, inst: 'pluck' });
      } else if (name === 'perfect') {
        mt.audio.playArp([76, 80, 83], { step: 0.038, dur: 0.16, vel: 0.58, inst: 'pluck' });
      } else if (name === 'ng') {
        mt.audio.playNote(45, { when: 0, dur: 0.13, vel: 0.48, inst: 'synth' });
        mt.audio.playNote(41, { when: 0.065, dur: 0.18, vel: 0.48, inst: 'synth' });
      } else if (name === 'combo') {
        mt.audio.playArp([72, 76, 79, 84], { step: 0.042, dur: 0.16, vel: 0.52, inst: 'epiano' });
      } else if (name === 'clear') {
        mt.audio.playArp([60, 64, 67, 72], { step: 0.075, dur: 0.34, vel: 0.62, inst: 'piano' });
      } else if (name === 'over') {
        mt.audio.playArp([60, 58, 55, 51], { step: 0.1, dur: 0.24, vel: 0.52, inst: 'epiano' });
      } else if (name === 'count') {
        mt.audio.playNote(76, { dur: 0.08, vel: 0.45, inst: 'epiano' });
      } else if (name === 'go') {
        mt.audio.playNote(88, { dur: 0.16, vel: 0.55, inst: 'epiano' });
      } else if (name === 'tick') {
        mt.audio.playNote(84, { dur: 0.045, vel: 0.36, inst: 'pluck' });
      }
    } catch (e) {}
  }

  /* =========================================================
   * 9. MTG.fx（視覚演出・prefers-reduced-motion 配慮）
   * ========================================================= */
  var fx = {
    pop: function (text, x, y, cls) {
      if (typeof document === 'undefined') return;
      var node = el('div', {
        class: 'mtg-pop' + (cls ? ' mtg-pop--' + cls : ''),
        text: String(text == null ? '' : text),
        'aria-hidden': 'true'
      });
      var hasPos = typeof x === 'number' && isFinite(x) && typeof y === 'number' && isFinite(y);
      if (hasPos) {
        node.style.left = Math.round(x) + 'px';
        node.style.top = Math.round(y) + 'px';
      } else {
        node.classList.add('mtg-pop--center');
      }
      document.body.appendChild(node);

      if (typeof window !== 'undefined') {
        var cw = document.documentElement && document.documentElement.clientWidth;
        var ch = document.documentElement && document.documentElement.clientHeight;
        var vw = (cw && window.innerWidth) ? Math.min(cw, window.innerWidth) : (cw || window.innerWidth || 360);
        var vh = (ch && window.innerHeight) ? Math.min(ch, window.innerHeight) : (ch || window.innerHeight || 640);
        var pad = 10;
        var rect = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
        var w = Math.max(node.offsetWidth || 0, rect ? rect.width : 0);
        var h = Math.max(node.offsetHeight || 0, rect ? rect.height : 0);
        var halfW = (w * 1.05) / 2;
        var halfH = h / 2;
        var rawX = hasPos ? x : vw / 2;
        var rawY = hasPos ? y : vh * 0.34;
        var minX = Math.min(vw / 2, pad + halfW);
        var maxX = Math.max(vw / 2, vw - pad - halfW);
        var minY = Math.min(vh / 2, pad + halfH + Math.ceil(h * 0.6));
        var maxY = Math.max(vh / 2, vh - pad - halfH);
        node.style.left = Math.round(clamp(rawX, minX, maxX)) + 'px';
        node.style.top = Math.round(clamp(rawY, minY, maxY)) + 'px';
      }

      setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 680);
    },
    flash: function (targetEl, kind) {
      if (!targetEl || !targetEl.classList) return;
      var cls = kind === 'ng' ? 'mtg-flash--ng' : 'mtg-flash--ok';
      targetEl.classList.remove('mtg-flash--ok', 'mtg-flash--ng');
      void targetEl.offsetWidth;
      targetEl.classList.add(cls);
      setTimeout(function () {
        targetEl.classList.remove(cls);
      }, 280);
    },
    shake: function (targetEl) {
      if (!targetEl || !targetEl.classList || prefersReducedMotion()) return;
      targetEl.classList.remove('mtg-shake');
      void targetEl.offsetWidth;
      targetEl.classList.add('mtg-shake');
      setTimeout(function () {
        targetEl.classList.remove('mtg-shake');
      }, 300);
    },
    combo: function (n) {
      if (typeof n !== 'number' || n < 2) return;
      if (typeof document !== 'undefined') {
        var comboEl = document.querySelector('.mtg-hud__combo');
        if (comboEl && !prefersReducedMotion()) {
          comboEl.classList.remove('is-bump');
          void comboEl.offsetWidth;
          comboEl.classList.add('is-bump');
        }
      }
      if (n >= 10 && n % 10 === 0) {
        sfx('combo');
        fx.pop(n + ' コンボ！', null, null, 'combo');
      }
    }
  };

  /* =========================================================
   * 10. MTG.piano（鍵盤部品：PC キー・マウス・複数指タッチ）
   * ========================================================= */
  function piano(container, opts) {
    if (typeof document === 'undefined' || !container) {
      return {
        mark: function () {},
        clear: function () {},
        setBase: function () {},
        getBase: function () { return 60; },
        setKeyLabels: function () {},
        setNoteLabels: function () {},
        press: function () {},
        destroy: function () {}
      };
    }
    var mt = getMT();
    opts = opts || {};
    var from = opts.from === undefined ? 60 : Math.round(opts.from);
    var to = opts.to === undefined ? 72 : Math.round(opts.to);
    var minBase = opts.minBase !== undefined ? opts.minBase : from;
    var maxBase = opts.maxBase !== undefined ? opts.maxBase : Math.max(from, to - 12);
    // baseMidi をオクターブ境界（12 刻み）に合わせるか指定値を使う
    var baseMidi = opts.baseMidi !== undefined ? Math.round(opts.baseMidi) : clamp(60, minBase, maxBase);
    var canShift = (opts.octaveShift !== false) && (maxBase > minBase);
    var playSound = opts.playSound !== false;
    var showKeyLabels = opts.keyLabels !== undefined ? !!opts.keyLabels : settings.get().keyLabels;
    var onNote = typeof opts.onNote === 'function' ? opts.onNote : null;
    var inst = opts.inst || 'piano';

    var wrap = el('div', { class: 'mtg-piano' + (showKeyLabels ? '' : ' is-no-keys') });
    var bar = el('div', { class: 'mtg-piano__bar' });
    var rangeLabel = el('span', { class: 'mtg-piano__range' });
    var shiftWrap = el('div', { class: 'mtg-piano__oct' });

    var zBtn = el('button', {
      type: 'button',
      class: 'mtg-oct-btn',
      text: 'Z オクターブ↓',
      onClick: function () { setBase(shiftOctave(baseMidi, 'KeyZ', { min: minBase, max: maxBase })); }
    });
    var xBtn = el('button', {
      type: 'button',
      class: 'mtg-oct-btn',
      text: 'X オクターブ↑',
      onClick: function () { setBase(shiftOctave(baseMidi, 'KeyX', { min: minBase, max: maxBase })); }
    });

    bar.appendChild(rangeLabel);
    if (canShift) {
      shiftWrap.appendChild(zBtn);
      shiftWrap.appendChild(xBtn);
      bar.appendChild(shiftWrap);
    }
    wrap.appendChild(bar);

    var kbdHost = el('div', { class: 'mtg-piano__kbd' });
    wrap.appendChild(kbdHost);

    var kbd = mt && mt.ui && typeof mt.ui.keyboard === 'function'
      ? mt.ui.keyboard(kbdHost, {
          from: from,
          to: to,
          labels: opts.labels || 'name',
          playSound: false,
          onPress: null
        })
      : { highlight: function () {}, clear: function () {}, setLabels: function () {}, destroy: function () {} };

    var keyButtons = {};
    var markTimers = {};
    var pointerHandlers = [];

    var btns = kbdHost.querySelectorAll('.mt-key');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        var m = Number(btn.getAttribute('data-midi'));
        keyButtons[m] = btn;
        var hintSpan = el('span', { class: 'mtg-key-hint', 'aria-hidden': 'true' });
        btn.appendChild(hintSpan);

        var onPtrDown = function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          triggerNote(m, clockNow(), 'pointer');
        };
        var onBtnKey = function (ev) {
          if (ev.code === 'Enter' || ev.code === 'Space') {
            ev.preventDefault();
            triggerNote(m, clockNow(), 'a11y');
          }
        };
        btn.addEventListener('pointerdown', onPtrDown);
        btn.addEventListener('keydown', onBtnKey);
        pointerHandlers.push({ btn: btn, down: onPtrDown, key: onBtnKey });
      })(btns[i]);
    }

    function noteLabelText(m) {
      if (mt && mt.theory) {
        return mt.theory.pretty(mt.theory.midiToName(m, { octave: true }));
      }
      return String(m);
    }

    function updateKeyHints() {
      var hi = Math.min(to, baseMidi + 16);
      rangeLabel.textContent = 'PCキー範囲：' + noteLabelText(baseMidi) + '(A) 〜 ' + noteLabelText(hi);
      if (canShift) {
        zBtn.disabled = baseMidi <= minBase;
        xBtn.disabled = baseMidi >= maxBase;
      }
      for (var mStr in keyButtons) {
        if (!Object.prototype.hasOwnProperty.call(keyButtons, mStr)) continue;
        var m = Number(mStr);
        var btn = keyButtons[mStr];
        var lbl = midiToKeyLabel(m, baseMidi);
        var span = btn.querySelector('.mtg-key-hint');
        if (span) span.textContent = lbl;
        if (lbl) btn.classList.add('is-in-keymap');
        else btn.classList.remove('is-in-keymap');
      }
    }

    function setBase(nextMidi) {
      var clamped = clamp(Math.round(Number(nextMidi) || from), minBase, maxBase);
      baseMidi = clamped;
      updateKeyHints();
    }

    function triggerNote(midi, t, src) {
      var m = Math.round(midi);
      var btn = keyButtons[m];
      if (btn) {
        btn.classList.add('is-pressed');
        setTimeout(function () { btn.classList.remove('is-pressed'); }, 150);
      }
      if (playSound && mt && mt.audio) {
        mt.audio.unlock();
        mt.audio.playNote(m, { dur: 0.45, vel: 0.8, inst: inst });
      }
      if (onNote) onNote(m, t === undefined ? clockNow() : t, src || 'key');
    }

    function mark(midis, kind) {
      var list = Array.isArray(midis) ? midis : [midis];
      var cls = kind === 'ng' ? 'mtg-key--ng' : (kind === 'target' ? 'mtg-key--target' : 'mtg-key--ok');
      for (var j = 0; j < list.length; j++) {
        var m = Math.round(list[j]);
        var btn = keyButtons[m];
        if (!btn) continue;
        btn.classList.remove('mtg-key--ok', 'mtg-key--ng', 'mtg-key--target');
        btn.classList.add(cls);
        if (kind === 'ok' || kind === 'ng') {
          if (markTimers[m]) clearTimeout(markTimers[m]);
          (function (mm, c) {
            markTimers[mm] = setTimeout(function () {
              if (keyButtons[mm]) keyButtons[mm].classList.remove(c);
            }, 340);
          })(m, cls);
        }
      }
    }

    function clear(kind) {
      var classes = kind ? ['mtg-key--' + kind] : ['mtg-key--ok', 'mtg-key--ng', 'mtg-key--target'];
      for (var mStr in keyButtons) {
        if (!Object.prototype.hasOwnProperty.call(keyButtons, mStr)) continue;
        for (var c = 0; c < classes.length; c++) {
          keyButtons[mStr].classList.remove(classes[c]);
        }
      }
    }

    var keyListener = null;
    if (opts.bindKeys !== false) {
      keyListener = function (ev) {
        if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (isEditableTarget(ev.target)) return;
        if (canShift && (ev.code === 'KeyZ' || ev.code === 'KeyX')) {
          ev.preventDefault();
          setBase(shiftOctave(baseMidi, ev.code, { min: minBase, max: maxBase }));
          return;
        }
        var m = keyToMidi(ev.code, baseMidi);
        if (m !== null && m >= from && m <= to) {
          ev.preventDefault();
          triggerNote(m, clockNow(), 'key');
        }
      };
      window.addEventListener('keydown', keyListener);
    }

    updateKeyHints();
    container.innerHTML = '';
    container.appendChild(wrap);

    return {
      from: from,
      to: to,
      mark: mark,
      clear: clear,
      setBase: setBase,
      getBase: function () { return baseMidi; },
      setKeyLabels: function (show) {
        showKeyLabels = !!show;
        wrap.classList.toggle('is-no-keys', !showKeyLabels);
      },
      setNoteLabels: function (mode) {
        if (kbd && typeof kbd.setLabels === 'function') kbd.setLabels(mode);
      },
      press: function (midi, src) {
        var m = Math.round(midi);
        if (canShift && (m < baseMidi || m > baseMidi + 16)) {
          // 自動プレイ時にオクターブ範囲外なら自動で寄せる
          var desired = baseMidi;
          while (m < desired && desired > minBase) desired = shiftOctave(desired, -1, { min: minBase, max: maxBase });
          while (m > desired + 16 && desired < maxBase) desired = shiftOctave(desired, 1, { min: minBase, max: maxBase });
          setBase(desired);
        }
        triggerNote(m, clockNow(), src || 'auto');
      },
      destroy: function () {
        if (keyListener) {
          window.removeEventListener('keydown', keyListener);
          keyListener = null;
        }
        for (var h = 0; h < pointerHandlers.length; h++) {
          pointerHandlers[h].btn.removeEventListener('pointerdown', pointerHandlers[h].down);
          pointerHandlers[h].btn.removeEventListener('keydown', pointerHandlers[h].key);
        }
        for (var mk in markTimers) {
          if (Object.prototype.hasOwnProperty.call(markTimers, mk)) clearTimeout(markTimers[mk]);
        }
        if (kbd && typeof kbd.destroy === 'function') kbd.destroy();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      }
    };
  }

  /* =========================================================
   * 11. MTG.pads（押しボタンパッド＋対応キー表示）
   * ========================================================= */
  function pads(container, opts) {
    if (typeof document === 'undefined' || !container) {
      return { trigger: function () {}, mark: function () {}, setPads: function () {}, destroy: function () {} };
    }
    opts = opts || {};
    var padList = Array.isArray(opts.pads) ? opts.pads.slice() : [];
    var onPad = typeof opts.onPad === 'function' ? opts.onPad : null;
    var showKeys = opts.keyLabels !== undefined ? !!opts.keyLabels : settings.get().keyLabels;
    var wrap = el('div', { class: 'mtg-pads' });
    var buttons = [];

    function trigger(idx, t) {
      var btn = buttons[idx];
      if (!btn || btn.disabled) return;
      btn.classList.add('is-pressed');
      setTimeout(function () { btn.classList.remove('is-pressed'); }, 140);
      if (onPad) onPad(idx, t === undefined ? clockNow() : t);
    }

    function render() {
      wrap.innerHTML = '';
      buttons = [];
      for (var i = 0; i < padList.length; i++) {
        (function (p, idx) {
          var children = [];
          if (p.key && showKeys) {
            children.push(el('span', { class: 'mtg-pad__key', text: codeToLabel(p.key) }));
          }
          children.push(el('span', { class: 'mtg-pad__label', text: p.label || String(idx + 1) }));
          if (p.sub) {
            children.push(el('span', { class: 'mtg-pad__sub', text: p.sub }));
          }
          var btn = el('button', {
            type: 'button',
            class: 'mtg-pad',
            'data-pad-index': String(idx)
          }, children);
          btn.addEventListener('pointerdown', function (ev) {
            ev.preventDefault();
            trigger(idx, clockNow());
          });
          btn.addEventListener('keydown', function (ev) {
            if (ev.code === 'Enter') {
              ev.preventDefault();
              trigger(idx, clockNow());
            }
          });
          buttons.push(btn);
          wrap.appendChild(btn);
        })(padList[i], i);
      }
    }

    var keyListener = null;
    if (opts.bindKeys !== false) {
      keyListener = function (ev) {
        if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (isEditableTarget(ev.target)) return;
        for (var i = 0; i < padList.length; i++) {
          if (padList[i].key && padList[i].key === ev.code) {
            ev.preventDefault();
            trigger(i, clockNow());
            return;
          }
        }
      };
      window.addEventListener('keydown', keyListener);
    }

    render();
    container.innerHTML = '';
    container.appendChild(wrap);

    return {
      trigger: trigger,
      mark: function (idx, kind) {
        var btn = buttons[idx];
        if (!btn) return;
        var cls = kind === 'ng' ? 'is-ng' : 'is-ok';
        btn.classList.remove('is-ok', 'is-ng');
        btn.classList.add(cls);
        setTimeout(function () { btn.classList.remove(cls); }, 280);
      },
      setPads: function (nextList) {
        padList = Array.isArray(nextList) ? nextList.slice() : [];
        render();
      },
      destroy: function () {
        if (keyListener) {
          window.removeEventListener('keydown', keyListener);
          keyListener = null;
        }
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      }
    };
  }

  /* =========================================================
   * 12. MTG.highway（ノーツレーン canvas + タイミング判定）
   * ========================================================= */
  function highway(container, opts) {
    if (typeof document === 'undefined' || !container) {
      return { addNotes: function () {}, stop: function () {}, hitLane: function () {}, getNotes: function () { return []; } };
    }
    opts = opts || {};
    var lanes = Array.isArray(opts.lanes) && opts.lanes.length > 0
      ? opts.lanes
      : [{ key: 'Space', label: 'タップ' }];
    var isSingleLane = lanes.length === 1;
    var speed = Math.max(0.4, Number(opts.speed) || 1.6);
    var win = opts.win || DEFAULT_TIMING_WIN;
    var onJudge = typeof opts.onJudge === 'function' ? opts.onJudge : null;
    var onTap = typeof opts.onTap === 'function' ? opts.onTap : null;
    var notes = Array.isArray(opts.notes) ? opts.notes.map(function (n) { return Object.assign({}, n); }) : [];

    var wrap = el('div', { class: 'mtg-highway' + (isSingleLane ? ' mtg-highway--single' : '') });
    var judgeBanner = el('div', { class: 'mtg-highway__judge', 'aria-live': 'polite' });
    var canvas = el('canvas', { class: 'mtg-highway__canvas', width: isSingleLane ? '260' : '480', height: '240' });
    var laneBar = el('div', { class: 'mtg-highway__lanes' });

    wrap.appendChild(judgeBanner);
    wrap.appendChild(canvas);
    wrap.appendChild(laneBar);

    var laneFlash = [];
    for (var l = 0; l < lanes.length; l++) laneFlash.push(0);

    var stopped = false;
    var rafId = null;
    var bannerTimer = null;

    function drawRoundRect(c, x, y, w, h, r) {
      var radius = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + radius, y);
      c.lineTo(x + w - radius, y);
      c.quadraticCurveTo(x + w, y, x + w, y + radius);
      c.lineTo(x + w, y + h - radius);
      c.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      c.lineTo(x + radius, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - radius);
      c.lineTo(x, y + radius);
      c.quadraticCurveTo(x, y, x + radius, y);
      c.closePath();
    }

    var lastFitKey = '';
    function fitCanvasHeight() {
      if (stopped || typeof window === 'undefined') return;
      var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
      if (!vh) return;
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      if (!rect || rect.width <= 0) return;
      var scrollY = window.scrollY || window.pageYOffset || 0;
      var topInDoc = Math.round(rect.top + scrollY);
      var laneH = laneBar ? (laneBar.offsetHeight || 54) : 54;
      var fitKey = vh + ':' + topInDoc + ':' + laneH;
      if (fitKey === lastFitKey) return;
      lastFitKey = fitKey;
      var avail = Math.floor(vh - topInDoc - laneH - 32);
      var targetH = clamp(avail, 110, 240);
      canvas.style.height = targetH + 'px';
    }

    function showJudge(kind) {
      var label = kind === 'perfect' ? 'Perfect!' : (kind === 'good' ? 'Good' : 'Miss');
      judgeBanner.textContent = label;
      judgeBanner.className = 'mtg-highway__judge is-' + kind;
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(function () {
        judgeBanner.textContent = '';
        judgeBanner.className = 'mtg-highway__judge';
      }, 420);
    }

    function hitLane(laneIdx, tapTime) {
      if (stopped) return null;
      var t = tapTime === undefined ? clockNow() : tapTime;
      if (laneIdx >= 0 && laneIdx < laneFlash.length) {
        laneFlash[laneIdx] = 1;
      }
      var offsetSec = settings.get().offsetMs / 1000;
      var matched = matchTap(notes, t, { lane: laneIdx, offsetSec: offsetSec, win: win });
      if (!matched) {
        if (onTap) onTap(laneIdx, null, null);
        return null;
      }
      matched.judged = true;
      matched.tapped = true;
      var delta = (t - offsetSec) - matched.t;
      var kind = judgeTiming(delta, win);
      matched.result = kind;
      if (onTap) onTap(laneIdx, matched, kind);
      showJudge(kind);
      if (onJudge) onJudge(kind, matched, delta, true);
      return { kind: kind, note: matched, delta: delta };
    }

    for (var i = 0; i < lanes.length; i++) {
      (function (ln, idx) {
        var btn = el('button', {
          type: 'button',
          class: 'mtg-highway__btn'
        }, [
          el('span', { class: 'mtg-highway__key', text: ln.key ? codeToLabel(ln.key) : String(idx + 1) }),
          el('span', { class: 'mtg-highway__label', text: ln.label || '' })
        ]);
        btn.addEventListener('pointerdown', function (ev) {
          ev.preventDefault();
          hitLane(idx, clockNow());
        });
        laneBar.appendChild(btn);
      })(lanes[i], i);
    }

    var keyListener = function (ev) {
      if (stopped || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (isEditableTarget(ev.target)) return;
      for (var i = 0; i < lanes.length; i++) {
        if (lanes[i].key && lanes[i].key === ev.code) {
          ev.preventDefault();
          hitLane(i, clockNow());
          return;
        }
      }
    };
    window.addEventListener('keydown', keyListener);

    var ctx = canvas.getContext ? canvas.getContext('2d') : null;

    function drawFrame() {
      if (stopped) return;
      var now = clockNow();
      var offsetSec = settings.get().offsetMs / 1000;
      var goodWin = win.good !== undefined ? win.good : DEFAULT_TIMING_WIN.good;

      // 自動プレイ＆通過ミス判定
      for (var nIdx = 0; nIdx < notes.length; nIdx++) {
        var nt = notes[nIdx];
        if (!nt || nt.judged) continue;
        var ln = nt.lane === undefined ? 0 : nt.lane;
        if (isAutoplay() && (now - offsetSec) >= nt.t) {
          hitLane(ln, nt.t + offsetSec);
          continue;
        }
        if ((now - offsetSec) - nt.t > goodWin) {
          nt.judged = true;
          nt.tapped = false;
          nt.result = 'miss';
          showJudge('miss');
          if (onJudge) onJudge('miss', nt, (now - offsetSec) - nt.t, false);
        }
      }

      if (ctx) {
        fitCanvasHeight();
        var rect = canvas.getBoundingClientRect();
        var cssW = Math.max(160, Math.round(rect.width || (isSingleLane ? 260 : 480)));
        var cssH = Math.max(110, Math.round(rect.height || 240));
        var dpr = typeof window !== 'undefined' && window.devicePixelRatio ? Math.min(2, window.devicePixelRatio) : 1;
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
          canvas.width = Math.round(cssW * dpr);
          canvas.height = Math.round(cssH * dpr);
        }
        ctx.save();
        ctx.scale(dpr, dpr);

        var laneCount = lanes.length;
        var laneW = cssW / laneCount;
        var judgeY = cssH * 0.82;

        // 背景
        ctx.fillStyle = '#14192b';
        ctx.fillRect(0, 0, cssW, cssH);

        // レーン仕切り・発光
        for (var k = 0; k < laneCount; k++) {
          if (laneFlash[k] > 0.01) {
            ctx.fillStyle = 'rgba(129, 140, 248, ' + (laneFlash[k] * 0.35).toFixed(3) + ')';
            ctx.fillRect(k * laneW, 0, laneW, cssH);
            laneFlash[k] *= 0.82;
          }
          if (k > 0) {
            ctx.strokeStyle = 'rgba(255,255,255,0.14)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(k * laneW, 0);
            ctx.lineTo(k * laneW, cssH);
            ctx.stroke();
          }
        }

        // 判定ゾーン帯＋「ここで叩く」ガイド
        ctx.fillStyle = 'rgba(251, 191, 36, 0.10)';
        ctx.fillRect(0, judgeY - 11, cssW, 22);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.82)';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('▼ ここで叩く ▼', cssW / 2, judgeY - 13);

        // 判定線
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, judgeY);
        ctx.lineTo(cssW, judgeY);
        ctx.stroke();

        // ノーツ描画（角丸）
        var padX = isSingleLane ? 14 : 8;
        for (var j = 0; j < notes.length; j++) {
          var note = notes[j];
          if (!note || note.judged) continue;
          var dt = note.t - (now - offsetSec);
          if (dt > speed + 0.1 || dt < -(goodWin + (note.len || 0) + 0.2)) continue;
          var y = (1 - dt / speed) * judgeY;
          var lane = clamp(note.lane === undefined ? 0 : note.lane, 0, laneCount - 1);
          var x = lane * laneW + padX;
          var w = Math.max(16, laneW - padX * 2);

          if (note.len && note.len > 0) {
            var tailH = (note.len / speed) * judgeY;
            ctx.fillStyle = 'rgba(99, 102, 241, 0.55)';
            drawRoundRect(ctx, x + w * 0.2, y - tailH, w * 0.6, tailH, 4);
            ctx.fill();
          }

          ctx.fillStyle = '#6366f1';
          drawRoundRect(ctx, x, y - 10, w, 20, 7);
          ctx.fill();
          ctx.strokeStyle = '#e0e7ff';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          if (note.label) {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 12px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(note.label), lane * laneW + laneW / 2, y);
          }
        }
        ctx.restore();
      }

      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        rafId = setTimeout(drawFrame, 16);
      }
    }

    container.innerHTML = '';
    container.appendChild(wrap);
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', fitCanvasHeight);
      window.addEventListener('orientationchange', fitCanvasHeight);
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(fitCanvasHeight);
      } else {
        fitCanvasHeight();
      }
    }
    drawFrame();

    return {
      addNotes: function (list) {
        if (!Array.isArray(list)) return;
        for (var k = 0; k < list.length; k++) {
          notes.push(Object.assign({}, list[k]));
        }
      },
      hitLane: hitLane,
      getNotes: function () { return notes; },
      stop: function () {
        stopped = true;
        if (rafId !== null) {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
          else clearTimeout(rafId);
          rafId = null;
        }
        if (bannerTimer) clearTimeout(bannerTimer);
        window.removeEventListener('keydown', keyListener);
        if (typeof window !== 'undefined') {
          window.removeEventListener('resize', fitCanvasHeight);
          window.removeEventListener('orientationchange', fitCanvasHeight);
        }
      }
    };
  }

  /* =========================================================
   * 13. MTG.run（ゲーム全体フロー：タイトル・設定・プレイ・結果）
   * ========================================================= */
  function run(config) {
    if (typeof document === 'undefined' || !config || !config.el) return null;
    var mt = getMT();
    var container = config.el;
    var nn = padNN(config.nn || '01');
    var stages = Array.isArray(config.stages) ? config.stages : [];
    var howto = Array.isArray(config.howto) ? config.howto.slice(0, 3) : (config.howto ? [String(config.howto)] : []);
    var title = config.title || 'ミニゲーム';
    var controlsHint = config.controls || '操作：PC キーボード（鍵盤 A〜; ／ オクターブ Z・X）または画面タップ';

    var selectedIdx = 0;
    var currentCleanup = null;
    var stageEndResolve = null;

    function cleanupActive() {
      if (typeof currentCleanup === 'function') {
        var fn = currentCleanup;
        currentCleanup = null;
        try { fn(); } catch (e) {}
      }
    }

    function refreshHeaderXp() {
      if (!mt || !mt.progress) return;
      var st = mt.progress.get();
      var info = mt.progress.levelInfo(st.xp);
      var nodes = document.querySelectorAll('[data-mt-xp]');
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].textContent = 'Lv.' + info.level + ' · ' + info.xp + ' XP';
      }
    }

    function starText(n) {
      var s = '';
      for (var i = 0; i < 3; i++) s += i < n ? '★' : '☆';
      return s;
    }

    /* --- 遅延補正の自動測定（メトロノーム8回タップ） --- */
    function renderCalibrator(host, onDone) {
      host.innerHTML = '';
      var bpm = 100;
      var secPerBeat = 60 / bpm;
      var countIn = 4;
      var tapsTarget = 8;
      var diffs = [];
      var running = false;
      var startAt = 0;
      var endTimer = null;

      var statusEl = el('div', { class: 'mtg-calib__status', text: '「測定スタート」を押して、4拍のカウント後に8回リズムよく叩こう（Space またはボタン）' });
      var tapBtn = el('button', {
        type: 'button',
        class: 'mt-btn mt-btn--secondary mtg-calib__tap',
        text: 'タップ（Space）',
        disabled: true
      });
      var startBtn = el('button', {
        type: 'button',
        class: 'mt-btn mt-btn--primary mt-btn--small',
        text: '測定スタート'
      });

      function stopCalib() {
        running = false;
        if (endTimer) { clearTimeout(endTimer); endTimer = null; }
        window.removeEventListener('keydown', onKey);
        tapBtn.disabled = true;
        startBtn.disabled = false;
        if (mt && mt.audio) mt.audio.stopAll();
      }

      function finishCalib() {
        stopCalib();
        if (diffs.length < 3) {
          statusEl.textContent = 'タップ回数が足りませんでした。もう一度お試しください。';
          return;
        }
        var sum = 0;
        for (var i = 0; i < diffs.length; i++) sum += diffs[i];
        var avgMs = clamp(Math.round((sum / diffs.length) * 1000), -200, 200);
        settings.set({ offsetMs: avgMs });
        statusEl.textContent = '測定完了！ ずれ平均：' + (avgMs >= 0 ? '+' : '') + avgMs + ' ms を反映しました。';
        if (typeof onDone === 'function') onDone(avgMs);
      }

      function recordTap(t) {
        if (!running) return;
        var beatIdx = Math.round((t - startAt) / secPerBeat);
        if (beatIdx < countIn) {
          statusEl.textContent = 'カウント中… 5拍目から叩こう！';
          return;
        }
        var expected = startAt + beatIdx * secPerBeat;
        var diff = t - expected;
        if (Math.abs(diff) <= 0.25) {
          diffs.push(diff);
          sfx('tick');
          statusEl.textContent = '記録 ' + diffs.length + ' / ' + tapsTarget + ' 回（' + Math.round(diff * 1000) + ' ms）';
          if (diffs.length >= tapsTarget) {
            finishCalib();
          }
        }
      }

      function onKey(ev) {
        if (!running || ev.repeat) return;
        if (ev.code === 'Space') {
          ev.preventDefault();
          recordTap(clockNow());
        }
      }

      tapBtn.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        recordTap(clockNow());
      });

      startBtn.addEventListener('click', function () {
        if (mt && mt.audio) {
          mt.audio.unlock();
          mt.audio.stopAll();
        }
        diffs = [];
        running = true;
        startBtn.disabled = true;
        tapBtn.disabled = false;
        window.addEventListener('keydown', onKey);

        var totalBeats = countIn + tapsTarget + 2;
        if (mt && mt.audio && mt.audio.isSupported()) {
          startAt = mt.audio.metronome({ bpm: bpm, beats: 4, bars: Math.ceil(totalBeats / 4), accent: true, when: 0.1 });
          if (!startAt) startAt = clockNow() + 0.1;
        } else {
          startAt = clockNow() + 0.1;
        }
        statusEl.textContent = 'カウント 1・2・3・4… 続けて8回タップ！';
        endTimer = setTimeout(finishCalib, (totalBeats * secPerBeat + 0.4) * 1000);
      });

      host.appendChild(statusEl);
      host.appendChild(el('div', { class: 'mtg-calib__actions' }, [startBtn, tapBtn]));

      return stopCalib;
    }

    /* --- 1) タイトル＆ステージ選択画面 --- */
    function renderTitle() {
      cleanupActive();
      if (document.body) document.body.classList.remove('mtg-is-playing');
      if (mt && mt.audio) mt.audio.stopAll();

      var saved = stageStore.get(nn);
      var curSettings = settings.get();
      var stopCalibFn = null;

      // 最後に開放されているステージまでで、選択位置を妥当化
      if (selectedIdx >= stages.length) selectedIdx = Math.max(0, stages.length - 1);
      if (!stageStore.isUnlocked(nn, stages, selectedIdx)) selectedIdx = 0;

      var card = el('section', { class: 'mt-card mtg-title' });
      card.appendChild(el('h1', { class: 'mtg-title__heading', text: title }));

      if (howto.length > 0) {
        var hw = el('div', { class: 'mtg-howto' });
        for (var i = 0; i < howto.length; i++) {
          hw.appendChild(el('p', { text: howto[i] }));
        }
        card.appendChild(hw);
      }

      card.appendChild(el('div', { class: 'mtg-controls-hint', text: controlsHint }));

      var stageList = el('div', { class: 'mtg-stage-list', role: 'listbox', 'aria-label': 'ステージ選択' });
      var stageBtns = [];

      function updateSelectedVisual() {
        for (var j = 0; j < stageBtns.length; j++) {
          var isSel = j === selectedIdx;
          stageBtns[j].classList.toggle('is-selected', isSel);
          stageBtns[j].setAttribute('aria-selected', isSel ? 'true' : 'false');
        }
      }

      for (var sIdx = 0; sIdx < stages.length; sIdx++) {
        (function (st, idx) {
          var unlocked = stageStore.isUnlocked(nn, stages, idx);
          var rec = saved[String(st.id)] || { stars: 0, hi: 0 };
          var btn = el('button', {
            type: 'button',
            role: 'option',
            class: 'mtg-stage-btn' + (st.boss ? ' is-boss' : '') + (unlocked ? '' : ' is-locked'),
            disabled: !unlocked,
            'data-stage-id': String(st.id)
          }, [
            el('div', { class: 'mtg-stage-btn__top' }, [
              el('span', { class: 'mtg-stage-btn__name', text: st.name || ('ステージ ' + (idx + 1)) }),
              st.boss ? el('span', { class: 'mtg-badge-boss', text: 'BOSS' }) : null,
              unlocked
                ? el('span', { class: 'mtg-stage-btn__stars', 'aria-label': '星 ' + rec.stars + ' / 3', text: starText(rec.stars) })
                : el('span', { class: 'mtg-stage-btn__lock', text: '🔒 未開放' })
            ]),
            el('div', { class: 'mtg-stage-btn__goal', text: unlocked ? (st.goal || '') : '前のステージで ★1 以上を取ると開放されます' }),
            unlocked
              ? el('div', { class: 'mtg-stage-btn__meta', text: 'ハイスコア：' + rec.hi })
              : null
          ]);
          btn.addEventListener('click', function () {
            if (!unlocked) return;
            selectedIdx = idx;
            updateSelectedVisual();
            startStage(idx);
          });
          stageBtns.push(btn);
          stageList.appendChild(btn);
        })(stages[sIdx], sIdx);
      }

      updateSelectedVisual();
      card.appendChild(stageList);

      // 選択中ステージ開始ボタン
      card.appendChild(el('div', { class: 'mtg-title__start' }, [
        el('button', {
          type: 'button',
          class: 'mt-btn mt-btn--primary mt-btn--lg',
          text: 'スタート（Enter）',
          onClick: function () {
            if (stageStore.isUnlocked(nn, stages, selectedIdx)) {
              startStage(selectedIdx);
            }
          }
        })
      ]));

      // 設定パネル
      var settingsPanel = el('details', { class: 'mtg-settings' });
      settingsPanel.appendChild(el('summary', { class: 'mtg-settings__summary', text: '⚙ 設定（遅延補正・キー表示・音量）' }));
      var settingsBody = el('div', { class: 'mtg-settings__body' });

      // 遅延補正スライダー
      var offsetVal = el('span', { class: 'mtg-settings__val', text: (curSettings.offsetMs >= 0 ? '+' : '') + curSettings.offsetMs + ' ms' });
      var offsetSlider = el('input', {
        type: 'range',
        min: '-200',
        max: '200',
        step: '5',
        value: String(curSettings.offsetMs),
        'aria-label': '判定タイミング遅延補正（ミリ秒）'
      });
      offsetSlider.addEventListener('input', function () {
        var v = settings.set({ offsetMs: Number(offsetSlider.value) }).offsetMs;
        offsetVal.textContent = (v >= 0 ? '+' : '') + v + ' ms';
      });
      settingsBody.appendChild(el('div', { class: 'mtg-setting-row' }, [
        el('label', { text: '遅延補正' }),
        offsetSlider,
        offsetVal
      ]));

      // 自動測定
      var calibHost = el('div', { class: 'mtg-calib' });
      stopCalibFn = renderCalibrator(calibHost, function (avgMs) {
        offsetSlider.value = String(avgMs);
        offsetVal.textContent = (avgMs >= 0 ? '+' : '') + avgMs + ' ms';
      });
      settingsBody.appendChild(calibHost);

      // キー表示 ON/OFF
      var keyCheck = el('input', {
        type: 'checkbox',
        id: 'mtg-opt-keylabels'
      });
      keyCheck.checked = curSettings.keyLabels;
      keyCheck.addEventListener('change', function () {
        settings.set({ keyLabels: keyCheck.checked });
      });
      settingsBody.appendChild(el('div', { class: 'mtg-setting-row' }, [
        el('label', { for: 'mtg-opt-keylabels', text: '鍵盤に PC キー文字を表示する' }),
        keyCheck
      ]));

      // 音量スライダー
      var volVal = el('span', { class: 'mtg-settings__val', text: Math.round(curSettings.volume * 100) + '%' });
      var volSlider = el('input', {
        type: 'range',
        min: '0',
        max: '100',
        step: '5',
        value: String(Math.round(curSettings.volume * 100)),
        'aria-label': '音量'
      });
      volSlider.addEventListener('input', function () {
        var v = settings.set({ volume: Number(volSlider.value) / 100 }).volume;
        volVal.textContent = Math.round(v * 100) + '%';
      });
      settingsBody.appendChild(el('div', { class: 'mtg-setting-row' }, [
        el('label', { text: '音量' }),
        volSlider,
        volVal
      ]));

      settingsPanel.appendChild(settingsBody);
      card.appendChild(settingsPanel);

      var titleKeyHandler = function (ev) {
        if (ev.repeat || isEditableTarget(ev.target)) return;
        if (ev.code === 'ArrowDown' || ev.code === 'ArrowUp') {
          ev.preventDefault();
          var dir = ev.code === 'ArrowDown' ? 1 : -1;
          var next = selectedIdx;
          for (var step = 0; step < stages.length; step++) {
            next = (next + dir + stages.length) % stages.length;
            if (stageStore.isUnlocked(nn, stages, next)) {
              selectedIdx = next;
              updateSelectedVisual();
              break;
            }
          }
        } else if (ev.code === 'Enter') {
          if (document.activeElement && document.activeElement.tagName === 'SUMMARY') return;
          if (stageStore.isUnlocked(nn, stages, selectedIdx)) {
            ev.preventDefault();
            startStage(selectedIdx);
          }
        }
      };
      window.addEventListener('keydown', titleKeyHandler);

      currentCleanup = function () {
        window.removeEventListener('keydown', titleKeyHandler);
        if (stopCalibFn) stopCalibFn();
      };

      container.innerHTML = '';
      container.appendChild(card);
    }

    /* --- 2) カウントダウン → 3) ステージプレイ --- */
    function startStage(idx) {
      cleanupActive();
      var stage = stages[idx];
      if (!stage) {
        renderTitle();
        return;
      }
      selectedIdx = idx;

      var curSettings = settings.get();
      if (mt && mt.audio) {
        mt.audio.unlock();
        mt.audio.setVolume(curSettings.volume);
        mt.audio.stopAll();
      }

      var quickMode = isQuick();
      var countCard = el('section', { class: 'mt-card mtg-countdown' }, [
        el('div', { class: 'mtg-countdown__stage', text: stage.name || ('ステージ ' + (idx + 1)) }),
        el('div', { class: 'mtg-countdown__goal', text: stage.goal || '' }),
        el('div', { class: 'mtg-countdown__num', text: '3' })
      ]);
      var numEl = countCard.querySelector('.mtg-countdown__num');
      container.innerHTML = '';
      container.appendChild(countCard);

      var stepMs = quickMode ? 45 : 580;
      var timers = [];
      var cancelled = false;

      currentCleanup = function () {
        cancelled = true;
        for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
        timers.length = 0;
      };

      sfx('count');
      timers.push(setTimeout(function () {
        if (cancelled) return;
        numEl.textContent = '2';
        sfx('count');
      }, stepMs));
      timers.push(setTimeout(function () {
        if (cancelled) return;
        numEl.textContent = '1';
        sfx('count');
      }, stepMs * 2));
      timers.push(setTimeout(function () {
        if (cancelled) return;
        numEl.textContent = 'START!';
        sfx('go');
      }, stepMs * 3));
      timers.push(setTimeout(function () {
        if (cancelled) return;
        launchStage(stage, idx);
      }, stepMs * 3 + (quickMode ? 40 : 280)));
    }

    function launchStage(stage, idx) {
      cleanupActive();
      if (document.body) document.body.classList.add('mtg-is-playing');

      var quickMode = isQuick();
      var useHpMode = stage.hp !== undefined && stage.hp !== null && stage.hp !== false;
      var hpOpts = useHpMode
        ? (typeof stage.hp === 'object' ? Object.assign({ hp: 100 }, stage.hp) : { hp: stage.hp })
        : null;
      var rawStageMaxHp = hpOpts
        ? (hpOpts.maxHp !== undefined ? hpOpts.maxHp : hpOpts.max)
        : 100;
      var hpMax = (rawStageMaxHp !== undefined && isFinite(Number(rawStageMaxHp)) && Number(rawStageMaxHp) > 0)
        ? Number(rawStageMaxHp)
        : 100;
      var scoreObj = useHpMode
        ? createScore(hpOpts)
        : createScore({ lives: stage.lives !== undefined ? stage.lives : 3 });
      var mistakes = [];
      var ended = false;
      var defaultMaxScore = stage.maxScore || 1000;

      var keyHandlers = [];
      var childCleanups = [];
      var activePiano = null;
      var activePads = null;
      var timerRaf = null;
      var autoTimer = null;

      // プレイカード＋HUD
      var playCard = el('section', { class: 'mt-card mtg-play' });
      var hudEl = el('div', { class: 'mtg-hud' });
      var stageTitleEl = el('span', { class: 'mtg-hud__stage', text: stage.name || ('ステージ ' + (idx + 1)) });
      var metaEl = el('span', { class: 'mtg-hud__meta', text: '' });
      var scoreEl = el('span', { class: 'mtg-hud__score', text: 'スコア 0' });
      var comboEl = el('span', { class: 'mtg-hud__combo', text: '' });
      var hpFillEl = null;
      var hpValEl = null;
      var livesEl;
      if (useHpMode) {
        var initHp = Math.round(scoreObj.state().hp);
        hpFillEl = el('span', { class: 'mtg-hud__hp-bar', style: 'width:100%;' });
        hpValEl = el('span', { class: 'mtg-hud__hp-val', text: String(initHp) });
        livesEl = el('div', {
          class: 'mtg-hud__hp',
          role: 'progressbar',
          'aria-label': 'HP ' + initHp + ' / ' + hpMax,
          'aria-valuemin': '0',
          'aria-valuemax': String(hpMax),
          'aria-valuenow': String(initHp)
        }, [
          el('span', { class: 'mtg-hud__hp-label', text: 'HP' }),
          el('span', { class: 'mtg-hud__hp-track' }, [hpFillEl]),
          hpValEl
        ]);
      } else {
        livesEl = el('span', { class: 'mtg-hud__lives', text: '' });
      }
      var timerTextEl = el('span', { class: 'mtg-hud__timer', text: '' });
      var quitBtn = el('button', {
        type: 'button',
        class: 'mt-btn mt-btn--ghost mt-btn--small mtg-hud__quit',
        text: 'もどる',
        onClick: function () {
          stopPlay();
          renderTitle();
        }
      });

      var hudTop = el('div', { class: 'mtg-hud__row' }, [
        el('div', { class: 'mtg-hud__left' }, [stageTitleEl, metaEl]),
        el('div', { class: 'mtg-hud__right' }, [timerTextEl, quitBtn])
      ]);
      var hudStats = el('div', { class: 'mtg-hud__stats' }, [scoreEl, comboEl, livesEl]);
      var timerTrack = el('div', { class: 'mtg-timer-track', hidden: true }, [
        el('div', { class: 'mtg-timer-bar', style: 'width:100%;' })
      ]);
      var timerBar = timerTrack.querySelector('.mtg-timer-bar');

      hudEl.appendChild(hudTop);
      hudEl.appendChild(hudStats);
      hudEl.appendChild(timerTrack);

      var stageEl = el('div', { class: 'mtg-stage' });
      playCard.appendChild(hudEl);
      playCard.appendChild(stageEl);

      function updateHud() {
        var st = scoreObj.state();
        scoreEl.textContent = 'スコア ' + st.score;
        if (st.combo >= 2) {
          comboEl.textContent = st.combo + ' コンボ';
          comboEl.classList.add('is-active');
        } else {
          comboEl.textContent = '';
          comboEl.classList.remove('is-active');
        }
        if (useHpMode) {
          var curHp = Math.round(st.hp);
          var pctHp = clamp((st.hp / hpMax) * 100, 0, 100);
          var isLowHp = curHp <= 30;
          hpFillEl.style.width = pctHp.toFixed(1) + '%';
          hpValEl.textContent = String(curHp);
          livesEl.setAttribute('aria-valuenow', String(curHp));
          livesEl.setAttribute('aria-label', 'HP ' + curHp + ' / ' + hpMax);
          livesEl.classList.toggle('is-low', isLowHp);
          livesEl.classList.toggle('is-warn', !isLowHp && curHp <= 60);
        } else if (isFinite(st.lives)) {
          var initL = stage.lives !== undefined ? stage.lives : 3;
          var hearts = '';
          for (var h = 0; h < initL; h++) hearts += h < st.lives ? '♥' : '♡';
          livesEl.textContent = hearts + ' ' + st.lives;
          livesEl.setAttribute('aria-label', '残りライフ ' + st.lives);
          livesEl.classList.toggle('is-low', st.lives <= 1);
        } else {
          livesEl.textContent = '∞';
        }
      }

      var hud = {
        el: hudEl,
        update: updateHud,
        setMeta: function (text) { metaEl.textContent = text ? String(text) : ''; },
        setTimer: setTimer
      };

      function stopTimer() {
        if (timerRaf !== null) {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(timerRaf);
          else clearTimeout(timerRaf);
          timerRaf = null;
        }
      }

      function setTimer(sec) {
        stopTimer();
        var total = Number(sec);
        if (!isFinite(total) || total <= 0) {
          timerTrack.hidden = true;
          timerTextEl.textContent = '';
          return;
        }
        timerTrack.hidden = false;
        var startSec = clockNow();
        function tick() {
          if (ended) return;
          var elapsed = clockNow() - startSec;
          var rem = Math.max(0, total - elapsed);
          var pct = clamp((rem / total) * 100, 0, 100);
          timerBar.style.width = pct.toFixed(1) + '%';
          timerBar.classList.toggle('is-low', pct <= 25);
          timerTextEl.textContent = '残り ' + rem.toFixed(1) + '秒';
          if (rem <= 0) {
            api.end({ max: defaultMaxScore });
            return;
          }
          if (typeof requestAnimationFrame === 'function') {
            timerRaf = requestAnimationFrame(tick);
          } else {
            timerRaf = setTimeout(tick, 50);
          }
        }
        tick();
      }

      var globalKeyListener = function (ev) {
        if (ended || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (isEditableTarget(ev.target)) return;
        if (ev.code === 'Space' || ev.code === 'ArrowUp' || ev.code === 'ArrowDown' ||
            ev.code === 'ArrowLeft' || ev.code === 'ArrowRight') {
          ev.preventDefault();
        }
        var t = clockNow();
        for (var i = 0; i < keyHandlers.length; i++) {
          keyHandlers[i](ev.code, t, ev);
        }
      };
      window.addEventListener('keydown', globalKeyListener);

      function stopPlay() {
        ended = true;
        if (document.body) document.body.classList.remove('mtg-is-playing');
        stopTimer();
        if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
        window.removeEventListener('keydown', globalKeyListener);
        keyHandlers.length = 0;
        for (var i = 0; i < childCleanups.length; i++) {
          try { childCleanups[i](); } catch (e) {}
        }
        childCleanups.length = 0;
        if (mt && mt.audio) mt.audio.stopAll();
      }

      currentCleanup = stopPlay;

      function scheduleAutoInput(input) {
        if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
        if (!isAutoplay() || ended || input == null) return;
        var delayMs = quickMode ? 65 : 240;
        autoTimer = setTimeout(function () {
          autoTimer = null;
          if (ended) return;
          if (typeof input === 'function') {
            input();
          } else if (typeof input === 'object') {
            if (typeof input.midi === 'number' && activePiano) {
              activePiano.press(input.midi, 'auto');
            } else if (typeof input.pad === 'number' && activePads) {
              activePads.trigger(input.pad, clockNow());
            } else if (typeof input.code === 'string') {
              var t = clockNow();
              for (var k = 0; k < keyHandlers.length; k++) {
                keyHandlers[k](input.code, t, { code: input.code, preventDefault: function () {} });
              }
            }
          }
        }, delayMs);
      }

      var seedStr = readUrlFlag('seed');
      var rng = (seedStr !== null && mt && mt.theory && typeof mt.theory.makeRng === 'function')
        ? mt.theory.makeRng(Number(seedStr) || 1)
        : Math.random;

      var api = {
        el: stageEl,
        stageEl: stageEl,
        hud: hud,
        score: scoreObj,
        setTimer: setTimer,
        setMax: function (m) {
          if (typeof m === 'number' && isFinite(m) && m > 0) defaultMaxScore = m;
        },
        hit: function (kind, x, y) {
          if (ended) return 0;
          var k = kind || 'ok';
          var pts = scoreObj.hit(k);
          updateHud();
          sfx(k === 'perfect' ? 'perfect' : 'ok');
          var txt = k === 'perfect' ? ('Perfect! +' + pts) : (k === 'good' ? ('Good +' + pts) : ('✓ +' + pts));
          fx.pop(txt, x, y, k);
          fx.flash(playCard, 'ok');
          fx.combo(scoreObj.state().combo);
          return pts;
        },
        miss: function (label) {
          if (ended) return;
          scoreObj.miss();
          updateHud();
          sfx('ng');
          fx.pop(label ? ('✗ ' + label) : '✗ ミス', null, null, 'ng');
          fx.flash(playCard, 'ng');
          fx.shake(playCard);
          if (scoreObj.state().over) {
            api.end({ max: defaultMaxScore });
          }
        },
        sfx: sfx,
        fx: fx,
        now: clockNow,
        offset: function () { return settings.get().offsetMs / 1000; },
        onKey: function (fn) {
          if (typeof fn !== 'function') return function () {};
          keyHandlers.push(fn);
          return function () {
            var p = keyHandlers.indexOf(fn);
            if (p !== -1) keyHandlers.splice(p, 1);
          };
        },
        onCleanup: function (fn) {
          if (typeof fn === 'function') childCleanups.push(fn);
        },
        piano: function (elTarget, pOpts) {
          var inst = piano(elTarget, pOpts);
          activePiano = inst;
          childCleanups.push(function () { inst.destroy(); });
          return inst;
        },
        pads: function (elTarget, pOpts) {
          var inst = pads(elTarget, pOpts);
          activePads = inst;
          childCleanups.push(function () { inst.destroy(); });
          return inst;
        },
        highway: function (elTarget, hOpts) {
          var inst = highway(elTarget, hOpts);
          childCleanups.push(function () { inst.stop(); });
          return inst;
        },
        rng: rng,
        quick: quickMode,
        expect: function (input) {
          scheduleAutoInput(input);
        },
        log: function (mistake) {
          if (!mistake) return;
          mistakes.push({
            q: mistake.q || mistake.prompt || '',
            a: mistake.a || mistake.correct || '',
            note: mistake.note || mistake.explain || ''
          });
        },
        end: function (endOpts) {
          if (ended) return;
          endOpts = endOpts || {};
          var maxVal = Math.max(1, Number(endOpts.max || defaultMaxScore) || 1);
          stopPlay();
          renderResult(stage, idx, scoreObj.state(), maxVal, mistakes);
        }
      };

      updateHud();
      container.innerHTML = '';
      container.appendChild(playCard);

      if (typeof config.playStage === 'function') {
        config.playStage(stage, api);
      }
    }

    /* --- 4) 結果画面 --- */
    function renderResult(stage, idx, st, maxScore, mistakes) {
      if (document.body) document.body.classList.remove('mtg-is-playing');
      var earnedStars = stars(st.score, maxScore, st.over);
      var storeRes = stageStore.save(nn, stage.id, earnedStars, st.score);

      var pct = Math.round(clamp((st.score / Math.max(1, maxScore)) * 100, 0, 100));
      var progRes = (mt && mt.progress && typeof mt.progress.recordGame === 'function')
        ? mt.progress.recordGame(nn, pct, 100)
        : { gainedXp: 0, newBest: false, cleared: earnedStars >= 1, newBadges: [] };

      refreshHeaderXp();
      if (mt && mt.ui && typeof mt.ui.badgeToast === 'function' && Array.isArray(progRes.newBadges)) {
        for (var b = 0; b < progRes.newBadges.length; b++) {
          mt.ui.badgeToast(progRes.newBadges[b]);
        }
      }

      sfx(earnedStars >= 1 ? 'clear' : 'over');

      var totalHit = st.hits.perfect + st.hits.good + st.hits.ok;
      var totalAttempts = totalHit + st.hits.miss;
      var accuracy = totalAttempts > 0 ? Math.round((totalHit / totalAttempts) * 100) : 0;

      var card = el('section', { class: 'mt-card mtg-result' });
      card.appendChild(el('div', { class: 'mtg-result__stage', text: stage.name || ('ステージ ' + (idx + 1)) }));

      var statusText = st.over
        ? '✗ ゲームオーバー'
        : (earnedStars >= 1 ? '✓ ステージクリア！' : '✗ もう少し！（70%以上でクリア）');
      card.appendChild(el('div', {
        class: 'mt-result__badge ' + (earnedStars >= 1 ? 'is-clear' : 'is-retry'),
        text: statusText
      }));

      // ★表示
      var starsRow = el('div', { class: 'mtg-result__stars', 'aria-label': '獲得星 ' + earnedStars + ' / 3' });
      for (var si = 0; si < 3; si++) {
        var starSpan = el('span', {
          class: 'mtg-star' + (si < earnedStars ? ' is-earned' : ''),
          text: si < earnedStars ? '★' : '☆'
        });
        starSpan.style.animationDelay = (si * 120) + 'ms';
        starsRow.appendChild(starSpan);
      }
      card.appendChild(starsRow);

      // スコア数値
      card.appendChild(el('div', { class: 'mtg-result__score' }, [
        el('strong', { text: String(st.score) }),
        el('span', { class: 'mtg-result__rate', text: '達成率 ' + pct + '% ／ 正答率 ' + accuracy + '%' })
      ]));

      // 内訳ピル
      var stats = el('div', { class: 'mtg-result__pills' }, [
        el('span', { class: 'mt-pill', text: '最大コンボ ' + st.maxCombo }),
        el('span', { class: 'mt-pill mt-pill--best', text: 'Perfect ' + st.hits.perfect }),
        el('span', { class: 'mt-pill', text: 'Good ' + st.hits.good }),
        el('span', { class: 'mt-pill', text: 'OK ' + st.hits.ok }),
        el('span', { class: 'mt-pill', text: 'Miss ' + st.hits.miss }),
        el('span', { class: 'mt-pill mt-pill--xp', text: '+' + progRes.gainedXp + ' XP' })
      ]);
      if (storeRes.newHi) {
        stats.appendChild(el('span', { class: 'mt-pill mt-pill--best', text: '★ ハイスコア更新！' }));
      }
      card.appendChild(stats);

      // バッジ獲得表示
      if (progRes.newBadges && progRes.newBadges.length > 0) {
        var bWrap = el('div', { class: 'mt-result__newbadges' });
        for (var nb = 0; nb < progRes.newBadges.length; nb++) {
          bWrap.appendChild(el('div', { class: 'mt-badge-mini', text: '★ バッジ獲得：' + progRes.newBadges[nb].name }));
        }
        card.appendChild(bWrap);
      }

      // 振り返り
      if (mistakes.length > 0) {
        var revSec = el('div', { class: 'mt-result__review' }, [
          el('h3', { text: '間違えた問題の振り返り' })
        ]);
        var list = el('ul', { class: 'mt-review-list' });
        for (var m = 0; m < mistakes.length; m++) {
          var mk = mistakes[m];
          var item = el('li', { class: 'mt-review-item' }, [
            el('div', { class: 'mt-review-q', text: '✗ ' + mk.q }),
            el('div', { class: 'mt-review-a', text: '正解：' + mk.a })
          ]);
          if (mk.note) item.appendChild(el('div', { class: 'mt-review-exp', text: mk.note }));
          list.appendChild(item);
        }
        revSec.appendChild(list);
        card.appendChild(revSec);
      }

      var hasNext = (idx + 1 < stages.length) && stageStore.isUnlocked(nn, stages, idx + 1);
      var actions = el('div', { class: 'mt-actions' });
      actions.appendChild(el('button', {
        type: 'button',
        class: 'mt-btn mt-btn--secondary',
        text: 'もう一度（R）',
        onClick: function () { startStage(idx); }
      }));
      if (hasNext) {
        actions.appendChild(el('button', {
          type: 'button',
          class: 'mt-btn mt-btn--primary',
          text: '次のステージ（N／Enter）',
          onClick: function () { startStage(idx + 1); }
        }));
      }
      actions.appendChild(el('button', {
        type: 'button',
        class: 'mt-btn mt-btn--ghost',
        text: 'ステージ選択（Esc）',
        onClick: renderTitle
      }));
      card.appendChild(actions);

      var resKeyHandler = function (ev) {
        if (ev.repeat || isEditableTarget(ev.target)) return;
        if (ev.code === 'KeyR') {
          ev.preventDefault();
          startStage(idx);
        } else if ((ev.code === 'KeyN' || ev.code === 'Enter') && hasNext) {
          ev.preventDefault();
          startStage(idx + 1);
        } else if (ev.code === 'Escape') {
          ev.preventDefault();
          renderTitle();
        }
      };
      window.addEventListener('keydown', resKeyHandler);
      currentCleanup = function () {
        window.removeEventListener('keydown', resKeyHandler);
      };

      container.innerHTML = '';
      container.appendChild(card);

      var summary = {
        stage: stage.id,
        stars: earnedStars,
        score: st.score
      };
      if (typeof stageEndResolve === 'function') {
        var resolve = stageEndResolve;
        stageEndResolve = null;
        resolve(summary);
      }
    }

    function playStageAuto(idx) {
      if (idx < 0 || idx >= stages.length) return Promise.resolve(null);
      if (!stageStore.isUnlocked(nn, stages, idx)) return Promise.resolve(null);
      debug.autoplay = true;
      return new Promise(function (resolve) {
        stageEndResolve = resolve;
        startStage(idx);
      });
    }

    function playAll() {
      debug.autoplay = true;
      var results = [];
      function step(i) {
        if (i >= stages.length) return Promise.resolve(results);
        if (!stageStore.isUnlocked(nn, stages, i)) return Promise.resolve(results);
        return playStageAuto(i).then(function (res) {
          if (res) results.push(res);
          return step(i + 1);
        });
      }
      return step(0);
    }

    activeRunner = {
      playAll: playAll,
      playStageAuto: playStageAuto,
      renderTitle: renderTitle,
      startStage: startStage
    };

    renderTitle();
    return activeRunner;
  }

  return {
    KEYMAP: KEYMAP,
    DEFAULT_TIMING_WIN: DEFAULT_TIMING_WIN,
    keyToMidi: keyToMidi,
    midiToKeyLabel: midiToKeyLabel,
    midiToKeyCode: midiToKeyCode,
    shiftOctave: shiftOctave,
    codeToLabel: codeToLabel,
    judgeTiming: judgeTiming,
    matchTap: matchTap,
    createScore: createScore,
    stars: stars,
    stageStore: stageStore,
    settings: settings,
    now: clockNow,
    sfx: sfx,
    fx: fx,
    piano: piano,
    pads: pads,
    highway: highway,
    run: run,
    debug: debug
  };
});
