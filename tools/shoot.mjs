// Screenshots of set viewpoints: node tools/shoot.mjs outDir [name ...]   (needs the dev server on 5173)
import { chromium } from 'playwright-core'; import { mkdirSync } from 'node:fs';
export const VIEWS = { // x, y, eye z, yaw (0 looks north, -90 east, 90 west), pitch
  spawn: [9, 4, 4.2, 62, -8], a_lobby: [18, 41.5, 7.6, -72, -16], a_main: [46.5, 47, 5.8, -4, 0], a_site: [56, 60.6, 7.6, -90, -10], a_heaven: [81.5, 52, 10, 40, -18], tree: [64, 45.5, 6.6, 150, -8], garden: [95, 33, 5.2, 88, -4],
  mid_top: [20.5, 33, 5.8, -145, -10], mid_canal: [36, 4, 6.4, -42, -16], mid_loggia: [27.5, 23.4, 5.7, -90, -4], mid_under: [35.5, 13.5, 1.8, -78, 4], mid_bridge: [41.1, 4.6, 3.7, -2, 4], mid_quay: [53.4, 13, 3.8, 72, -4], mid_high: [53, 4, 11, 52, -34],
  pizza: [85, 13, 4.8, 62, 0], market: [67.5, -2, 4.9, -46, -4], b_lobby: [20, -11, 5.4, -122, -12], b_main: [49.5, -27, 3.4, -62, -2], b_site: [66, -24, 5.8, -128, -16], boathouse: [71, -47.4, 2.8, -48, 0], def: [92, 12, 5.4, -66, -4], ct: [94, 4, 4.8, 178, -4], over: [-14, -52, 62, -40, -36] };
const [out = 'shots', ...only] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 1500)); }); p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); }); p.on('pageerror', e => errs.push(String(e).slice(0, 800)));
const t0 = Date.now(); await p.goto('http://localhost:5173/'); try { await p.waitForFunction('window.T', null, { timeout: 12000 }); } catch { errs.push('T never appeared: ' + await p.textContent('#status', { timeout: 2000 }).catch(() => 'page gone')); }
console.log('ready ms', Date.now() - t0);
if (!errs.some(e => e.startsWith('T never'))) { if (!only.length) await p.screenshot({ path: `${out}/_menu.jpg`, type: 'jpeg', quality: 88 }); await p.addStyleTag({ content: '#menu{display:none!important}.hud{opacity:1!important}' });
  for (const n of only.length ? only : Object.keys(VIEWS)) { await p.evaluate(v => T.view(...v), VIEWS[n] ?? n.split(',').map(Number)); await p.waitForTimeout(120); await p.screenshot({ path: `${out}/${n.replace(/,/g, '_')}.jpg`, type: 'jpeg', quality: 90 }); }
  console.log(await p.evaluate('JSON.stringify({...T.info(), tris: T.world.tris, solid: T.world.solidTris, gpu: (()=>{const g=T.renderer.getContext(),e=g.getExtension("WEBGL_debug_renderer_info");return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):""})()})')); }
console.log(errs.length ? [...new Set(errs)].slice(0, 6).join('\n') : 'no browser errors'); await b.close();
