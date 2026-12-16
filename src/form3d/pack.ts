// The 3D body's model may only be used inside the app: its licence forbids letting others get it
// as a stand-alone file. So the site never serves it as one. The build packs it into the app's
// own code (vite.config.ts), squeezed and scrambled, and the app unpacks it here, in memory.

/** Scrambles bytes in place with a fixed stream; doing it again unscrambles them. */
export function scramble<T extends Uint8Array>(bytes: T): T {
  let s = 0x2545f491;
  for (let i = 0; i < bytes.length; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    bytes[i] ^= s & 255;
  }
  return bytes;
}

/** The packed text back to the body file's bytes. */
export async function unpack(packed: string): Promise<ArrayBuffer> {
  const bytes = scramble(Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).arrayBuffer();
}
