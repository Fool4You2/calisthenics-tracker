// Locks the 3D body's model so it can sit in the public repo without anyone being able to use it:
// AES-256-GCM, with a key that lives only on this computer (local-models/, which git ignores) and
// in the repo's GitHub secret BODY_KEY, which the website's build uses to unlock it.
// Usage: node scripts/seal-model.mjs   (makes the key the first time)
import { createCipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const MODEL = "local-models/sketchfab-muscular/body.bin";
const KEY = "local-models/body.key";
const OUT = "models/body.sealed";

if (!existsSync(KEY)) {
  writeFileSync(KEY, randomBytes(32).toString("hex"));
  console.log(`made a new key in ${KEY}`);
}
const key = Buffer.from(readFileSync(KEY, "utf8").trim(), "hex");
if (key.length !== 32) throw new Error(`${KEY} should hold 64 hex characters`);
const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const body = Buffer.concat([cipher.update(readFileSync(MODEL)), cipher.final()]);
mkdirSync("models", { recursive: true });
// "SEAL", then the 12-byte nonce, the 16-byte tag and the locked bytes.
writeFileSync(OUT, Buffer.concat([Buffer.from("SEAL", "latin1"), iv, cipher.getAuthTag(), body]));
console.log(`locked ${MODEL} into ${OUT}`);
