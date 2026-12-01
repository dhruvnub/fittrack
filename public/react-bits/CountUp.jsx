// Adapted from React Bits Count Up by David Haz (DavidHDev), MIT + Commons Clause.
// https://www.reactbits.dev/text-animations/count-up
import { useLayoutEffect, useRef } from 'react';
import { animate } from 'motion';

export default function CountUp({ value, format }) {
  const text = useRef(null);
  const displayed = useRef(value);

  useLayoutEffect(() => {
    const write = next => {
      displayed.current = next;
      text.current.textContent = format(next);
    };
    if (displayed.current === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      write(value);
      return undefined;
    }
    const controls = animate(displayed.current, value, {
      duration: 0.38,
      ease: 'easeOut',
      onUpdate: write,
    });
    return () => controls.stop();
  }, [value, format]);

  return <span aria-hidden="true" ref={text}>{format(displayed.current)}</span>;
}
