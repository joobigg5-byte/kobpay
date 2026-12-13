"use client";

// The rotating hero.
//
// WHY THERE IS NO CRON, NO TABLE AND NO STATE
//
// The scene is derived from the clock: floor(now / 3 hours) % scenes. Every
// phone on earth lands on the same scene in the same three-hour window, it
// moves on by itself, and there is nothing to schedule, store, back up or
// debug at 3am. A rotation held in a database would be a column somebody has
// to remember to advance.
//
// WHY THE SLOT IS READ AFTER MOUNT
//
// Time-based content rendered on a server and hydrated in a browser is the
// classic mismatch: the two clocks straddle a boundary and React throws the
// markup away. This dashboard already loads with ssr:false so it cannot
// happen here, but the component is written so it would still be safe if
// that ever changed — the first paint is scene zero and the real slot
// arrives in an effect.
//
// ONLY ONE SCENE IS MOUNTED
//
// The others are not rendered and not animating. A hero that quietly runs
// five loops behind a dark panel is a flat battery on a cheap phone.
//
// REDUCED MOTION IS HONOURED
//
// Someone who has asked their phone to stop moving things has usually asked
// for a reason. They get the same scene, composed and still.

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";

const THREE_HOURS = 3 * 60 * 60 * 1000;

/** A number that counts up, then holds, then starts again. */
function useLoopingCount(to: number, seconds: number, run: boolean) {
  const [v, setV] = useState(run ? 0 : to);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (!run) {
      setV(to);
      return;
    }
    let start: number | null = null;
    const total = seconds * 1000;
    const hold = 1600;

    const step = (t: number) => {
      if (start === null) start = t;
      const elapsed = (t - start) % (total + hold);
      // Ease out, so it slows into the final figure the way a till does
      // rather than stopping dead.
      const p = Math.min(elapsed / total, 1);
      setV(to * (1 - Math.pow(1 - p, 3)));
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [to, seconds, run]);

  return v;
}

// ---------------------------------------------------------------- the art

function TillArt({ still }: { still: boolean }) {
  const amount = useLoopingCount(56, 2.2, !still);
  const cells = useMemo(
    () => Array.from({ length: 36 }, (_, i) => ({ i, on: (i * 7 + (i % 5)) % 3 !== 0 })),
    []
  );

  return (
    <div className="relative w-full h-full flex items-center justify-center gap-5">
      {/* The phone */}
      <div className="relative w-[104px] h-[184px] rounded-[18px] border border-[#C9A84C]/35 bg-[#07070A] shadow-[0_0_40px_rgba(201,168,76,0.12)] overflow-hidden shrink-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-9 h-[3px] rounded-full bg-[#26262E] mt-2" />
        <div className="pt-7 px-3 text-center">
          <div className="text-[7px] font-mono uppercase tracking-[0.2em] text-[#72727A] mb-1">
            Amount
          </div>
          <div className="font-display text-2xl font-light text-[#C9A84C] tabular-nums leading-none">
            {amount.toFixed(2)}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-[3px] px-3 mt-3">
          {Array.from({ length: 9 }, (_, i) => (
            <motion.div
              key={i}
              className="h-[17px] rounded-[3px] bg-[#16161C] border border-[#26262E]"
              animate={still ? undefined : { backgroundColor: ["#16161C", "#2A2A33", "#16161C"] }}
              transition={
                still
                  ? undefined
                  : { duration: 2.4, repeat: Infinity, delay: (i % 4) * 0.45, times: [0, 0.1, 0.3] }
              }
            />
          ))}
        </div>
      </div>

      {/* The code assembling itself */}
      <div className="relative w-[96px] h-[96px] rounded-xl bg-white p-2 shrink-0">
        <div className="grid grid-cols-6 gap-[2px] w-full h-full">
          {cells.map(({ i, on }) => (
            <motion.div
              key={i}
              className="rounded-[1px]"
              style={{ backgroundColor: on ? "#07070A" : "transparent" }}
              initial={still ? false : { opacity: 0, scale: 0.4 }}
              animate={still ? { opacity: 1, scale: 1 } : { opacity: [0, 1, 1, 0], scale: [0.4, 1, 1, 0.4] }}
              transition={
                still
                  ? undefined
                  : { duration: 4, repeat: Infinity, delay: (i % 12) * 0.06, times: [0, 0.18, 0.86, 1] }
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function AbroadArt({ still }: { still: boolean }) {
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <svg viewBox="0 0 260 150" className="w-full max-w-[280px] h-auto">
        {/* horizon */}
        <circle cx="130" cy="210" r="120" fill="none" stroke="#26262E" strokeWidth="1.2" />
        <circle cx="130" cy="210" r="140" fill="none" stroke="#1C1C24" strokeWidth="1" />

        {/* the route */}
        <path
          id="kp-route"
          d="M48 118 Q130 18 212 104"
          fill="none"
          stroke="#C9A84C"
          strokeOpacity="0.35"
          strokeWidth="1.4"
          strokeDasharray="4 5"
        />

        {/* origin */}
        <circle cx="48" cy="118" r="5" fill="#C9A84C" />
        <motion.circle
          cx="48" cy="118" r="5" fill="none" stroke="#C9A84C" strokeWidth="1"
          animate={still ? undefined : { r: [5, 16], opacity: [0.7, 0] }}
          transition={still ? undefined : { duration: 2.4, repeat: Infinity, ease: "easeOut" }}
        />

        {/* destination */}
        <circle cx="212" cy="104" r="5" fill="#2ECC71" />
        <motion.circle
          cx="212" cy="104" r="5" fill="none" stroke="#2ECC71" strokeWidth="1"
          animate={still ? undefined : { r: [5, 16], opacity: [0.7, 0] }}
          transition={
            still ? undefined : { duration: 2.4, repeat: Infinity, ease: "easeOut", delay: 1.2 }
          }
        />

        {/* the money, travelling */}
        {!still && (
          <motion.circle
            r="6"
            fill="#E8C97A"
            animate={{ offsetDistance: ["0%", "100%"] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            style={{
              offsetPath: "path('M48 118 Q130 18 212 104')",
              offsetRotate: "0deg",
            }}
          />
        )}
        {still && <circle cx="130" cy="63" r="6" fill="#E8C97A" />}
      </svg>
    </div>
  );
}

function SafeArt({ still }: { still: boolean }) {
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <svg viewBox="0 0 220 140" className="w-full max-w-[250px] h-auto">
        {/* the vault */}
        <rect x="62" y="30" width="96" height="86" rx="12"
              fill="#0E0E14" stroke="#C9A84C" strokeOpacity="0.4" strokeWidth="1.4" />
        {/* the shackle, closing and opening */}
        <motion.path
          d="M88 34 V24 a22 22 0 0 1 44 0 V34"
          fill="none" stroke="#C9A84C" strokeWidth="3" strokeLinecap="round"
          animate={still ? undefined : { y: [0, 0, -9, -9, 0] }}
          transition={still ? undefined : { duration: 4.5, repeat: Infinity, times: [0, 0.5, 0.62, 0.9, 1] }}
        />
        {/* held money */}
        {[0, 1, 2].map((i) => (
          <motion.rect
            key={i}
            x="80" y={88 - i * 13} width="60" height="10" rx="3"
            fill="#C9A84C" fillOpacity={0.75 - i * 0.18}
            animate={still ? undefined : { x: [80, 80, 168], opacity: [1, 1, 0] }}
            transition={
              still
                ? undefined
                : { duration: 4.5, repeat: Infinity, times: [0, 0.62, 0.86], delay: i * 0.06 }
            }
          />
        ))}
        {/* what it is waiting for */}
        <motion.g
          animate={still ? undefined : { x: [-34, 0, 0, -34], opacity: [0, 1, 1, 0] }}
          transition={still ? undefined : { duration: 4.5, repeat: Infinity, times: [0, 0.3, 0.55, 0.62] }}
        >
          <rect x="18" y="74" width="30" height="26" rx="4"
                fill="#16161C" stroke="#2ECC71" strokeOpacity="0.6" strokeWidth="1.2" />
          <path d="M18 84 H48" stroke="#2ECC71" strokeOpacity="0.6" strokeWidth="1.2" />
        </motion.g>
      </svg>
    </div>
  );
}

function EarnArt({ still }: { still: boolean }) {
  const bars = [26, 38, 34, 52, 64, 58, 82, 96];
  return (
    <div className="relative w-full h-full flex items-end justify-center gap-[7px] pb-6">
      {bars.map((h, i) => (
        <motion.div
          key={i}
          className="w-[16px] rounded-t-[3px] bg-gradient-to-t from-[#C9A84C]/25 to-[#E8C97A]"
          style={{ height: still ? h : undefined }}
          animate={still ? undefined : { height: [10, h, h, 10] }}
          transition={
            still
              ? undefined
              : { duration: 4.2, repeat: Infinity, delay: i * 0.1, times: [0, 0.4, 0.82, 1], ease: "easeOut" }
          }
        />
      ))}
    </div>
  );
}

function AppsArt({ still }: { still: boolean }) {
  const tiles = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <div className="grid grid-cols-4 gap-2.5">
        {tiles.map((i) => (
          <motion.div
            key={i}
            className="w-9 h-9 rounded-[10px] border border-[#26262E] bg-[#16161C]"
            animate={
              still
                ? undefined
                : {
                    borderColor: ["#26262E", "rgba(201,168,76,0.55)", "#26262E"],
                    backgroundColor: ["#16161C", "rgba(201,168,76,0.10)", "#16161C"],
                  }
            }
            transition={
              still
                ? undefined
                : { duration: 3.6, repeat: Infinity, delay: ((i * 5) % 12) * 0.18 }
            }
          />
        ))}
      </div>
      {/* the one balance underneath them all */}
      <motion.div
        className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#C9A84C] to-transparent"
        style={{ width: 150 }}
        animate={still ? undefined : { opacity: [0.3, 1, 0.3] }}
        transition={still ? undefined : { duration: 2.6, repeat: Infinity }}
      />
    </div>
  );
}

// ------------------------------------------------------------- the scenes

/**
 * One moving piece of an illustration — the bird crossing the sky, the
 * steam off a cup, a coin that will not sit still.
 *
 * This is how the "it is almost a video" feeling is made without shipping a
 * video: the scene is one flat picture, and two or three small cut-outs on
 * transparent backgrounds move over it. A ten-second loop as mp4 is a
 * megabyte or two per scene and goes soft when it scales; a still plus a
 * 17KB bird stays sharp on any screen and costs almost nothing.
 *
 * EVERYTHING IS A PERCENTAGE
 *
 * Sizes and positions are percentages of the scene, never pixels, so a
 * cut-out lands on the same spot in the picture on a 320px phone and on a
 * 27" monitor. Pixel offsets would drift off their mark at every width
 * except the one they were nudged into place at.
 */
type Motion = "drift" | "float" | "bob" | "sway";

type Layer = {
  src: string;
  /** Width, as a percentage of the scene's width. */
  w: number;
  /** Top edge, as a percentage of the scene's height. */
  top: number;
  /** Left edge, percentage of the width. Ignored by drift, which travels. */
  left?: number;
  motion: Motion;
  /** drift only: where the crossing begins and ends, percentage of the
   *  width. Both sit inside the picture, so nothing ever slides out over
   *  the flat colour the headline is written on. It fades in and out at
   *  the two ends, so stopping short of the edge is not a pop. */
  from?: number;
  to?: number;
  seconds?: number;
  delay?: number;
  /** drift only: quiet seconds between one crossing and the next. Without
   *  it there is always a scooter somewhere in the frame, which is a
   *  conveyor belt rather than a street. */
  gap?: number;
  /** Mirror it, for anything facing the wrong way. */
  flip?: boolean;
  opacity?: number;
  /** What a sway pivots around. A curtain hangs; a plant grows. */
  origin?: "top" | "bottom" | "center";
};

type Illustration = {
  /** Lives in /public/hero. 16:9, flat colour panel on the left, no text. */
  base: string;
  alt: string;
  layers?: Layer[];
};

type Scene = {
  id: string;
  eyebrow: string;
  title: React.ReactNode;
  line: string;
  href: string;
  cta: string;
  /** The flat colour the illustration was painted on. The panel behind the
   *  headline is this exact value, so the card and the picture are one
   *  surface rather than a picture sitting on a card. */
  color: string;
  /** Which way the writing goes. Four of the five grounds are dark enough
   *  to take white; gold is not, and white on gold is the kind of thing
   *  that looks fine to someone who already knows what it says. */
  ink: "light" | "dark";
  /** The two or three words in the headline that carry the colour. */
  accent: string;
  /** Drawn in code. The fallback if an illustration is missing or fails. */
  Art: React.ComponentType<{ still: boolean }>;
  illustration?: Illustration;
};

/** The highlighted words in a headline. Takes its colour from the scene. */
function Hi({ children }: { children: React.ReactNode }) {
  return <span style={{ color: "var(--hero-accent)" }}>{children}</span>;
}

const RESTING: Record<Motion, Record<string, number>> = {
  drift: { opacity: 1 },
  float: { y: 0 },
  bob: { y: 0, rotate: 0 },
  sway: { rotate: 0 },
};

const MOVING: Record<Motion, { animate: Record<string, number[]>; seconds: number }> = {
  float: { animate: { y: [0, -9, 0] }, seconds: 6 },
  bob: { animate: { y: [0, -5, 0], rotate: [0, 1.5, 0] }, seconds: 4.5 },
  sway: { animate: { rotate: [-1.6, 1.6, -1.6] }, seconds: 7 },
  drift: { animate: {}, seconds: 18 },
};

/** Just the picture. The moving pieces are drawn separately, on top of the
 *  panel, because a cut-out painted under it comes out the colour of the
 *  panel — a red scooter behind a red veil is a rumour of a scooter. */
function BaseArt({ art, onFail }: { art: Illustration; onFail: () => void }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={art.base}
      alt={art.alt}
      className="absolute inset-0 w-full h-full object-cover"
      decoding="async"
      onError={onFail}
    />
  );
}

function MovingParts({ art, still }: { art: Illustration; still: boolean }) {
  return (
    <>
      {(art.layers ?? []).map((l, i) => {
        const transform = l.flip ? "scaleX(-1)" : undefined;

        if (l.motion === "drift") {
          const from = l.from ?? 30;
          const to = l.to ?? 108;
          const seconds = l.seconds ?? MOVING.drift.seconds;
          return (
            // A full-width rail, so the travel is a percentage of the scene
            // and not of the bird. The bird rides at its left edge.
            <motion.div
              key={i}
              className="absolute inset-x-0 pointer-events-none select-none"
              style={{ top: `${l.top}%` }}
              animate={
                still
                  ? { x: `${from + (to - from) * 0.12}%`, opacity: 1 }
                  : { x: [`${from}%`, `${to}%`], opacity: [0, 1, 1, 0] }
              }
              transition={
                still
                  ? undefined
                  : {
                      duration: seconds,
                      repeat: Infinity,
                      ease: "linear",
                      delay: l.delay ?? 0,
                      repeatDelay: l.gap ?? 0,
                      times: [0, 0.12, 0.88, 1],
                    }
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={l.src}
                alt=""
                aria-hidden
                className="block"
                style={{ width: `${l.w}%`, opacity: l.opacity ?? 1, transform }}
                loading="lazy"
                decoding="async"
              />
            </motion.div>
          );
        }

        const m = MOVING[l.motion];
        return (
          <motion.img
            key={i}
            src={l.src}
            alt=""
            aria-hidden
            className="absolute pointer-events-none select-none"
            style={{
              top: `${l.top}%`,
              left: `${l.left ?? 50}%`,
              width: `${l.w}%`,
              opacity: l.opacity ?? 1,
              transform,
              transformOrigin:
                l.origin === "top" ? "top center" : l.origin === "bottom" ? "bottom center" : "center",
            }}
            loading="lazy"
            decoding="async"
            animate={still ? RESTING[l.motion] : m.animate}
            transition={
              still
                ? undefined
                : {
                    duration: l.seconds ?? m.seconds,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: l.delay ?? 0,
                  }
            }
          />
        );
      })}
    </>
  );
}

const SCENES: Scene[] = [
  {
    id: "till",
    eyebrow: "Take payments",
    title: (
      <>
        Get paid <Hi>standing up</Hi>
      </>
    ),
    line: "Type the amount, hold up your phone, they scan it. No terminal to buy and nothing to rent.",
    href: "/till",
    cta: "Open the till",
    color: "#1B7F4C",
    ink: "light",
    accent: "#F0D98A",
    Art: TillArt,
    illustration: {
      base: "/hero/take-payments.webp",
      alt: "A cloth seller at a market stall being paid by phone.",
      layers: [
        { src: "/hero/till-bird.webp", w: 5, top: 7, motion: "drift", from: 44, to: 106, seconds: 13, gap: 7 },
        { src: "/hero/till-steam.webp", w: 2.4, top: 42, left: 46, motion: "float", seconds: 5.5, opacity: 0.85 },
        // till-bicycle.webp is cut and waiting, but the only road it could
        // ride is the one the headline is written over. Left out rather
        // than wheeled through the middle of the two women.
      ],
    },
  },
  {
    id: "abroad",
    eyebrow: "Send abroad",
    title: (
      <>
        Oslo to Vegas, <Hi>in seconds</Hi>
      </>
    ),
    line: "Money to the people who are counting on it, without a week of waiting or a fee that takes a bite.",
    href: "/send-abroad",
    cta: "Send money",
    color: "#3B2F8F",
    ink: "light",
    accent: "#E8C97A",
    Art: AbroadArt,
    illustration: {
      base: "/hero/send-abroad.webp",
      alt: "A winter street on one side, a sunlit courtyard on the other, joined by the money crossing between them.",
      layers: [
        { src: "/hero/abroad-cloud.webp", w: 13, top: 5, motion: "drift", from: 44, to: 106, seconds: 40, gap: 6, opacity: 0.9 },
        { src: "/hero/abroad-coin.webp", w: 3.4, top: 13, left: 66, motion: "float", seconds: 4.4 },
      ],
    },
  },
  {
    id: "safe",
    eyebrow: "Safe Send",
    title: (
      <>
        Held until it <Hi>actually arrives</Hi>
      </>
    ),
    line: "Your money waits in its own account. The seller only gets it once you say the thing turned up.",
    href: "/safe",
    cta: "How it works",
    color: "#B23A2E",
    ink: "light",
    accent: "#F0D98A",
    Art: SafeArt,
    illustration: {
      base: "/hero/safe-send.webp",
      alt: "A parcel handed over at a doorway on a narrow street.",
      layers: [
        // Along the very front of the frame, the way traffic passes between
        // you and what you are looking at.
        { src: "/hero/safe-scooter.webp", w: 24, top: 80, motion: "drift", from: 38, to: 114, seconds: 7, gap: 11 },
        { src: "/hero/safe-leaves.webp", w: 11, top: 64, left: 46, motion: "sway", seconds: 8, origin: "bottom", opacity: 0.9 },
        { src: "/hero/safe-cat.webp", w: 4.2, top: 79, left: 47, motion: "bob", seconds: 6.5 },
      ],
    },
  },
  {
    id: "earn",
    eyebrow: "Savings",
    title: (
      <>
        Money you leave here <Hi>earns</Hi>
      </>
    ),
    line: "Interest worked out every single day, not once at the end of the month.",
    href: "/savings",
    cta: "Start saving",
    color: "#C9A84C",
    ink: "dark",
    accent: "#8C2F1C",
    Art: EarnArt,
    illustration: {
      base: "/hero/savings.webp",
      alt: "Two people at a kitchen table going through the morning's figures on a phone.",
      layers: [
        { src: "/hero/earn-curtain.webp", w: 7, top: 2, left: 43, motion: "sway", seconds: 9, origin: "top", opacity: 0.95 },
        { src: "/hero/earn-sparrow.webp", w: 4.5, top: 41, left: 47, motion: "bob", seconds: 5 },
        { src: "/hero/earn-steam.webp", w: 2.2, top: 51, left: 54, motion: "float", seconds: 6, opacity: 0.8 },
      ],
    },
  },
  {
    id: "apps",
    eyebrow: "One balance",
    // No number in either line, on purpose. There were eighteen apps when
    // this was written and there are more now; a count in a headline is a
    // thing somebody has to remember to change, and the day it goes stale
    // it is the one part of the page a reader can check.
    title: (
      <>
        Every app, <Hi>one wallet</Hi>
      </>
    ),
    line: "The same balance pays across everything on the rail. Nothing to top up app by app.",
    href: "/ecosystem",
    cta: "See the apps",
    color: "#1E6C8C",
    ink: "light",
    accent: "#E8C97A",
    Art: AppsArt,
    // The cut-outs for this one are drawn and waiting in /public/hero —
    // apps-tram, apps-walker, apps-swallows. It stays out of the rotation
    // until its background exists, because one scene in a different style
    // is more noticeable than one scene missing.
  },
];

/** The scenes that have artwork. Only these are shown. */
const ROTATION = SCENES.filter((s) => s.illustration);

/** Which scene this three-hour window belongs to. Same answer everywhere. */
export function sceneIndexFor(now: number, count = ROTATION.length) {
  return Math.floor(now / THREE_HOURS) % count;
}

export { SCENES, ROTATION };

export default function HeroRotator() {
  // Scene zero on the first paint, the real one once mounted. Belt and
  // braces against a server and a browser disagreeing about the time.
  const [slot, setSlot] = useState(0);

  useEffect(() => {
    const set = () => setSlot(sceneIndexFor(Date.now()));
    set();
    // So a phone left open across a boundary moves on without a reload.
    const id = setInterval(set, 60_000);
    return () => clearInterval(id);
  }, []);

  const scene = ROTATION[slot] ?? ROTATION[0] ?? SCENES[0];
  return <HeroScene scene={scene} />;
}

/** The writing. Over the panel on a wide screen, under the picture on a
 *  narrow one — the same words either way, so there is one copy of them. */
function Copy({ scene }: { scene: Scene }) {
  const light = scene.ink === "light";
  return (
    <>
      <span
        className="block text-[9px] font-mono uppercase tracking-[0.25em] mb-3"
        style={{ color: light ? "rgba(255,255,255,0.72)" : "rgba(10,7,2,0.62)" }}
      >
        {scene.eyebrow}
      </span>
      <h2
        className="font-display text-[1.75rem] sm:text-4xl lg:text-[2.6rem] font-light tracking-tight leading-[1.08] mb-3"
        style={{ color: light ? "#FFFFFF" : "#120C04" }}
      >
        {scene.title}
      </h2>
      <p
        className="text-[13px] sm:text-[14px] leading-relaxed max-w-sm mb-5"
        style={{ color: light ? "rgba(255,255,255,0.86)" : "rgba(18,12,4,0.78)" }}
      >
        {scene.line}
      </p>
      <Link
        href={scene.href}
        className="inline-flex items-center gap-2 font-bold text-[13px] px-5 py-2.5 rounded-full transition-opacity hover:opacity-85"
        style={
          light
            ? { backgroundColor: "#C9A84C", color: "#07070A" }
            : { backgroundColor: "#07070A", color: "#F5F2EC" }
        }
      >
        {scene.cta}
        <ArrowRight size={15} />
      </Link>
    </>
  );
}

/**
 * One scene. Separated from the rotation so that which scene is showing and
 * what a scene looks like are two questions, and so all of them can be put
 * on a screen side by side when somebody is designing them.
 */
export function HeroScene({ scene }: { scene: Scene }) {
  const reduced = useReducedMotion();
  const still = Boolean(reduced);
  const [failed, setFailed] = useState(false);
  const { Art } = scene;

  const art = failed ? undefined : scene.illustration;
  const c = scene.color;

  return (
    <motion.section
      key={scene.id}
      initial={still ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="relative overflow-hidden rounded-3xl border border-white/10 mb-6 sm:mb-8"
      style={{ backgroundColor: c, ["--hero-accent" as string]: scene.accent }}
    >
      {/* The picture.
       *
       *  On a wide screen the whole 16:9 is shown and the headline is
       *  written on the flat colour the illustrator left down the left
       *  side. On a phone the headline goes underneath instead, so that
       *  panel is a quarter of the picture spent on nothing: the plane is
       *  widened to 133% and pulled a third of itself to the left, which
       *  drops exactly that quarter off the edge.
       *
       *  The cut-outs live INSIDE the plane, so they are carried by the
       *  same shift and stay on the cup, the windowsill, the pavement they
       *  were placed on. Positioning them against the card instead would
       *  put the sparrow in the sink on anything narrower than a laptop. */}
      <div className="relative w-full aspect-[4/3] md:aspect-[16/9] overflow-hidden">
        <div className="absolute top-0 h-full -left-1/3 w-[133.333%] md:left-0 md:w-full">
          {art ? (
            <BaseArt art={art} onFail={() => setFailed(true)} />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-[70%] h-[80%]">
                <Art still={still} />
              </div>
            </div>
          )}

          {/* Carries the flat panel a little way into the picture, in the
              picture's own colour, so the headline has ground under it even
              where a plant or an awning creeps left. Invisible over the
              panel itself — same colour, same surface. Not drawn on a
              phone, where the writing is underneath and the panel has been
              cropped away. */}
          <div
            className="hidden md:block absolute inset-0 pointer-events-none"
            style={{
              background: `linear-gradient(90deg, ${c} 0%, ${c} 23%, ${c}F2 31%, ${c}00 44%)`,
            }}
          />

          {/* Over the panel, not under it. Each one's travel is clamped to
              the open half of the picture, so none of them ever slides
              across the headline. */}
          {art && <MovingParts art={art} still={still} />}
        </div>

        {/* The writing, over the panel, on anything wide enough to hold it. */}
        <div className="hidden md:flex absolute inset-y-0 left-0 w-[41%] flex-col items-start justify-center pl-8 lg:pl-10 pr-5">
          <Copy scene={scene} />
        </div>
      </div>

      {/* On a phone the panel is too narrow for a headline, so the writing
          goes under the picture — on the same colour, which reads as one
          block rather than a caption. */}
      <div className="md:hidden px-6 pt-5 pb-6">
        <Copy scene={scene} />
      </div>
    </motion.section>
  );
}
