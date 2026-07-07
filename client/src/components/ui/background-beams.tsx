import { motion, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";

const paths = [
  "M-80 120 C 160 20, 260 260, 520 140 S 900 20, 1180 170 S 1520 300, 1760 120",
  "M-60 420 C 220 260, 360 520, 620 360 S 980 260, 1220 420 S 1540 620, 1760 380",
  "M120 760 C 360 540, 520 820, 780 620 S 1120 520, 1360 700 S 1620 880, 1880 620",
  "M260 -60 C 340 220, 580 160, 720 340 S 900 660, 1120 500 S 1420 180, 1640 360",
  "M980 -120 C 860 180, 1120 260, 980 520 S 880 860, 1200 940 S 1520 760, 1700 1020"
];

export function BackgroundBeams({ className }: { className?: string }) {
  const reduceMotion = useReducedMotion();

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden="true">
      <svg
        className="absolute left-1/2 top-0 h-full min-h-[900px] w-[1800px] -translate-x-1/2 opacity-80"
        viewBox="0 0 1800 1000"
        fill="none"
      >
        {paths.map((path, index) => (
          <motion.path
            key={path}
            d={path}
            stroke={`url(#beam-${index})`}
            strokeLinecap="round"
            strokeWidth={index % 2 === 0 ? 1.2 : 0.8}
            initial={reduceMotion ? false : { pathLength: 0, opacity: 0 }}
            animate={
              reduceMotion
                ? { opacity: 0.42 }
                : {
                    pathLength: 1,
                    opacity: [0.08, 0.75, 0.22]
                  }
            }
            transition={{
              duration: 7 + index * 1.1,
              ease: "easeInOut",
              repeat: reduceMotion ? 0 : Infinity,
              repeatType: "reverse",
              delay: index * 0.35
            }}
          />
        ))}
        <defs>
          {paths.map((path, index) => (
            <linearGradient key={path} id={`beam-${index}`} x1="0" y1="0" x2="1800" y2="1000">
              <stop stopColor="#22d3ee" stopOpacity="0" />
              <stop offset="0.22" stopColor="#22d3ee" stopOpacity="0.8" />
              <stop offset="0.52" stopColor="#a855f7" stopOpacity="0.75" />
              <stop offset="0.78" stopColor="#ec4899" stopOpacity="0.65" />
              <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
      </svg>
    </div>
  );
}
