/* ============================================================================
 * 线上部署自检 · NOI 2027 工作台 (tools/check-live.js)
 *   检查外壳、14 个视图、数据层规模与资料清单是否与本地一致。
 *   用法: node tools/check-live.js [baseUrl]
 * ==========================================================================*/
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BASE = process.argv[2] || 'https://peter1384345.github.io/noi-2027-plan/';
const ROOT = path.join(__dirname, '..');

let pass = 0, fail = 0;
function ok(cond, label, extra) {
  if (cond) { pass++; console.log('  ✅ ' + label + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ❌ ' + label + (extra ? '  ' + extra : '')); }
}

function loadLocal(rel) {
  const win = {}; win.window = win;
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), vm.createContext(win), { filename: rel });
  return win;
}

(async () => {
  console.log('线上自检: ' + BASE);

  /* 1. 入口与外壳 */
  const app = await fetch(BASE + 'app.html');
  ok(app.ok, 'app.html 可访问');
  const shell = await (await fetch(BASE + 'assets/js/shell.js')).text();
  ok(shell.indexOf('DOMParser') >= 0 && shell.indexOf('fetchView') >= 0, '外壳按需装配视图');

  /* 2. NAV 的每个视图文件都真实存在（外壳 fetch 不 404） */
  const appJs = await (await fetch(BASE + 'assets/js/app.js')).text();
  const navFiles = Array.from(appJs.matchAll(/\{ id: "[^"]+",\s*f: "([^"]+)"/g)).map(m => m[1]);
  ok(navFiles.length === 14, 'NAV 共 14 个视图', navFiles.length + ' 个');
  const badView = [];
  for (const f of navFiles) {
    const r = await fetch(BASE + f);
    if (!r.ok) badView.push(r.status + ' ' + f);
  }
  ok(badView.length === 0, '全部视图文件可访问', badView.join(', '));

  /* 3. 数据层规模与本地一致 */
  const weeks = loadLocal('assets/js/data/weeks.js');
  ok((weeks.WEEKS || []).length === 56, '56 周计划', (weeks.WEEKS || []).length + ' 周');
  ok((weeks.PHASES || []).length === 6, '6 个阶段');

  const syl = loadLocal('assets/js/data/syllabus.js');
  ok((syl.SYLLABUS.points || []).length === 198, 'NOI 大纲 198 条',
    (syl.SYLLABUS.points || []).length + ' 条');

  const tpl = loadLocal('assets/js/data/templates.js');
  ok((tpl.TEMPLATES || []).length === 56, '56 个模板', (tpl.TEMPLATES || []).length + ' 个');

  const kb = loadLocal('assets/data/kb/catalog.js');
  ok((kb.KB_CATALOG || []).length >= 60, '知识库条目',
    (kb.KB_CATALOG || []).length + ' 篇');

  /* 4. 资料清单与线上可访问性（抽样 5 个，避免 1133 次请求） */
  const man = loadLocal('assets/data/files/manifest.js');
  const m = man.FILE_MANIFEST || {};
  ok(m.count === 1133, '资料清单 1,133 个文件', String(m.count));
  ok(typeof m.bytes === 'number' && m.bytes > 800e6, '资料总量 > 800 MB',
    (m.bytes / 1048576).toFixed(1) + ' MB');

  const sample = [];
  (m.files || []).forEach((f, i) => { if (i % Math.ceil((m.files || []).length / 5) === 0 && sample.length < 5) sample.push(f[0]); });
  const badFile = [];
  for (const p of sample) {
    const r = await fetch(BASE + 'files/' + p.split('/').map(encodeURIComponent).join('/'), { method: 'HEAD' });
    if (!r.ok && r.status !== 405) badFile.push(r.status + ' ' + p);
  }
  ok(badFile.length === 0, '抽样资料文件可访问', badFile.join(', ') || sample.length + ' 个文件');

  console.log(`\n通过 ${pass}，失败 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('自检异常:', e.message); process.exit(1); });
