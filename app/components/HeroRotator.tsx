"use client";

// The rotating hero.
//
// WHY THERE IS NO CRON, NO TABLE AND NO STATE
//
// The scene is derived from the clock: floor(now / WINDOW) % scenes. Every
// phone on earth lands on the same scene in the same window, it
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
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";

/**
 * How long one scene holds.
 *
 * Three minutes. This is the only number to change to make the hero turn
 * over faster or slower.
 *
 * It used to be an hour, on the reasoning that five scenes over a window
 * that does not divide into twenty-four means a scene lands at a different
 * time each day. That reasoning is dead at this speed and good riddance:
 * nobody is tracking which scene shows at nine in the morning when it has
 * already changed four hundred times since midnight. What matters now is
 * that somebody who opens the dashboard twice in one sitting sees two
 * different things.
 */
const WINDOW = 3 * 60 * 1000;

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
      <div className="relative w-[104px] h-[184px] rounded-[18px] border border-[var(--gold)]/35 bg-[var(--page)] shadow-[var(--lift-2)] overflow-hidden shrink-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-9 h-[3px] rounded-full bg-[var(--raise)] mt-2" />
        <div className="pt-7 px-3 text-center">
          <div className="text-[7px] font-mono uppercase tracking-[0.2em] text-[color:var(--muted)] mb-1">
            Amount
          </div>
          <div className="font-display text-2xl font-light text-[color:var(--gold-ink)] tabular-nums leading-none">
            {amount.toFixed(2)}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-[3px] px-3 mt-3">
          {Array.from({ length: 9 }, (_, i) => (
            <motion.div
              key={i}
              className="h-[17px] rounded-[3px] bg-[var(--card)] border border-[var(--hairline)]"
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
      <div className="relative w-[96px] h-[96px] rounded-xl bg-[var(--card)] p-2 shrink-0">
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
        <circle cx="130" cy="210" r="120" fill="none" stroke="var(--muted)" strokeWidth="1.2" />
        <circle cx="130" cy="210" r="140" fill="none" stroke="#1C1C24" strokeWidth="1" />

        {/* the route */}
        <path
          id="kp-route"
          d="M48 118 Q130 18 212 104"
          fill="none"
          stroke="var(--gold-ink)"
          strokeOpacity="0.35"
          strokeWidth="1.4"
          strokeDasharray="4 5"
        />

        {/* origin */}
        <circle cx="48" cy="118" r="5" fill="var(--gold-ink)" />
        <motion.circle
          cx="48" cy="118" r="5" fill="none" stroke="var(--gold-ink)" strokeWidth="1"
          animate={still ? undefined : { r: [5, 16], opacity: [0.7, 0] }}
          transition={still ? undefined : { duration: 2.4, repeat: Infinity, ease: "easeOut" }}
        />

        {/* destination */}
        <circle cx="212" cy="104" r="5" fill="var(--good)" />
        <motion.circle
          cx="212" cy="104" r="5" fill="none" stroke="var(--good)" strokeWidth="1"
          animate={still ? undefined : { r: [5, 16], opacity: [0.7, 0] }}
          transition={
            still ? undefined : { duration: 2.4, repeat: Infinity, ease: "easeOut", delay: 1.2 }
          }
        />

        {/* the money, travelling */}
        {!still && (
          <motion.circle
            r="6"
            fill="var(--gold-ink)"
            animate={{ offsetDistance: ["0%", "100%"] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            style={{
              offsetPath: "path('M48 118 Q130 18 212 104')",
              offsetRotate: "0deg",
            }}
          />
        )}
        {still && <circle cx="130" cy="63" r="6" fill="var(--gold-ink)" />}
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
              fill="var(--ink)" stroke="var(--gold-ink)" strokeOpacity="0.4" strokeWidth="1.4" />
        {/* the shackle, closing and opening */}
        <motion.path
          d="M88 34 V24 a22 22 0 0 1 44 0 V34"
          fill="none" stroke="var(--gold-ink)" strokeWidth="3" strokeLinecap="round"
          animate={still ? undefined : { y: [0, 0, -9, -9, 0] }}
          transition={still ? undefined : { duration: 4.5, repeat: Infinity, times: [0, 0.5, 0.62, 0.9, 1] }}
        />
        {/* held money */}
        {[0, 1, 2].map((i) => (
          <motion.rect
            key={i}
            x="80" y={88 - i * 13} width="60" height="10" rx="3"
            fill="var(--gold-ink)" fillOpacity={0.75 - i * 0.18}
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
                fill="var(--ink)" stroke="var(--good)" strokeOpacity="0.6" strokeWidth="1.2" />
          <path d="M18 84 H48" stroke="var(--good)" strokeOpacity="0.6" strokeWidth="1.2" />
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
          className="w-[16px] rounded-t-[3px] bg-gradient-to-t from-[var(--gold)]/25 to-[var(--gold-lift)]"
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
            className="w-9 h-9 rounded-[10px] border border-[var(--hairline)] bg-[var(--card)]"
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
        className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent"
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
type Motion = "drift" | "float" | "bob" | "sway" | "park";

type Layer = {
  src: string;
  /** Width, as a percentage of the scene's width. */
  w: number;
  /** Top edge, as a percentage of the scene's height. */
  top?: number;
  /** Measured from the floor instead, for anything standing on it. */
  bottom?: number;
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
  /** Lives in /public/hero. 16:9, flat colour panel on the left, no text.
   *  Left out for a scene built from the flat colour and cut-outs alone,
   *  or for a scene that holds several paintings in `pool`. */
  base?: string;
  /**
   * Several paintings of the same idea, swapped every few seconds while the
   * scene is up. The headline holds for an hour because it is an argument;
   * the picture under it does not have to, and three views of someone being
   * paid says the thing the headline only claims.
   *
   * A cut-out listed here belongs to THAT painting — the steam is over the
   * produce in one particular market, the coin is on the arc that only one
   * picture has. Cut-outs on the illustration itself are the ones that work
   * over any of them, which in practice means whatever is in the sky.
   */
  pool?: { src: string; layers?: Layer[] }[];
  alt: string;
  layers?: Layer[];
};

// ------------------------------------------------ the product, in the hero

/**
 * A working KobPay till in the hero. Type an amount, press Pay, watch it
 * land.
 *
 * WHY NOT A VIDEO
 *
 * A video of a phone cannot be tapped, weighs fifty to a hundred times
 * this, and goes soft the moment it is scaled past the size it was
 * recorded at. This is the screen itself: a few KB of markup, sharp on
 * any display, and a visitor can put their own number into it. The loop
 * runs on its own until somebody touches it, and from then on it is
 * theirs.
 *
 * WHY THE SCREEN IS BRIGHT AND THE BODY IS NOT
 *
 * The rest of KobPay is dark, and a dark screen here is the truer picture
 * of it — but a black slab on a bright field is a hole in the page, and
 * this is the scene that has to look inviting rather than accurate. So
 * the glass is cream and the body around it is near-black, the way a real
 * phone is: a bright thing held in a dark frame.
 *
 * WHY IT IS ON ITS OWN SCENE
 *
 * A page built around a phone needs an empty field behind it. The four
 * painted scenes are finished compositions with people in them, and a
 * phone big enough to read covers somebody's face in at least one.
 */
type Pay = {
  /** Percentages of the scene. It stands on the floor and may run off it. */
  left: number;
  bottom: number;
  w: number;
};

// The blank is a gap in the grid, not a key. A till takes the decimal
// point from the last two digits, so a decimal key here would be a button
// that does nothing, which is worse than no button.
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "<"];

/** Digits as money: 1840 reads 18.40, the way a till takes an amount. */
function asMoney(digits: string) {
  const n = parseInt(digits || "0", 10);
  return (n / 100).toFixed(2);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function PayPhone({ pay, still }: { pay: Pay; still: boolean }) {
  const [digits, setDigits] = useState(still ? "1840" : "");
  const [phase, setPhase] = useState<"typing" | "confirming" | "paid">(still ? "paid" : "typing");
  const [touched, setTouched] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Nothing is left running after this leaves the screen, and the scene
  // changes under it every three minutes.
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // It demonstrates itself until somebody takes over.
  useEffect(() => {
    if (touched || still) return;
    let alive = true;
    (async () => {
      while (alive) {
        setDigits("");
        setPhase("typing");
        for (const d of ["1", "8", "4", "0"]) {
          await wait(300);
          if (!alive) return;
          setDigits((x) => x + d);
        }
        await wait(850);
        if (!alive) return;
        setPhase("confirming");
        await wait(1400);
        if (!alive) return;
        setPhase("paid");
        await wait(2400);
        if (!alive) return;
      }
    })();
    return () => {
      alive = false;
    };
  }, [touched, still]);

  const after = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };

  // Left alone for a while, it goes back to demonstrating itself. A hero
  // that someone tapped once at breakfast should not still be sitting on
  // an empty till at lunchtime.
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const take = () => {
    setTouched(true);
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(() => setTouched(false), 20000);
  };
  useEffect(() => () => { if (idle.current) clearTimeout(idle.current); }, []);

  const press = (k: string) => {
    // The first touch starts their sale, rather than editing the one the
    // demonstration was halfway through typing. So does a key pressed on
    // a finished sale.
    const fresh = !touched || phase !== "typing";
    const base = fresh ? "" : digits;
    take();
    if (phase !== "typing") setPhase("typing");
    if (k === "<") return setDigits(base.slice(0, -1));
    if (base.length >= 6) return;
    setDigits(base + k);
  };

  const send = () => {
    if (!digits || parseInt(digits, 10) === 0 || phase !== "typing") return;
    take();
    setPhase("confirming");
    after(1400, () => setPhase("paid"));
    after(3900, () => {
      setPhase("typing");
      setDigits("");
    });
  };

  const amount = asMoney(digits);
  const figure = amount.length > 7 ? 15 : amount.length > 5 ? 18 : 21;
  const label = phase === "paid" ? "Paid" : phase === "confirming" ? "Confirming" : "Amount";

  return (
    <div
      className="absolute select-none w-[var(--pay-w-sm)] md:w-[var(--pay-w)]
                 left-[var(--pay-l-sm)] md:left-[var(--pay-l)]"
      style={
        {
          bottom: `${pay.bottom}%`,
          containerType: "inline-size",
          "--pay-w": `${pay.w}%`,
          "--pay-l": `${pay.left}%`,
          // Nearly twice the size on a phone, where the same percentage of
          // a much smaller card would leave keys too small to hit. It grows
          // about its own centre, so it stays where it was composed.
          "--pay-w-sm": `${pay.w * 1.9}%`,
          "--pay-l-sm": `${pay.left - pay.w * 0.45}%`,
        } as React.CSSProperties
      }
    >
      {/* the body */}
      <div
        style={{
          background: "#121216",
          borderRadius: "13cqw 13cqw 0 0",
          padding: "2.4cqw 2.4cqw 0",
          boxShadow: "0 3cqw 16cqw rgba(0,0,0,0.38)",
          aspectRatio: "9 / 15.6",
          overflow: "hidden",
        }}
      >
        {/* the glass */}
        <div
          style={{
            background: "#F5F2EC",
            borderRadius: "11cqw 11cqw 0 0",
            padding: "5cqw 5.5cqw 0",
            height: "100%",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              width: "24%",
              height: "1.3cqw",
              borderRadius: "99px",
              background: "#D8D1C3",
              margin: "0 auto 4.5cqw",
              flex: "none",
            }}
          />

          <div
            className="font-mono"
            style={{
              fontSize: "6cqw",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: phase === "paid" ? "#1B7F4C" : "#7A7268",
              flex: "none",
            }}
          >
            {label}
          </div>

          <div style={{ display: "flex", alignItems: "baseline", gap: "2cqw", marginTop: "1cqw", flex: "none" }}>
            <span
              className="font-display"
              style={{
                fontSize: `${figure}cqw`,
                lineHeight: 1.05,
                color: phase === "paid" ? "#8C5A14" : "#141008",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {amount}
            </span>
            <span style={{ fontSize: "5.4cqw", color: "#9A9288" }}>KPC</span>
          </div>

          {phase === "typing" && (
            <>
              <div className="grid grid-cols-3" style={{ gap: "2.6cqw", marginTop: "auto" }}>
                {KEYS.map((k, i) =>
                  k === "" ? (
                    <div key={i} style={{ height: "12.5cqw" }} />
                  ) : (
                    <button
                      key={i}
                      type="button"
                      onClick={() => press(k)}
                      aria-label={k === "<" ? "Delete" : k}
                      className="font-mono"
                      style={{
                        height: "12.5cqw",
                        borderRadius: "2.6cqw",
                        background: "#FFFFFF",
                        color: "#141008",
                        fontSize: "6.2cqw",
                        border: "0.4cqw solid #E6DFD2",
                        cursor: "pointer",
                      }}
                    >
                      {k === "<" ? "\u232B" : k}
                    </button>
                  )
                )}
              </div>
              <button
                type="button"
                onClick={send}
                disabled={!digits || parseInt(digits, 10) === 0}
                style={{
                  margin: "4cqw 0 7cqw",
                  background: digits && parseInt(digits, 10) > 0 ? "#C9A84C" : "#E6DFD2",
                  color: digits && parseInt(digits, 10) > 0 ? "#07070A" : "#A79F92",
                  borderRadius: "99px",
                  textAlign: "center",
                  fontSize: "6.6cqw",
                  fontWeight: 700,
                  padding: "3.6cqw 0",
                  border: "none",
                  cursor: digits ? "pointer" : "default",
                  flex: "none",
                }}
              >
                Pay with KobPay
              </button>
            </>
          )}

          {phase === "confirming" && (
            <svg viewBox="0 0 100 46" style={{ width: "100%", margin: "auto 0" }}>
              <path d="M8 38 Q50 2 92 38" fill="none" stroke="#A8812A" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="3 4" />
              <circle cx="8" cy="38" r="3.5" fill="#A8812A" />
              <circle cx="92" cy="38" r="3.5" fill="#A8812A" fillOpacity="0.4" />
              <motion.circle
                r="4.5"
                fill="var(--gold-ink)"
                animate={{ offsetDistance: ["0%", "100%"] }}
                transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
                style={{ offsetPath: "path('M8 38 Q50 2 92 38')", offsetRotate: "0deg" }}
              />
            </svg>
          )}

          {phase === "paid" && (
            <div style={{ margin: "auto 0", textAlign: "center" }}>
              <svg viewBox="0 0 64 64" style={{ width: "42%", display: "block", margin: "0 auto" }}>
                <circle cx="32" cy="32" r="27" fill="none" stroke="#1B7F4C" strokeOpacity="0.4" strokeWidth="3" />
                <motion.path
                  d="M19 33 L28 42 L45 23"
                  fill="none"
                  stroke="#1B7F4C"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={still ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={still ? undefined : { duration: 0.45, ease: "easeOut" }}
                />
              </svg>
              <div style={{ fontSize: "5.6cqw", color: "#7A7268", marginTop: "4cqw" }}>
                same balance, any app
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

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
  /** A scene built around the product rather than a picture of a place. */
  pay?: Pay;
};

/** The highlighted words in a headline. Takes its colour from the scene. */
function Hi({ children }: { children: React.ReactNode }) {
  return <span style={{ color: "var(--hero-accent)" }}>{children}</span>;
}

const RESTING: Record<Motion, Record<string, number>> = {
  park: {},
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
  // Some things are just standing there. A tram that bobs is a boat.
  park: { animate: {}, seconds: 1 },
};

/** Just the picture. The moving pieces are drawn separately, on top of the
 *  panel, because a cut-out painted under it comes out the colour of the
 *  panel — a red scooter behind a red veil is a rumour of a scooter. */
function BaseArt({ src, alt, onFail }: { src?: string; alt: string; onFail: () => void }) {
  if (!src) return null;
  return (
    <AnimatePresence mode="sync">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <motion.img
        key={src}
        src={src}
        alt={alt}
        className="absolute inset-0 w-full h-full object-cover"
        decoding="async"
        onError={onFail}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 1.3, ease: "easeInOut" }}
      />
    </AnimatePresence>
  );
}

function MovingParts({ layers, still }: { layers: Layer[]; still: boolean }) {
  return (
    <>
      {layers.map((l, i) => {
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
              style={l.bottom !== undefined ? { bottom: `${l.bottom}%` } : { top: `${l.top ?? 0}%` }}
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
              ...(l.bottom !== undefined ? { bottom: `${l.bottom}%` } : { top: `${l.top ?? 0}%` }),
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
      alt: "Somebody being paid by phone, across three countries.",
      // All three are green-panelled and all three are the same event in a
      // different trade: a cloth stall, a barber's chair, a pharmacy counter.
      pool: [
        {
          src: "/hero/take-payments.webp",
          // The steam belongs to this market and nowhere else.
          layers: [{ src: "/hero/till-steam.webp", w: 2.4, top: 42, left: 46, motion: "float", seconds: 5.5, opacity: 0.85 }],
        },
        { src: "/hero/universal-pay-1.webp" },
        { src: "/hero/universal-pay-2.webp" },
        { src: "/hero/universal-pay-3.webp" },
        { src: "/hero/universal-pay-4.webp" },
        { src: "/hero/universal-pay-5.webp" },
      ],
      // A bird in the sky works over any of them.
      layers: [
        { src: "/hero/till-bird.webp", w: 5, top: 7, motion: "drift", from: 44, to: 106, seconds: 13, gap: 7 },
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
      alt: "Money arriving somewhere far from where it was sent.",
      pool: [
        {
          src: "/hero/send-abroad.webp",
          // The coin rides the gold arc, and only this painting has one.
          layers: [{ src: "/hero/abroad-coin.webp", w: 3.4, top: 13, left: 66, motion: "float", seconds: 4.4 }],
        },
        { src: "/hero/send-globally-1.webp" },
        { src: "/hero/send-globally-2.webp" },
        { src: "/hero/send-globally-3.webp" },
        // The verandah that was cut from the cards for doubling up with the
        // Caribbean one. Here it is five seconds from it, not beside it.
        { src: "/hero/send-globally-4.webp" },
        { src: "/hero/send-globally-5.webp" },
      ],
      layers: [
        { src: "/hero/abroad-cloud.webp", w: 13, top: 5, motion: "drift", from: 44, to: 106, seconds: 38, gap: 6, opacity: 0.9 },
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
    // No painted background, on purpose. A page built around a phone needs
    // an empty field behind it — so this one is the flat colour, a street
    // assembled from the three cut-outs, and the product itself.
    illustration: {
      base: "/hero/one-wallet.webp",
      alt: "A tram stop in a tiled street, and a KobPay payment going through.",
      // The painted street has its own tram and its own people, so the tram
      // and the walker cut-outs are retired from here — two trams in one
      // picture is worse than none. Only the birds are left, because the
      // painting has a sky and nothing in it.
      layers: [
        { src: "/hero/apps-swallows.webp", w: 7, top: 8, motion: "drift", from: 42, to: 108, seconds: 15, gap: 9 },
      ],
    },
    pay: { left: 50, bottom: 0, w: 19 },
  },
];

/** The scenes that have artwork. Only these are shown. */
const ROTATION = SCENES.filter((s) => s.illustration);

/** Which scene this window belongs to. Same answer everywhere. */
export function sceneIndexFor(now: number, count = ROTATION.length) {
  return Math.floor(now / WINDOW) % count;
}

export { SCENES, ROTATION };

export default function HeroRotator() {
  // Scene zero on the first paint, the real one once mounted. Belt and
  // braces against a server and a browser disagreeing about the time.
  const [slot, setSlot] = useState(0);

  useEffect(() => {
    // Sleep until the boundary instead of asking every few seconds whether
    // it has arrived. At an hour a thirty-second check cost nothing; at
    // three minutes it would be a sixth of the window late and would run
    // four hundred and eighty times to catch twenty changes.
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      setSlot(sceneIndexFor(Date.now()));
      id = setTimeout(tick, WINDOW - (Date.now() % WINDOW) + 50);
    };
    tick();
    return () => clearTimeout(id);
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
            ? { backgroundColor: "var(--gold)", color: "var(--ink)" }
            : { backgroundColor: "var(--page)", color: "var(--ink)" }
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

  // Which painting of this scene is up. A random start on each load, so two
  // people opening the dashboard in the same hour are not looking at the
  // same picture, then a change every eleven seconds — slower than the
  // cards, because this one is a whole wall rather than a thumbnail.
  const pool = art?.pool;
  const [shot, setShot] = useState(0);
  useEffect(() => {
    if (!pool || pool.length < 2) return;
    setShot(Math.floor(Math.random() * pool.length));
  }, [pool]);
  useEffect(() => {
    if (!pool || pool.length < 2 || still) return;
    const id = setInterval(() => setShot((n) => (n + 1) % pool.length), 11000);
    return () => clearInterval(id);
  }, [pool, still]);

  const frame = pool ? pool[shot % pool.length] : undefined;
  const baseSrc = frame?.src ?? art?.base;
  // Shared cut-outs plus whatever this particular painting brings.
  const layers = [...(art?.layers ?? []), ...(frame?.layers ?? [])];
  // Which way this one drifts. Taken from the id so it is stable across
  // renders and different for neighbouring scenes, rather than random.
  const drift = (scene.id.charCodeAt(0) % 2 ? 1 : -1) * (1.1 + (scene.id.length % 3) * 0.2);

  return (
    <motion.section
      key={scene.id}
      initial={still ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="relative overflow-hidden rounded-3xl border border-[var(--hairline)] mb-6 sm:mb-8"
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
        <div
          className={
            // Only a painted scene gets pulled left on a phone, and only
            // because a quarter of it is a panel the headline has moved
            // out from under. A scene with no painting has nothing to crop.
            baseSrc
              ? "absolute top-0 h-full -left-1/3 w-[133.333%] md:left-0 md:w-full"
              : "absolute inset-0"
          }
        >
        {/* The painting breathes.
         *
         *  A still illustration under a moving phone looks like a loading
         *  state, so the whole canvas drifts and swells over about half a
         *  minute — far too slowly to watch on purpose, fast enough that
         *  the picture is never quite the same twice while you read the
         *  headline. Each scene drifts a different way so two of them in a
         *  row do not pulse in time with each other.
         *
         *  The cut-outs are INSIDE this, so the sparrow stays on the
         *  windowsill. Animating only the photograph would slide every one
         *  of them off the thing it was placed on. The phone is outside,
         *  because a phone that drifts is a phone you cannot press. */}
        <motion.div
          className="absolute inset-0"
          animate={
            still
              ? undefined
              : { scale: [1, 1.055, 1], x: ["0%", `${drift}%`, "0%"], y: ["0%", `${-drift * 0.5}%`, "0%"] }
          }
          transition={still ? undefined : { duration: 34, repeat: Infinity, ease: "easeInOut" }}
        >
          {art ? (
            <BaseArt src={baseSrc} alt={art.alt} onFail={() => setFailed(true)} />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-[70%] h-[80%]">
                <Art still={still} />
              </div>
            </div>
          )}

          {/* Something for the tram and the walker to stand on, so they are
              not floating in a field of colour. Only on a scene that has
              no painted ground of its own. */}
          {!baseSrc && (
            <div
              className="absolute inset-x-0 bottom-0 h-[24%] pointer-events-none"
              style={{ background: "rgba(0,0,0,0.13)" }}
            />
          )}

          {/* Carries the flat panel a little way into the picture, in the
              picture's own colour, so the headline has ground under it even
              where a plant or an awning creeps left. Invisible over the
              panel itself — same colour, same surface. Not drawn on a
              phone, where the writing is underneath and the panel has been
              cropped away. */}
          {baseSrc && (
            <div
              className="hidden md:block absolute inset-0 pointer-events-none"
              style={{
                background: `linear-gradient(90deg, ${c} 0%, ${c} 23%, ${c}F2 31%, ${c}00 44%)`,
              }}
            />
          )}

          {/* Over the panel, not under it. Each one's travel is clamped to
              the open half of the picture, so none of them ever slides
              across the headline. */}
          {art && <MovingParts layers={layers} still={still} />}

        </motion.div>

          {/* The product, in front of everything, and working. */}
          {scene.pay && <PayPhone pay={scene.pay} still={still} />}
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
