// 使い方: Docker (deck-shot) 内で node /app/capture.js 01 02 ...
// /site にサイトを読み取り専用マウント、/out に出力フォルダをマウントして実行する。
'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const SITE_DIR = '/site';
const OUT_DIR = '/out';
const VIEWPORT = { width: 1280, height: 720 };

const VIDEO_CSS = `
.mt-header,
#mt-header,
.mts-controls,
.mts-resume,
.mts-video-link,
.mts-quiz__btn,
.mt-toast-wrap {
  display: none !important;
}
html, body, body.mts-body {
  margin: 0 !important;
  padding: 0 !important;
  width: 1280px !important;
  height: 720px !important;
  min-height: 720px !important;
  overflow: hidden !important;
  background: var(--surface) !important;
}
.mts-deck {
  max-width: none !important;
  width: 1280px !important;
  height: 720px !important;
  margin: 0 !important;
  padding: 0 !important;
  gap: 0 !important;
}
.mts-stage {
  width: 1280px !important;
  height: 720px !important;
  display: block !important;
}
.mts-slide.is-active {
  width: 1280px !important;
  max-width: none !important;
  height: 720px !important;
  min-height: 720px !important;
  max-height: 720px !important;
  margin: 0 !important;
  padding: 40px 56px !important;
  border: none !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  overflow: hidden !important;
  animation: none !important;
  transition: none !important;
  box-sizing: border-box !important;
}
.mts-slide.is-active img.mt-fig { max-height: 430px !important; width: 880px !important; max-width: 100% !important; object-fit: contain !important; }
`;

function findSlideFile(nn) {
  const slidesDir = path.join(SITE_DIR, 'slides');
  const files = fs.readdirSync(slidesDir).filter((f) => f.startsWith(`${nn}-`) && f.endsWith('.html')).sort();
  if (files.length === 0) {
    throw new Error(`スライドが見つかりません: slides/${nn}-*.html`);
  }
  return `slides/${files[0]}`;
}

async function waitForImages(page) {
  const broken = await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const imgs = Array.from(document.querySelectorAll('.mts-slide.is-active img'));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      })
    );
    return imgs.filter((img) => img.naturalWidth === 0).map((img) => img.getAttribute('src') || '');
  });
  return broken;
}

async function fitActiveSlide(page) {
  return page.evaluate(() => {
    const slide = document.querySelector('.mts-slide.is-active');
    if (!slide) return 1;
    const applyZoom = (z) => {
      slide.style.zoom = z === 1 ? '' : String(z);
      const w = `${1280 / z}px`;
      const h = `${720 / z}px`;
      slide.style.setProperty('width', w, 'important');
      slide.style.setProperty('height', h, 'important');
      slide.style.setProperty('min-height', h, 'important');
      slide.style.setProperty('max-height', h, 'important');
    };
    let z = 1.25;
    applyZoom(z);
    while (slide.scrollHeight > slide.clientHeight + 1 && z > 0.35) {
      z = Math.max(0.35, Number((z - 0.02).toFixed(2)));
      applyZoom(z);
    }
    return z;
  });
}

async function captureLesson(browser, nn) {
  const relPath = findSlideFile(nn);
  const outLessonDir = path.join(OUT_DIR, nn);
  fs.mkdirSync(outLessonDir, { recursive: true });

  const page = await browser.newPage({ viewport: VIEWPORT, colorScheme: 'light' });
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(`console: ${m.text()}`);
  });
  page.on('requestfailed', (r) => errs.push(`読込失敗: ${r.url()}`));

  await page.goto(`file://${SITE_DIR}/${relPath}#1`, { waitUntil: 'load' });
  await page.addStyleTag({ content: VIDEO_CSS });
  await page.waitForTimeout(150);

  const total = await page.evaluate(() => document.querySelectorAll('.mts-slide').length);
  if (total === 0) {
    await page.close();
    throw new Error(`スライド要素 (.mts-slide) がありません: ${relPath}`);
  }

  const list = {
    nn,
    slideFile: relPath,
    total,
    slides: []
  };

  for (let i = 1; i <= total; i++) {
    if (i > 1) {
      await page.evaluate((num) => {
        window.location.hash = `#${num}`;
      }, i);
      await page.waitForFunction(
        (idx) => {
          const all = document.querySelectorAll('.mts-slide');
          return all[idx] && all[idx].classList.contains('is-active');
        },
        i - 1,
        { timeout: 5000 }
      );
    }

    // クイズの答えは初期状態（非表示）にしておく
    const hasQuiz = await page.evaluate(() => {
      const active = document.querySelector('.mts-slide.is-active');
      if (!active) return false;
      const answers = active.querySelectorAll('.mts-quiz .mts-answer');
      answers.forEach((a) => {
        a.hidden = true;
      });
      return answers.length > 0;
    });

    const broken = await waitForImages(page);
    if (broken.length > 0) {
      console.warn(`[WARN] ${nn} #${i}: 画像読込失敗 ${broken.join(', ')}`);
    }

    const num = String(i).padStart(3, '0');
    const zoomQ = await fitActiveSlide(page);
    if (zoomQ < 0.7) {
      console.warn(`[WARN] ${nn} #${i}: 縮小率が 0.7 未満です (zoom=${zoomQ})`);
    }
    const imgName = `${num}.png`;
    await page.screenshot({ path: path.join(outLessonDir, imgName) });

    let answerImage = null;
    let zoomA = null;
    if (hasQuiz) {
      await page.evaluate(() => {
        const active = document.querySelector('.mts-slide.is-active');
        if (!active) return;
        active.querySelectorAll('.mts-quiz .mts-answer').forEach((a) => {
          a.hidden = false;
        });
      });
      await waitForImages(page);
      zoomA = await fitActiveSlide(page);
      if (zoomA < 0.7) {
        console.warn(`[WARN] ${nn} #${i} (答え表示): 縮小率が 0.7 未満です (zoom=${zoomA})`);
      }
      answerImage = `${num}-a.png`;
      await page.screenshot({ path: path.join(outLessonDir, answerImage) });
    }

    list.slides.push({
      index: i,
      image: imgName,
      hasQuiz,
      answerImage,
      zoom: zoomQ,
      answerZoom: zoomA
    });
  }

  fs.writeFileSync(path.join(outLessonDir, 'list.json'), JSON.stringify(list, null, 2) + '\n', 'utf8');
  console.log(`capture ${nn}: ${total}枚 (${relPath})${errs.length ? ` | エラー${errs.length}: ${errs.slice(0, 3).join(' / ')}` : ''}`);
  await page.close();
}

(async () => {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('使い方: node /app/capture.js 01 [02 ...]');
    process.exit(1);
  }
  const browser = await chromium.launch();
  try {
    for (const raw of args) {
      const nn = String(raw).padStart(2, '0');
      await captureLesson(browser, nn);
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
