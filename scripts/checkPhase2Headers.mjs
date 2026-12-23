// Read-only check for the university's staging origin. No credentials required.
import assert from "node:assert/strict";

async function verify() {
  const site = new URL(process.argv[2]);
  if (site.protocol !== "https:" && !(site.protocol === "http:" && ["localhost", "127.0.0.1"].includes(site.hostname))) {
    throw new Error("Use HTTPS or a local test server.");
  }
  if (site.username || site.password || site.pathname !== "/" || site.search || site.hash) {
    throw new Error("Use only the origin, without credentials, path, query or fragment.");
  }
  const seen = new Set();
  for (const path of ["/", "/admin/login", "/admin/login", "/careers"]) {
    const response = await fetch(new URL(path, site), { redirect: "manual", signal: AbortSignal.timeout(20000) });
    assert.equal(response.status, 200, path + " requires a direct 200 response. Use the canonical origin.");
    const header = key => response.headers.get(key) || "";
    assert.match(header("x-frame-options"), /^sameorigin$/i);
    assert.match(header("x-content-type-options"), /^nosniff$/i);
    assert.match(header("strict-transport-security"), /max-age=[1-9]\d*/);
    assert.match(header("permissions-policy"), /camera=\(\)/);
    assert.ok(["strict-origin-when-cross-origin", "no-referrer"].includes(header("referrer-policy")), "Unexpected referrer policy");
    if (path === "/admin/login") assert.match(header("cache-control"), /no-store/i);
    const policy = header("content-security-policy");
    assert.match(policy, /frame-ancestors 'self'/);
    const scripts = policy.split(";").map(rule => rule.trim()).find(rule => rule.startsWith("script-src ")) || "";
    assert.doesNotMatch(scripts, /unsafe-inline|unsafe-eval/);
    const nonce = scripts.match(/'nonce-([^']+)'/)?.[1];
    assert.ok(nonce && !seen.has(nonce), "Missing or repeated nonce");
    seen.add(nonce);
    const html = await response.text();
    const inline = [...html.matchAll(/<script\b([^>]*)>/gi)].filter(([, attrs]) =>
      !/\bsrc\s*=|application\/ld\+json|application\/json/i.test(attrs));
    assert.ok(inline.length && inline.every(([, attrs]) => attrs.includes('nonce="' + nonce + '"')),
      "Inline scripts and response policy differ");
    console.log("PASS", path, "headers and script nonces");
  }
}
verify().catch(error => { console.error(error.message); process.exitCode = 1; });
