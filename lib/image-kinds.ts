/** Every image the app accepts, with the shape and size it is stored at. */
export const IMAGE_KINDS = {
  logo: { width: 512, height: 512, quality: 85 },
  banner: { width: 1600, height: 900, quality: 78 },
  reward: { width: 800, height: 800, quality: 80 },
} as const;

export type ImageKind = keyof typeof IMAGE_KINDS;

export const isImageKind = (v: unknown): v is ImageKind => typeof v === "string" && v in IMAGE_KINDS;

export const imageAspect = (kind: ImageKind) => IMAGE_KINDS[kind].width / IMAGE_KINDS[kind].height;

/** A crop area in the photo's own pixels, after its camera rotation is applied. */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
