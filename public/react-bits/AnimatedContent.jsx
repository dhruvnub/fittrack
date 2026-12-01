// Adapted from React Bits Animated Content by David Haz (DavidHDev), MIT + Commons Clause.
// https://www.reactbits.dev/animations/animated-content
import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';

export default function AnimatedContent({ children }) {
  const element = useRef(null);

  useLayoutEffect(() => {
    const motion = gsap.matchMedia();
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(element.current, { y: 4, opacity: 0.85 }, {
        y: 0,
        opacity: 1,
        duration: 0.24,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    });
    return () => motion.revert();
  }, []);

  return <span className="metric-motion" ref={element}>{children}</span>;
}
