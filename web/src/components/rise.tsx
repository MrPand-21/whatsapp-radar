import { motion } from "motion/react";
import type { ComponentProps } from "react";

/** Pops up like a message, a little after its neighbour. */
export function Rise({ order = 0, ...props }: ComponentProps<typeof motion.div> & { order?: number }) {
  return (
    <motion.div
      animate={{ opacity: 1, y: 0, scale: 1, transition: { type: "spring", duration: 0.55, bounce: 0.22, delay: order * 0.08, opacity: { duration: 0.18, delay: order * 0.08 } } }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.14, ease: "easeIn" } }}
      initial={{ opacity: 0, y: 18, scale: 0.92 }}
      style={{ transformOrigin: order === 2 ? "100% 100%" : "0% 100%" }}
      {...props}
    />
  );
}
