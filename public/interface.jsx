import { createRoot } from 'react-dom/client';
import { gsap } from 'gsap';
import Lenis from 'lenis';
import { BookOpen, Camera, CircleUserRound, Dumbbell, ListChecks, PencilLine, ScanLine, Upload, Utensils } from 'lucide-react';
import AnimatedContent from './react-bits/AnimatedContent.jsx';
import CountUp from './react-bits/CountUp.jsx';

const icons = {
  overview: BookOpen, food: Utensils, workout: Dumbbell, tasks: ListChecks,
  profile: CircleUserRound, camera: Camera, upload: Upload, write: PencilLine, label: ScanLine,
};
let energyRoot;
let activeScreen;
let scroll;

export function initializeInterface() {
  for (const target of document.querySelectorAll('[data-icon]')) {
    const Icon = icons[target.dataset.icon];
    if (Icon) createRoot(target).render(<Icon size={18} strokeWidth={1.7} />);
  }
  const motion = gsap.matchMedia();
  motion.add('(pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
    const lenis = new Lenis({ syncTouch: false, lerp: 0.16 });
    const tick = time => lenis.raf(time * 1000);
    scroll = lenis;
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      scroll = undefined;
    };
  });
}

export function showScreen(screen) {
  if (screen === activeScreen) return;
  if (activeScreen) {
    gsap.killTweensOf(activeScreen);
    gsap.set(activeScreen, { clearProps: 'transform,opacity' });
    requestAnimationFrame(() => {
      if (scroll) scroll.scrollTo(0, { immediate: true });
      else window.scrollTo(0, 0);
    });
  }
  activeScreen = screen;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.fromTo(screen, { y: 4, opacity: 0.92 }, {
    y: 0,
    opacity: 1,
    duration: 0.2,
    ease: 'power2.out',
    clearProps: 'transform,opacity',
  });
}

export function renderEnergy(value, format) {
  const target = document.getElementById('energy-value');
  const available = Number.isFinite(value);
  document.getElementById('energy-accessible').textContent = available ? format(value) : 'Unavailable';
  document.getElementById('energy-unit').hidden = !available;
  if (!energyRoot) energyRoot = createRoot(target);
  energyRoot.render(available
    ? <AnimatedContent><CountUp value={value} format={format} /></AnimatedContent>
    : <span aria-hidden="true">—</span>);
}

export function animateTaskEntry(row) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.fromTo(row, { y: 8, opacity: 0.55 }, {
    y: 0, opacity: 1, duration: 0.25, ease: 'power2.out', clearProps: 'transform,opacity',
  });
}

export function animateTaskCheck(mark, checked) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.fromTo(mark, { scale: checked ? 0.68 : 0.9 }, {
    scale: 1, duration: 0.25, ease: checked ? 'back.out(1.5)' : 'power2.out', clearProps: 'transform',
  });
}

export function animateProfileOpening(opening, complete) {
  const mark = opening.querySelector('img');
  const title = opening.querySelector('.opening-title');
  const line = opening.querySelector('.opening-line');
  gsap.timeline({ defaults: { ease: 'power2.out' }, onComplete: complete })
    .fromTo(mark, { scale: 0.76, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.36 }, 0)
    .fromTo(title, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4 }, 0.1)
    .fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 0.36 }, 0.24)
    .to(opening, { opacity: 0, duration: 0.22, clearProps: 'opacity' }, 0.78);
}

export function animateProfileStep(section) {
  animateFoodPanel(section);
}

export function animateFoodPanel(section) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.fromTo(section, { y: 5, opacity: 0.75 }, {
    y: 0, opacity: 1, duration: 0.2, ease: 'power2.out', clearProps: 'transform,opacity', overwrite: true,
  });
}
