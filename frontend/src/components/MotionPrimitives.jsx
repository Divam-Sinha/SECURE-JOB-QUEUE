import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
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

export function ScrollReveal({ children, className = '', delay = 0 }) {
  const direction = useScrollDirection();
  const initialY = direction === 'down' ? 32 : -32;

  return (
    <motion.div
      initial={{ opacity: 0, y: initialY, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: false, amount: 0.08 }}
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
      viewport={{ once: false, amount: 0.08 }}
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
          scale: 0.96,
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
      duration: 0.7,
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