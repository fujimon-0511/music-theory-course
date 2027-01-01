// tools/check.mjs - 全体チェック（依存パッケージなし・Node 20）
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const errors = [];
const warnings = [];

function rel(p) {
  return path.relative(ROOT, p).replace(/\\/g, '/');
}

function addError(msg) {
  errors.push(msg);
  console.log(`[ERROR] ${msg}`);
}

function addWarn(msg) {
  warnings.push(msg);
  console.log(`[WARN]  ${msg}`);
}

// 文字列リテラルを保ったまま JS コメントを空白化
function stripJsComments(code) {
  return code.replace(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
    (match, str) => (str ? str : ' ')
  );
}

function checkJsCode(code, label) {
  try {
    new vm.Script(code, { filename: label });
  } catch (err) {
    addError(`${label}: JS構文エラー: ${err.message}`);
    return;
  }

  const clean = stripJsComments(code);
  if (/\bfetch\s*\(/.test(clean)) {
    addError(`${label}: 禁止された fetch() が見つかりました`);
  }
  if (/(^|[;\n\r])\s*import\s+[\w*{'"`]/m.test(clean) || /\bimport\s*\(/.test(clean)) {
    addError(`${label}: 禁止された import 文が見つかりました`);
  }
  if (/https?:\/\//i.test(clean)) {
    addError(`${label}: 禁止された外部 URL (http/https) が見つかりました`);
  }
}

function listFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => path.join(dir, f));
}

function checkHtmlFile(filePath) {
  const label = rel(filePath);
  const html = fs.readFileSync(filePath, 'utf8');
  const dir = path.dirname(filePath);

  // <script type="module"> の禁止
  if (/<script\b[^>]*\btype\s*=\s*["']?module["']?[^>]*>/i.test(html)) {
    addError(`${label}: 禁止された <script type="module"> が見つかりました`);
  }

  // インライン <script> の構文＆禁止チェック
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  let scriptIdx = 0;
  while ((m = scriptRe.exec(html)) !== null) {
    const attrs = m[1] || '';
    const body = m[2] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    scriptIdx++;
    if (body.trim()) {
      checkJsCode(body, `${label}#script${scriptIdx}`);
    }
  }

  // href / src 属性チェック
  const attrRe = /\b(href|src)\s*=\s*["']([^"']+)["']/gi;
  while ((m = attrRe.exec(html)) !== null) {
    const attrName = m[1].toLowerCase();
    const rawUrl = m[2].trim();
    if (!rawUrl || rawUrl.startsWith('#') || /^mailto:/i.test(rawUrl) || /^tel:/i.test(rawUrl)) {
      continue;
    }
    if (/^(https?:)?\/\//i.test(rawUrl)) {
      addError(`${label}: 禁止された外部読み込み ${attrName}="${rawUrl}"`);
      continue;
    }
    if (/^data:/i.test(rawUrl)) {
      continue;
    }
    const cleanPath = rawUrl.split('#')[0].split('?')[0];
    if (!cleanPath) continue;
    const resolved = path.resolve(dir, cleanPath);
    if (!fs.existsSync(resolved)) {
      const targetRel = rel(resolved);
      if (/^(lessons|games)\/\d{2}-[a-z0-9-]+\.html$/.test(targetRel)) {
        addWarn(`${label}: リンク先 ${targetRel} は未作成です`);
      } else {
        addError(`${label}: 相対リンク切れ ${attrName}="${rawUrl}" (${targetRel})`);
      }
    }
  }
}

function main() {
  console.log('=== 音楽理論講座 全体チェック ===');

  // 1. assets/*.js チェック
  const assetJsFiles = listFiles(path.join(ROOT, 'assets'), '.js');
  for (const f of assetJsFiles) {
    const code = fs.readFileSync(f, 'utf8');
    checkJsCode(code, rel(f));
  }

  // 2. HTML チェック
  const htmlFiles = [];
  const indexHtml = path.join(ROOT, 'index.html');
  if (fs.existsSync(indexHtml)) htmlFiles.push(indexHtml);
  htmlFiles.push(...listFiles(path.join(ROOT, 'lessons'), '.html'));
  htmlFiles.push(...listFiles(path.join(ROOT, 'slides'), '.html'));
  htmlFiles.push(...listFiles(path.join(ROOT, 'games'), '.html'));

  for (const f of htmlFiles) {
    checkHtmlFile(f);
  }

  // 3. MT.LESSONS と lessons/・slides/・games/ の整合チェック
  const slidesJsPath = path.join(ROOT, 'assets', 'mt-slides.js');
  if (!fs.existsSync(slidesJsPath)) {
    addError('assets/mt-slides.js が見つかりません');
  } else {
    try {
      require(slidesJsPath);
    } catch (err) {
      addError(`assets/mt-slides.js の require に失敗しました: ${err.message}`);
    }
  }

  const corePath = path.join(ROOT, 'assets', 'mt-core.js');
  if (!fs.existsSync(corePath)) {
    addError('assets/mt-core.js が見つかりません');
  } else {
    let MT;
    try {
      MT = require(corePath);
    } catch (err) {
      addError(`assets/mt-core.js の require に失敗しました: ${err.message}`);
    }
    if (MT && Array.isArray(MT.LESSONS)) {
      const expectedMd = new Set();
      const expectedLessonHtml = new Set();
      const expectedSlideHtml = new Set();
      const expectedGameHtml = new Set();

      for (const ls of MT.LESSONS) {
        const stem = `${ls.nn}-${ls.slug}`;
        expectedMd.add(`${stem}.md`);
        expectedLessonHtml.add(`${stem}.html`);
        expectedSlideHtml.add(`${stem}.html`);
        expectedGameHtml.add(`${stem}.html`);

        if (!fs.existsSync(path.join(ROOT, 'lessons', `${stem}.md`))) {
          addWarn(`未作成: lessons/${stem}.md`);
        }
        if (!fs.existsSync(path.join(ROOT, 'lessons', `${stem}.html`))) {
          addWarn(`未作成: lessons/${stem}.html`);
        }
        if (!fs.existsSync(path.join(ROOT, 'slides', `${stem}.html`))) {
          addWarn(`未作成: slides/${stem}.html`);
        }
        if (!fs.existsSync(path.join(ROOT, 'games', `${stem}.html`))) {
          addWarn(`未作成: games/${stem}.html`);
        }
      }

      const lessonsDir = path.join(ROOT, 'lessons');
      if (fs.existsSync(lessonsDir)) {
        for (const f of fs.readdirSync(lessonsDir)) {
          if (f.startsWith('_')) continue;
          if (f.endsWith('.md') && !expectedMd.has(f)) {
            addWarn(`LESSONS 未登録ファイル: lessons/${f}`);
          }
          if (f.endsWith('.html') && !expectedLessonHtml.has(f)) {
            addWarn(`LESSONS 未登録ファイル: lessons/${f}`);
          }
        }
      }

      const slidesDir = path.join(ROOT, 'slides');
      if (fs.existsSync(slidesDir)) {
        for (const f of fs.readdirSync(slidesDir)) {
          if (f.startsWith('_')) continue;
          if (f.endsWith('.html') && !expectedSlideHtml.has(f)) {
            addWarn(`LESSONS 未登録ファイル: slides/${f}`);
          }
        }
      }

      const gamesDir = path.join(ROOT, 'games');
      if (fs.existsSync(gamesDir)) {
        for (const f of fs.readdirSync(gamesDir)) {
          if (f.startsWith('_')) continue;
          if (f.endsWith('.html') && !expectedGameHtml.has(f)) {
            addWarn(`LESSONS 未登録ファイル: games/${f}`);
          }
        }
      }
    }
  }

  console.log(`\nチェック完了: エラー ${errors.length} 件 / 警告 ${warnings.length} 件`);
  if (errors.length > 0) {
    process.exit(1);
  }
}

main();
