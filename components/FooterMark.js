'use client';

// The big "vanta" at the foot of the gallery pages, put on the way a tattoo is: the first time it scrolls
// into view a violet stencil line traces each letter, the ink fills in behind it, and the stencil is wiped
// off. It plays once. Without script, with reduced motion, or if the footer is already on screen when the
// page loads, the wordmark is simply there.
import { useEffect, useRef, useState } from 'react';
import s from './FooterMark.module.css';

const letters = ['v', 'a', 'n', 't', 'a'];
const total = 3200; // ms until the last stencil line has been wiped off

export default function FooterMark({ className }) {
  const root = useRef(null);
  const probe = useRef(null);
  const [phase, setPhase] = useState('still'); // still | armed | play
  const [stencil, setStencil] = useState(null); // where each letter's stencil line sits

  useEffect(() => {
    const el = root.current;
    if (!el || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = el.getBoundingClientRect();
    if (box.height && box.top < innerHeight) return;

    // Place one SVG letter exactly over each HTML letter: same left edge, same baseline.
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (!r.height) return;
      const base = probe.current.getBoundingClientRect().top - r.top;
      setStencil({ w: r.width, h: r.height, at: [...el.querySelectorAll('[data-letter]')].map(l => l.getBoundingClientRect().left - r.left), base });
    };
    measure();
    setPhase('armed');
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    document.fonts?.ready.then(measure);
    let done;
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      measure();
      setPhase('play');
      done = setTimeout(() => { ro.disconnect(); setPhase('still'); setStencil(null); }, total);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); ro.disconnect(); clearTimeout(done); };
  }, []);

  return <a ref={root} href="/" className={`${s.mark} ${className || ''}`} data-phase={phase} aria-label="Vanta home">
    {letters.map((l, i) => <span key={i} data-letter className={s.letter} style={{ '--i': i }} aria-hidden="true">{l}</span>)}
    <span ref={probe} className={s.probe} aria-hidden="true" />
    {stencil && phase !== 'still' && <svg className={s.stencil} width={stencil.w} height={stencil.h} aria-hidden="true">
      {letters.map((l, i) => <text key={i} x={stencil.at[i]} y={stencil.base} style={{ '--i': i }}>{l}</text>)}
    </svg>}
  </a>;
}
