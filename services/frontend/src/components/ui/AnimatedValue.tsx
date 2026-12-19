import { useEffect, useRef, useState } from "react";

interface AnimatedValueProps {
  value: number;
  format: (n: number) => string;
  durationMs?: number;
}

export function AnimatedValue({ value, format, durationMs = 360 }: AnimatedValueProps) {
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (Math.abs(startVal - endVal) < 0.001) {
      setDisplay(endVal);
      prevRef.current = endVal;
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (endVal - startVal) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [durationMs, value]);

  return <>{format(display)}</>;
}
