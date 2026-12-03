import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import {
  inspectTarBuffer,
  inspectUploadArchiveFile,
} from "./inspect-upload-archive";

function buildTarHeader(options: {
  name: string;
  size?: number;
  typeFlag?: string;
  linkName?: string;
  prefix?: string;
  corruptChecksum?: boolean;
}): Buffer {
  const hdr = Buffer.alloc(512, 0);
  hdr.write(options.name.slice(0, 100), 0, "utf8");
  hdr.write("0000644\0", 100, "ascii");
  hdr.write("0000000\0", 108, "ascii");
  hdr.write("0000000\0", 116, "ascii");
  const sizeOct = (options.size ?? 0).toString(8).padStart(11, "0") + "\0";
  hdr.write(sizeOct, 124, "ascii");
  hdr.write("14600000000\0", 136, "ascii");
  hdr.fill(0x20, 148, 156); // chksum placeholder spaces
  const tf = options.typeFlag ?? "0";
  hdr[156] = tf === "0" ? 0x30 : tf.charCodeAt(0);
  if (options.linkName) {
    hdr.write(options.linkName.slice(0, 100), 157, "utf8");
  }
  hdr.write("ustar\0", 257, "ascii");
  hdr.write("00", 263, "ascii");
  if (options.prefix) {
    hdr.write(options.prefix.slice(0, 155), 345, "utf8");
  }

  let sum = 0;
  for (let i = 0; i < 512; i += 1) sum += hdr[i];
  if (options.corruptChecksum) sum ^= 0x55;
  hdr.write(sum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
  return hdr;
}

function buildTarEntry(options: {
  name: string;
  content?: Buffer;
  typeFlag?: string;
  linkName?: string;
  prefix?: string;
  corruptChecksum?: boolean;
}): Buffer {
  const payload = options.content ?? Buffer.alloc(0);
  const hdr = buildTarHeader({
    name: options.name,
    size: payload.byteLength,
    typeFlag: options.typeFlag,
    linkName: options.linkName,
    prefix: options.prefix,
    corruptChecksum: options.corruptChecksum,
  });
  const padLen = (512 - (payload.byteLength % 512)) % 512;
  return Buffer.concat([hdr, payload, Buffer.alloc(padLen, 0)]);
}

function finishTar(entries: Buffer[]): Buffer {
  return Buffer.concat([...entries, Buffer.alloc(1024, 0)]);
}

function buildPaxRecord(key: string, value: string): Buffer {
  const body = ` ${key}=${value}\n`;
  let len = Buffer.byteLength(body, "utf8") + 1;
  while (Buffer.byteLength(`${len}${body}`, "utf8") !== len) {
    len = Buffer.byteLength(`${len}${body}`, "utf8");
  }
  return Buffer.from(`${len}${body}`, "utf8");
}

function runArchiveTests(): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gu-archive-test-"));
  let passed = 0;
  const test = (idx: number, name: string, fn: () => void) => {
    fn();
    passed += 1;
    console.log(`  [PASS] #${String(idx).padStart(2, "0")} ${name}`);
  };

  try {
    console.log("Running Phase 6G.2 read-only archive inspection tests...");

    // 1. Safe regular file (.tar.gz)
    test(1, "Safe regular file inside .tar.gz passes with SAFE verdict", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/banner.webp", content: Buffer.from("webp-bytes") }),
      ]);
      const gzPath = path.join(tmpDir, "safe-single.tar.gz");
      fs.writeFileSync(gzPath, zlib.gzipSync(tar));
      const rep = inspectUploadArchiveFile(gzPath);
      assert.equal(rep.verdict, "SAFE");
      assert.equal(rep.archiveIdentity, "safe-single.tar.gz");
      assert.equal(rep.entryCount, 1);
      assert.equal(rep.regularFileCount, 1);
      assert.equal(rep.rejectedEntryCount, 0);
    });

    // 2. Safe nested file
    test(2, "Safe nested directory and file hierarchy passes", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/", typeFlag: "5" }),
        buildTarEntry({ name: "uploads/2026/", typeFlag: "5" }),
        buildTarEntry({ name: "uploads/2026/06/hero.jpg", content: Buffer.from("jpg-data") }),
      ]);
      const rep = inspectTarBuffer(tar, "nested.tar");
      assert.equal(rep.verdict, "SAFE");
      assert.equal(rep.directoryCount, 2);
      assert.equal(rep.regularFileCount, 1);
    });

    // 3. Safe directory-only archive
    test(3, "Safe directory entries pass with 0 rejected entries", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/2025/", typeFlag: "5" }),
        buildTarEntry({ name: "uploads/2025/09/", typeFlag: "5" }),
      ]);
      const rep = inspectTarBuffer(tar, "dirs.tar");
      assert.equal(rep.verdict, "SAFE");
      assert.equal(rep.directoryCount, 2);
      assert.equal(rep.regularFileCount, 0);
    });

    // 4. Parent traversal
    test(4, "Parent traversal (../) entry is rejected as UNSAFE", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/../../etc/passwd", content: Buffer.from("x") }),
      ]);
      const rep = inspectTarBuffer(tar, "traversal.tar");
      assert.equal(rep.verdict, "UNSAFE");
      assert.equal(rep.rejectedEntryCount, 1);
      assert.ok(rep.rejectedEntries[0].reason.includes("traversal"));
    });

    // 5. Absolute path
    test(5, "Absolute path (/etc/passwd) entry is rejected as UNSAFE", () => {
      const tar = finishTar([
        buildTarEntry({ name: "/etc/passwd", content: Buffer.from("x") }),
      ]);
      const rep = inspectTarBuffer(tar, "abs.tar");
      assert.equal(rep.verdict, "UNSAFE");
      assert.equal(rep.rejectedEntryCount, 1);
      assert.ok(rep.rejectedEntries[0].reason.includes("Absolute"));
    });

    // 6. Windows drive path
    test(6, "Windows drive-letter and backslash paths are rejected as UNSAFE", () => {
      const tar = finishTar([
        buildTarEntry({ name: "C:/Windows/win.ini", content: Buffer.from("x") }),
        buildTarEntry({ name: "uploads\\evil\\a.jpg", content: Buffer.from("y") }),
      ]);
      const rep = inspectTarBuffer(tar, "win-drive.tar");
      assert.equal(rep.verdict, "UNSAFE");
      assert.equal(rep.rejectedEntryCount, 2);
    });

    // 7. Symlink
    test(7, "Symbolic link archive member is rejected as UNSAFE", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/link.jpg", typeFlag: "2", linkName: "/etc/passwd" }),
      ]);
      const rep = inspectTarBuffer(tar, "symlink.tar");
      assert.equal(rep.verdict, "UNSAFE");
      assert.equal(rep.rejectedEntryCount, 1);
      assert.ok(rep.rejectedEntries[0].reason.includes("Symbolic link"));
    });

    // 8. Hardlink
    test(8, "Hardlink archive member is rejected as UNSAFE", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/hard.jpg", typeFlag: "1", linkName: "/etc/shadow" }),
      ]);
      const rep = inspectTarBuffer(tar, "hardlink.tar");
      assert.equal(rep.verdict, "UNSAFE");
      assert.equal(rep.rejectedEntryCount, 1);
      assert.ok(rep.rejectedEntries[0].reason.includes("Hardlink"));
    });

    // 9. Duplicate normalized paths
    test(9, "Duplicate normalized member paths are rejected as UNSAFE", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/2026/06/dup.webp", content: Buffer.from("a") }),
        buildTarEntry({ name: "uploads/2026/06/dup.webp", content: Buffer.from("b") }),
      ]);
      const rep = inspectTarBuffer(tar, "dup.tar");
      assert.equal(rep.verdict, "UNSAFE");
      assert.equal(rep.rejectedEntryCount, 1);
      assert.ok(rep.rejectedEntries[0].reason.includes("Duplicate"));
    });

    // 10. Case-insensitive collision
    test(10, "Case-insensitive Windows path collision is rejected as UNSAFE", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/2026/06/Hero.webp", content: Buffer.from("a") }),
        buildTarEntry({ name: "uploads/2026/06/hero.webp", content: Buffer.from("b") }),
      ]);
      const rep = inspectTarBuffer(tar, "case-collision.tar");
      assert.equal(rep.verdict, "UNSAFE");
      assert.equal(rep.rejectedEntryCount, 1);
      assert.ok(rep.rejectedEntries[0].reason.includes("Case-insensitive"));
    });

    // 11. Malformed header & truncated payload
    test(11, "Malformed TAR header checksum and truncated archives are rejected", () => {
      const badHdr = finishTar([
        buildTarEntry({
          name: "uploads/bad.webp",
          content: Buffer.from("abc"),
          corruptChecksum: true,
        }),
      ]);
      const rep1 = inspectTarBuffer(badHdr, "bad-chksum.tar");
      assert.equal(rep1.verdict, "UNSAFE");
      assert.ok(rep1.rejectedEntries[0].reason.includes("checksum"));

      const trunc = buildTarEntry({ name: "uploads/trunc.webp", content: Buffer.from("hello") }).subarray(0, 300);
      const rep2 = inspectTarBuffer(trunc, "truncated.tar");
      assert.equal(rep2.verdict, "UNSAFE");
    });

    // 12. Unsupported special-file type (FIFO / char / unknown)
    test(12, "Unsupported special-file member types (FIFO, char device) are rejected", () => {
      const tar = finishTar([
        buildTarEntry({ name: "uploads/pipe", typeFlag: "6" }),
        buildTarEntry({ name: "uploads/tty", typeFlag: "3" }),
      ]);
      const rep = inspectTarBuffer(tar, "special.tar");
      assert.equal(rep.verdict, "UNSAFE");
      assert.equal(rep.rejectedEntryCount, 2);
    });

    // 13. Unsafe PAX path & linkpath overrides
    test(13, "Unsafe PAX path override, linkpath override, and global PAX path are rejected", () => {
      const paxTrav = buildPaxRecord("path", "uploads/../../escape.webp");
      const tar1 = finishTar([
        buildTarEntry({ name: "PaxHeader/safe", typeFlag: "x", content: paxTrav }),
        buildTarEntry({ name: "uploads/placeholder.webp", content: Buffer.from("x") }),
      ]);
      const rep1 = inspectTarBuffer(tar1, "pax-trav.tar");
      assert.equal(rep1.verdict, "UNSAFE");

      const paxLink = buildPaxRecord("linkpath", "/etc/passwd");
      const tar2 = finishTar([
        buildTarEntry({ name: "PaxHeader/safe2", typeFlag: "x", content: paxLink }),
        buildTarEntry({ name: "uploads/ok.webp", content: Buffer.from("x") }),
      ]);
      const rep2 = inspectTarBuffer(tar2, "pax-link.tar");
      assert.equal(rep2.verdict, "UNSAFE");

      const paxGlobal = buildPaxRecord("path", "/tmp/global");
      const tar3 = finishTar([
        buildTarEntry({ name: "pax_global_header", typeFlag: "g", content: paxGlobal }),
        buildTarEntry({ name: "uploads/ok2.webp", content: Buffer.from("y") }),
      ]);
      const rep3 = inspectTarBuffer(tar3, "pax-global.tar");
      assert.equal(rep3.verdict, "UNSAFE");
    });

    // 14. GNU long-name ('L') & long-link ('K') edge cases
    test(14, "GNU long-name ('L') safe path passes while traversal/NUL/'K' long-link reject", () => {
      const longSafe = "uploads/2026/09/" + "very-long-university-article-image-filename-".repeat(3) + "end.webp\0";
      const safeTar = finishTar([
        buildTarEntry({ name: "././@LongLink", typeFlag: "L", content: Buffer.from(longSafe, "utf8") }),
        buildTarEntry({ name: "uploads/2026/09/truncated-name", content: Buffer.from("ok") }),
      ]);
      const repSafe = inspectTarBuffer(safeTar, "gnu-long-safe.tar");
      assert.equal(repSafe.verdict, "SAFE");
      assert.equal(repSafe.regularFileCount, 1);

      const badLong = finishTar([
        buildTarEntry({ name: "././@LongLink", typeFlag: "L", content: Buffer.from("uploads/../../bad.webp\0", "utf8") }),
        buildTarEntry({ name: "uploads/truncated", content: Buffer.from("bad") }),
      ]);
      assert.equal(inspectTarBuffer(badLong, "gnu-long-trav.tar").verdict, "UNSAFE");

      const badLongLink = finishTar([
        buildTarEntry({ name: "././@LongLink", typeFlag: "K", content: Buffer.from("/etc/passwd\0", "utf8") }),
        buildTarEntry({ name: "uploads/sym", typeFlag: "2", linkName: "/etc/passwd" }),
      ]);
      assert.equal(inspectTarBuffer(badLongLink, "gnu-long-link.tar").verdict, "UNSAFE");
    });

    console.log(`\n[+] All ${passed}/14 Phase 6G.2 archive security inspection tests passed!`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runArchiveTests();
