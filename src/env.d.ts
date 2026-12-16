/** Set by vite.config.ts: whether this build has the 3D body's model (otherwise it shows the drawings). */
declare const __BODY_3D__: boolean;

/** The 3D body's model, packed (see vite.config.ts and form3d/pack.ts); empty when the build has none. */
declare module "virtual:body-model" {
  const packed: string;
  export default packed;
}
