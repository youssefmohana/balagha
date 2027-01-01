// Turns a sheet on its right edge, as an Arabic book opens. `change` swaps the sheet that is showing.
const FLAT = 'perspective(2200px) rotateY(0deg)', EDGE = 'perspective(2200px) rotateY(90deg)';
const MS = 560;

export const currentSheet = () => document.querySelector('#txt .page:not([hidden]):not(.leaf)');
export const showSheet = (sheet) => {
  document.querySelectorAll('#txt .page').forEach((p) => { p.hidden = p !== sheet; });
};

export const turnSheet = (step, change) => {
  document.querySelector('.leaf')?.remove(); // a fast reader turned again before the last leaf landed
  const old = currentSheet(), box = old.getBoundingClientRect(), leaf = old.cloneNode(true);
  change();
  const sheet = currentSheet();
  sheet.scrollIntoView({ block: 'start' });
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  leaf.classList.add('leaf'); leaf.inert = true;
  for (const e of [leaf, ...leaf.querySelectorAll('[id]')]) e.removeAttribute('id');
  Object.assign(leaf.style, { top: `${box.top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px` });
  sheet.parentElement.append(leaf);
  // Going forward the old sheet lifts away; going back the new one comes down over it.
  const moving = step > 0 ? leaf : sheet, direction = step > 0 ? 'normal' : 'reverse';
  const options = { duration: MS, easing: 'ease-in-out', direction };
  moving.style.transformOrigin = `100% ${innerHeight / 2 - moving.getBoundingClientRect().top}px`;
  moving.classList.add('moving');
  moving.animate({ opacity: [0, 1] }, { ...options, pseudoElement: '::after' });
  moving.animate({ transform: [FLAT, EDGE] }, options).finished.catch(() => {}).then(() => { leaf.remove(); sheet.classList.remove('moving'); });
};
