// Small celebrations and the theme reveal. Nothing moves for readers who ask for reduced motion.
export const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const STARS = 10, BURST_MS = 800;

export const burst = (x, y) => {
  if (still()) return;
  for (let i = 0; i < STARS; i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.innerHTML = '<use href="#star"/>'; s.setAttribute('class', `spark${i % 2 ? ' red' : ''}`); s.setAttribute('aria-hidden', 'true');
    s.style.left = `${x}px`; s.style.top = `${y}px`; document.body.append(s);
    const a = (2 * Math.PI * i) / STARS, r = 70 + 45 * (i % 3);
    s.animate([{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * r}px),calc(-50% + ${Math.sin(a) * r}px)) scale(1.3) rotate(200deg)`, opacity: 0 }],
      { duration: BURST_MS, easing: 'cubic-bezier(.15,.7,.3,1)' }).finished.catch(() => {}).then(() => s.remove());
  }
};
export const burstAt = (e) => { const b = e.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2); };

// The new theme opens as a circle from the switch.
export const reveal = (button, change) => {
  if (still() || !document.startViewTransition) { change(); return; }
  const b = button.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(change).ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
    { duration: 600, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
};
