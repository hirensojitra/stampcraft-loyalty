"use client";

import { useEffect, useRef, useState } from "react";
import { Clock, Gift, Hand, Sparkles } from "lucide-react";
import { ApiError, api, formatDuration } from "@/lib/api-client";
import {
  type ScratchStyle,
  paintCoating,
  scratchStyle,
} from "@/lib/scratch-styles";
import type { CustomerView, ScratchCardItem, ScratchResult } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Notice, cx, useMounted, useNow } from "../ui";

/** Share of the layer that has to be scratched off before the card reveals itself. */
const CLEAR_AT = 0.55;

const seedOf = (id: string) =>
  [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const isExpired = (card: ScratchCardItem, now: number) =>
  card.expiresAt != null && Date.parse(card.expiresAt) <= now;

export function ScratchTab({
  slug,
  cards,
  rules,
  onScratched,
  onShowWinners,
}: {
  slug: string;
  cards: ScratchCardItem[];
  rules: CustomerView["scratchRules"];
  onScratched: (result: ScratchResult) => void;
  onShowWinners: () => void;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const now = useNow(1000);
  const style = scratchStyle(rules?.style);
  const [revealed, setRevealed] = useState<ScratchResult[]>([]);
  // The card being scratched stays on screen even if its time runs out mid-scratch.
  const [touched, setTouched] = useState<string | null>(null);
  const [refused, setRefused] = useState<string[]>([]);

  const waiting = cards.filter((c) => !revealed.some((r) => r.id === c.id));
  const live = waiting.filter(
    (c) => c.id === touched || (!isExpired(c, now) && !refused.includes(c.id)),
  );
  const expiredCount = waiting.length - live.length;
  const current = live.find((c) => c.id === touched) ?? live[0];
  const more = live.length - (current ? 1 : 0);

  const how: string[] = [];
  if (rules?.perVisit) {
    how.push(
      rules.limitCount > 0
        ? t(
            rules.limitPeriod === "week"
              ? "scratch.howVisitWeek"
              : "scratch.howVisitDay",
            { n: rules.limitCount },
          )
        : t("scratch.howVisit"),
    );
  }
  if (rules?.milestones.length)
    how.push(t("scratch.howBonus", { list: rules.milestones.join(", ") }));
  if (rules) how.push(t("scratch.howExpiry", { n: rules.expiryHours }));

  return (
    <div className="flex flex-col gap-5">
      {revealed.map((r) => (
        <RevealedCard key={r.id} result={r} onShowWinners={onShowWinners} />
      ))}
      {current ? (
        <>
          <p className={cx("text-[15px] font-medium", gu)}>
            {t("scratch.waiting", { n: live.length })}
          </p>
          <ScratchCardView
            key={current.id}
            slug={slug}
            card={current}
            style={style}
            more={more}
            now={now}
            onTouch={() => setTouched(current.id)}
            onRefused={() => {
              setRefused((list) => [...list, current.id]);
              setTouched(null);
            }}
            onResult={(r) => {
              setRevealed((list) => [r, ...list]);
              setTouched(null);
              onScratched(r);
            }}
          />
        </>
      ) : !revealed.length ? (
        <div className="ticket flex flex-col items-center px-6 py-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            <Sparkles className="size-7" aria-hidden />
          </span>
          <p className={cx("mt-4 text-[17px] font-semibold", gu)}>
            {t("scratch.none")}
          </p>
          {how.length ? (
            <ul
              className={cx("mt-2 flex flex-col gap-1 text-sm text-stone", gu)}
            >
              {how.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {expiredCount > 0 ? (
        <p
          className={cx(
            "num flex items-center justify-center gap-1.5 text-sm text-stone",
            gu,
          )}
        >
          <Clock className="size-4" aria-hidden />
          {t("scratch.expiredSome", { n: expiredCount })}
        </p>
      ) : null}
    </div>
  );
}

function RevealedCard({
  result,
  onShowWinners,
}: {
  result: ScratchResult;
  onShowWinners: () => void;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  return (
    <div
      className={cx(
        "ticket flex items-center gap-3 px-4 py-3.5",
        result.isWin && "border-accent",
      )}
    >
      {result.isWin && result.prizeImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={result.prizeImageUrl}
          alt=""
          className="size-12 rounded-xl object-cover"
        />
      ) : (
        <span
          className={cx(
            "flex size-12 items-center justify-center rounded-xl",
            result.isWin
              ? "bg-accent text-accent-ink"
              : "bg-black/[0.05] text-stone",
          )}
        >
          {result.isWin ? (
            <Gift className="size-6" aria-hidden />
          ) : (
            <Sparkles className="size-6" aria-hidden />
          )}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className={cx("font-semibold", gu)}>
          {result.isWin
            ? t("scratch.youWon", { prize: result.prizeTitle ?? "" })
            : t("scratch.noLuck")}
        </p>
        <p className={cx("text-sm text-stone", gu)}>
          {result.isWin ? t("scratch.inWinners") : t("scratch.nextTime")}
        </p>
      </div>
      {result.isWin ? (
        <Button
          size="sm"
          variant="accent"
          className="h-11 shrink-0 px-4"
          onClick={onShowWinners}
        >
          <span className={gu}>{t("scratch.showCode")}</span>
        </Button>
      ) : null}
    </div>
  );
}

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
  spin: number;
}

/**
 * Scratch-to-reveal. The outcome was fixed on the server when the card was given; the first
 * touch asks the server for it, and the layer only hides it.
 */
function ScratchCardView({
  slug,
  card,
  style,
  more,
  now,
  onTouch,
  onRefused,
  onResult,
}: {
  slug: string;
  card: ScratchCardItem;
  style: ScratchStyle;
  more: number;
  now: number;
  onTouch: () => void;
  onRefused: () => void;
  onResult: (r: ScratchResult) => void;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const strokes = useRef(0);
  const flakes = useRef<Flake[]>([]);
  const frame = useRef(0);
  const [result, setResult] = useState<ScratchResult | null>(null);
  const [started, setStarted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [cleared, setCleared] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);
  // The countdown depends on the clock, so it only shows once the page runs in the browser.
  const mounted = useMounted();

  const secondsLeft = card.expiresAt
    ? Math.max(0, (Date.parse(card.expiresAt) - now) / 1000)
    : null;
  const expired = secondsLeft !== null && secondsLeft <= 0 && !started;

  // Paint the layer once, sized for the screen.
  useEffect(() => {
    const canvas = canvasRef.current;
    const fx = fxRef.current;
    if (!canvas || !fx) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = canvas.getBoundingClientRect();
    for (const c of [canvas, fx]) {
      c.width = Math.round(width * ratio);
      c.height = Math.round(height * ratio);
      c.getContext("2d")?.scale(ratio, ratio);
    }
    const ctx = canvas.getContext("2d");
    if (ctx)
      paintCoating(
        ctx,
        width,
        height,
        style,
        t("scratch.scratchHere"),
        seedOf(card.id),
      );
  }, [t, style, card.id]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function animateFlakes() {
    const fx = fxRef.current;
    const ctx = fx?.getContext("2d");
    if (!fx || !ctx) return;
    const { width, height } = fx.getBoundingClientRect();
    ctx.clearRect(0, 0, width, height);
    flakes.current = flakes.current.filter(
      (f) => f.life > 0 && f.y < height + 20,
    );
    for (const f of flakes.current) {
      f.vy += 0.18;
      f.x += f.vx;
      f.y += f.vy;
      f.life -= 0.018;
      f.spin += 0.2;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = f.color;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.spin);
      ctx.fillRect(-f.size / 2, -f.size / 3, f.size, (f.size * 2) / 3);
      ctx.restore();
    }
    frame.current = flakes.current.length
      ? requestAnimationFrame(animateFlakes)
      : 0;
  }

  function spawn(x: number, y: number, count: number, burst = false) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = burst ? 3 + Math.random() * 5 : 0.6 + Math.random() * 1.6;
      flakes.current.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: burst ? Math.sin(a) * speed - 3 : -Math.random() * 1.5,
        life: burst ? 1.4 : 0.9,
        size: burst ? 5 + Math.random() * 5 : 2 + Math.random() * 3,
        color: style.flakes[Math.floor(Math.random() * style.flakes.length)]!,
        spin: Math.random() * Math.PI,
      });
    }
    if (flakes.current.length > 400)
      flakes.current.splice(0, flakes.current.length - 400);
    if (!frame.current) frame.current = requestAnimationFrame(animateFlakes);
  }

  async function reveal() {
    if (asked.current) return;
    asked.current = true;
    setStarted(true);
    onTouch();
    try {
      const res = await api<{ result: ScratchResult }>(
        `/api/public/shops/${slug}/scratch/${card.id}`,
        { method: "POST" },
      );
      setResult(res.result);
    } catch (err) {
      asked.current = false;
      if (err instanceof ApiError && err.code === "SCRATCH_EXPIRED") {
        onRefused();
        return;
      }
      setError(
        err instanceof ApiError && err.dictKey
          ? t(err.dictKey)
          : t("err.generic"),
      );
    }
  }

  function finish() {
    setCleared(true);
    setProgress(1);
    if ("vibrate" in navigator)
      navigator.vibrate?.(result?.isWin ? [40, 60, 160] : [30]);
  }

  // Once the card is cleared and the outcome is known, celebrate and hand it to the page.
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  useEffect(() => {
    if (cleared && result) {
      if (result.isWin) {
        const fx = fxRef.current?.getBoundingClientRect();
        if (fx) spawn(fx.width / 2, fx.height / 2, 90, true);
      }
      const timer = setTimeout(
        () => onResultRef.current(result),
        result.isWin ? 2200 : 1600,
      );
      return () => clearTimeout(timer);
    }
    // spawn only reads refs and the style.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleared, result]);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function scratch(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || cleared) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const p = point(e);
    const from = last.current ?? p;
    const brush = Math.max(30, canvas.getBoundingClientRect().width * 0.1);
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brush;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (Math.hypot(p.x - from.x, p.y - from.y) > 2) spawn(p.x, p.y, 2);
    last.current = p;
    strokes.current++;
    if (strokes.current % 14 === 0 && "vibrate" in navigator)
      navigator.vibrate?.(4);
    if (strokes.current % 6 === 0) {
      const share = clearedShare();
      setProgress(Math.min(1, share / CLEAR_AT));
      if (share > CLEAR_AT) finish();
    }
  }

  function clearedShare() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return 0;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let clear = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 64) {
      total++;
      if (data[i] === 0) clear++;
    }
    return total ? clear / total : 0;
  }

  const urgent = secondsLeft !== null && secondsLeft < 3600;

  return (
    <div>
      {/* More cards waiting show as a stack behind this one. */}
      <div className={cx("relative", more > 0 && "pb-2", more > 1 && "pb-4")}>
        {more > 1 ? (
          <div
            aria-hidden
            className="absolute inset-x-6 bottom-0 top-6 rounded-[24px] opacity-35"
            style={{ background: style.frame }}
          />
        ) : null}
        {more > 0 ? (
          <div
            aria-hidden
            className={cx(
              "absolute inset-x-3 top-3 rounded-[24px] opacity-60",
              more > 1 ? "bottom-2" : "bottom-0",
            )}
            style={{ background: style.frame }}
          />
        ) : null}
        <div
          className={cx(
            "relative rounded-[24px] p-2.5 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.55)] transition-transform",
            cleared && result?.isWin && "scratch-win",
          )}
          style={{ background: style.frame }}
          data-scratch-style={style.id}
        >
          <div
            className="flex items-center justify-between gap-2 px-1.5 pb-2 pt-0.5"
            style={{ color: style.frameInk }}
          >
            <span
              className={cx(
                "flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide",
                gu,
              )}
            >
              <Sparkles className="size-4" aria-hidden />
              {card.reason === "bonus"
                ? t("scratch.bonusHeader")
                : t("scratch.header")}
            </span>
            {mounted && secondsLeft !== null && !cleared ? (
              <span
                className={cx(
                  "num inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
                  urgent ? "bg-[#b42318] text-white" : "bg-black/25 text-white",
                  gu,
                )}
                role="timer"
              >
                <Clock className="size-3.5" aria-hidden />
                {expired
                  ? t("scratch.expired")
                  : t("scratch.expiresIn", {
                      time: formatDuration(secondsLeft),
                    })}
              </span>
            ) : null}
          </div>

          <div
            className="relative select-none overflow-hidden rounded-2xl"
            style={{ aspectRatio: "16 / 10", background: style.inside }}
          >
            <div
              className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
              aria-live="polite"
            >
              {result ? (
                result.isWin ? (
                  <>
                    {result.prizeImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={result.prizeImageUrl}
                        alt=""
                        className="mb-3 size-20 rounded-2xl object-cover shadow-md"
                      />
                    ) : (
                      <Gift className="mb-2 size-12 text-accent" aria-hidden />
                    )}
                    <p
                      className={cx(
                        "text-sm font-semibold uppercase tracking-wide text-accent",
                        gu,
                      )}
                    >
                      {t("scratch.winLabel")}
                    </p>
                    <p className="mt-1 text-[22px] font-semibold leading-tight text-ink">
                      {result.prizeTitle}
                    </p>
                  </>
                ) : (
                  <>
                    <Sparkles className="mb-2 size-10 text-muted" aria-hidden />
                    <p className={cx("text-[19px] font-semibold text-ink", gu)}>
                      {t("scratch.noLuck")}
                    </p>
                    <p className={cx("mt-1 text-sm text-stone", gu)}>
                      {t("scratch.nextTime")}
                    </p>
                  </>
                )
              ) : started ? (
                <p className={cx("text-sm text-stone", gu)}>
                  {t("common.loading")}
                </p>
              ) : null}
            </div>
            <canvas
              ref={canvasRef}
              className={cx(
                "absolute inset-0 size-full touch-none transition-opacity duration-700",
                cleared && "pointer-events-none opacity-0",
                expired && "pointer-events-none grayscale",
              )}
              style={{ cursor: "grab" }}
              aria-hidden
              onPointerDown={(e) => {
                if (expired) return;
                drawing.current = true;
                last.current = point(e);
                e.currentTarget.setPointerCapture(e.pointerId);
                void reveal();
              }}
              onPointerMove={scratch}
              onPointerUp={() => {
                drawing.current = false;
                last.current = null;
              }}
              onPointerCancel={() => {
                drawing.current = false;
              }}
            />
            {!started && !expired ? (
              <>
                <span
                  aria-hidden
                  className="scratch-shine pointer-events-none absolute inset-y-0 left-0 w-1/3"
                />
                <span
                  aria-hidden
                  className="scratch-hand pointer-events-none absolute bottom-4 left-1/2 -ml-4 text-white drop-shadow"
                >
                  <Hand className="size-8" />
                </span>
              </>
            ) : null}
            {expired ? (
              <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                <p
                  className={cx(
                    "rounded-full bg-white px-4 py-2 text-sm font-semibold text-zinc-900",
                    gu,
                  )}
                >
                  {t("scratch.expired")}
                </p>
              </div>
            ) : null}
            <canvas
              ref={fxRef}
              aria-hidden
              className="pointer-events-none absolute inset-0 size-full"
            />
          </div>

          <div
            className="flex items-center gap-3 px-1.5 pb-0.5 pt-2.5"
            style={{ color: style.frameInk }}
          >
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/20"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              aria-label={t("scratch.progress", {
                n: Math.round(progress * 100),
              })}
            >
              <span
                className="block h-full rounded-full bg-current transition-[width] duration-300"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <span className={cx("num shrink-0 text-xs font-medium", gu)}>
              {started
                ? t("scratch.progress", { n: Math.round(progress * 100) })
                : t("scratch.hint")}
            </span>
            {more > 0 ? (
              <span
                className={cx(
                  "num shrink-0 rounded-full bg-black/20 px-2 py-0.5 text-xs font-semibold",
                  gu,
                )}
              >
                {t("scratch.moreCards", { n: more })}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      {!cleared && !expired ? (
        <Button
          variant="ghost"
          block
          className="mt-2"
          onClick={() => {
            void reveal().then(finish);
          }}
        >
          <span className={gu}>{t("scratch.revealAll")}</span>
        </Button>
      ) : null}
      {error ? (
        <Notice tone="error" className={cx("mt-2", gu)}>
          {error}
        </Notice>
      ) : null}
    </div>
  );
}
