/** The parts of `gifenc` (1.0.3, no bundled types) used by the animated export. */
declare module "gifenc" {
  export type Palette = number[][]

  export interface GifFrameOptions {
    /** Required on the first frame (the global palette); leave out after to reuse it. */
    palette?: Palette
    /** Frame delay in milliseconds (stored in hundredths of a second). */
    delay?: number
    /** -1 plays once, 0 loops forever. */
    repeat?: number
    transparent?: boolean
    transparentIndex?: number
    dispose?: number
    first?: boolean
  }

  export interface GifEncoder {
    writeFrame(index: Uint8Array, width: number, height: number, options?: GifFrameOptions): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
    bytesView(): Uint8Array
    reset(): void
  }

  export function GIFEncoder(options?: { auto?: boolean; initialCapacity?: number }): GifEncoder

  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: { format?: "rgb565" | "rgb444" | "rgba4444"; oneBitAlpha?: boolean | number },
  ): Palette

  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: Palette,
    format?: "rgb565" | "rgb444" | "rgba4444",
  ): Uint8Array
}
