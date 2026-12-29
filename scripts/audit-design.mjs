// Run the pinned, unmodified Design Slop Cop detector against every public page.
// A nonzero result means a finding requires review, not necessarily bad design.
import { chromium } from 'playwright';
import { buildDetectorSource } from '../.design-tools/slop-cop/src/detector.js';
import { analyzePage } from '../.design-tools/slop-cop/src/run.js';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const only = args.find(a => !a.startsWith('--'));
const report = args.includes('--report-only');
const output = resolve(root, '.design-results');
let port;
await new Promise((ok,fail) => {
  const server = createServer();
  server.on('error', fail);
  server.listen(0, '127.0.0.1', () => { port = server.address().port; server.close(ok); });
});
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind','127.0.0.1'], {cwd:root, stdio:'ignore'});
let browser;
try {
  const origin = 'http://127.0.0.1:' + port;
  for (let i=0;i<50;i++) {
    try { if ((await fetch(origin)).ok) break; } catch {}
    if (i===49) throw new Error('Local server did not start');
    await new Promise(r=>setTimeout(r,100));
  }
  const sitemap = await readFile(resolve(root, 'sitemap.xml'), 'utf8');
  const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname.replace(/^\/pixelshrink\//,'/'));
  const paths = only ? routes.filter(r => r === only) : routes;
  if (!paths.length) throw new Error('No matching sitemap page');
  browser = await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {})});
  const detector = buildDetectorSource();
  await mkdir(output,{recursive:true});
  const results = [];
  let next = 0;
  await Promise.all(Array.from({length:Math.min(3,paths.length)},async()=>{
    while(next<paths.length) {
      const path = paths[next++];
      const result = await analyzePage(browser, origin+path, detector, {screenshotDir:resolve(output,'screenshots')});
      const flags = result.patterns?.filter(p=>p.triggered).map(p=>({id:p.id,label:p.shortLabel,evidence:p.evidence})) ?? [];
      const error = result.error || (Object.values(result.raw?.signals ?? {}).some(v=>v===null) ? 'One or more detector signals are unavailable' : undefined);
      const row = {path, score:result.score, patternsTotal:result.patternsTotal, flags, error};
      results.push(row);
      console.log(path, error ?? (result.score+'/100 · '+(flags.map(f=>f.label).join(', ') || 'no patterns')));
    }
  }));
  results.sort((a,b)=>a.path.localeCompare(b.path));
  await writeFile(resolve(output,'audit.json'),JSON.stringify(results,null,2)+'\n');
  const failures = results.filter(r=>r.error || r.flags.length);
  console.log(`${results.length-failures.length}/${results.length} pages have no findings or scan errors.`);
  if (results.some(r=>r.error) || (!report && failures.length)) process.exitCode=1;
} finally { await browser?.close(); server.kill(); }
