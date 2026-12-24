"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Maximize, Play, RotateCcw, Share2, X } from "lucide-react";
import { prizeText } from "@/lib/lucky-draw-input";
import type { LuckyDrawAdminItem } from "@/lib/lucky-draw";
import { useI18n } from "../i18n-provider";
import { Button, Notice, cx, useScrollLock } from "../ui";
import { cssFontFamily } from "./standee-kit";
import { SHOW_H, SHOW_W, planShow, renderShow, scheduleSound, type ShowData } from "./draw-show-scene";
import type { Show3D } from "./draw-show-3d";

export interface DrawShowShop {
  name: string;
  nameGu: string | null;
  slug: string;
  logoUrl: string | null;
  address: string | null;
  accent: string;
}

type Mode = "idle" | "playing" | "recording" | "making" | "done";

const loadImage = (src: string | null) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

/** MP4 where the browser can record it (current Chrome and Edge), WebM otherwise. */
function pickFormat() {
  const options = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
  const mime = options.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? null;
  return mime ? { mime, ext: mime.startsWith("video/mp4") ? "mp4" : "webm" } : null;
}

const showDay = (d: string, lang: string) =>
  new Intl.DateTimeFormat(lang === "gu" ? "gu-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${d}T12:00:00Z`));

/**
 * Full-screen draw show for a drawn lucky draw: plays it live (for a TV or phone at the counter)
 * and records the same show as a 9:16 reel to download or share. The winners come from the server;
 * the show only reveals them.
 */
export function DrawShow({
  draw,
  shop,
  live,
  practice = false,
  onClose,
}: {
  draw: LuckyDrawAdminItem;
  shop: DrawShowShop;
  live: boolean;
  /** A practice draw: sample winners (their "name" is the sample number) and a practice mark. */
  practice?: boolean;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const [data, setData] = useState<ShowData | null>(null);
  const [mode, setMode] = useState<Mode>("idle");
  const [clip, setClip] = useState<{ url: string; file: File } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const format = useMemo(() => (typeof window === "undefined" ? null : pickFormat()), []);
  const plan = useMemo(() => (data ? planShow(data) : null), [data]);
  /** Whether the reel can be made frame by frame (smooth); null while checking. Live recording otherwise. */
  const [smooth, setSmooth] = useState<boolean | null>(null);
  const [progress, setProgress] = useState(0);
  const makingRef = useRef<AbortController | null>(null);
  useScrollLock(true);

  useEffect(() => {
    let alive = true;
    import("./reel-maker")
      .then((m) => m.canMakeReel())
      .catch(() => false)
      .then((ok) => alive && setSmooth(ok));
    return () => {
      alive = false;
    };
  }, []);

  // Gather the images and fonts once, then draw the opening frame.
  useEffect(() => {
    let alive = true;
    (async () => {
      const text = `${cssFontFamily("--font-inter", "sans-serif")}, ${cssFontFamily("--font-anek", "sans-serif")}, sans-serif`;
      const display = `${cssFontFamily("--font-display", "Impact, sans-serif")}, ${text}`;
      await Promise.all([document.fonts.load(`700 64px ${text}`, "Lucky ડ્રૉ"), document.fonts.load(`400 64px ${display}`, "LUCKY #0123456789")]).catch(
        () => undefined,
      );
      const ordered = [...draw.winners].sort((a, b) => a.revealOrder - b.revealOrder);
      const prizeImages = new Map<string, HTMLImageElement | null>();
      await Promise.all(draw.prizes.map(async (p) => prizeImages.set(p.id, p.kind === "ITEM" ? await loadImage(p.imageUrl) : null)));
      const logo = await loadImage(shop.logoUrl);
      const shopName = lang === "gu" && shop.nameGu ? shop.nameGu : shop.name;
      const title = lang === "gu" && draw.titleGu ? draw.titleGu : draw.title;
      const reveals = ordered.map((w) => {
        const p = draw.prizes.find((x) => x.id === w.prizeId)!;
        const same = ordered.filter((x) => x.prizeId === w.prizeId);
        return {
          rank: p.rank,
          prize: prizeText(p, lang),
          image: prizeImages.get(p.id) ?? null,
          of:
            same.length > 1
              ? t("draw.show.of", {
                  n: same.indexOf(w) + 1,
                  total: same.length,
                })
              : null,
          name: practice ? t("draw.practice.name", { n: w.name }) : (w.name.trim().split(/\s+/)[0] ?? ""),
          phone: w.maskedPhone,
          ticketNo: w.ticketNo,
        };
      });
      if (!alive) return;
      setData({
        title,
        shopName,
        address: shop.address,
        logo,
        accent: shop.accent,
        dates: `${showDay(draw.startDate, lang)} – ${showDay(draw.endDate, lang)}`,
        maxTicket: Math.max(draw.tickets, ...draw.winners.map((w) => w.ticketNo)),
        reveals,
        labels: {
          luckyDraw: t("draw.show.headline"),
          stats: t("draw.show.stats", {
            tickets: draw.tickets,
            winners: reveals.length,
          }),
          prize: (rank) => t("draw.show.prize", { n: rank }),
          ticket: t("draw.show.ticket"),
          winner: t("draw.show.winner"),
          congrats: t("draw.show.congrats"),
          thanks: t("draw.show.thanks"),
        },
        fonts: { text, display, headlineIsLatin: lang !== "gu" },
        practice: practice ? t("draw.practice.mark") : null,
      });
    })();
    return () => {
      alive = false;
    };
  }, [draw, shop, lang, t, practice]);

  /** The 3D drum, tickets and confetti; the flat show plays until it is ready, or where WebGL is missing. */
  const [scene3d, setScene3d] = useState<Show3D | null>(null);
  useEffect(() => {
    if (!data || !plan) return;
    let alive = true;
    let made: Show3D | null = null;
    import("./draw-show-3d")
      .then((m) => {
        if (!alive) return;
        // A lighter render for the live screen; the reel renders its own at full size.
        made = m.createShow3D(data, plan, 0.6);
        setScene3d(made);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      made?.dispose();
      setScene3d(null);
    };
  }, [data, plan]);

  const paint = useCallback(
    (time: number) => {
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx && data && plan) renderShow(ctx, data, plan, time, scene3d?.layer);
    },
    [data, plan, scene3d],
  );

  useEffect(() => {
    if (mode === "idle") paint(1.8);
  }, [mode, paint]);

  const stopAll = useCallback(() => {
    makingRef.current?.abort();
    makingRef.current = null;
    cancelAnimationFrame(rafRef.current);
    const ac = audioRef.current;
    audioRef.current = null;
    if (ac && ac.state !== "closed") void ac.close();
  }, []);
  useEffect(() => stopAll, [stopAll]);
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );

  const fileName = (ext: string) => `${practice ? "practice-" : ""}lucky-draw-${shop.slug}.${ext}`;

  /** Builds the reel frame by frame, showing every few frames as a preview. */
  async function make() {
    if (!data || !plan) return;
    stopAll();
    setError(null);
    setProgress(0);
    setMode("making");
    const job = new AbortController();
    makingRef.current = job;
    try {
      const { makeReel } = await import("./reel-maker");
      const blob = await makeReel(data, plan, {
        signal: job.signal,
        onProgress: (done, frame) => {
          setProgress(done);
          canvasRef.current?.getContext("2d")?.drawImage(frame, 0, 0);
        },
      });
      const file = new File([blob], fileName("mp4"), { type: blob.type });
      setClip((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return { url: URL.createObjectURL(blob), file };
      });
      setMode("done");
    } catch (err) {
      if (job.signal.aborted) {
        setMode("idle");
        return;
      }
      console.error(err);
      // Fall back to recording while it plays, from the next tap.
      setSmooth(false);
      setError(t("draw.show.makeFailed"));
      setMode("idle");
    } finally {
      if (makingRef.current === job) makingRef.current = null;
    }
  }

  async function start(record: boolean) {
    if (!data || !plan || !canvasRef.current) return;
    if (record && smooth) return make();
    stopAll();
    setError(null);
    const ac = new AudioContext();
    audioRef.current = ac;
    await ac.resume();
    const out = ac.createGain();
    out.connect(ac.destination);
    let recorder: MediaRecorder | null = null;
    const chunks: Blob[] = [];
    if (record) {
      if (!format) {
        setError(t("draw.show.noRecorder"));
        return;
      }
      const tape = ac.createMediaStreamDestination();
      out.connect(tape);
      const stream = new MediaStream([...canvasRef.current.captureStream(30).getVideoTracks(), ...tape.stream.getAudioTracks()]);
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: format.mime,
          videoBitsPerSecond: 8_000_000,
          audioBitsPerSecond: 160_000,
        });
      } catch {
        setError(t("draw.show.noRecorder"));
        return;
      }
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: format.mime.split(";")[0] });
        const file = new File([blob], fileName(format.ext), {
          type: blob.type,
        });
        setClip((old) => {
          if (old) URL.revokeObjectURL(old.url);
          return { url: URL.createObjectURL(blob), file };
        });
      };
    }
    const t0 = ac.currentTime + 0.25;
    scheduleSound(ac, out, plan, t0);
    paint(0);
    recorder?.start(1000);
    setMode(record ? "recording" : "playing");
    const tick = () => {
      const time = ac.currentTime - t0;
      paint(Math.max(0, time));
      if (time < plan.duration + 0.3) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        if (recorder && recorder.state !== "inactive") recorder.stop();
        setTimeout(() => {
          if (audioRef.current === ac) stopAll();
        }, 300);
        setMode("done");
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  function download() {
    if (!clip) return;
    const a = document.createElement("a");
    a.href = clip.url;
    a.download = clip.file.name;
    a.click();
  }
  const canShare = clip && typeof navigator !== "undefined" && navigator.canShare?.({ files: [clip.file] });

  const busy = mode === "playing" || mode === "recording" || mode === "making";
  const seconds = plan ? Math.round(plan.duration) : 0;

  return (
    <div
      ref={boxRef}
      className="fixed inset-0 z-50 flex flex-col items-center overflow-y-auto overscroll-contain bg-[#07060a] text-white"
      role="dialog"
      aria-modal="true"
      aria-label={t("draw.show.title")}
    >
      <div className="flex w-full max-w-3xl items-center justify-between gap-2 px-4 pt-3">
        <p className={cx("line-clamp-2 min-w-0 text-sm leading-snug text-white/70", gu)}>{practice ? t("draw.practice.showHint") : live ? t("draw.show.liveHint") : t("draw.show.title")}</p>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label={t("draw.show.fullscreen")}
            onClick={() => void boxRef.current?.requestFullscreen?.().catch(() => undefined)}
            className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-white/10"
          >
            <Maximize className="size-5" />
          </button>
          <button
            type="button"
            aria-label={t("common.close")}
            onClick={() => {
              stopAll();
              if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
              onClose();
            }}
            className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-white/10"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>

      <div className="flex min-h-[320px] flex-1 items-center justify-center px-3 py-2">
        <canvas
          ref={canvasRef}
          width={SHOW_W}
          height={SHOW_H}
          className="h-full max-h-full w-auto max-w-full rounded-xl shadow-2xl"
          style={{ aspectRatio: `${SHOW_W} / ${SHOW_H}` }}
        />
      </div>

      <div className="flex w-full max-w-3xl flex-col items-center gap-2 px-4 pb-4">
        {error ? (
          <Notice tone="error" className="w-full">
            {error}
          </Notice>
        ) : null}
        {mode === "making" ? (
          <div className="flex w-full max-w-sm flex-col items-center gap-2" role="status">
            <p className={cx("text-sm text-white/80", gu)}>{t("draw.show.making", { p: Math.round(progress * 100) })}</p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-white transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <Button variant="secondary" size="sm" onClick={() => stopAll()}>
              <span className={gu}>{t("draw.show.makeCancel")}</span>
            </Button>
          </div>
        ) : null}
        {mode === "recording" ? (
          <p className={cx("flex items-center gap-2 text-sm text-white/80", gu)} role="status">
            <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden />
            {t("draw.show.recording", { s: seconds })}
          </p>
        ) : null}
        {!busy ? (
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="accent" disabled={!data} onClick={() => void start(false)}>
              {mode === "done" ? <RotateCcw className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              <span className={gu}>{mode === "done" ? t("draw.show.replay") : t("draw.show.play")}</span>
            </Button>
            <Button variant="secondary" disabled={!data || smooth === null} onClick={() => void start(true)}>
              <Download className="size-4" aria-hidden />
              <span className={gu}>{smooth ? (clip ? t("draw.show.makeAgain") : t("draw.show.make")) : clip ? t("draw.show.recordAgain") : t("draw.show.record", { s: seconds })}</span>
            </Button>
            {clip ? (
              <Button variant="approve" onClick={download}>
                <Download className="size-4" aria-hidden />
                <span className={gu}>
                  {t("draw.show.download", {
                    ext: clip.file.name.split(".").pop()!.toUpperCase(),
                  })}
                </span>
              </Button>
            ) : null}
            {clip && canShare ? (
              <Button variant="secondary" onClick={() => void navigator.share({ files: [clip.file] }).catch(() => undefined)}>
                <Share2 className="size-4" aria-hidden />
                <span className={gu}>{t("draw.show.share")}</span>
              </Button>
            ) : null}
          </div>
        ) : null}
        {!busy && !smooth && format?.ext === "webm" ? <p className={cx("text-center text-xs text-white/60", gu)}>{t("draw.show.webmNote")}</p> : null}
        {!busy && !clip ? <p className={cx("text-center text-xs text-white/60", gu)}>{smooth ? t("draw.show.makeHint") : t("draw.show.recordHint")}</p> : null}
      </div>
    </div>
  );
}
