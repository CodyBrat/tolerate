// Minimap (circle at 207,227 radius 191 on a 1920x1080 frame, as in the reference), location name, crosshair and frame counter.
export class Hud {
  constructor(meta) { this.meta = meta; this.map = document.querySelector('#minimap'); this.loc = document.querySelector('#loc'); this.fps = document.querySelector('#fps'); this.k = 7; this.R = 191; this.last = ''; this.n = 0; this.t = 0;
    const xs = meta.walk.map(p => p[0]), ys = meta.walk.map(p => p[1]); this.x0 = Math.min(...xs) - 2; this.y1 = Math.max(...ys) + 2; const W = Math.max(...xs) - this.x0 + 2, H = this.y1 - Math.min(...ys) + 2, k = this.k;
    const c = this.plan = document.createElement('canvas'); c.width = W * k; c.height = H * k; const g = c.getContext('2d'), X = x => (x - this.x0) * k, Y = y => (this.y1 - y) * k, path = l => { l.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); };
    g.beginPath(); path(meta.walk); meta.voids.forEach(path); g.save(); g.clip('evenodd');
    for (const q of [...meta.zones].reverse()) { const z = Array.isArray(q.z) ? (q.z[2] + q.z[4]) / 2 : q.z, v = Math.round(92 + z * 9); g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(X(q.r[0]), Y(q.r[3]), (q.r[2] - q.r[0]) * k, (q.r[3] - q.r[1]) * k); }
    for (const s of meta.sites) { const r = s.rect; g.fillStyle = 'rgba(214,206,112,.55)'; g.fillRect(X(r[0]), Y(r[3]), (r[2] - r[0]) * k, (r[3] - r[1]) * k); g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `700 ${6 * k}px Barlow Condensed, Arial Narrow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.id, X((r[0] + r[2]) / 2), Y((r[1] + r[3]) / 2)); }
    g.restore(); g.beginPath(); path(meta.walk); meta.voids.forEach(path); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.92)'; g.stroke(); }
  place(x, y) { for (const [n, a, b, c, d] of this.meta.callouts) if (x >= a && x <= c && y >= b && y <= d) return n; return ''; }
  draw(p, dt, info) { const x = p.pos.x, y = -p.pos.z, n = this.place(x, y); if (n && n !== this.last) this.loc.textContent = this.last = n;
    this.n++; this.t += dt; if (this.t > .5) { this.fps.textContent = `${Math.round(this.n / this.t)} fps`; this.n = this.t = 0; }
    const c = this.map, g = c.getContext('2d'), R = c.width / 2, s = R / this.R * 1.0; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.fillStyle = 'rgba(16,20,28,.55)'; g.fill(); g.clip();
    g.translate(R, R); g.rotate(p.yaw); g.scale(s * .55, s * .55); g.drawImage(this.plan, -(x - this.x0) * this.k, -(this.y1 - y) * this.k); g.restore();
    g.translate(R, R); g.scale(s, s); const v = g.createRadialGradient(0, 0, 4, 0, 0, 120); v.addColorStop(0, 'rgba(255,255,255,.34)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 120, -Math.PI / 2 - .9, -Math.PI / 2 + .9); g.fill();
    g.fillStyle = '#eaeeb3'; g.beginPath(); g.moveTo(0, -14); g.lineTo(9, 8); g.lineTo(0, 4); g.lineTo(-9, 8); g.fill(); }
}
