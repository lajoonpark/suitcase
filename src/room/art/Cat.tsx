"use client";

import { useEffect, useRef } from "react";
import { useCurios } from "../curios";
import styles from "../room.module.css";
import { INK, Ink, PAPER, Rough } from "./ink";

const FUR = "#4a3a34";
const EYE = "#d9c24a";
/** Where the cat's middle is, in its own drawing: it turns over around this line. */
const MIDDLE_X = 362;
/** How far the pupils travel to look at the pointer. */
const LOOK = { x: 1.8, y: 1.2 };

type Pose = "asleep" | "watch" | "hiss" | "meow" | "stretch";

const SLEEP_BODY = "M318 54C308 30 330 14 362 16C398 16 412 36 406 54Z";
const SLEEP_HEAD = "M322 54C306 54 298 42 304 30L303 16L314 24Q320 21 327 24L337 16L337 32C342 44 336 54 322 54Z";
/** Head up, ears up. */
const UP_HEAD = "M322 44C306 44 298 32 304 20L303 6L314 14Q320 11 327 14L337 6L337 22C342 34 336 44 322 44Z";
/** Head up, ears flat back. */
const FLAT_HEAD = "M322 40C305 40 297 28 302 17L289 10L309 11Q320 7 331 11L351 10L338 17C343 28 338 40 322 40Z";
const CHEST = "M306 54C304 42 312 36 322 36C333 36 340 44 338 54Z";
const ARCHED_BODY = "M316 54C304 18 334 -4 362 -4C394 -4 414 28 406 54Z";
const HACKLES = "M318 34L311 26L324 22L320 11L334 12L333 1L347 4L350 -8L360 2L370 -9L376 2L389 -4L389 7L402 6L398 17L409 21L404 30L406 54H316Z";
const STRETCH_BODY = "M302 54C300 44 318 38 340 36C368 32 392 14 410 26C420 36 416 54 410 54Z";

function Eyes({ y, wide = false }: { y: number; wide?: boolean }) {
  return (
    <g>
      {[313, 331].map((x) => (
        <ellipse key={x} cx={x} cy={y} rx={wide ? 4.6 : 4} ry={wide ? 5 : 4.4} fill={EYE} stroke={INK} strokeWidth={1.6} />
      ))}
      <g data-pupils>
        {[313, 331].map((x) => (
          <ellipse key={x} cx={x} cy={y} rx={wide ? 1 : 1.7} ry={wide ? 4.2 : 3.6} fill={INK} />
        ))}
      </g>
    </g>
  );
}

function Tail({ d, w = 10 }: { d: string; w?: number }) {
  return <path className={styles.catTail} d={d} fill="none" stroke={INK} strokeWidth={w} strokeLinecap="round" />;
}

function Drawing({ pose }: { pose: Pose }) {
  switch (pose) {
    case "hiss":
      return (
        <>
          <Tail d="M404 46C430 40 436 14 422 -2" w={16} />
          <Ink d={HACKLES} fill={FUR} w={3} off={[0, 0]} />
          <Ink d={ARCHED_BODY} fill={FUR} w={4} />
          <Ink d={FLAT_HEAD} fill={FUR} w={4} off={[0, 0]} />
          <path d="M305 16L318 21M339 16L326 21" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
          <Eyes y={23} wide />
          <path d="M313 31Q322 42 331 31Q322 34 313 31Z" fill="#b8472f" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
          <path d="M315.5 31.6L317 35.6L318.6 32.2M325.4 32.2L327 35.6L328.5 31.6" fill={PAPER} />
        </>
      );
    case "meow":
      return (
        <>
          <Tail d="M404 50C426 46 432 26 424 12" />
          <Ink d={SLEEP_BODY} fill={FUR} w={4} />
          <Ink d={CHEST} fill={FUR} w={0} off={[0, 0]} />
          <Ink d={UP_HEAD} fill={FUR} w={4} off={[0, 0]} />
          <Eyes y={27} />
          <ellipse cx={322} cy={36} rx={3.2} ry={3.6} fill="#b8472f" stroke={INK} strokeWidth={1.4} />
        </>
      );
    case "stretch":
      return (
        <>
          <Tail d="M410 30C430 18 434 -2 422 -10" />
          <Ink d={STRETCH_BODY} fill={FUR} w={4} />
          <path d="M306 52H284M314 53H292" stroke={INK} strokeWidth={6} strokeLinecap="round" />
          <Ink d="M300 56C286 56 278 46 283 36L282 24L292 31Q298 28 305 31L315 24L315 38C320 48 314 56 300 56Z" fill={FUR} w={4} off={[0, 0]} />
          <path d="M288 42Q291 40 294 42M302 42Q305 40 308 42" fill="none" stroke={PAPER} strokeWidth={2.2} strokeLinecap="round" />
          <ellipse cx={298} cy={50} rx={2.6} ry={3} fill="#b8472f" />
        </>
      );
    case "watch":
      return (
        <>
          <Tail d="M404 50C424 54 428 70 418 84" />
          <Ink d={SLEEP_BODY} fill={FUR} w={4} />
          <Ink d={CHEST} fill={FUR} w={0} off={[0, 0]} />
          <Ink d={UP_HEAD} fill={FUR} w={4} off={[0, 0]} />
          <Eyes y={27} />
        </>
      );
    default:
      return (
        <>
          <Tail d="M404 50C424 54 428 70 418 84" />
          <g className={styles.catBreath}>
            <Ink d={SLEEP_BODY} fill={FUR} w={4} />
          </g>
          <Ink d={SLEEP_HEAD} fill={FUR} w={4} off={[0, 0]} />
          <path d="M310 37Q313 40 316 37M324 37Q327 40 330 37" fill="none" stroke={PAPER} strokeWidth={2.5} strokeLinecap="round" />
        </>
      );
  }
}

const SAYS: Partial<Record<Pose, string>> = { hiss: "hsss!", meow: "mrrrow?" };

/**
 * The studio cat. It sleeps on the piano, or under the music box's table. Touch it
 * and it wakes up, looks at you and hisses; late at night it is already watching.
 */
export function StudioCat({ x, y, id }: { x: number; y: number; id: string }) {
  const cat = useCurios((s) => s.cat);
  const night = useCurios((s) => s.night);
  const side = useCurios((s) => s.side);
  const pose: Pose = cat === "asleep" ? (night ? "watch" : "asleep") : cat;
  const root = useRef<SVGGElement>(null);

  // Eyes open: they follow the pointer.
  useEffect(() => {
    if (pose === "asleep" || pose === "stretch") return;
    const look = (e: PointerEvent) => {
      const pupils = root.current?.querySelector<SVGGElement>("[data-pupils]");
      if (!pupils) return;
      const box = pupils.getBoundingClientRect();
      const dx = e.clientX - (box.left + box.width / 2);
      const dy = e.clientY - (box.top + box.height / 2);
      const far = Math.hypot(dx, dy) || 1;
      pupils.setAttribute("transform", `translate(${((side * dx) / far) * LOOK.x} ${(dy / far) * LOOK.y})`);
    };
    window.addEventListener("pointermove", look);
    return () => window.removeEventListener("pointermove", look);
  }, [pose, side]);

  const says = SAYS[pose];
  const headX = side > 0 ? 300 : 2 * MIDDLE_X - 344;
  return (
    <g transform={`translate(${x} ${y})`} data-cat={pose}>
      <g ref={root} transform={side > 0 ? undefined : `translate(${2 * MIDDLE_X} 0) scale(-1 1)`}>
        <Rough id={id} scale={6}>
          <g key={pose} className={pose === "asleep" ? undefined : styles.catUp}>
            <Drawing pose={pose} />
          </g>
        </Rough>
      </g>
      {says && (
        <text key={says} className={styles.catSays} x={headX} y={pose === "hiss" ? -8 : -2} textAnchor={side > 0 ? "end" : "start"}>
          {says}
        </text>
      )}
    </g>
  );
}
