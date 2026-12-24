import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from "mediabunny";
import { SHOW_H, SHOW_W, renderShow, scheduleSound, type ShowData, type ShowPlan } from "./draw-show-scene";

/**
 * Makes the draw show reel frame by frame instead of recording it while it plays: every frame is
 * drawn and encoded in turn, so the video is smooth at 60 fps even on a slow phone (a slow phone
 * just takes longer). The soundtrack is rendered offline from the same plan, so it lines up exactly.
 * Loaded only when the draw show opens.
 */

export const REEL_FPS = 60;
const SAMPLE_RATE = 48_000;
const VIDEO_BITRATE = 10_000_000;
const AUDIO_BITRATE = 160_000;
/** A short hold on the last frame, as the live show has. */
const TAIL = 0.3;

/** Whether this browser can make the reel frame by frame (H.264 video and AAC audio in MP4). */
export async function canMakeReel() {
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined" || typeof OfflineAudioContext === "undefined") return false;
  try {
    const [video, audio] = await Promise.all([
      canEncodeVideo("avc", { width: SHOW_W, height: SHOW_H, bitrate: VIDEO_BITRATE }),
      canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: SAMPLE_RATE, bitrate: AUDIO_BITRATE }),
    ]);
    return video && audio;
  } catch {
    return false;
  }
}

/** Renders the show's soundtrack, starting at time 0, the same as the live show plays it. */
async function renderSound(plan: ShowPlan) {
  const ac = new OfflineAudioContext(2, Math.ceil((plan.duration + TAIL) * SAMPLE_RATE), SAMPLE_RATE);
  const out = ac.createGain();
  out.connect(ac.destination);
  scheduleSound(ac, out, plan, 0);
  return ac.startRendering();
}

/** Lets the page repaint (progress, preview) between frames. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function makeReel(
  data: ShowData,
  plan: ShowPlan,
  opts: { signal: AbortSignal; onProgress: (done: number, frame: HTMLCanvasElement) => void },
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = SHOW_W;
  canvas.height = SHOW_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas");

  const sound = await renderSound(plan);
  const { createShow3D } = await import("./draw-show-3d");
  const scene3d = createShow3D(data, plan, 1);
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: "avc", bitrate: VIDEO_BITRATE, keyFrameInterval: 2 });
  const audio = new AudioBufferSource({ codec: "aac", bitrate: AUDIO_BITRATE });
  output.addVideoTrack(video, { frameRate: REEL_FPS });
  output.addAudioTrack(audio);
  await output.start();

  try {
    await audio.add(sound);
    const frames = Math.ceil((plan.duration + TAIL) * REEL_FPS);
    for (let i = 0; i < frames; i++) {
      if (opts.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      const time = i / REEL_FPS;
      renderShow(ctx, data, plan, Math.min(time, plan.duration), scene3d?.layer);
      await video.add(time, 1 / REEL_FPS);
      if (i % 6 === 0) {
        opts.onProgress(i / frames, canvas);
        await breathe();
      }
    }
    opts.onProgress(1, canvas);
    await output.finalize();
  } catch (err) {
    scene3d?.dispose();
    if (output.state !== "finalized" && output.state !== "canceled") await output.cancel().catch(() => undefined);
    throw err;
  }
  scene3d?.dispose();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("The reel came out empty");
  return new Blob([buffer], { type: "video/mp4" });
}
