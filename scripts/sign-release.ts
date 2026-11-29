// Signs a release's macOS binaries, the ones the release workflow built, and nothing else.
//
//   LIGHTAIR_NOTARY_PROFILE=<notarytool profile> bun run sign-release v0.3.3 --sign "Developer ID Application: …"
//
// 1. Downloads the draft release's CI-built binaries (piair-darwin-arm64, piair-darwin-x64).
// 2. Refuses any that GitHub can't prove this repository's release workflow built
//    (`gh attestation verify`, the build provenance the workflow attested).
// 3. Signs and notarizes those exact files and packs them (scripts/package.ts --no-build).
// 4. Checks each signed binary is CI's code byte for byte (both with their signatures removed).
// 5. Replaces the draft's macOS packages with the signed ones.
import { $ } from "bun";
import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

const REPO = "Lightair-Project/piair";
const args = process.argv.slice(2);
const tag = args.find((a) => /^v\d/.test(a));
const i = args.indexOf("--sign");
const identity = i >= 0 ? args[i + 1] : undefined;
if (!tag || !identity) throw new Error('usage: bun run sign-release <tag> --sign "Developer ID Application: …"');
if (!process.env.LIGHTAIR_NOTARY_PROFILE) throw new Error("set LIGHTAIR_NOTARY_PROFILE (a notarytool keychain profile)");

const targets = ["darwin-arm64", "darwin-x64"];
const ci = "dist/ci";
await rm(ci, { recursive: true, force: true });
await mkdir(ci, { recursive: true });
await $`gh release download ${tag} --repo ${REPO} --dir ${ci} --pattern piair-darwin-arm64 --pattern piair-darwin-x64`;

for (const t of targets) {
  const file = join(ci, `piair-${t}`);
  // only what this repository's release workflow built
  await $`gh attestation verify ${file} --repo ${REPO} --signer-workflow ${REPO}/.github/workflows/release.yml`.quiet();
  console.log(`${t}: built by ${REPO}'s release workflow (attested)`);
  await mkdir(join("dist", t), { recursive: true });
  await cp(file, join("dist", t, "piair"));
}

await $`bun scripts/package.ts --sign ${identity} --no-build --targets ${targets.join(",")}`;

// the same code as CI's: compare with both signatures removed
async function unsignedDigest(path: string): Promise<string> {
  const copy = `${path}.unsigned`;
  await cp(path, copy);
  await $`codesign --remove-signature ${copy}`.quiet();
  const digest = new Bun.CryptoHasher("sha256").update(await Bun.file(copy).arrayBuffer()).digest("hex");
  await rm(copy);
  return digest;
}
for (const t of targets) {
  const signed = join("dist/package/bin", t, "piair");
  const [a, b] = [await unsignedDigest(join(ci, `piair-${t}`)), await unsignedDigest(signed)];
  if (a !== b) throw new Error(`${t}: the signed binary isn't CI's code (${a} vs ${b})`);
  console.log(`${t}: signed, notarized, and CI's code byte for byte (${a.slice(0, 16)}…)`);
}

const version = tag.replace(/^v/, "");
const signedPackages = ["macos-arm64", "macos-x64"].map((p) => `dist/airpkg/piair-${version}-${p}.airpkg`);
await $`gh release upload ${tag} --repo ${REPO} --clobber ${signedPackages}`;
console.log(`Replaced the macOS packages on ${tag}. Publish the draft, then register it (the release workflow's register run).`);
