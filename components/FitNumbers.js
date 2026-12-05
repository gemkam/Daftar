'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/*
  Big money / number tiles never spill out of their box (Owner 5 Dec 2026, phone screenshot of Bills totals).
  Rendered once by components/AuthGate.js. For every big number it checks if the text is wider than its box
  and makes the font smaller just enough to fit (never below 12px). Runs again when the page or screen changes.
*/
const SEL = '.rp-tile-num, .kpi strong, .stat .value, .sheet-kpis strong, .ac-card strong, .slip-net strong';

export default function FitNumbers() {
  const path = usePathname();
  useEffect(() => {
    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        document.querySelectorAll(SEL).forEach((el) => {
          el.style.fontSize = '';
          const avail = el.clientWidth;
          const need = el.scrollWidth;
          if (avail > 0 && need > avail + 1) {
            const fs = parseFloat(getComputedStyle(el).fontSize) || 24;
            el.style.fontSize = `${Math.max(12, Math.floor(fs * (avail / need) * 0.97))}px`;
          }
        });
      });
    };
    fit();
    const mo = new MutationObserver(fit);
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    const ro = new ResizeObserver(fit);
    ro.observe(document.body);
    window.addEventListener('resize', fit);
    return () => { cancelAnimationFrame(raf); mo.disconnect(); ro.disconnect(); window.removeEventListener('resize', fit); };
  }, [path]);
  return null;
}
