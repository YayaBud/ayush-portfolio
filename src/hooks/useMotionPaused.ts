import { useSyncExternalStore } from 'react';
import { motion } from '../motion/MotionEngine';

/** The global motion pause. Automatic demonstrations stop while it is on; deliberate input still works. */
export const useMotionPaused = () => useSyncExternalStore(motion.subscribe, () => motion.paused, () => false);
