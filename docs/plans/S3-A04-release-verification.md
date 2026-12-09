# S3 A04 — G-04 decision and release verification

**2026-12-08 · A04 OPEN · G-04 jpegtran adoption decision is OWNER DECISION RECORDED — DECLINED · A05 ON HOLD.** The owner accepted the emergency-first metadata-only fallback and approved the exact [G-05 scratch request](S3-A04-G05-jpegtran.md). That request remains byte-identical. The [authoritative S3 plan](S3.md#owner-decision--emergency-first-image-orientation-2026-12-08) and [prior implementation and measurement evidence](../progress.md#s3-a04--g-05-qualification-and-linux-runtime-verification-2026-12-08) still apply.

The evidence archive is `S3-A04-G05-and-Laravel-verification.zip`, SHA-256 `447cb6f533b1f7d1f8d28355d427649ed96394ea16c43ccb0585ad23d13a1825`. Filenames below refer to archive entries. Its 25 entries and the analysis counts were checked from the archive during this review. Test counts and timings refer to the recorded executions.

## Windows G-05 environment and artifact

**Windows jpegtran execution: NOT REQUIRED — G-04 ADOPTION DECLINED.** The installer and matrix remain unexecuted. The checks below preserve the historical qualification record. The adopted pipeline retains its Windows HTTP, CI and Linux verification requirements. [Owner disposition](S3.md#owner-decision--windows-jpegtran-execution-no-longer-required-2026-12-08)

| Status | Environment and procedure | Evidence and acceptance criterion |
| --- | --- | --- |
| PASS | Windows 11 Home x64. Recalculated the installer SHA-256 with `Get-FileHash -Algorithm SHA256` and checked its Authenticode certificate with `Get-AuthenticodeSignature`. | The approved digest matched `1f05bc3ed1585e6b12a8b0c24c8c5f07b1f6d90d01b4b709b331bedc9d6e5838`. The signature was valid for Darrell Commander, thumbprint `E5DA53E434C7FB5B4F36FCD3818FDBBA8A4E83C9`. The G-05 request digest is `d1d989b622f78049a4b687a23d2c215c1133b29baddbe0cf5bdf64e69769ec1d`. |
| BLOCKED | Checked the OS edition, Sandbox executables and optional feature, VM manager commands and services, and `wsl.exe --list --verbose`. Virtual Machine Platform was enabled and `vmcompute` was running. The visible WSL environments were Ubuntu and Docker Desktop. | No eligible Windows x64 guest was available. Windows Home lacks Windows Sandbox support. The required setup is a disposable Windows x64 guest with network denied, non-elevated scratch execution, offline read-only access to the verified installer and fixture inputs, and an approved way to export its test logs. The existing Job Object and disk/output controls must be usable in the guest. [Microsoft Windows Sandbox requirements](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/#windows-edition-and-licensing-requirements) |
| NOT REQUIRED — G-04 ADOPTION DECLINED | Windows installer extraction and JPEG fixture execution remain unexecuted. | The historical matrix called for extracted dependency hashes, EXIF orientations 1–8, complete and partial iMCUs, dimensions, decoded pixels, ICC/Adobe markers and EXIF removal. Its controls were eight seconds wall time, four seconds CPU, 256 MiB memory, 10 MiB input/output, 64 KiB diagnostics, negative controls and cleanup. [Exact G-05 procedure](S3-A04-G05-jpegtran.md) |

## G-04 owner decision

**OWNER DECISION RECORDED — DECLINED.** On 2026-12-08 the owner declined production adoption of libjpeg-turbo 3.2.1 `jpegtran` for image orientation processing. The emergency-first metadata-only fallback remains **ACCEPTED**. Remove all EXIF, GPS and Orientation. When qualified correction is unavailable, accept the sanitized original with its compressed data, MIME type, dimensions and color information. Orientation alone must never cause rejection of an otherwise valid emergency image. The prior qualification establishes no general transform rule for the three pixel-exact vertical flips. Existing limits remain unchanged. [Authoritative G-04 owner decision](S3.md#g-04-owner-decision--decline-jpegtran-adoption-2026-12-08)

`-perfect` checks transform geometry in JPEG coefficient space. Independent decoding of the resulting JPEG still applies inverse DCT and, where relevant, chroma upsampling and color conversion. Those operations can produce different values from rotating the original decoded raster, even with all edge blocks included. The matrix tests the resulting pixels directly. The aligned 4:4:4 and grayscale differences show that subsampling alone cannot explain the result. [jpegtran 3.2.1 usage](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/3.2.1/doc/usage.txt) · [Transform implementation](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/3.2.1/src/transupp.c)

| Status | Environment and procedure | Evidence and acceptance criterion |
| --- | --- | --- |
| PASS | Ubuntu WSL amd64. Checked release digests, GPG detached signature and pinned full fingerprint, then inspected the extracted ELF interpreter and dependencies. | `linux-preflight.log`. Package version `3.2.1-20261027`, DEB SHA-256 `21c7af6e505386dda0fa05e9eab5a8d288947f2e09ade8d7a48ff393ed08182d`, signature SHA-256 `eaa401123f13213dc05b50678fd6b8fe58696d55fba2ca0efe3bbd1496c39044`, and `jpegtran` SHA-256 `6378c0ae39d8f03311fdf1ce6e2918892a0d016532c8cd80d8400d936c128afc`. Verified bundled `libjpeg.so.62` SHA-256 `307080704adcf0b645122dd49e69d4fb5e6b963d2ff0506776567c4061a423ec`. Platform libc is the other direct ELF dependency. [Upstream license notices](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/3.2.1/LICENSE.md) |
| FAIL | Ubuntu WSL `jpegtran -perfect -copy icc [transform] -outfile output.jpg input.jpg`, followed by independent Pillow decode and comparison against EXIF-corrected source pixels. | `jpeg-plan.json` and `linux-pixel-proof.jsonl`. Of 59 cases, 13 were exact, 23 exited successfully with changed decoded pixels, 21 rejected partial edges, and two rejected malformed data. The 13 exact cases included ten identities and three orientation-4 vertical flips. All 36 valid successful outputs had expected dimensions and preserved tested ICC and Adobe interpretation with EXIF absent. Exact decoded equality is required independently of those checks. |
| PASS | Ubuntu WSL partial-edge negative controls. Check `-perfect` exit `1` and confirm no candidate was retained. | The 21 rejections matched transform-specific iMCU alignment. The 2,200 × 1,900 orientation-6 case had a partial bottom 16-pixel iMCU. Its orientation-5 transpose was geometrically eligible and failed exact pixel equality. `-trim` discards evidence pixels and was excluded. |
| PASS | Ubuntu WSL malformed negative controls. Check process status and reject output on any nonzero exit. | `malformed-truncated` and `malformed-length` both exited `2`. They produced 17,663 and 17,664 scratch bytes respectively. Neither file was retained as a candidate. |
| PASS | Ubuntu WSL. Replayed four large transforms concurrently and checked negative controls for memory, CPU, wall time, diagnostic bytes, output file limit and network namespace. | `linux-transforms.jsonl`. Four attempts took 85–103 ms, with up to 26,880 KiB RSS per child and 8,136,422 staged input/output bytes per case. Per-case staging was removed. These measurements describe scratch execution. |

### Decoded-pixel failures

Each entry is `EXIF orientation → changed pixels`. Every listed transform returned success and passed the dimension, ICC/Adobe, and EXIF checks in the tested decoder path.

| Fixture | Orientation and changed pixels | Maximum channel difference |
| --- | --- | ---: |
| Aligned RGB 4:4:4 | 2 → 5, 3 → 5, 5 → 1,385, 6 → 1,386, 7 → 1,386, 8 → 1,385 | 3 |
| Aligned RGB 4:2:0 | 2 → 2,080, 3 → 2,080, 5 → 2,274, 6 → 2,293, 7 → 2,293, 8 → 2,274 | 3 |
| Odd progressive RGB 4:2:0 | 5 → 1,930 | 3 |
| Right-partial RGB 4:2:2 | 5 → 1,305, 6 → 1,305 | 3 |
| Bottom-partial RGB 4:2:2 | 2 → 7,172, 5 → 1,383, 8 → 7,749 | 3 |
| CMYK | 5 → 1,565 | 1 |
| YCCK | 5 → 12,923 | 3 |
| Grayscale | 5 → 412 | 1 |
| Grayscale with ICC | 5 → 412 | 1 |
| Large partial RGB 4:2:0 | 5 → 560,398 | 3 |

## Final ingress verification

**BLOCKED on the final configuration.** No eligible final deployment artifact, effective Nginx virtual host, PHP-FPM pool, or authorized equivalent target was available. The repository and the confirmed remote `main` tree had no final ingress configuration at the inspected paths. A read-only recheck found neither `/etc/nginx/nginx.conf` nor `/etc/php/8.4/fpm/php-fpm.conf` in the local Ubuntu environment. The scratch services were stopped during the prior review. The Q2 settings are an acceptance baseline in the plan. The evidence below comes from scratch Linux Nginx `1.24.0-2ubuntu7.21` and PHP-FPM `8.4.28` using `linux-laravel-http.py`, `linux-laravel-http.php` and `linux-http-provision.jsonl`. These used synthetic routes and fixtures.

| Acceptance item and procedure | Scratch status and evidence | Final status |
| --- | --- | --- |
| Inspect effective location cap and send fixed-length multipart at 264,241,152 bytes | **PASS.** `client_max_body_size 252m`. Five 50 MiB parts plus multipart envelope returned 200. `linux-http-results.jsonl` | **BLOCKED** |
| Repeat at the exact cap with `Transfer-Encoding: chunked` | **PASS.** HTTP 200 and five parts. `linux-http-results.jsonl` | **BLOCKED** |
| Declare a fixed body of 264,241,153 bytes and withhold it. Send the same byte total as chunked data | **PASS** with edge handler. Both forms returned 413. Fixed headers-only returned in 0–2 ms on the recorded run. `linux-http-results.jsonl` | **BLOCKED** |
| Exercise normal FastCGI multipart intake and a FastCGI error-page handoff | **PASS** normal intake through FPM and Laravel. **FAIL** for the first FastCGI-only handler with a headers-only oversized request. The connection closed without a response. The successful scratch variant renders the response at the edge. `linux-http-first-attempt.jsonl`, `linux-http-results.jsonl` | **BLOCKED** |
| Check JSON `payload_too_large`, English/Arabic text, language header and request-ID correlation | **PASS** for explicit `en` and `ar` client headers. Matching edge-generated `X-Request-Id` and JSON `request_id` on 413 and corresponding 422 checks. The spoofed client ID was rejected. Weighted multilingual input was **NOT RUN**. `linux-http-results.jsonl` | **BLOCKED** |
| Inspect FPM resource configuration. Test part ceiling, file count, concurrency and cleanup | **PASS.** `post_max_size=253M`, `upload_max_filesize=51M`, `memory_limit=256M`, `max_file_uploads=6`. Six-file and seven-file inputs returned 422 under the five-attachment rule. A part above 51 MiB returned field-level 422. Concurrent cap-sized requests and interrupted upload cleanup passed. `linux-http-provision.jsonl`, `linux-http-results.jsonl` | **BLOCKED** |

After the final configuration and verification target are supplied, capture the effective route and pool settings and their revision or artifact hashes. The operator can use `nginx -T` and `php-fpm8.4 -tt` and share the relevant redacted excerpts. Check all fronting proxies, the Nginx location and error handler, FastCGI forwarding and trusted request IDs, and the *effective FPM pool* values. Replay the cases above on the approved final-config environment using the same synthetic requests and omit any unrelated production traffic. Capture status, body, language, header/body request ID, upstream handoff and cleanup evidence. Compare final results against the table and record any missing parity, including negotiation cases supported by the final clients. [Nginx request body limits](https://nginx.org/en/docs/http/ngx_http_core_module.html#client_max_body_size) · [FastCGI request body forwarding](https://nginx.org/en/docs/http/ngx_http_fastcgi_module.html#fastcgi_pass_request_body)

## Release verification procedure

**Candidate commit SHA: unassigned.** The inspected worktree is based on `14bb589c37b368eb7277de1346c96416879767d1` and contains uncommitted A03 and A04 work. The live and cached `origin/main` were five commits ahead at review time. See the [incoming review](#incoming-commits-and-synchronization-plan). The base SHA identifies the checkout, while the local logs describe an unpublished worktree. Candidate-specific verification is **NOT RUN**.

1. When the owner authorizes candidate creation, review the exact Track A file list and reconcile upstream `main` using the repository's sync rules. Preserve unrelated local work. Verify the candidate excludes `.codex/hooks.json`, Track B, unapproved contracts, generated files, deployment configuration and CI changes. Use an explicit file list. Record the reconciled base and full candidate SHA from `git rev-parse HEAD`. Inspect `git diff --name-status <reconciled-base>..<candidate-sha>`. [Git and track rules](../../CLAUDE.md#12-developer-tracks--parallel-work-on-main)
2. Run the gates in the table on that exact candidate. Use an isolated checkout with the frozen lockfiles, the repository PHP and Node toolchains, and a disposable `_test` PostgreSQL 18 and PostGIS 3.7 database. For candidate migrations run `php artisan migrate:fresh --drop-types --force --no-interaction` from `apps/api` only after confirming the disposable `_test` target. Archive command exit statuses, counts, logs and artifact hashes. Repeat affected checks if the candidate SHA changes.
3. After publication is explicitly authorized, record the pushed `origin/main` revision and locate the run from that push. `ci.yml` runs on a push to `main` and supports a separately authorized manual dispatch. Check the workflow run's `headSha` plus all four expected jobs. Record run ID, URL, event, timestamp, outcome and job results. Pending, failed, missing, skipped, or mismatched-SHA evidence leaves the release gate open. [CI workflow](../../.github/workflows/ci.yml#L1)

| Criterion | Prior status, environment and evidence | Exact candidate procedure |
| --- | --- | --- |
| Full Laravel regression and contract/architecture/privacy tests | **PASS**, prior Windows worktree, 533 Pest tests / 4,046 assertions. Linux focused 39 / 296. `pest-full.log`, `pest-linux-focused.log` | `pnpm test:api`. Also replay focused Reporting tests and the A04 fixture harnesses with the approved pinned runtime. |
| PHP formatting and static analysis | **PASS**, prior Windows worktree. `lint-api-final.log` | `pnpm lint:api` |
| OpenAPI lint and generated types | **PASS**, prior Windows worktree, 12 existing OpenAPI warnings and byte-identical generated output SHA-256 `fef811586af521281874cf31c4f5d9a7e5d320bdf54bbaeb2bc59f276f99c3c6`. `generated.log` and prior progress | `pnpm openapi:lint`. For a read-only comparison, `pnpm --filter @istigaba/api-types exec openapi-typescript ../../docs/api/openapi.yaml -o "$scratch/openapi.d.ts"` with an absolute private scratch directory, followed by `cmp` against `packages/api-types/src/openapi.d.ts` from the repository root. The clean CI checkout runs `pnpm api-types:check`. |
| DB schema and requirement traceability | **PASS**, prior Windows worktree, 19 tables and eight enums. `schema-drift.log` and prior progress | `pnpm schema:drift` and `pnpm traceability` |
| Security audits | **PASS** for prior Laravel dependency audit, no advisories or abandoned packages. `composer-audit.log`. **NOT RUN** on this exact release candidate for all audits | `composer --working-dir=apps/api audit --format=json`, `pnpm audit --audit-level high`, `pip-audit -r requirements.lock` from `apps/ai-service` and verified Gitleaks 8.30.1 with `gitleaks git --config .gitleaks.toml --redact --exit-code 1 .` on the candidate's full-history checkout. Use the existing workflow's checksum and ignore rules. |
| Remaining JS and AI workflow checks | **NOT RUN** for the candidate | Match `ci.yml`: JS lint, typecheck, workspace tests, generated tokens, web builds and mobile bundles. AI lint, format, typecheck, pytest and snapshot drift. |
| Remote CI | **NOT RUN**, candidate publication has not been authorized | Require Secret scan, JS, API, and AI jobs to succeed on the pushed candidate SHA. Use the commands below for evidence review. |

```sh
gh run list --workflow ci.yml --branch main --commit "$candidate" --event push --json databaseId,headSha,status,conclusion,url
gh run view "$run_id" --json headSha,event,status,conclusion,url,jobs
```

## Owner decisions and release checklist

- [x] G-05 scratch scope approved and pinned artifacts verified. Linux matrix complete.
- [x] Recorded Windows jpegtran execution as **NOT REQUIRED — G-04 ADOPTION DECLINED**. The installer and fixture matrix remain unexecuted.
- [x] G-04 formal decision recorded. The owner declined `jpegtran` production adoption and retained the accepted emergency-first metadata-only fallback. [Authoritative G-04 owner decision](S3.md#g-04-owner-decision--decline-jpegtran-adoption-2026-12-08)
- [ ] Verify the adopted audio/video path in the required Windows HTTP environment.
- [ ] Supply the final ingress configuration and approved verification target. Verify ingress and Linux worker isolation against Q2.
- [ ] Authorize candidate creation with an explicit A03/A04 allowlist. Authorize the fast-forward push separately against the verified candidate SHA. Any manual dispatch requires explicit authorization.
- [ ] Attach the release-candidate gate evidence and green remote CI for the matching published SHA. Record the remaining mandatory A04 dispositions before marking A04 closed.

## Incoming commits and synchronization plan

The advertised `origin/main` and cached ref both resolved to `fdbc332846ac19f6b5b5a3166dfad996633f61fe` on 2026-12-08. Local HEAD `14bb589c37b368eb7277de1346c96416879767d1` is its ancestor. The range contains 23 incoming paths with zero overlap against the 40 tracked or untracked paths currently changed locally. The incoming range leaves the API, shared packages, protected contracts, lockfiles, CI and ingress untouched.

| Incoming commit | Impact on A04 |
| --- | --- |
| `5c74d31e92840ff11e8118c77072c540b99f0528` | Adds the Citizen regression for the localized form-level 413, one submission attempt and no navigation. It supports client compatibility and supplies no real ingress evidence. |
| `85d41f41d7b456dab326d11758502b5d9b386af4` | Makes Citizen use finalized-file duration when available, enforce the exact 60,000 ms boundary and stop recording at 59,000 ms to leave finalization headroom. Laravel's decoded duration remains authoritative. |
| `48622ee5834a1dc2a56477412868ee8af83b05d1` | Records Track B's A02 contract compatibility and voice-note emulator evidence. The record leaves real Laravel and M1 acceptance open. |
| `632f8bac0673952438293fe48ff7c8e6075b331f` | Keeps field reference and coordinate display legible in RTL. The change is confined to Field display and tests. |
| `fdbc332846ac19f6b5b5a3166dfad996633f61fe` | Adds the approved S8 mobile plan, with no S3 runtime changes. |

After authorization, capture and hash the intended tracked and new files, then use a clean isolated checkout based on refreshed `origin/main`. Keep the existing dirty checkout in place. Review the exact allowlist and separate A03 JSON creation from A04 media and release documentation. Split overlapping locale files by hunk and preserve the original G-05 request byte-for-byte as a documented prerequisite. Check again for overlaps after sync. In the isolated candidate, follow the repository's pre-push rebase rule and rerun affected gates after any incoming changes. Stop on unexpected conflicts, protected-file changes or test failures. Publication is a normal fast-forward update of `origin/main` once the owner authorizes the exact candidate. [Track and Git rules](../../CLAUDE.md#12-developer-tracks--parallel-work-on-main)

## Remaining runtime acceptance

- **Final ingress and Linux worker — BLOCKED.** Supply the effective fronting proxy, Nginx route and PHP-FPM pool configuration plus an authorized production-equivalent target. Confirm that early fixed-length 413 handling, chunked limits, localization and trusted request IDs work with the final chain. Verify the pinned FFprobe bundle and loaded shared libraries from a verified location whose bundle and parent paths are read-only to the worker. Run the worker under the final service account and repeat process-isolation, resource, concurrency and temporary-file cleanup checks. [Ingress matrix](#final-ingress-verification) · [Pinned FFprobe provenance](../progress.md#s3-a04--approved-candidate-qualification-2026-12-08)
- **Windows HTTP audio/video acceptance — OPEN.** The Laravel probe currently requires Linux and POSIX. The earlier Windows FFprobe scratch matrix, Windows image/HTTP checks and Linux Laravel audio/video runs each cover different parts of the acceptance matrix. Verify the adopted audio/video path from the required Windows HTTP environment with the approved isolated worker. Native Windows Laravel audio/video remains unavailable in this implementation. [Probe provisioning checks](../../apps/api/app/Modules/Reporting/Services/Media/ReportMediaProbe.php#L43) · [A04 acceptance](S3.md#L389)
- **Candidate checks and CI — NOT RUN.** The release table records prior worktree results. Include both mobile app typechecks and affected Citizen report/voice-note and Field mission/location tests on the reconciled candidate. Capture all four CI jobs on the exact published SHA before closing A04. Multipart report persistence is part of A05. [Release verification procedure](#release-verification-procedure)

## Publication approval request

Please authorize creation of an isolated release candidate for the existing Track A A03 JSON endpoint and A04 media and verification work. Approve the exact file and hunk list before staging the two focused commits. Once mandatory pre-publication runtime and candidate gates pass, review and approve the resulting candidate SHA and its fast-forward push to `origin/main`. The existing push-triggered CI will supply the matching run. Deployment and A05 remain outside this request.

## Local A04 delivery checklist (2026-12-09)

| Check | Local result |
| --- | --- |
| Existing disposable WSL2 replica | **BLOCKED.** `Istigaba-A04-Noble-20261208` returned `Wsl/Service/CreateInstance/HCS_E_CONNECTION_TIMEOUT` for a minimal command and after a distro-scoped terminate and retry. No packages or services were provisioned. Reuse the registered replica after a normal host restart. |
| Runtime sources | Use Ubuntu Noble for Nginx and Redis, the maintained DEB.SURY.ORG Noble archive for PHP 8.4, and PGDG Noble for PostgreSQL 18 and PostGIS 3.7. Signed metadata verified PHP 8.4.28-3+debsuryorg24.04.1+1 for FPM and core extensions against fingerprint `15058500A0235D97F5D10063B188E2B695BD4743`. Redis 7.0.15, PostgreSQL 18.7 and PostGIS 3.7.0 were resolved from signed metadata in Stage A. Record the actual direct versions and sources after APT provisioning. Use the previously pinned FFprobe 9.1 bundle. No extra image package is needed. [PHP repository setup](https://packages.sury.org/php/README.txt) |
| Image safety and fidelity | **PASS on Windows.** The existing sanitizer accepted 27 of 43 fixtures and rejected 16. Independent Pillow comparison of all accepted outputs confirmed pixel, alpha, ICC, dimension, MIME and color interpretation preservation with no EXIF or XMP. Pest separately checked all eight EXIF orientations and unchanged JPEG scan bytes. ExifTool alone returned success on 13 inputs rejected by the existing validator, including APNG, animated WebP and bad container boundaries. |
| Local sequential HTTP limits | **PASS in the Windows loopback fixture** using Nginx 1.25.2 and PHP CGI 8.4.22. Fixed and chunked 252 MiB requests reached the Laravel harness. Cap plus one byte returned localized, correlated 413 in English and Arabic. Invalid image, six and seven files, and a file over the PHP ceiling returned 422. Final temp usage was zero. Peak combined buffering was 526,385,152 bytes. HTTP success here covers fixture intake and image preparation. |
| Real local Linux worker | **BLOCKED by the replica launch.** Once it boots, start only loopback services, run Nginx and FPM at 252 MiB / 51M / 253M / 256M / 6, and replay image and audio/video fixtures as the FPM worker. Check exact 59.999 / 60.000 / 60.001 s duration boundaries, corruption rejection, file-only FFprobe access, worker resource controls, private staging and cleanup. Replay fixed and chunked HTTP size and locale tests on the adopted local configuration. Run the Laravel test suite against the disposable DB. Record installed package versions and FFprobe bundle and loader evidence. |
| Transactions and retrieval | The A03 JSON report and timeline rollback tests passed against the Windows PostgreSQL test database. A05 owns multipart attachment persistence, report/attachment compensation, and authorized retrieval. |
| Concurrency and production | Full concurrency was not run. Recheck the existing 7 GiB Windows and approximately 6 GiB WSL headroom thresholds before the full matrix. Local AppArmor enforcement remains **BLOCKED**. Production TLS, ingress, capacity, AppArmor acceptance, deployment configuration and security certification are **NOT VERIFIED** and deferred. |
| Publication | Exact-candidate verification and remote CI remain pending publication authorization. A04 remains open and A05 remains on hold. |

## Windows-native A04 acceptance (2026-12-09)

This checklist supersedes the earlier WSL local acceptance path. The existing replica stays untouched. All results below came from the original Windows checkout based on `14bb589c37b368eb7277de1346c96416879767d1`. The isolated release candidate was left at `304d735455aaa8211e3d82b8c823c32254d0f4e2`.

| Check | Result |
| --- | --- |
| Windows runtime | Windows 11 Home 26H2 x64 build 26300.9974, PHP 8.4.22 CLI/CGI, Nginx 1.25.2, PostgreSQL 18.7 with PostGIS 3.7.0 available, Node 26.13.1, pnpm 12.23.0. No native Redis service or port 6379 listener was found. Laravel tests use the existing array cache and PostgreSQL test database. |
| Images | **PASS.** 43 fixtures, 27 accepted and 16 rejected. All accepted results matched source pixels, decoded alpha, ICC, dimensions, image format and Adobe color interpretation with EXIF and XMP absent. Pest covers orientation 1–8 and image size and corruption guards. There is no transformed candidate in the metadata-only fallback. |
| FFprobe and duration | **PASS in scratch.** The pinned Windows x64 FFprobe 9.1 executable SHA-256 is `a28e3625c806a4a05e18daf2443637360d900aea5f8acc205ea28dca466a9ab0`. The 28-case fixture run covered WAV, MP3, M4A and MP4 with stream inspection and malformed/spoof controls. The 48 kHz WAV, MP3 and M4A each passed 59.999 and 60.000 seconds and rejected 60.001 seconds. |
| Native containment | **PASS in scratch.** The Job Object harness terminated CPU, wall-time and output controls, rejected the low-memory control and left no staged files. A separate capability-free AppContainer and Job Object test proved membership before resume, allowed a staged WAV, and denied an unstaged WAV. The same FFprobe executable successfully reached an owned loopback listener outside containment. Inside AppContainer it returned failure with zero requests received even without the FFprobe protocol allowlist. Two concurrent runs with distinct profiles passed and removed their profiles. [Windows AppContainer](https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer) · [Windows Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects) |
| Local Windows HTTP | **PASS for the existing fixture path.** 252 MiB fixed and chunked requests reached Laravel. Cap plus one returned English and Arabic 413. Invalid image, six/seven files and above-ceiling part cases returned 422. Error request IDs correlated. The orientation-6 image was prepared successfully. Peak combined temporary bytes were 526,385,152 and final temporary bytes were zero. |
| Laravel and contracts | **PASS.** 533 Pest tests, 4,046 assertions, including A03 database transaction and rollback tests. Pint, Larastan, schema drift, traceability, Composer audit and type freshness passed. OpenAPI lint passed with 12 warnings. |
| Windows FastCGI media launcher | **BLOCKED pending architecture approval.** Approve one local Win32 launcher invoked by Laravel for the existing pinned FFprobe binary. It must combine the verified job and AppContainer controls with a limited inherited-handle list, bounded stdout/stderr, private per-request staging, and a bundle that FFprobe cannot modify. Verify the actual FastCGI identity, cross-request file denial, process limits and kill-on-close, malformed input rejection, concurrent uploads and cleanup through Laravel. The scratch probes validated the underlying controls. The current Laravel implementation still has a POSIX-only runner, and the scratch AppContainer probe used exit codes without a PHP pipe handoff. |
| Release | Windows-native integrated audio/video HTTP, exact-candidate CI and Windows Redis are **NOT RUN**. Production ingress, TLS, capacity, deployment and AppArmor are **NOT VERIFIED / DEFERRED**. A04 remains **OPEN**. A05 remains **ON HOLD**. |
