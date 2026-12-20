// Recordly-inspired critically damped spring motion, magnetic backing-surface hover pull,
// and pointer-vs-keyboard focus guard. Zero external dependencies.

export const UI_SPRING_DURATION = 250;
const SPRING_FREQUENCY = 30; // stiffness = 900, damping = 60 (zeta = 1, critically damped)
const POINTER_PULL = 2;

/**
 * Exact normalized response of a critically damped harmonic oscillator
 * with unit step input: x(t) = 1 - (1 + ω·t) · e^(-ω·t), scaled to hit 1 at t = 1.
 */
export function criticallyDampedSpringValue(normalizedTime: number, frequency = SPRING_FREQUENCY, durationMs = UI_SPRING_DURATION): number {
  if (normalizedTime <= 0) return 0;
  if (normalizedTime >= 1) return 1;
  const durationSec = durationMs / 1000;
  const t = normalizedTime * durationSec;
  const w = frequency;
  const raw = 1 - (1 + w * t) * Math.exp(-w * t);
  const end = 1 - (1 + w * durationSec) * Math.exp(-w * durationSec);
  return end > 0 ? Math.min(1, Math.max(0, raw / end)) : 1;
}

/**
 * Generates a CSS linear(...) easing string sampled from the critically damped spring
 * so transitions run natively on the compositor without a JS animation frame loop.
 */
export function buildUiSpringEasing(samples = 24): string {
  const stops: string[] = [];
  for (let i = 1; i < samples; i += 1) {
    stops.push(criticallyDampedSpringValue(i / samples).toFixed(4));
  }
  return `linear(0, ${stops.join(', ')}, 1)`;
}

export function computePointerPull(
  box: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
  maxPull = POINTER_PULL,
): { dx: number; dy: number } {
  if (!box.width || !box.height) return { dx: 0, dy: 0 };
  const x = ((clientX - box.left) / box.width - 0.5) * 2;
  const y = ((clientY - box.top) / box.height - 0.5) * 2;
  const strength = maxPull / Math.max(1, Math.hypot(x, y));
  return {
    dx: Number((x * strength).toFixed(2)),
    dy: Number((y * strength).toFixed(2)),
  };
}

const MOTION_SURFACE_SELECTOR = '[data-recordly-btn]';

function installButtonMotion(): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const motion = window.matchMedia(
    '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
  );
  let active: HTMLElement | undefined;

  const reset = () => {
    if (!active) return;
    active.style.removeProperty('--button-pull');
    active.removeEventListener('pointermove', move);
    active.removeEventListener('pointerleave', reset);
    active.removeEventListener('pointercancel', reset);
    active = undefined;
  };

  const move = (event: PointerEvent) => {
    if (!active || event.pointerType !== 'mouse') return;
    const { dx, dy } = computePointerPull(active.getBoundingClientRect(), event.clientX, event.clientY);
    active.style.setProperty('--button-pull', `${dx}px ${dy}px`);
  };

  const enter = (event: PointerEvent) => {
    if (!motion.matches || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const btn = event.target.closest<HTMLElement>(MOTION_SURFACE_SELECTOR);
    if (btn === active) return;
    reset();
    if (!btn || btn.matches(':disabled, [aria-disabled="true"]')) return;
    btn.setAttribute('data-motion-surface', '');
    active = btn;
    btn.addEventListener('pointermove', move, { passive: true });
    btn.addEventListener('pointerleave', reset);
    btn.addEventListener('pointercancel', reset);
    move(event);
  };

  window.addEventListener('pointerover', enter, true);
  window.addEventListener('blur', reset);
  motion.addEventListener('change', reset);

  return () => {
    reset();
    window.removeEventListener('pointerover', enter, true);
    window.removeEventListener('blur', reset);
    motion.removeEventListener('change', reset);
  };
}

function installPointerFocusGuard(): () => void {
  if (typeof window === 'undefined') return () => {};
  let pointerInput = false;
  let pointerFocused: HTMLElement | null = null;

  const clear = () => {
    pointerFocused?.removeAttribute('data-pointer-focus');
    pointerFocused = null;
  };

  const mark = (el: HTMLElement) => {
    if (
      el.matches("input, textarea, select, [role='textbox']") ||
      el.isContentEditable
    ) {
      return;
    }
    pointerFocused = el;
    el.setAttribute('data-pointer-focus', '');
  };

  const onPointerDown = (event: MouseEvent) => {
    pointerInput = true;
    clear();
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      event.target instanceof Node &&
      active.contains(event.target)
    ) {
      mark(active);
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    clear();
    if (event.target instanceof HTMLElement && pointerInput) {
      mark(event.target);
    }
  };

  const onFocusOut = (event: FocusEvent) => {
    if (event.target === pointerFocused) clear();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    pointerInput = false;
    if (event.key === 'Tab') clear();
  };

  const onWindowBlur = () => {
    pointerInput = false;
    clear();
  };

  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('focusin', onFocusIn, true);
  window.addEventListener('focusout', onFocusOut, true);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', onWindowBlur);

  return () => {
    clear();
    window.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('focusin', onFocusIn, true);
    window.removeEventListener('focusout', onFocusOut, true);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('blur', onWindowBlur);
  };
}

let installed = false;

export function installUiMotion(): () => void {
  if (typeof document === 'undefined' || installed) return () => {};
  installed = true;
  const easing = buildUiSpringEasing();
  document.documentElement.style.setProperty('--ui-spring', `${UI_SPRING_DURATION}ms ${easing}`);
  const rmBtn = installButtonMotion();
  const rmFocus = installPointerFocusGuard();
  return () => {
    installed = false;
    rmBtn();
    rmFocus();
  };
}
