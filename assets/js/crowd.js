// A room that fills as people answer "how many?". Decoration only: the answer itself is a button.
import { calm } from './motion.js?v=fc440aa1';
const SEATS = { 'Under 100': 70, '100 to 300': 240, '300 to 1,000': 640, 'More than 1,000': 1500 };
export function crowd(canvas) {
  const c = canvas.getContext('2d'); let shown = 0, want = 0, raf = 0;
  function draw() {
    const W = canvas.width = canvas.clientWidth * 2, H = canvas.height = canvas.clientHeight * 2;
    if (!W) return;
    c.fillStyle = '#1A2340'; c.fillRect(0, 0, W, H);
    // A beam from the stage, along the logo's angle.
    c.fillStyle = '#26335C'; c.beginPath(); c.moveTo(W * 0.62, 0); c.lineTo(W * 0.8, 0); c.lineTo(W * 0.95, H); c.lineTo(W * 0.1, H); c.fill();
    c.fillStyle = '#00A8E8'; c.fillRect(W * 0.32, H * 0.14, W * 0.42, H * 0.035);
    let left = 1500, n = 0; // seats, from the stage to the back of the room
    for (let row = 0; left > 0 && row < 40; row++) {
      const t = row / 27, y = H * (0.25 + 0.74 * t ** 1.15), r = W * (0.0042 + 0.0075 * t), gap = r * 2.7, per = Math.floor(W * (0.5 + 0.55 * t) / gap);
      for (let i = 0; i < per && left > 0; i++, left--, n++) { c.beginPath(); c.arc(W / 2 + (i - per / 2 + (row % 2) / 2) * gap, y, r, 0, 7); c.fillStyle = n < shown ? ((n * 7) % 11 === 0 ? '#00A8E8' : '#fff') : '#35426E'; c.fill(); }
    }
  }
  const step = () => { const d = want - shown; if (Math.abs(d) < 3) shown = want; else shown += d * 0.14; draw(); if (shown !== want) raf = requestAnimationFrame(step); };
  return { fill(option) { want = SEATS[option] || 0; cancelAnimationFrame(raf); if (calm.matches) { shown = want; draw(); } else step(); }, stop() { cancelAnimationFrame(raf); } };
}
