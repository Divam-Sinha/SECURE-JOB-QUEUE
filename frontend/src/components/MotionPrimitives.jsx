import { createContext, useContext, useEffect, useRef, useState } from 'react';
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

export function ScrollPageSection({
  id,
  watermark = '',
  children,
  className = '',
}) {
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 24,
    mass: 0.6,
  });

  const opacity = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [0.2, 1, 1, 0.2]);
  const scale = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [0.97, 1, 1, 0.97]);
  const y = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [48, 0, 0, -48]);

  // Firescript-inspired oversized background watermark parallax
  const watermarkX = useTransform(smoothProgress, [0, 1], [-45, 45]);
  const watermarkY = useTransform(smoothProgress, [0, 1], [-24, 24]);

  return (
    <section
      id={id}
      ref={sectionRef}
      className={`relative flex min-h-screen scroll-mt-16 flex-col justify-center overflow-hidden py-14 ${className}`}
    >
      {watermark && (
        <motion.div
          aria-hidden="true"
          style={{ x: watermarkX, y: watermarkY }}
          className="pointer-events-none absolute top-10 right-0 left-0 select-none overflow-hidden text-center"
        >
          <span className="font-display text-[5.5rem] font-bold uppercase leading-none tracking-tighter text-white/[0.03] sm:text-[9rem] lg:text-[12.5rem]">
            {watermark}
          </span>
        </motion.div>
      )}

      <motion.div
        style={{ opacity, scale, y }}
        className="relative z-10 mx-auto w-full max-w-7xl px-6 will-change-transform"
      >
        {children}
      </motion.div>
    </section>
  );
}

export function SlideReveal({
  children,
  className = '',
  delay = 0,
  axis = 'y',
  distance = 28,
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
      viewport={{ once: false, amount: 0.12 }}
      transition={{
        duration: 0.65,
        delay,
        ease: EXPO_OUT,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({ children, className = '', staggerDelay = 0.06 }) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: false, amount: 0.12 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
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
          y: direction === 'down' ? 24 : -24,
          scale: 0.975,
        },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: {
            duration: 0.55,
            ease: EXPO_OUT,
          },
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