// npm run dev:fixture: the Vite dev server serving an encrypted synthetic fixture as /data.enc.
// Open the printed address and unlock with: test passphrase 1234
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { PASSPHRASE, makeFixtureEnc } from "./fixture.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.DEV_DATA_ENC = makeFixtureEnc(path.join(root, ".fixture"));
const server = await createServer({ root });
await server.listen();
server.printUrls();
console.log(`Fixture data is served as /data.enc. Passphrase: ${PASSPHRASE}`);
