# Phase 4C — Media Inventory Discrepancy Review

**Review Date:** 2026-12-02  
**Primary Sources Analyzed:** [reports/wordpress-media-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-media-inventory.json) · [reports/wordpress-source-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-inventory.json)  
**Supporting Audits:** [docs/wordpress-content-mapping-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-content-mapping-audit.md) · [docs/wordpress-source-detail-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-source-detail-audit.md)  
**Safety Compliance:** Strictly read-only review. No JSON inventory files, databases, Prisma schemas, application code, or media files were modified or deleted. No `.php`, `.xml`, `.html`, or `.htaccess` files were executed; configuration/guard snippets were inspected as plain text only, with zero credentials or secrets exposed.

### Scan Baseline Summary
- **Scanned Root:** `D:\Geeta Edu\staging\wp-a-uploads\uploads` (`32` directories, **`3,384` files**, **`281,939,413` bytes** / ~268.9 MiB, `0` symlinks)
- **Database Reconciliation:** **`428 / 439`** DB attachments matched (`matched_primary`), **`11`** DB attachments missing on disk, **`47`** disk files marked `unreferenced_orphan`, **`46`** duplicate SHA-256 groups (`52` extra copies, **`2,238,690`** redundant bytes), and **`14`** unexpected file types (**`3`** high-risk extensions)

---

## 1. Missing Database Attachments (`11` of `439`)

The scanner in [reports/wordpress-media-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-media-inventory.json#L619-L675) checks exact lowercase relative path equality (`primaryDbPaths.has(lowerRel)`) and records `wpAttachmentId`, `relativePath`, and `mimeType` without a per-row failure reason. Cross-referencing `attachments.items` in [reports/wordpress-source-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-source-inventory.json) reveals **two distinct groups**:

| # | `wpAttachmentId` | Filename | Original Relative Path (`_wp_attached_file`) | MIME Type | Expected File Location (under `uploads/`) | Parent Post ID | Source `guid` Origin / Scanner Findings |
| ---: | ---: | :--- | :--- | :--- | :--- | ---: | :--- |
| 1 | `592` | `MBA.webp.webp` | `2026/01/MBA.webp.webp` | `image/webp` | `/home/u232028417/.../blog/wp-content/uploads/2026/01/MBA.webp.webp` | `591` | `https://blog.geetauniversity.edu.in/...` (1200x676, 4 DB sizes; 0 files with stem on Disk A) |
| 2 | `624` | `WhatsApp-Image-2026-01-09-at-12.53.52-PM.jpeg` | `2026/01/WhatsApp-Image-2026-01-09-at-12.53.52-PM.jpeg` | `image/jpeg` | `.../uploads/2026/01/WhatsApp-Image-2026-01-09-at-12.53.52-PM.jpeg` | `623` | `https://blog.geetauniversity.edu.in/...` (1200x676, 4 DB sizes; absent on Disk A) |
| 3 | `638` | `WhatsApp-Image-2026-01-10-at-12.36.21-PM.jpeg` | `2026/01/WhatsApp-Image-2026-01-10-at-12.36.21-PM.jpeg` | `image/jpeg` | `.../uploads/2026/01/WhatsApp-Image-2026-01-10-at-12.36.21-PM.jpeg` | `631` | `https://blog.geetauniversity.edu.in/...` (1200x676, 4 DB sizes; absent on Disk A) |
| 4 | `644` | `WhatsApp-Image-2026-01-10-at-2.38.13-PM.jpeg` | `2026/01/WhatsApp-Image-2026-01-10-at-2.38.13-PM.jpeg` | `image/jpeg` | `.../uploads/2026/01/WhatsApp-Image-2026-01-10-at-2.38.13-PM.jpeg` | `639` | `https://blog.geetauniversity.edu.in/...` (1200x676, 4 DB sizes; absent on Disk A) |
| 5 | `651` | `indian-graduate-graduation-robe-with-diploma-university-campus-copy-space-1.jpg` | `2026/01/indian-graduate-graduation-robe-with-diploma-university-campus-copy-space-1.jpg` | `image/jpeg` | `.../uploads/2026/01/indian-graduate-graduation-robe-with-diploma-university-campus-copy-space-1.jpg` | `650` | `https://blog.geetauniversity.edu.in/...` (1500x999, 4 DB sizes; absent on Disk A) |
| 6 | `654` | `businesswomen-with-laptop-outdoor-cafe-1.jpg` | `2026/01/businesswomen-with-laptop-outdoor-cafe-1.jpg` | `image/jpeg` | `.../uploads/2026/01/businesswomen-with-laptop-outdoor-cafe-1.jpg` | `653` | `https://blog.geetauniversity.edu.in/...` (1805x1203, 6 DB sizes; absent on Disk A) |
| 7 | `665` | `WhatsApp-Image-2026-01-12-at-4.08.54-PM.jpeg` | `2026/01/WhatsApp-Image-2026-01-12-at-4.08.54-PM.jpeg` | `image/jpeg` | `.../uploads/2026/01/WhatsApp-Image-2026-01-12-at-4.08.54-PM.jpeg` | `660` | `https://blog.geetauniversity.edu.in/...` (1200x676, 4 DB sizes; absent on Disk A) |
| 8 | `670` | `WhatsApp-Image-2026-01-12-at-4.18.05-PM.jpeg` | `2026/01/WhatsApp-Image-2026-01-12-at-4.18.05-PM.jpeg` | `image/jpeg` | `.../uploads/2026/01/WhatsApp-Image-2026-01-12-at-4.18.05-PM.jpeg` | `660` | `https://blog.geetauniversity.edu.in/...` (1200x676, 4 DB sizes; absent on Disk A) |
| 9 | `2386` | `Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp` | `2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp` | `image/webp` | `.../uploads/2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.webp` | `2370` | `https://geetauniversity.edu.in/blog/...` (1200x628, 4 DB sizes; non-`-1` `.webp` exists on Disk A) |
| 10 | `2387` | `Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.png` | `2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.png` | `image/png` | `.../uploads/2026/06/Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options-1.png` | `2370` | `https://geetauniversity.edu.in/blog/...` (1200x628, 4 DB sizes; absent on Disk A) |
| 11 | `2388` | `ChatGPT-Image-Jun-13-2026-09_49_13-AM.png` | `2026/06/ChatGPT-Image-Jun-13-2026-09_49_13-AM.png` | `image/png` | `.../uploads/2026/06/ChatGPT-Image-Jun-13-2026-09_49_13-AM.png` | `2370` | `https://geetauniversity.edu.in/blog/...` (1734x907, 6 DB sizes; absent on Disk A) |

> [!IMPORTANT]
> **Critical Discovery on Items #1–#8:** In [docs/wordpress-content-mapping-audit.md](file:///d:/Geeta%20Edu/projects/Geeta-University/docs/wordpress-content-mapping-audit.md#L342), exactly **8** DB attachments had `guid` URLs pointing to `https://blog.geetauniversity.edu.in` (Installation B). Those exact **8** records (`592`, `624`, `638`, `644`, `651`, `654`, `665`, `670`) are the **first 8 missing files from Installation A's disk** — proving they were uploaded to **Installation B** (`/home/u232028417/domains/blog.geetauniversity.edu.in/public_html/wp-content/uploads`, ~24 MB) while sharing the same database! They are likely **recoverable from Installation B's uploads backup (`wp_b_uploads`)**.

---

## 2. Orphaned Filesystem Files (`47` Unreferenced Files)

Every single one of the `47` `unreferenced_orphan` files in [reports/wordpress-media-inventory.json](file:///d:/Geeta%20Edu/projects/Geeta-University/reports/wordpress-media-inventory.json#L570-L618) falls cleanly into one of **three verified explanations**:
- **30 files** = Unscaled originals (`3` large JPGs) and derivatives (`27`) belonging to **`-scaled` WordPress DB attachments** (`#65`, `#710`, `#2975`) that stripped/mismatched `-scaled` in [scripts/wordpress-migration/media-inventory-core.ts](file:///d:/Geeta%20Edu/projects/Geeta-University/scripts/wordpress-migration/media-inventory-core.ts#L246-L250).
- **3 files** = Orphaned cropped derivatives (`2026/07/PhD-in-Management-3-*.webp`) whose primary upload (`PhD-in-Management-3.webp`) does not exist in DB or on disk.
- **14 files** = Plugin-generated operational/config files (`cfdb7_uploads`, `rank-math`, `wpcf7_captcha`, `wpcf7_uploads`, `wpcode`).

| # | Relative Path | Ext | Size (Bytes) | Top Dir | SHA-256 | Classification |
| ---: | :--- | :--- | ---: | :--- | :--- | :--- |
| 1 | `2025/09/photo-1448932223592-d1fc686e76ea-1024x684.jpg` | `jpg` | 83,481 | `2025` | `8862d4fdcff1e4d0a43b2c2371b08864b40e1c356f25b49102c1781aeeefb4f6` | WP derivative (for `-scaled` DB `#65`) |
| 2 | `2025/09/photo-1448932223592-d1fc686e76ea-150x150.jpg` | `jpg` | 8,972 | `2025` | `bb7d072b4de290330d2813e8c9bf80478163750f915dd3fc4671c5d79517f444` | WP derivative (for `-scaled` DB `#65`) |
| 3 | `2025/09/photo-1448932223592-d1fc686e76ea-1536x1026.jpg` | `jpg` | 155,695 | `2025` | `d07269c0da77b8f542b931c7686d5e8f78876b7df17d3bcccf6aecbeda7c15cc` | WP derivative (for `-scaled` DB `#65`) |
| 4 | `2025/09/photo-1448932223592-d1fc686e76ea-1568x1047.jpg` | `jpg` | 160,756 | `2025` | `38a3c6861f2d6033b1278532ec5359a67cdb707a26967e60c2e2fec7ae130c23` | WP derivative (for `-scaled` DB `#65`) |
| 5 | `2025/09/photo-1448932223592-d1fc686e76ea-2048x1368.jpg` | `jpg` | 249,725 | `2025` | `7d62b7dff01fb583688d88142721b98f5ffa98b4121dc31888a13496f1c8769d` | WP derivative (for `-scaled` DB `#65`) |
| 6 | `2025/09/photo-1448932223592-d1fc686e76ea-300x200.jpg` | `jpg` | 15,671 | `2025` | `c5cbe7938bab6edd2b37a960a4c0aa4801e3d2596fffa12aef49aee85199d5dc` | WP derivative (for `-scaled` DB `#65`) |
| 7 | `2025/09/photo-1448932223592-d1fc686e76ea-768x513.jpg` | `jpg` | 55,071 | `2025` | `a0052c60e02f545a3a88b6a38624b2d83d2be7037d469ef68a5f3e6cbe117fd6` | WP derivative (for `-scaled` DB `#65`) |
| 8 | `2025/09/photo-1448932223592-d1fc686e76ea.jpg` | `jpg` | 522,242 | `2025` | `7c8983ebb34d29ddf05e1a5736015ff699f66baf13417c5462ae9d6de225d651` | Ordinary media (unscaled original of `#65`) |
| 9 | `2026/01/medium-shot-colleagues-learning-together-1024x683.jpg` | `jpg` | 128,586 | `2026` | `529898286ddf8d651621ceae850cbefa83ecc4076b1a3662f82204bb9c6589a3` | WP derivative (for `-scaled` DB `#710`) |
| 10 | `2026/01/medium-shot-colleagues-learning-together-150x150.jpg` | `jpg` | 27,471 | `2026` | `15a0654cf73c4b9e3dceeef43ddd7dcfc4afe352e1781610ce2808d574949eb9` | WP derivative (for `-scaled` DB `#710`) |
| 11 | `2026/01/medium-shot-colleagues-learning-together-1536x1024.jpg` | `jpg` | 219,219 | `2026` | `9f11eb6803aa1b1e7529e4a7a17030d9b417197470018dd245c08b4e0bfcef59` | WP derivative (for `-scaled` DB `#710`) |
| 12 | `2026/01/medium-shot-colleagues-learning-together-1568x1045.jpg` | `jpg` | 225,837 | `2026` | `6c7909d145140b72207494354557cbde7fdf3f92ed35ef5fb4367b8293088c48` | WP derivative (for `-scaled` DB `#710`) |
| 13 | `2026/01/medium-shot-colleagues-learning-together-2048x1365.jpg` | `jpg` | 332,284 | `2026` | `0a7ac7036722ae7f8a92cc1e8b729aeab933a8b48bac47951b2962e691366a2a` | WP derivative (for `-scaled` DB `#710`) |
| 14 | `2026/01/medium-shot-colleagues-learning-together-300x200.jpg` | `jpg` | 36,800 | `2026` | `b9b02c1b7ff8eb9250cadf736bd21d019221e1c773eaa4958781cc49db2b7a20` | WP derivative (for `-scaled` DB `#710`) |
| 15 | `2026/01/medium-shot-colleagues-learning-together-768x512.jpg` | `jpg` | 90,401 | `2026` | `6092d8029ddbcb50081d7db282ece0f03f692db74a629b3711124076f7d5fe57` | WP derivative (for `-scaled` DB `#710`) |
| 16 | `2026/01/medium-shot-colleagues-learning-together-scaled-1200x675.jpg` | `jpg` | 143,149 | `2026` | `385b95147c9d81f9d1a13d0be99fa06e10cbb0f687c85ddc23bc4288d85f3c32` | WP derivative (`-scaled` + size, DB `#710`) |
| 17 | `2026/01/medium-shot-colleagues-learning-together-scaled-1200x900.jpg` | `jpg` | 167,418 | `2026` | `c7a6752fca9e2776bd1f3a83662862b7ca5f88e56a7361f5135b087e436b9931` | WP derivative (`-scaled` + size, DB `#710`) |
| 18 | `2026/01/medium-shot-colleagues-learning-together-scaled-1707x1707.jpg` | `jpg` | 337,689 | `2026` | `a22e56aa06fc81ac315f9b9bef117a6b9e00857d1a9c9d0a002e045c66efaf9b` | WP derivative (`-scaled` + size, DB `#710`) |
| 19 | `2026/01/medium-shot-colleagues-learning-together.jpg` | `jpg` | 21,782,125 | `2026` | `5dd5410118bb289f0a8567f789855cd48d4b8e376a8aec6eed2040a50fc8903c` | Ordinary media (21.8 MB unscaled original of `#710`) |
| 20 | `2026/07/PhD-in-Management-3-1200x675.webp` | `webp` | 90,144 | `2026` | `b3218c2207c65b4f532571cba344c60eef8b38dcd57725162089e313fad77baf` | WP derivative (missing primary `PhD-in-Management-3.webp`) |
| 21 | `2026/07/PhD-in-Management-3-1200x900.webp` | `webp` | 94,848 | `2026` | `4fb9519874f0cfa79122b1698463d06a7d71a6008a975cf537e4760c9c05faef` | WP derivative (missing primary `PhD-in-Management-3.webp`) |
| 22 | `2026/07/PhD-in-Management-3-844x844.webp` | `webp` | 63,496 | `2026` | `24ca9950eb2bcb9681d03251ecab7a5dfdbfc3bba2cd752d2913e6dde925a84b` | WP derivative (missing primary `PhD-in-Management-3.webp`) |
| 23 | `2026/07/working-hothouse-1024x683.jpg` | `jpg` | 210,476 | `2026` | `fb3335371c4c03e065b3dc83c8ac6bb51011c0e9e5abd7f40f9d4907a258bb97` | WP derivative (for `-scaled` DB `#2975`) |
| 24 | `2026/07/working-hothouse-150x150.jpg` | `jpg` | 29,679 | `2026` | `dc7c6f76659a3c6fba56bc45d4d0533eed6c0652e9d3a02248ff80325287a9ec` | WP derivative (for `-scaled` DB `#2975`) |
| 25 | `2026/07/working-hothouse-1536x1024.jpg` | `jpg` | 375,910 | `2026` | `a7d84db6419484d254412d3858144d2188929a3511e9fac437f103c8d6ef4c9e` | WP derivative (for `-scaled` DB `#2975`) |
| 26 | `2026/07/working-hothouse-1568x1045.jpg` | `jpg` | 387,730 | `2026` | `b66a133a59e9a12454483325857b48bdb8a836b6077454093f5ab3af72332c4f` | WP derivative (for `-scaled` DB `#2975`) |
| 27 | `2026/07/working-hothouse-2048x1365.jpg` | `jpg` | 573,903 | `2026` | `a2811c68d93c5294a89c15547e3f5e8661c83144b5b41580ad38374073ac6766` | WP derivative (for `-scaled` DB `#2975`) |
| 28 | `2026/07/working-hothouse-300x200.jpg` | `jpg` | 43,845 | `2026` | `760db234038bb64c007d19788ff098c35e0f2b2ac42cb5c1acc953446b0f5d57` | WP derivative (for `-scaled` DB `#2975`) |
| 29 | `2026/07/working-hothouse-768x512.jpg` | `jpg` | 139,760 | `2026` | `9a75eb3bb55aec8d05ead6da5524d33298ffb1a6fd5dafd9887b5d00827de792` | WP derivative (for `-scaled` DB `#2975`) |
| 30 | `2026/07/working-hothouse-scaled-1200x675.jpg` | `jpg` | 227,056 | `2026` | `248649fde34108a1597c49a537c00317183a4d75652c557ad9fa7aa87c07d40a` | WP derivative (`-scaled` + size, DB `#2975`) |
| 31 | `2026/07/working-hothouse-scaled-1200x900.jpg` | `jpg` | 278,809 | `2026` | `25bbf6140bcdf8f27903a2d1e12f872c9e993b83e3badf104e716ad57bdf57f4` | WP derivative (`-scaled` + size, DB `#2975`) |
| 32 | `2026/07/working-hothouse-scaled-1707x1707.jpg` | `jpg` | 533,616 | `2026` | `814806b26cdfe355ff8586adcb85974f474649fe29b16c67e66fc8c55c4f4344` | WP derivative (`-scaled` + size, DB `#2975`) |
| 33 | `2026/07/working-hothouse.jpg` | `jpg` | 12,161,673 | `2026` | `4c0ab32291a1351391d86e3aa589e0452721c79e2600f5a84a1005cbd52acc85` | Ordinary media (12.2 MB unscaled original of `#2975`) |
| 34 | `cfdb7_uploads/index.php` | `php` | 30 | `cfdb7_uploads` | `2890a3d90b18f597507d9d2f486f1b3ad2d6df980f360ea3f29286c8d14f080f` | Plugin-generated file (CF7 DB Addon guard) |
| 35 | `rank-math/rank_math_07c4a7c1612f6bf6661e0fbf4d4a551a.xml` | `xml` | 34,628 | `rank-math` | `8f516b0ae0031b9b2d272bebdd366a657bd982df3afba133c30ab139923137df` | Plugin-generated file (Rank Math sitemap cache) |
| 36 | `rank-math/rank_math_13c2ad267c7ad952ac130d33a55be711.xml` | `xml` | 896 | `rank-math` | `3ea7e2d97531770e3fae144030392dbb13f509f829e0a37a7d5ca8b404d14fb0` | Plugin-generated file (Rank Math sitemap cache) |
| 37 | `rank-math/rank_math_429ddf9b556e1d575d1f314548c875f5.xml` | `xml` | 5,423 | `rank-math` | `3e39c242f1af529eb93774ee332d19ad4a76f2fc7fe6b8f188751d370e560677` | Plugin-generated file (Rank Math sitemap cache) |
| 38 | `rank-math/rank_math_540844ab3c7a009cbb65b5ab8526a9c5.xml` | `xml` | 1,315 | `rank-math` | `f9fa894cf3bda4d7311f4a66c38317757ed5cbcf1aacc92597c5647a7bf400db` | Plugin-generated file (Rank Math sitemap cache) |
| 39 | `rank-math/rank_math_78dd2afd30b4acd29aadd5c32644edd0.xml` | `xml` | 30,200 | `rank-math` | `6824eef895a4937bb456725b4186461650ea849c9a0369a92802356147ec8ec9` | Plugin-generated file (Rank Math sitemap cache) |
| 40 | `rank-math/rank_math_da9af5ec19317e3402eed73422053ecd.xml` | `xml` | 1,029 | `rank-math` | `4105c0dd4b928d161fa2817b36f65a23dba4bf43f2a1522ef643277e7fcf1283` | Plugin-generated file (Rank Math sitemap cache) |
| 41 | `wpcf7_captcha/.htaccess` | `htaccess` | 344 | `wpcf7_captcha` | `f612bff4f015796466fee03c2e7c64dc6b4ec08da489f24ea1ecb1fa60d95657` | Plugin-generated file (CF7 CAPTCHA Apache rule) |
| 42 | `wpcf7_uploads/.htaccess` | `htaccess` | 152 | `wpcf7_uploads` | `48c83167798f3f8e99b78da79a11aa2aeaf28ccab401cc61a5d6bda54ede9607` | Plugin-generated file (CF7 uploads deny rule) |
| 43 | `wpcode/cache/docs.json` | `json` | 7,717 | `wpcode` | `34ffe61336688572177dba89c65ece922f3b82bce74ac528289a49b74a5104f3` | Plugin-generated file (WPCode cache) |
| 44 | `wpcode/cache/index.html` | `html` | 0 | `wpcode` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | Plugin-generated file (WPCode empty guard) |
| 45 | `wpcode/cache/library/index.html` | `html` | 0 | `wpcode` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | Plugin-generated file (WPCode empty guard) |
| 46 | `wpcode/cache/library/snippets.json` | `json` | 48,832 | `wpcode` | `839cf09755a6a560855b77ce5f22b96397b0c27b6accf45b84641c2c2aa91eaa` | Plugin-generated file (WPCode library cache) |
| 47 | `wpcode/index.html` | `html` | 0 | `wpcode` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | Plugin-generated file (WPCode empty guard) |

---

## 3. Duplicate SHA-256 Groups (`46` Groups / `52` Extra Copies / `2,238,690` Redundant Bytes)

All `46` duplicate groups involve **different filenames** (`-1`, `-2`, `-1-1` suffixes created by WordPress when the same image was uploaded multiple times into the same folder — plus 1 zero-byte `wpcode/**/index.html` group in different subdirectories). **`7` groups are primary DB attachments** (spanning `15` separate `wpAttachmentId`s across `2026/01`, `2026/02`, and `2026/08`), **`38` groups are their generated thumbnail derivatives**, and **`1` group is `0`-byte `wpcode` placeholders**.

| # | SHA-256 | Copies | Size Each | Redundant Bytes | Relative Paths (`dbIds` if Primary) |
| ---: | :--- | ---: | ---: | ---: | :--- |
| 1 | `9e9f11ae42eebf05aecee1ed7badfdc94fd9c04092ee344e5b90b762822288b8` | 2 | 40,876 | 40,876 | `2026/01/blog-image5-1-1024x484.webp`, `2026/01/blog-image5-1024x484.webp` |
| 2 | `b3436a0e7133f747d0fa60e8d35a86aef84c704a824b2af523bef565ee30e42d` | 2 | 51,494 | 51,494 | `2026/01/blog-image5-1-1200x675.webp`, `2026/01/blog-image5-1200x675.webp` |
| 3 | `28b7c097bb52544866814aae696a41888a235d752ee0c5d86c0e909dfd99cb38` | 2 | 51,612 | 51,612 | `2026/01/blog-image5-1-1200x720.webp`, `2026/01/blog-image5-1200x720.webp` |
| 4 | `de6140fea82976ff9c033e9a989c0cb850b3256d78ebee2a7b7868bc3f10beaa` | 2 | 54,430 | 54,430 | `2026/01/blog-image5-1-1200x900.webp`, `2026/01/blog-image5-1200x900.webp` |
| 5 | `fae9fac8f9eee338e9ae787f2e859e6b13908af19afe2ebb075641922f9a0730` | 2 | 5,630 | 5,630 | `2026/01/blog-image5-1-150x150.webp`, `2026/01/blog-image5-150x150.webp` |
| 6 | `463ffc659d5a6f6b594e359a7953b945c86417d486f46dc072c9a9054630b5e8` | 2 | 9,204 | 9,204 | `2026/01/blog-image5-1-300x142.webp`, `2026/01/blog-image5-300x142.webp` |
| 7 | `24b3c182591ae58c575ba43341b56326aa4822e69c9dc8aa7891c01050690ea4` | 2 | 26,972 | 26,972 | `2026/01/blog-image5-1-567x567.webp`, `2026/01/blog-image5-567x567.webp` |
| 8 | `5d82799ee61b97db7dc2b94a874849d1136031fef15fc9d2fd8a745ae3d583d9` | 2 | 29,900 | 29,900 | `2026/01/blog-image5-1-768x363.webp`, `2026/01/blog-image5-768x363.webp` |
| 9 | `0fad60b048488a5ef361e7c8dcf22af1199ea244d97321770f8e69d8a2aab143` | 2 | 24,744 | 24,744 | `2026/01/blog-image5-1.webp` (**#309**), `2026/01/blog-image5.webp` (**#285**) |
| 10 | `4ea9be7f9faf47ba0bf6e00fb69a8cd34e61a14b358c7a622275896ac3452a9e` | 2 | 120,706 | 120,706 | `2026/01/group-young-people-...-1-1-1024x683.jpg`, `...-1-1024x683.jpg` |
| 11 | `106404e44526db9a8ccfbca31a7abbaa5cb05cbe2f6f20ed95485eea5044fec7` | 2 | 131,483 | 131,483 | `2026/01/group-young-people-...-1-1-1200x675.jpg`, `...-1-1200x675.jpg` |
| 12 | `3453d8ed92c9e2508cfc36637fb76d8f69669c6ec2d2c8fcec5560ea9b4901a5` | 2 | 167,749 | 167,749 | `2026/01/group-young-people-...-1-1-1200x900.jpg`, `...-1-1200x900.jpg` |
| 13 | `6f846ec96c464e08e392edc201d93a24ae324fc951b49feb7e61e5394d31c90b` | 2 | 8,426 | 8,426 | `2026/01/group-young-people-...-1-1-150x150.jpg`, `...-1-150x150.jpg` |
| 14 | `6e14bd3d8e6ca12545e5d47ef964f00e24057bd9e26afdc707aa260387a09710` | 2 | 17,841 | 17,841 | `2026/01/group-young-people-...-1-1-300x200.jpg`, `...-1-300x200.jpg` |
| 15 | `a28e7531cb20ea54d7c8cef5820e84dd70440366b7192d95b75743a5ee0f4c9c` | 2 | 77,932 | 77,932 | `2026/01/group-young-people-...-1-1-768x513.jpg`, `...-1-768x513.jpg` |
| 16 | `858f47be3639790512c3ba08dbdfd832244f00d8af30b075a076639d4c504b70` | 2 | 139,033 | 139,033 | `2026/01/group-young-people-...-1-1-967x967.jpg`, `...-1-967x967.jpg` |
| 17 | `ac903c80a4c871aaaf8df11c25012cbca5f4ced51e67263f89812cb58f73e550` | 2 | 86,335 | 86,335 | `2026/01/group-young-people-doing-experiments-robotics-laboratory-girls-protective-glasses-1-1.jpg` (**#828**), `...-1.jpg` (**#736**) |
| 18 | `9cf01a61992a4193fc92095dab11875e31a41531519bedfad7c8666de686e727` | 2 | 18,514 | 18,514 | `2026/01/image-6-1-1024x478.webp`, `2026/01/image-6-2-1024x478.webp` |
| 19 | `a7bd746d7c1198e658e323fe326c7cdf0a0f2083547f508d9d68d8a893144ee6` | 2 | 4,026 | 4,026 | `2026/01/image-6-1-150x150.webp`, `2026/01/image-6-2-150x150.webp` |
| 20 | `074a79379bb957c74c04238ba69c9e1f8b23929c37590baaf96ec2ae5c26688b` | 2 | 5,156 | 5,156 | `2026/01/image-6-1-300x140.webp`, `2026/01/image-6-2-300x140.webp` |
| 21 | `8394cc46f9c9db66883e85d95a1988e9ea8afe2969850b6362718e256f31ca26` | 2 | 13,742 | 13,742 | `2026/01/image-6-1-768x358.webp`, `2026/01/image-6-2-768x358.webp` |
| 22 | `a427fd600f4926d333ba6cd5909ae211111ea1afcc6ae64374c7d3d0b31075bd` | 2 | 11,734 | 11,734 | `2026/01/image-6-1.webp` (**#322**), `2026/01/image-6-2.webp` (**#324**) |
| 23 | `7416d90db79ccca220ea4bc9b50fca8f9605c772c1200d292c356a33c082f338` | 2 | 65,305 | 65,305 | `2026/01/PhD-in-Forensic-Science-in-India-1-1024x577.jpg`, `...-1024x577.jpg` |
| 24 | `186bc8ad3fb45f579f01e2be44bd9fa1a4ac89631c7800d4917f96877fd65d60` | 2 | 8,548 | 8,548 | `2026/01/PhD-in-Forensic-Science-in-India-1-150x150.jpg`, `...-150x150.jpg` |
| 25 | `4522bca7ef8e61490d478175068bf60d33e254d86776c209ad5bbf632b6c7af5` | 2 | 14,009 | 14,009 | `2026/01/PhD-in-Forensic-Science-in-India-1-300x169.jpg`, `...-300x169.jpg` |
| 26 | `8f9c45a38778078006e568be23fca38e9af7ee81835913c228a4dd658fd618b8` | 2 | 44,296 | 44,296 | `2026/01/PhD-in-Forensic-Science-in-India-1-768x433.jpg`, `...-768x433.jpg` |
| 27 | `4a8d03a25a60ab49567501c703c049422818ba54e3039c6fad4e06d4df57cd0c` | 2 | 84,974 | 84,974 | `2026/01/PhD-in-Forensic-Science-in-India-1.jpg` (**#836**), `...India.jpg` (**#835**) |
| 28 | `37889b8c3206ffa8c0a1482ed31bba3bc9e8c6f8342bc2b71b91fa48a6987989` | 2 | 56,890 | 56,890 | `2026/01/WhatsApp-Image-2026-02-14-at-9.56.15-AM-1-1024x577.jpeg`, `...-1024x577.jpeg` |
| 29 | `f8e47cf5e48775eb50833bf98c1e3500123fefd36eb85476761becfa73e1a4cf` | 2 | 4,132 | 4,132 | `2026/01/WhatsApp-Image-2026-02-14-at-9.56.15-AM-1-150x150.jpeg`, `...-150x150.jpeg` |
| 30 | `be229f3e8e119a84cbb12daa606d3efe02e8f22ea5bbab7593240583eacbd629` | 2 | 9,779 | 9,779 | `2026/01/WhatsApp-Image-2026-02-14-at-9.56.15-AM-1-300x169.jpeg`, `...-300x169.jpeg` |
| 31 | `2521567eee50cbf4aa33bb8bb88422c6a50225c19b0af0a681cb26fc3c64d728` | 2 | 36,873 | 36,873 | `2026/01/WhatsApp-Image-2026-02-14-at-9.56.15-AM-1-768x433.jpeg`, `...-768x433.jpeg` |
| 32 | `cb9e3b3b644258492aa2e3b3c4df4f45d3a6f55db73d5cc3c26e3bb5c3b2c9fa` | 2 | 75,303 | 75,303 | `2026/01/WhatsApp-Image-2026-02-14-at-9.56.15-AM-1.jpeg` (**#1065**), `...AM.jpeg` (**#1063**) |
| 33 | `6f604f82e3e54306494c1fd627b6cda71a8ae4acee48380b6f8e306d05cec7a7` | 2 | 49,838 | 49,838 | `2026/02/Best-University-for-Agriculture-Studies-in-Delhi--1024x546.webp`, `...-1-1-1024x546.webp` |
| 34 | `dcc20d69171720892d9615bdbde484ad8616fbf6b8d95ca7b7339ad2d3bca40a` | 2 | 14,562 | 14,562 | `2026/02/Best-University-for-Agriculture-Studies-in-Delhi--150x150.webp`, `...-1-1-150x150.webp` |
| 35 | `8902a432c534629e8cf4f0e38ed3612cfc03e123a2871be55ba11d6f3fcf9564` | 2 | 18,646 | 18,646 | `2026/02/Best-University-for-Agriculture-Studies-in-Delhi--300x160.webp`, `...-1-1-300x160.webp` |
| 36 | `999b8f0abdb82a68762b3ee727a8cc6a2e0b0e0e17d07b7ab63cf8b76fbe9fdf` | 2 | 38,108 | 38,108 | `2026/02/Best-University-for-Agriculture-Studies-in-Delhi--768x409.webp`, `...-1-1-768x409.webp` |
| 37 | `4c6064fe387aa6fb44b7f20eaa98877328333782134d5c222f5b86c4548ba949` | 2 | 54,428 | 54,428 | `2026/02/Best-University-for-Agriculture-Studies-in-Delhi-.webp` (**#980**), `...-1-1.webp` (**#981**) |
| 38 | `8e62ff61df070d3fed50b17f7339b5b842fac2f40e333317485c6e7b77a9b08c` | 3 | 51,192 | 102,384 | `2026/08/bed-med-1-1024x541.webp`, `...-1024x541.webp`, `...-2-1024x541.webp` |
| 39 | `6b7393dc3d3c47963f93f5e7cce9638c4489f9ec50be300b9391aac0e22b5093` | 2 | 70,270 | 70,270 | `2026/08/bed-med-1-1200x675.webp`, `2026/08/bed-med-2-1200x675.webp` |
| 40 | `326849246f8b2976224302d128ebdac2c57aa0517850b250d1e58ff7d2413439` | 2 | 74,146 | 74,146 | `2026/08/bed-med-1-1200x900.webp`, `2026/08/bed-med-2-1200x900.webp` |
| 41 | `5db9af89e3ed4ba65c3acacab052f0a27223efada36c5583c231e0e904f83f1f` | 3 | 3,396 | 6,792 | `2026/08/bed-med-1-150x150.webp`, `...-150x150.webp`, `...-2-150x150.webp` |
| 42 | `5ed67e2c04a58a2fe6e9aa4c488940b8c78c983c1075fa9196ada23b3b7d753b` | 3 | 9,268 | 18,536 | `2026/08/bed-med-1-300x158.webp`, `...-2-300x158.webp`, `...-300x158.webp` |
| 43 | `d246b5ef3bc5fdfc890c1842d695f16b154ead163791f92eaf00bc33ba119ac7` | 2 | 39,712 | 39,712 | `2026/08/bed-med-1-752x752.webp`, `2026/08/bed-med-2-752x752.webp` |
| 44 | `b130ef1406ffeaa954273d2bca20c27f4a9aaf1a0dcc753acfd94b148311db9f` | 3 | 34,894 | 69,788 | `2026/08/bed-med-1-768x406.webp`, `...-2-768x406.webp`, `...-768x406.webp` |
| 45 | `a5ea157f61a101b9e306c12e926edb5e7dbe7a062a5fee8ddf6c382f7dc3442a` | 3 | 91,916 | 183,832 | `2026/08/bed-med-1.webp` (**#3020**), `2026/08/bed-med-2.webp` (**#3021**), `2026/08/bed-med.webp` (**#3019**) |
| 46 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | 3 | 0 | 0 | `wpcode/cache/index.html`, `wpcode/cache/library/index.html`, `wpcode/index.html` |

**Implication:** All `7` duplicate primary groups correspond to **distinct WordPress `wpAttachmentId` records** (`#285`/`#309`, `#736`/`#828`, `#322`/`#324`, `#835`/`#836`, `#1063`/`#1065`, `#980`/`#981`, `#3019`/`#3020`/`#3021`) used by different posts (`#280`/`#307`, `#735`/`#827`, `#591`/`#631`, `#2989`/`#2999`/`#3011`). **Never auto-delete duplicate files**, as removing one path would break `BlogMedia.storageKey` or `BlogPost.featuredMediaId`.

---

## 4. Unexpected & High-Risk Files (`14` Flagged / `3` High-Risk)

| # | Relative Path | Ext | Size (Bytes) | High-Risk? | Scanner / Plain-Text Verification |
| ---: | :--- | :--- | ---: | :---: | :--- |
| 1 | `cfdb7_uploads/index.php` | `php` | 30 | **YES** | **Plain-text read:** `<?php \n\t // Silence is golden.` — Standard Contact Form 7 DB plugin directory-browsing guard (not executed; not malware). |
| 2 | `wpcf7_captcha/.htaccess` | `htaccess` | 344 | **YES** | **Plain-text read:** Standard Apache `Require all denied` / `FilesMatch "\.(jpe?g\|gif\|png)$"` rule created by CF7 CAPTCHA. |
| 3 | `wpcf7_uploads/.htaccess` | `htaccess` | 152 | **YES** | **Plain-text read:** Standard Apache `Require all denied` / `Deny from all` rule created by Contact Form 7 uploads. |
| 4 | `rank-math/rank_math_07c4a7c1612f6bf6661e0fbf4d4a551a.xml` | `xml` | 34,628 | No | Rank Math SEO sitemap cache XML |
| 5 | `rank-math/rank_math_13c2ad267c7ad952ac130d33a55be711.xml` | `xml` | 896 | No | Rank Math SEO sitemap cache XML |
| 6 | `rank-math/rank_math_429ddf9b556e1d575d1f314548c875f5.xml` | `xml` | 5,423 | No | Rank Math SEO sitemap cache XML |
| 7 | `rank-math/rank_math_540844ab3c7a009cbb65b5ab8526a9c5.xml` | `xml` | 1,315 | No | Rank Math SEO sitemap cache XML |
| 8 | `rank-math/rank_math_78dd2afd30b4acd29aadd5c32644edd0.xml` | `xml` | 30,200 | No | Rank Math SEO sitemap cache XML |
| 9 | `rank-math/rank_math_da9af5ec19317e3402eed73422053ecd.xml` | `xml` | 1,029 | No | Rank Math SEO sitemap cache XML |
| 10 | `wpcode/cache/docs.json` | `json` | 7,717 | No | WPCode plugin documentation cache |
| 11 | `wpcode/cache/index.html` | `html` | 0 | No | Empty directory-listing guard |
| 12 | `wpcode/cache/library/index.html` | `html` | 0 | No | Empty directory-listing guard |
| 13 | `wpcode/cache/library/snippets.json` | `json` | 48,832 | No | WPCode plugin snippet library cache |
| 14 | `wpcode/index.html` | `html` | 0 | No | Empty directory-listing guard |

---

## 5. Attachment Coverage Reconciliation

1. **Why `428 / 439` matched:** Every file in `2022/`, `2023/`, `2025/`, and `2026/` was matched by exact lowercase `_wp_attached_file` path against disk (with `2,895` standard WordPress size derivatives also matching their primary upload).
2. **Why `11` attachments are missing:**
   - **8 (`592`, `624`, `638`, `644`, `651`, `654`, `665`, `670`)** are real missing files **on Installation A**, because they were uploaded to **Installation B (`blog.geetauniversity.edu.in`)** during January 2026 while sharing the DB.
   - **3 (`2386`, `2387`, `2388`)** are real missing files in `2026/06/` under `geetauniversity.edu.in/blog` (note `#2370` appears to have `Best-Quantum-Computing-degree-in-Delhi-NCR-Benefits-Career-Options.webp` without `-1` on disk instead of `2386`/`2387`).
3. **Do orphaned files match missing attachments under alternate names?**
   - **No (`0` of `11`)** correspond to any of the `47` orphans.
   - **`30` of the `47` orphans** belong directly to existing `-scaled` DB attachments (`#65`, `#710`, `#2975`), caused solely by a suffix-stripping quirk in `media-inventory-core.ts`.
4. **Duplicates across separate attachments:** Yes — `7` distinct image contents are referenced by `15` separate DB attachment IDs (`#285`/`#309`, `#736`/`#828`, `#322`/`#324`, `#835`/`#836`, `#1063`/`#1065`, `#980`/`#981`, `#3019`/`#3020`/`#3021`). Keep all `BlogMedia` rows pointing to valid disk paths without deleting copies.

---

## 6. Final Classification & Migration Blockers

| Category | Items (Count) | Classification | Action |
| :--- | ---: | :--- | :--- |
| Matched DB primaries + valid derivatives | **428** primaries (+ `2,895` derivatives) | **Ready for migration** | Copy to Next.js media storage, populate `BlogMedia` (`copyStatus = COPIED`, SHA-256, bytes). |
| Unscaled originals & `-scaled` derivatives of `#65`, `#710`, `#2975` | **30** files (`2025/09/*`, `2026/01/medium-shot*`, `2026/07/working-hothouse*`) | **Ready for migration** *(fix scanner rule)* | Associate cleanly with DB `#65`, `#710`, `#2975` (preserve/archive original unscaled JPGs cleanly; they are NOT orphans). |
| Duplicate SHA-256 primary/derivative sets | **45** image groups (`95` files, `15` DB IDs) | **Ready for migration** | Preserve all paths mapped in DB (do not delete files referenced by `BlogMedia`). |
| Missing `blog.geetauniversity.edu.in` attachments (`592`..`670`) | **8** DB attachments | **Potentially recoverable** | Scan/extract Installation B's backup archive (`wp_b_uploads_*.tar.gz`, ~24 MB) to recover original files and verify whether any live `_thumbnail_id` still points to them. |
| Missing `2026/06/` attachments (`2386`, `2387`, `2388`) & `PhD-in-Management-3-*.webp` | **3** DB attachments + **3** orphan derivatives | **Needs investigation** | Verify in read-only SQL whether post `2370` uses those `3` IDs as `_thumbnail_id`, and check whether `PhD-in-Management-3-*.webp` is referenced in any HTML. |
| Plugin/system artifacts (`cfdb7_uploads/index.php`, `rank-math/*.xml`, `wpcf7_*/.htaccess`, `wpcode/**`) | **14** files | **Preserve in backup / exclude from `BlogMedia`** | Do not copy into Next.js public blog media storage; keep safely inside backup archive only. |

### Migration Blockers Before Phase 5 Media Import
1. **Verify `wp_b_uploads` (`blog.geetauniversity.edu.in`):** Confirm whether the `8` missing Jan 2026 attachments (`592`, `624`, `638`, `644`, `651`, `654`, `665`, `670`) exist in Installation B's uploads backup archive, and verify whether any published post's `_thumbnail_id` references any of the `11` missing attachments (`592`..`670`, `2386`..`2388`).
2. **`-scaled` Derivative Matcher Bug:** Update the importer's attachment-to-derivative matcher (do not rely on the unpatched orphan list) so `-scaled` attachments (`#65`, `#710`, `#2975`) correctly recognize their unscaled originals and `-scaled-WxH` / `-WxH` thumbnails.
