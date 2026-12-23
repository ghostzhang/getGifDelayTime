/**
 * 核心验证：
 * 1. GIF 解析结果对照独立基准（Pillow 生成的 expected.json）
 * 2. 生成的 CSS 文本逐字对照格式模板
 *
 * 运行：node test/verify.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeGif, generateCSS, generateCSSBlocks } from '../src/core.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(__dirname, 'fixtures');

/** 按文档格式生成预期的雪碧图 CSS 文本 */
function expectedCss(width, height, percents, unit, className) {
  let text = '\\* 竖向雪碧图 *\\\n';
  text += '@keyframes ' + className + '{ \n';
  for (let index = 0; index < percents.length; index++) {
    const e = percents[index];
    text += e + '% { background-position: 0 -' + height * index + unit + ';}\n';
  }
  text += '}\n\n\n';

  text += '\\* 横向雪碧图 *\\\n';
  text += '@keyframes ' + className + '{ \n';
  for (let index = 0; index < percents.length; index++) {
    const e = percents[index];
    text += e + '% { background-position: -' + width * index + unit + ' 0;}\n';
  }
  text += '}';

  const regex = '-+0' + unit;
  return text.replace(new RegExp(regex, 'gi'), '0');
}

/** 基准每帧延迟（1/100 秒）：ms → cs，0 按 4 处理 */
function expectedDelays(durationsMs) {
  return durationsMs.map((ms) => Math.round(ms / 10) || 4);
}

function expectedPercents(delays) {
  const total = delays.reduce((a, b) => a + b, 0);
  let cum = 0;
  return delays.map((d) => {
    cum += d;
    return ((cum / total) * 100).toFixed(2);
  });
}

const CONFIGS = [
  { unit: 'rpx', className: 'classname' },
  { unit: 'px', className: 'gif-sprite' },
];

const expectedList = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'expected.json'), 'utf8'));
let parsePass = 0;
let cssPass = 0;
let cssTotal = 0;

for (const exp of expectedList) {
  const bytes = fs.readFileSync(path.join(FIXTURES, exp.file));
  const expDelays = expectedDelays(exp.durations_ms);
  const expPercents = expectedPercents(expDelays);
  const res = analyzeGif(bytes, CONFIGS[0]);

  const issues = [];
  if (res.width !== exp.width) issues.push(`width ${res.width} ≠ ${exp.width}`);
  if (res.height !== exp.height) issues.push(`height ${res.height} ≠ ${exp.height}`);
  if (JSON.stringify(res.delays) !== JSON.stringify(expDelays)) {
    issues.push(`delays ${JSON.stringify(res.delays)} ≠ ${JSON.stringify(expDelays)}`);
  }
  if (JSON.stringify(res.percents) !== JSON.stringify(expPercents)) {
    issues.push(`percents ${JSON.stringify(res.percents)} ≠ ${JSON.stringify(expPercents)}`);
  }
  if (!issues.length) parsePass++;

  const fmtIssues = [];
  for (const cfg of CONFIGS) {
    cssTotal++;
    const opts = {
      width: exp.width,
      height: exp.height,
      percents: expPercents,
      unit: cfg.unit,
      className: cfg.className,
    };
    const want = expectedCss(exp.width, exp.height, expPercents, cfg.unit, cfg.className);
    const got = generateCSS(opts);
    const blocks = generateCSSBlocks(opts);
    const rebuilt =
      '\\* 竖向雪碧图 *\\\n' +
      blocks.vertical +
      '\n\n\n' +
      '\\* 横向雪碧图 *\\\n' +
      blocks.horizontal;
    if (got !== want) {
      fmtIssues.push(`generateCSS 不一致（unit=${cfg.unit}, class=${cfg.className}）`);
    } else if (rebuilt !== want) {
      fmtIssues.push(`generateCSSBlocks 不一致（unit=${cfg.unit}, class=${cfg.className}）`);
    } else {
      cssPass++;
    }
  }

  const tag = issues.length || fmtIssues.length ? 'FAIL' : 'PASS';
  console.log(`${tag}  ${exp.file}  ${exp.width}x${exp.height}  frames=${expDelays.length}  delays=[${expDelays}]`);
  for (const msg of [...issues, ...fmtIssues]) console.log(`      ${msg}`);
}

const total = expectedList.length;
console.log(`\n解析 vs 基准：${parsePass}/${total} 通过`);
console.log(`CSS 格式：${cssPass}/${cssTotal} 通过`);

if (parsePass !== total || cssPass !== cssTotal) process.exit(1);
