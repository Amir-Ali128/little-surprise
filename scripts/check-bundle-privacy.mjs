// Post-build guard: public static chunks (served WITHOUT the password gate) must not
// contain personal content. Fails the build if any protected sentence leaks into them.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const staticDir = join(root, ".next", "static");
const messages = JSON.parse(readFileSync(join(root, "data", "messages.json"), "utf8"));
const config = readFileSync(join(root, "content", "gift.config.ts"), "utf8");

// sentences from the protected story (long string literals) + every message text
const fromConfig = Array.from(config.matchAll(/"([^"\n]{18,})"/g), (m) => m[1]);
const probes = [
  "Tannaz",
  ...fromConfig.filter((s) => !s.includes("{s}")),
  ...messages.turkish.map((m) => m.text),
  ...messages.farsi.flatMap((m) => [m.text, m.meaning]),
];
// entrance strings are intentionally public
const allowed = new Set(["Senin için saklanan küçük bir şey var.", "Şifre doğru değil.", "Önce şifreyi yazmalısın.", "Şu anda bağlantı kurulamadı. Biraz sonra tekrar dene.", "Site şifresi sunucuda ayarlanmamış.", "Çok fazla deneme. Bir dakika sonra tekrar deneyebilirsin."]);

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const leaks = [];
for (const file of walk(staticDir).filter((f) => /\.(js|css|json|html|txt)$/.test(f))) {
  const body = readFileSync(file, "utf8");
  for (const s of probes) if (!allowed.has(s) && body.includes(s)) leaks.push(`${file.replace(root, "")}: ${s.slice(0, 40)}`);
}
if (leaks.length) {
  console.error("[privacy] personal content found in public bundles:\n" + leaks.join("\n"));
  process.exit(1);
}
console.warn(`[privacy] OK — ${probes.length} protected strings absent from public static chunks`);
