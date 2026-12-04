import { useEffect, useRef, useState } from 'react';

const CALM_DELAY_MS = 900;
const TOP_THRESHOLD_PX = 16;
const WHEEL_THRESHOLD_PX = 4;
const TOUCH_THRESHOLD_PX = 8;

/* Dissout immédiatement les lueurs atmosphériques Rosé × Beige et le relief
 * dès le moindre mouvement (scroll vertical, wheel, swipe/glissement gauche-droite)
 * et ne les laisse réapparaître doucement qu'au calme tout en haut de la page. */
export function useAtmosphericMotion() {
  const [dissolved, setDissolved] = useState(
    () => typeof window !== 'undefined' && window.scrollY > TOP_THRESHOLD_PX
  );
  const timerRef = useRef(null);
  const touchOrigin = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const scheduleCalmCheck = () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        if (window.scrollY <= TOP_THRESHOLD_PX) {
          setDissolved(false);
        }
      }, CALM_DELAY_MS);
    };

    const triggerDissolve = () => {
      setDissolved(true);
      scheduleCalmCheck();
    };

    const onScroll = () => {
      if (window.scrollY > TOP_THRESHOLD_PX) {
        setDissolved(true);
        if (timerRef.current) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
      } else {
        scheduleCalmCheck();
      }
    };

    const onWheel = (event) => {
      if (
        Math.abs(event.deltaX) > WHEEL_THRESHOLD_PX ||
        Math.abs(event.deltaY) > WHEEL_THRESHOLD_PX
      ) {
        triggerDissolve();
      }
    };

    const onTouchStart = (event) => {
      const t = event.touches?.[0];
      if (t) {
        touchOrigin.current = { x: t.clientX, y: t.clientY };
      }
    };

    const onTouchMove = (event) => {
      const t = event.touches?.[0];
      if (!t) {
        return;
      }
      const dx = Math.abs(t.clientX - touchOrigin.current.x);
      const dy = Math.abs(t.clientY - touchOrigin.current.y);
      if (dx > TOUCH_THRESHOLD_PX || dy > TOUCH_THRESHOLD_PX) {
        triggerDissolve();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  return dissolved;
}
