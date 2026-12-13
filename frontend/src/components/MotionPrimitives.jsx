import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

const ScrollDirectionContext = createContext('down');

export const EXPO_OUT = [0.16, 1, 0.3, 1];

export function ScrollDirectionProvider({ children }) {
  const { scrollY } = useScroll();
  const [direction, setDirection] = useState('down');
  const lastY = useRef(0);

  useMotionValueEvent(scrollY, 'change', (latest) => {
    const diff = latest - lastY.current;
    if (Math.abs(diff) > 3) {
      setDirection(diff > 0 ? 'down' : 'up');
      lastY.current = latest;
    }
  });

  return (
    <ScrollDirectionContext.Provider value={direction}>
      {children}
    </ScrollDirectionContext.Provider>
  );
}

export function useScrollDirection() {
  return useContext(ScrollDirectionContext);
}

/**
 * Reactive 64px architectural grid overlay.
 * Highlights the hovered 64px cell and flashes mint tiles on live SSE activity bursts.
 */
export function ReactiveGridBackdrop({ activityCount = 0 }) {
  const [hoverCell, setHoverCell] = useState(null);
  const [litCells, setLitCells] = useState([
    { id: 'init-1', col: 6, row: 2 },
    { id: 'init-2', col: 11, row: 4 },
    { id: 'init-3', col: 3, row: 7 },
  ]);

  useEffect(() => {
    function handlePointerMove(e) {
      const col = Math.floor(e.clientX / 64);
      const row = Math.floor(e.clientY / 64);
      setHoverCell((prev) =>
        prev && prev.col === col && prev.row === row ? prev : { col, row }
      );
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, []);

  useEffect(() => {
    if (activityCount === 0) return;

    const maxCols = Math.max(8, Math.floor(window.innerWidth / 64));
    const maxRows = Math.max(6, Math.floor(window.innerHeight / 64));

    const nextBurst = Array.from({ length: 4 }, (_, i) => ({
      id: `${activityCount}-${i}`,
      col: Math.floor(Math.random() * maxCols),
      row: Math.floor(Math.random() * maxRows),
    }));

    setLitCells(nextBurst);
  }, [activityCount]);

  return (
    <div
      aria-hidden="true"
      className="bg-forest-grid-64 pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Subtle top emerald atmosphere */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 45% at 50% -10%, rgba(52, 211, 153, 0.14), transparent 65%)',
        }}
      />

      {/* Pointer-tracked 64px tile */}
      {hoverCell && (
        <div
          className="absolute h-16 w-16 border border-[#b8f3c6]/20 bg-[#b8f3c6]/[0.06] transition-transform duration-150 ease-out"
          style={{
            transform: `translate3d(${hoverCell.col * 64}px, ${hoverCell.row * 64}px, 0)`,
          }}
        />
      )}

      {/* Activity-pulsed 64px tiles */}
      {litCells.map((cell) => (
        <motion.div
          key={cell.id}
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: [0, 0.14, 0.04], scale: 1 }}
          transition={{ duration: 1.4, ease: EXPO_OUT }}
          className="absolute h-16 w-16 border border-[#b8f3c6]/20 bg-[#b8f3c6]"
          style={{
            left: `${cell.col * 64}px`,
            top: `${cell.row * 64}px`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Full-viewport section with orbital circle-iris reveal and 3D depth recession.
 */
export function OrbitalIrisSection({
  id,
  watermark = '',
  containerClass = 'max-w-7xl',
  isFirst = false,
  isLast = false,
  children,
}) {
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    mass: 0.5,
  });

  // Orbital circle-iris wipe on entry (Page 01 starts fully open)
  const clipPath = useTransform(smooth, (v) => {
    if (isFirst || v >= 0.24) return 'circle(150% at 50% 50%)';
    const radius = Math.max(12, (v / 0.24) * 145);
    return `circle(${radius.toFixed(1)}% at 50% 18%)`;
  });

  const opacity = useTransform(
    smooth,
    [0, 0.16, 0.84, 1],
    [isFirst ? 1 : 0.35, 1, 1, isLast ? 1 : 0.3]
  );
  const scale = useTransform(
    smooth,
    [0, 0.16, 0.84, 1],
    [isFirst ? 1 : 0.96, 1, 1, isLast ? 1 : 0.95]
  );
  const rotateX = useTransform(
    smooth,
    [0, 0.18, 0.82, 1],
    [isFirst ? 0 : -3, 0, 0, isLast ? 0 : 4]
  );
  const watermarkX = useTransform(smooth, [0, 1], [-40, 40]);

  return (
    <section
      id={id}
      ref={sectionRef}
      className="perspective-1200 relative flex min-h-screen scroll-mt-16 flex-col justify-center py-12"
    >
      <motion.div
        style={{
          clipPath,
          opacity,
          scale,
          rotateX,
          transformOrigin: 'center top',
        }}
        className="relative w-full will-change-transform"
      >
        {watermark && (
          <motion.div
            aria-hidden="true"
            style={{ x: watermarkX }}
            className="pointer-events-none absolute -top-6 right-0 left-0 select-none overflow-hidden text-center"
          >
            <span className="font-display text-[5rem] font-bold uppercase leading-none tracking-tighter text-[#b8f3c6]/[0.035] sm:text-[8.5rem] lg:text-[11.5rem]">
              {watermark}
            </span>
          </motion.div>
        )}

        <div className={`relative z-10 mx-auto w-full px-6 ${containerClass}`}>
          {children}
        </div>
      </motion.div>
    </section>
  );
}

/**
 * Interactive 3D perspective card wrapper with subtle pointer tilt.
 */
export function PerspectiveCard({ children, className = '', maxTilt = 4 }) {
  const cardRef = useRef(null);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);

  const smoothRx = useSpring(rx, { stiffness: 220, damping: 22 });
  const smoothRy = useSpring(ry, { stiffness: 220, damping: 22 });

  function handleMouseMove(e) {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rx.set(-py * maxTilt * 2);
    ry.set(px * maxTilt * 2);
  }

  function handleMouseLeave() {
    rx.set(0);
    ry.set(0);
  }

  return (
    <div className="perspective-1200">
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ rotateX: smoothRx, rotateY: smoothRy }}
        className={`will-change-transform ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Masked line-by-line vertical typography wipe.
 */
export function MaskedLineReveal({
  lines = [],
  children,
  className = '',
  delay = 0,
}) {
  const direction = useScrollDirection();
  const initialY = direction === 'down' ? '115%' : '-115%';

  const items = useMemo(() => (lines.length > 0 ? lines : [children]), [lines, children]);

  return (
    <span className={`inline-block ${className}`}>
      {items.map((line, idx) => (
        <span key={idx} className="block overflow-hidden pb-0.5">
          <motion.span
            initial={{ y: initialY, opacity: 0 }}
            whileInView={{ y: '0%', opacity: 1 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{
              duration: 0.7,
              delay: delay + idx * 0.08,
              ease: EXPO_OUT,
            }}
            className="block will-change-transform"
          >
            {line}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

export function SlideReveal({
  children,
  className = '',
  delay = 0,
  axis = 'y',
  distance = 26,
}) {
  const direction = useScrollDirection();

  const initialOffset =
    axis === 'x'
      ? { x: distance, y: 0 }
      : { x: 0, y: direction === 'down' ? distance : -distance };

  return (
    <motion.div
      initial={{ opacity: 0, ...initialOffset }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: false, amount: 0.1 }}
      transition={{ duration: 0.65, delay, ease: EXPO_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({ children, className = '', staggerDelay = 0.055 }) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: false, amount: 0.1 }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: staggerDelay },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '' }) {
  const direction = useScrollDirection();

  return (
    <motion.div
      variants={{
        hidden: {
          opacity: 0,
          y: direction === 'down' ? 22 : -22,
          scale: 0.97,
        },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.55, ease: EXPO_OUT },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedCounter({ value = 0 }) {
  const ref = useRef(null);
  const motionVal = useMotionValue(0);

  useEffect(() => {
    const controls = animate(motionVal, Number(value) || 0, {
      duration: 0.65,
      ease: EXPO_OUT,
      onUpdate(latest) {
        if (ref.current) {
          ref.current.textContent = Math.round(latest).toLocaleString();
        }
      },
    });
    return () => controls.stop();
  }, [value, motionVal]);

  return <span ref={ref}>{Number(value || 0).toLocaleString()}</span>;
}