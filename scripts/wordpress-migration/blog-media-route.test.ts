import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { getRouteMatcher } from "next/dist/shared/lib/router/utils/route-matcher";
import { getRouteRegex } from "next/dist/shared/lib/router/utils/route-regex";
import { buildSafeBlogStorageKey } from "../../src/server/media/blogMediaKey";
import {
  handleBlogMediaRequest,
  resolveBlogMediaTarget,
  resolveSafeDevFallbackOrigin,
  type BlogMediaLookupRecord,
} from "../../src/server/media/blogMediaResolver";
import { serveMediaObject } from "../../src/server/media/mediaResponse";
import { LocalStorageProvider } from "../../src/server/media/provider";

// Never allow tests to touch production or remote .env database URLs.
delete process.env.DATABASE_URL;
delete process.env.WP_DATABASE_URL;

const REHEARSAL_MEDIA_ROOT = "D:\\Geeta Edu\\staging\\db-rehearsal\\media-storage";

function makeRequest(urlPath: string, method: "GET" | "HEAD" = "GET", headers?: Record<string, string>) {
  return new NextRequest(`http://localhost:3000${urlPath}`, {
    method,
    headers,
  });
}

function sha256Hex(buf: Buffer | Uint8Array): string {
  return createHash("sha256").update(buf).digest("hex");
}

function writeTmpFile(root: string, relStorageKey: string, content: Buffer | string, mtimeMs?: number): string {
  const fullPath = path.join(root, ...relStorageKey.split("/"));
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content);
  if (mtimeMs !== undefined) {
    const dt = new Date(mtimeMs);
    fs.utimesSync(fullPath, dt, dt);
  }
  return fullPath;
}

async function runTests(): Promise<void> {
  let passed = 0;
  const totalChecks: string[] = [];

  async function test(name: string, fn: () => Promise<void> | void): Promise<void> {
    await fn();
    passed += 1;
    totalChecks.push(name);
    console.log(`  [+] ${name}`);
  }

  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "gu-blog-media-route-"));
  const isolatedRoot = path.join(tmpBase, "media-root");
  const outsideDir = path.join(tmpBase, "outside-secrets");
  const decoyCwd = path.join(tmpBase, "cwd-sandbox");
  fs.mkdirSync(isolatedRoot, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.mkdirSync(decoyCwd, { recursive: true });

  const isolatedProvider = new LocalStorageProvider(isolatedRoot);
  const hasRehearsalRoot = fs.existsSync(REHEARSAL_MEDIA_ROOT);
  const rehearsalProvider = hasRehearsalRoot ? new LocalStorageProvider(REHEARSAL_MEDIA_ROOT) : null;

  const fixedMtimeMs = Date.UTC(2026, 5, 15, 10, 30, 0);
  const sampleWebp = Buffer.from("RIFF\x18\x00\x00\x00WEBPVP8 \x0c\x00\x00\x00fake-webp-bytes");
  const samplePng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
  const sampleJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const sampleSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

  writeTmpFile(isolatedRoot, "blog-uploads/2026/06/sample.webp", sampleWebp, fixedMtimeMs);
  writeTmpFile(isolatedRoot, "blog-uploads/2026/06/sample.png", samplePng, fixedMtimeMs);
  writeTmpFile(isolatedRoot, "blog-uploads/2026/06/sample.jpg", sampleJpg, fixedMtimeMs);
  writeTmpFile(isolatedRoot, "blog-uploads/2026/06/scaled-photo-scaled.jpg", sampleJpg, fixedMtimeMs);
  writeTmpFile(isolatedRoot, "blog-uploads/2026/06/scaled-photo.jpg", sampleJpg, fixedMtimeMs);
  writeTmpFile(isolatedRoot, "blog-uploads/2026/06/scaled-photo-300x200.jpg", sampleJpg, fixedMtimeMs);
  writeTmpFile(isolatedRoot, "blog-uploads/2026/06/vector-icon.svg", sampleSvg, fixedMtimeMs);

  // Encoded space + parentheses fixture mapped via canonical buildSafeBlogStorageKey
  const encodedRel = "2026/06/my file (1).webp";
  const encodedSafeKey = buildSafeBlogStorageKey(encodedRel);
  const encodedBytes = Buffer.from("RIFF\x18\x00\x00\x00WEBPVP8 \x0c\x00\x00\x00encoded-space-bytes");
  writeTmpFile(isolatedRoot, encodedSafeKey, encodedBytes, fixedMtimeMs);

  // External secret file & symlink escape fixtures strictly inside tmpBase
  const secretOutsideFile = path.join(outsideDir, "secret.txt");
  fs.writeFileSync(secretOutsideFile, "TOP_SECRET_OUTSIDE_ROOT");
  const symlinkKeyPath = path.join(isolatedRoot, "blog-uploads", "2026", "06", "symlink-escape.webp");
  fs.symlinkSync(secretOutsideFile, symlinkKeyPath, "file");
  const junctionDirPath = path.join(isolatedRoot, "blog-uploads", "2026", "junction-escape");
  fs.symlinkSync(outsideDir, junctionDirPath, "junction");

  const nextBlogRouteMatcher = getRouteMatcher(getRouteRegex("/blog/wp-content/uploads/[...path]"));
  const noDbRecords = async (): Promise<BlogMediaLookupRecord[]> => [];

  try {
    // 1. Existing primary WebP image (real rehearsal read-only + isolated fallback check)
    await test("1. Existing primary WebP resolves with exact binary bytes (rehearsal read-only)", async () => {
      if (rehearsalProvider) {
        const rel = "2026/06/jobs-for-journalism-and-mass-communication.webp";
        const expectedDiskBytes = fs.readFileSync(path.join(REHEARSAL_MEDIA_ROOT, "blog-uploads", rel));
        const lookup = async (): Promise<BlogMediaLookupRecord[]> => [
          {
            fileName: "jobs-for-journalism-and-mass-communication.webp",
            mimeType: "image/webp",
            sizeBytes: expectedDiskBytes.byteLength,
            storageKey: `blog-uploads/${rel}`,
            publicPath: `/blog/wp-content/uploads/${rel}`,
            originalRelativePath: rel,
            copyStatus: "COPIED",
          },
        ];
        const res = await handleBlogMediaRequest(
          makeRequest(`/blog/wp-content/uploads/${rel}`),
          { params: Promise.resolve({ path: rel.split("/") }) },
          { lookupBlogMedia: lookup, provider: rehearsalProvider }
        );
        assert.equal(res.status, 200);
        const body = Buffer.from(await res.arrayBuffer());
        assert.equal(sha256Hex(body), sha256Hex(expectedDiskBytes));
        assert.equal(res.headers.get("content-type"), "image/webp");
      } else {
        const res = await handleBlogMediaRequest(
          makeRequest("/blog/wp-content/uploads/2026/06/sample.webp"),
          { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
          { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
        );
        assert.equal(res.status, 200);
        assert.deepEqual(Buffer.from(await res.arrayBuffer()), sampleWebp);
      }
    });

    // 2. Nested year/month paths (read-only on rehearsal 2025/09 & 2026/01 if present + isolated)
    await test("2. Nested year/month paths resolve correctly", async () => {
      const targetProvider = rehearsalProvider ?? isolatedProvider;
      const segments = rehearsalProvider
        ? ["2026", "01", "MBA.webp.webp"]
        : ["2026", "06", "sample.webp"];
      const res = await handleBlogMediaRequest(
        makeRequest(`/blog/wp-content/uploads/${segments.join("/")}`),
        { params: Promise.resolve({ path: segments }) },
        { lookupBlogMedia: noDbRecords, provider: targetProvider }
      );
      assert.equal(res.status, 200);
      assert.ok((await res.arrayBuffer()).byteLength > 0);
    });

    // 3. -scaled original images and unindexed derivatives resolve directly under blog-uploads/
    await test("3. -scaled originalImage and derivative files resolve without individual DB rows", async () => {
      const filesToCheck = rehearsalProvider
        ? [
            ["2025", "09", "photo-1448932223592-d1fc686e76ea-scaled.jpg"],
            ["2025", "09", "photo-1448932223592-d1fc686e76ea.jpg"],
            ["2025", "09", "photo-1448932223592-d1fc686e76ea-300x200.jpg"],
          ]
        : [
            ["2026", "06", "scaled-photo-scaled.jpg"],
            ["2026", "06", "scaled-photo.jpg"],
            ["2026", "06", "scaled-photo-300x200.jpg"],
          ];
      const provider = rehearsalProvider ?? isolatedProvider;
      for (const segs of filesToCheck) {
        const res = await handleBlogMediaRequest(
          makeRequest(`/blog/wp-content/uploads/${segs.join("/")}`),
          { params: Promise.resolve({ path: segs }) },
          { lookupBlogMedia: noDbRecords, provider }
        );
        assert.equal(res.status, 200, `Expected 200 for ${segs.join("/")}`);
        assert.equal(res.headers.get("content-type"), "image/jpeg");
      }
    });

    // 4. JPEG, PNG, and WebP return expected MIME types and inline disposition
    await test("4. JPEG, PNG, and WebP return expected MIME types with Content-Disposition: inline", async () => {
      const cases = [
        { segs: ["2026", "06", "sample.jpg"], mime: "image/jpeg" },
        { segs: ["2026", "06", "sample.png"], mime: "image/png" },
        { segs: ["2026", "06", "sample.webp"], mime: "image/webp" },
      ];
      for (const c of cases) {
        const res = await handleBlogMediaRequest(
          makeRequest(`/blog/wp-content/uploads/${c.segs.join("/")}`),
          { params: Promise.resolve({ path: c.segs }) },
          { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
        );
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("content-type"), c.mime);
        assert.ok(res.headers.get("content-disposition")?.startsWith("inline;"));
        assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      }
    });

    // 5. SVG returned strictly as attachment with restrictive sandbox CSP
    await test("5. SVG returns Content-Disposition: attachment and restrictive CSP", async () => {
      const res = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/vector-icon.svg"),
        { params: Promise.resolve({ path: ["2026", "06", "vector-icon.svg"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "image/svg+xml");
      assert.ok(res.headers.get("content-disposition")?.startsWith("attachment;"));
      assert.equal(
        res.headers.get("content-security-policy"),
        "default-src 'none'; style-src 'unsafe-inline'; sandbox"
      );
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    });

    // 6. Duplicate BlogMedia records sharing one storageKey resolve deterministically
    await test("6. Duplicate BlogMedia records sharing one storageKey prefer COPIED/VERIFIED consistently", async () => {
      const duplicateLookup = async (): Promise<BlogMediaLookupRecord[]> => [
        {
          fileName: "sample.webp",
          mimeType: "image/webp",
          sizeBytes: 999999,
          storageKey: "blog-uploads/2026/06/sample.webp",
          publicPath: "/blog/wp-content/uploads/2026/06/sample.webp",
          originalRelativePath: "2026/06/sample.webp",
          copyStatus: "MISSING_SOURCE",
        },
        {
          fileName: "sample.webp",
          mimeType: "image/webp",
          sizeBytes: sampleWebp.byteLength,
          storageKey: "blog-uploads/2026/06/sample.webp",
          publicPath: "/blog/wp-content/uploads/2026/06/sample.webp",
          originalRelativePath: "2026/06/sample.webp",
          copyStatus: "VERIFIED",
        },
        {
          fileName: "sample.webp",
          mimeType: "image/webp",
          sizeBytes: sampleWebp.byteLength,
          storageKey: "blog-uploads/2026/06/sample.webp",
          publicPath: "/blog/wp-content/uploads/2026/06/sample.webp",
          originalRelativePath: "2026/06/sample.webp",
          copyStatus: "COPIED",
        },
      ];
      const res = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp"),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: duplicateLookup, provider: isolatedProvider }
      );
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-length"), String(sampleWebp.byteLength));
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), sampleWebp);
    });

    // 7. HEAD returns empty body and preserves exact headers
    await test("7. HEAD returns no body and matches GET headers", async () => {
      const getRes = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp", "GET"),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      const headRes = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp", "HEAD"),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(headRes.status, 200);
      assert.equal((await headRes.arrayBuffer()).byteLength, 0);
      for (const h of ["content-type", "content-length", "etag", "last-modified", "cache-control", "x-content-type-options"]) {
        assert.equal(headRes.headers.get(h), getRes.headers.get(h), `Header mismatch on ${h}`);
      }
    });

    // 8. MISSING_SOURCE records return 404 (even if physical fallback existed or short-circuited)
    await test("8. MISSING_SOURCE BlogMedia rows return opaque 404 without leaking attachment details", async () => {
      const missingLookup = async (): Promise<BlogMediaLookupRecord[]> => [
        {
          fileName: "sample.webp",
          mimeType: "image/webp",
          sizeBytes: null,
          storageKey: "blog-uploads/2026/06/sample.webp",
          publicPath: "/blog/wp-content/uploads/2026/06/sample.webp",
          originalRelativePath: "2026/06/sample.webp",
          copyStatus: "MISSING_SOURCE",
        },
      ];
      const res = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp"),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: missingLookup, provider: isolatedProvider }
      );
      assert.equal(res.status, 404);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.equal(await res.text(), "Not Found");
    });

    // 9. Nonexistent file returns opaque 404 (no FS path or stack trace)
    await test("9. Nonexistent file returns opaque 404", async () => {
      const res = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/does-not-exist-404.webp"),
        { params: Promise.resolve({ path: ["2026", "06", "does-not-exist-404.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(res.status, 404);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.equal(await res.text(), "Not Found");
    });

    // 10. Valid URL-encoded filenames resolve cleanly (both via Next route matcher AND direct call)
    await test("10. Valid URL-encoded filename decodes once safely via Next matcher and direct call", async () => {
      const wireUrlPath = "/blog/wp-content/uploads/2026/06/my%20file%20(1).webp";
      const matched = nextBlogRouteMatcher(wireUrlPath);
      assert.ok(matched && Array.isArray(matched.path));
      assert.deepEqual(matched.path, ["2026", "06", "my file (1).webp"]);

      const mappedLookup = async (params: { relativePath: string }): Promise<BlogMediaLookupRecord[]> => {
        assert.equal(params.relativePath, "2026/06/my file (1).webp");
        return [
          {
            fileName: "my file (1).webp",
            mimeType: "image/webp",
            sizeBytes: encodedBytes.byteLength,
            storageKey: encodedSafeKey,
            publicPath: `/blog/wp-content/uploads/${encodedRel}`,
            originalRelativePath: encodedRel,
            copyStatus: "COPIED",
          },
        ];
      };

      // Case A: Invoked with Next.js pre-decoded route params
      const resViaNextParams = await handleBlogMediaRequest(
        makeRequest(wireUrlPath),
        { params: Promise.resolve({ path: matched.path as string[] }) },
        { lookupBlogMedia: mappedLookup, provider: isolatedProvider }
      );
      assert.equal(resViaNextParams.status, 200);
      assert.deepEqual(Buffer.from(await resViaNextParams.arrayBuffer()), encodedBytes);

      // Case B: Direct call where params still holds percent-encoded segment (and no matching DB row -> deterministic buildSafeBlogStorageKey fallback)
      const resDirectEncoded = await handleBlogMediaRequest(
        makeRequest(wireUrlPath),
        { params: Promise.resolve({ path: ["2026", "06", "my%20file%20(1).webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(resDirectEncoded.status, 200);
      assert.deepEqual(Buffer.from(await resDirectEncoded.arrayBuffer()), encodedBytes);
    });

    // 11. Malformed percent encoding returns 400 (plus document Next.js DecodeError pre-route behavior)
    await test("11. Malformed percent encoding triggers DecodeError in Next router and 400 in direct handler", async () => {
      const badWirePath = "/blog/wp-content/uploads/2026/06/%E0%A4%A";
      assert.throws(() => nextBlogRouteMatcher(badWirePath), /failed to decode param/);

      const resDirect = await handleBlogMediaRequest(
        makeRequest(badWirePath),
        { params: Promise.resolve({ path: ["2026", "06", "%E0%A4%A"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(resDirect.status, 400);
      assert.equal(await resDirect.text(), "Bad Request");
    });

    // 12. Encoded traversal, double-encoded traversal, separators, backslashes, null bytes, drive paths, protocols, script filenames
    await test("12. Traversal, double encoding, separators, null bytes, drive paths, protocols & .php rejected with 400", async () => {
      const doubleEncodedMatched = nextBlogRouteMatcher("/blog/wp-content/uploads/2026/06/%252e%252e/secret");
      assert.ok(doubleEncodedMatched);
      const resDoubleOverNext = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/%252e%252e/secret"),
        { params: Promise.resolve({ path: doubleEncodedMatched.path as string[] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(resDoubleOverNext.status, 400);

      const attacks: Array<{ url: string; segs: string[] }> = [
        { url: "/blog/wp-content/uploads/2026/../secret.webp", segs: ["2026", "..", "secret.webp"] },
        { url: "/blog/wp-content/uploads/%2e%2e/secret.webp", segs: ["%2e%2e", "secret.webp"] },
        { url: "/blog/wp-content/uploads/%252e%252e/secret.webp", segs: ["%252e%252e", "secret.webp"] },
        { url: "/blog/wp-content/uploads/2026%2f06/sample.webp", segs: ["2026%2f06", "sample.webp"] },
        { url: "/blog/wp-content/uploads/2026%5c../sample.webp", segs: ["2026%5c..", "sample.webp"] },
        { url: "/blog/wp-content/uploads/2026/sample.webp%00.png", segs: ["2026", "sample.webp%00.png"] },
        { url: "/blog/wp-content/uploads/C:/Windows/win.ini", segs: ["C:", "Windows", "win.ini"] },
        { url: "/blog/wp-content/uploads/file://etc/passwd", segs: ["file:", "", "etc", "passwd"] },
        { url: "/blog/wp-content/uploads/terbyf3s2dvl.php", segs: ["terbyf3s2dvl.php"] },
        { url: "/blog/wp-content/uploads/2026/06/.htaccess", segs: ["2026", "06", ".htaccess"] },
      ];

      for (const atk of attacks) {
        const res = await handleBlogMediaRequest(
          makeRequest(atk.url),
          { params: Promise.resolve({ path: atk.segs }) },
          { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
        );
        assert.equal(res.status, 400, `Expected 400 for attack URL ${atk.url}`);
      }
    });

    // 13. Symlink and Windows junction escapes pointing outside storage root are never served
    await test("13. Synthetic file symlink & directory junction escaping storage root are blocked (403)", async () => {
      const resFileSym = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/symlink-escape.webp"),
        { params: Promise.resolve({ path: ["2026", "06", "symlink-escape.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(resFileSym.status, 403);
      assert.equal(await resFileSym.text(), "Forbidden");

      const resDirJunc = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/junction-escape/secret.txt"),
        { params: Promise.resolve({ path: ["2026", "junction-escape", "secret.txt"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(resDirJunc.status, 403);
      assert.equal(await resDirJunc.text(), "Forbidden");
    });

    // 14. ETag conditional requests return 304 (and If-None-Match takes precedence over If-Modified-Since)
    await test("14. ETag conditional GET returns 304 and If-None-Match overrides stale If-Modified-Since", async () => {
      const first = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp"),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      const etag = first.headers.get("etag")!;
      assert.ok(etag.startsWith('W/"'));

      const cond304 = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp", "GET", {
          "if-none-match": etag,
          "if-modified-since": "Thu, 01 Jan 1970 00:00:00 GMT",
        }),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(cond304.status, 304);
      assert.equal(cond304.headers.get("etag"), etag);
      assert.ok(cond304.headers.get("last-modified"));

      // Mismatched If-None-Match must NOT return 304 even if If-Modified-Since is newer
      const condMismatch = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp", "GET", {
          "if-none-match": 'W/"99999-99999"',
          "if-modified-since": new Date(fixedMtimeMs + 60_000).toUTCString(),
        }),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(condMismatch.status, 200);
    });

    // 15. Range requests retain 206 Partial Content and 416 Range Not Satisfiable
    await test("15. Byte Range requests return 206 and unsatisfiable ranges return 416", async () => {
      const partial = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp", "GET", {
          range: "bytes=0-7",
        }),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(partial.status, 206);
      assert.equal(partial.headers.get("content-range"), `bytes 0-7/${sampleWebp.byteLength}`);
      assert.deepEqual(Buffer.from(await partial.arrayBuffer()), sampleWebp.subarray(0, 8));

      const badRange = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp", "GET", {
          range: `bytes=${sampleWebp.byteLength + 100}-`,
        }),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(badRange.status, 416);
      assert.equal(badRange.headers.get("content-range"), `bytes */${sampleWebp.byteLength}`);
    });

    // 16. Last-Modified emitted accurately & If-Modified-Since works when If-None-Match is absent
    await test("16. Last-Modified emitted from updatedAt and If-Modified-Since returns 304 when unchanged", async () => {
      const getRes = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp"),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      const lastMod = getRes.headers.get("last-modified");
      assert.equal(lastMod, new Date(fixedMtimeMs).toUTCString());

      const ims304 = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp", "GET", {
          "if-modified-since": lastMod!,
        }),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
      );
      assert.equal(ims304.status, 304);
    });

    // 17. blog-uploads/ must never fall back to public/ while uploads/ keeps safe public/ fallback
    await test("17. blog-uploads/ skips public/ fallback while existing /uploads/ fallback stays intact & symlink-safe", async () => {
      writeTmpFile(decoyCwd, "public/blog-uploads/2026/06/decoy.webp", "SHOULD_NOT_SERVE");
      writeTmpFile(decoyCwd, "public/uploads/all/legacy-ok.webp", sampleWebp);
      fs.symlinkSync(
        secretOutsideFile,
        path.join(decoyCwd, "public", "uploads", "all", "public-symlink.webp"),
        "file"
      );

      const origCwd = process.cwd();
      process.chdir(decoyCwd);
      try {
        // Missing from MEDIA_STORAGE_ROOT -> MUST NOT fall back to public/blog-uploads/
        const decoyRes = await handleBlogMediaRequest(
          makeRequest("/blog/wp-content/uploads/2026/06/decoy.webp"),
          { params: Promise.resolve({ path: ["2026", "06", "decoy.webp"] }) },
          { lookupBlogMedia: noDbRecords, provider: isolatedProvider }
        );
        assert.equal(decoyRes.status, 404);

        // Regression check for existing /uploads/[...path] & /api/media/[...key] via serveMediaObject
        const legacyUploadsRes = await serveMediaObject(
          makeRequest("/uploads/all/legacy-ok.webp"),
          "uploads/all/legacy-ok.webp",
          { provider: isolatedProvider }
        );
        assert.equal(legacyUploadsRes.status, 200);
        assert.deepEqual(Buffer.from(await legacyUploadsRes.arrayBuffer()), sampleWebp);

        const publicSymRes = await serveMediaObject(
          makeRequest("/uploads/all/public-symlink.webp"),
          "uploads/all/public-symlink.webp",
          { provider: isolatedProvider }
        );
        assert.equal(publicSymRes.status, 403);
      } finally {
        process.chdir(origCwd);
      }
    });

    // 18. Database errors return opaque 500 rather than silently masking as 404 Not Found
    await test("18. Unexpected database failure returns opaque 500 instead of 404", async () => {
      const failingLookup = async (): Promise<BlogMediaLookupRecord[]> => {
        throw new Error("Simulated ECONNREFUSED 127.0.0.1:3307 internal SQL error");
      };
      const res = await resolveBlogMediaTarget(
        ["2026", "06", "sample.webp"],
        "http://localhost:3000/blog/wp-content/uploads/2026/06/sample.webp",
        { lookupBlogMedia: failingLookup, provider: isolatedProvider }
      );
      assert.equal(res.kind, "error");
      assert.equal(res.status, 500);

      const httpRes = await handleBlogMediaRequest(
        makeRequest("/blog/wp-content/uploads/2026/06/sample.webp"),
        { params: Promise.resolve({ path: ["2026", "06", "sample.webp"] }) },
        { lookupBlogMedia: failingLookup, provider: isolatedProvider }
      );
      assert.equal(httpRes.status, 500);
      assert.equal(await httpRes.text(), "Internal Media Server Error");
    });

    // 19. Development-only remote fallback resolves missing local files cleanly and stays off in production
    await test("19. Development-only fallback origin fetches missing local files safely and stays disabled in production", async () => {
      const prevEnv = process.env.NODE_ENV;
      const envMut = process.env as Record<string, string | undefined>;
      try {
        envMut.NODE_ENV = "production";
        assert.equal(
          resolveSafeDevFallbackOrigin("https://mediumspringgreen-buffalo-633359.hostingersite.com"),
          null
        );

        envMut.NODE_ENV = "development";
        assert.equal(
          resolveSafeDevFallbackOrigin("https://mediumspringgreen-buffalo-633359.hostingersite.com/"),
          "https://mediumspringgreen-buffalo-633359.hostingersite.com"
        );
        assert.equal(resolveSafeDevFallbackOrigin("http://evil.example.com"), null);
        assert.equal(resolveSafeDevFallbackOrigin("https://example.com/subpath"), null);

        const remoteRequests: string[] = [];
        const mockFetch = (async (input: RequestInfo | URL) => {
          remoteRequests.push(String(input));
          return new Response(sampleWebp, {
            status: 200,
            headers: {
              "content-type": "image/webp",
              "content-length": String(sampleWebp.byteLength),
            },
          });
        }) as typeof fetch;

        const okRes = await handleBlogMediaRequest(
          makeRequest("/blog/wp-content/uploads/2026/11/missing-locally.webp"),
          { params: Promise.resolve({ path: ["2026", "11", "missing-locally.webp"] }) },
          {
            lookupBlogMedia: noDbRecords,
            provider: isolatedProvider,
            devFallbackOrigin: "https://mediumspringgreen-buffalo-633359.hostingersite.com",
            fetchImpl: mockFetch,
          }
        );
        assert.equal(okRes.status, 200);
        assert.equal(okRes.headers.get("content-type"), "image/webp");
        assert.equal(okRes.headers.get("x-content-type-options"), "nosniff");
        assert.deepEqual(Buffer.from(await okRes.arrayBuffer()), sampleWebp);
        assert.deepEqual(remoteRequests, [
          "https://mediumspringgreen-buffalo-633359.hostingersite.com/blog/wp-content/uploads/2026/11/missing-locally.webp",
        ]);

        // Soft-404 HTML response from upstream must fail closed as 404
        const htmlFetch = (async () =>
          new Response("<html>Not Found</html>", {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          })) as typeof fetch;
        const htmlRes = await handleBlogMediaRequest(
          makeRequest("/blog/wp-content/uploads/2026/11/soft-404.webp"),
          { params: Promise.resolve({ path: ["2026", "11", "soft-404.webp"] }) },
          {
            lookupBlogMedia: noDbRecords,
            provider: isolatedProvider,
            devFallbackOrigin: "https://mediumspringgreen-buffalo-633359.hostingersite.com",
            fetchImpl: htmlFetch,
          }
        );
        assert.equal(htmlRes.status, 404);

        // MISSING_SOURCE DB rows never trigger fallback
        const missingSourceLookup = async (): Promise<BlogMediaLookupRecord[]> => [
          {
            fileName: "missing-source.webp",
            mimeType: "image/webp",
            sizeBytes: null,
            storageKey: "blog-uploads/2026/11/missing-source.webp",
            publicPath: "/blog/wp-content/uploads/2026/11/missing-source.webp",
            originalRelativePath: "2026/11/missing-source.webp",
            copyStatus: "MISSING_SOURCE",
          },
        ];
        let calledForMissing = false;
        const missingRes = await handleBlogMediaRequest(
          makeRequest("/blog/wp-content/uploads/2026/11/missing-source.webp"),
          { params: Promise.resolve({ path: ["2026", "11", "missing-source.webp"] }) },
          {
            lookupBlogMedia: missingSourceLookup,
            provider: isolatedProvider,
            devFallbackOrigin: "https://mediumspringgreen-buffalo-633359.hostingersite.com",
            fetchImpl: (async () => {
              calledForMissing = true;
              return new Response(sampleWebp, { status: 200, headers: { "content-type": "image/webp" } });
            }) as typeof fetch,
          }
        );
        assert.equal(missingRes.status, 404);
        assert.equal(calledForMissing, false);
      } finally {
        envMut.NODE_ENV = prevEnv;
      }
    });

    console.log(`\n[+] All ${passed}/19 legacy WordPress media URL compatibility tests passed!`);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error("[-] Legacy WordPress media route test suite failed:", err);
  process.exitCode = 1;
});
