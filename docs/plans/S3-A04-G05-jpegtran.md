# S3 A04 · G-05 request for scratch JPEG transformation qualification

**Pending exact approval.** Scope is a non-privileged, disposable Windows x64 and Linux amd64 test environment, with synthetic fixtures and no repository or production provisioning. The emergency-first fallback is already approved in [S3](S3.md#owner-decision--emergency-first-image-orientation-2026-12-08).

| Platform | Exact upstream asset | Published SHA-256 |
| --- | --- | --- |
| Windows x64 | [`libjpeg-turbo-3.2.1-vc-x64.exe`](https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/3.2.1/libjpeg-turbo-3.2.1-vc-x64.exe) | `1f05bc3ed1585e6b12a8b0c24c8c5f07b1f6d90d01b4b709b331bedc9d6e5838` |
| Linux amd64 | [`libjpeg-turbo-official_3.2.1_amd64.deb`](https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/3.2.1/libjpeg-turbo-official_3.2.1_amd64.deb) | `21c7af6e505386dda0fa05e9eab5a8d288947f2e09ade8d7a48ff393ed08182d` |
| Linux detached signature | [`libjpeg-turbo-official_3.2.1_amd64.deb.sig`](https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/3.2.1/libjpeg-turbo-official_3.2.1_amd64.deb.sig) | `eaa401123f13213dc05b50678fd6b8fe58696d55fba2ca0efe3bbd1496c39044` |

Upstream tag `3.2.1` resolves to `7b4993786d856cbccabfc0ed2f923ba000e326cc`. The published asset digests were checked against GitHub release metadata. Before extraction, compare local SHA-256, require a valid expected Windows publisher signature, verify the Linux detached signature against the upstream full fingerprint in an isolated keyring, and review current advisories and the upstream IJG, BSD and zlib notices. Recheck the signer against the project’s digital-signature page at execution time. The Linux build family targets glibc 2.17 or later. Inspect the actual ELF interpreter, `DT_NEEDED`, package metadata and bundled libraries. Inspect PE imports and the Windows runtime requirements. Use only the existing native runtimes and dependencies included in the pinned artifact. Record executable and bundled dependency hashes after extraction. Stop on an unexpected signer, file, dependency, elevation request, or missing safe extraction mechanism. [Release](https://github.com/libjpeg-turbo/libjpeg-turbo/releases/tag/3.2.1) · [Signing instructions](https://libjpeg-turbo.org/Downloads/DigitalSignatures) · [Licenses](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/3.2.1/LICENSE.md) · [Build baseline](https://github.com/libjpeg-turbo/buildscripts)

Windows preflight, from the private scratch directory after approval and acquisition:

```powershell
$asset = Get-Item -LiteralPath 'libjpeg-turbo-3.2.1-vc-x64.exe'
if ((Get-FileHash -LiteralPath $asset.FullName -Algorithm SHA256).Hash -ne '1f05bc3ed1585e6b12a8b0c24c8c5f07b1f6d90d01b4b709b331bedc9d6e5838') { throw 'Asset digest mismatch' }
$signature = Get-AuthenticodeSignature -LiteralPath $asset.FullName
if ($signature.Status -ne 'Valid') { throw 'Invalid installer signature' }
$signature.SignerCertificate | Format-List Subject,Issuer,Thumbprint
```

Use the verified installer only in a disposable environment that can discard installer and registry effects. Select the scratch path and stop if non-elevated isolation cannot be enforced. Confirm the signed publisher before execution.

Linux preflight, using the two pinned files and the [official signing key](https://raw.githubusercontent.com/libjpeg-turbo/repo/main/LJT-GPG-KEY). Verify primary fingerprint `0338 C8D8 D9FD A62C F9C4 21BD 7EC2 DBB6 F4DB F434` before importing it into the private `$keyring`:

```sh
printf '%s  %s\n' \
  21c7af6e505386dda0fa05e9eab5a8d288947f2e09ade8d7a48ff393ed08182d libjpeg-turbo-official_3.2.1_amd64.deb \
  eaa401123f13213dc05b50678fd6b8fe58696d55fba2ca0efe3bbd1496c39044 libjpeg-turbo-official_3.2.1_amd64.deb.sig | sha256sum --check --strict
gpg --homedir "$keyring" --batch --verify libjpeg-turbo-official_3.2.1_amd64.deb.sig libjpeg-turbo-official_3.2.1_amd64.deb
dpkg-deb -I libjpeg-turbo-official_3.2.1_amd64.deb
dpkg-deb -x libjpeg-turbo-official_3.2.1_amd64.deb "$scratch/extracted"
find "$scratch/extracted" -type f -name jpegtran -print
```

Use exact absolute executable and private input/output paths through an argument array. The orientation map for 1–8 is identity, `-flip horizontal`, `-rotate 180`, `-flip vertical`, `-transpose`, `-rotate 90`, `-transverse`, and `-rotate 270`. Example exact arguments for orientation 6:

```text
jpegtran -perfect -copy icc -rotate 90 -outfile oriented.jpg incoming.jpg
```

Run the same cases on both platforms. Require `-perfect` success for eligible dimensions and record explicit failure for the dimension-dependent partial-edge cases. Never use `-trim`. Use baseline and progressive RGB 4:4:4, 4:2:2 and 4:2:0, grayscale with and without ICC, CMYK with APP14 transform 0, YCCK with APP14 transform 2, and malformed controls. Include 144×112 aligned, 137×103 odd on both axes, 145×112 right-edge-only, 144×113 bottom-edge-only, and the required 2,200×1,900 orientation-6 image (`4b0c96a6610c5ba77a8d6375fb3e49e717987beb69790688a022f84f8dfd67b3`). Verify all raw decoded pixels against an independently oriented reference, expected dimensions, bounded output size, exact ICC, correct Adobe marker semantics and absence of EXIF. Include a negative test that rejects the candidate even when its coefficients survived but decoded pixels differ. A geometrically impossible transformation must select the approved sanitized original path.

Test budgets per attempt are 8 seconds wall clock, 4 seconds CPU, 256 MiB private memory/address space, 10 MiB input, 10 MiB candidate output and 64 KiB captured diagnostics. Stage files privately, deny network access, clean up on timeout or failure, and include a four-worker disk and memory trial. Verify enforcement with negative controls on both platforms before treating performance or security results as qualified. Linux can start with `timeout --kill-after=1s 8s prlimit --cpu=4 --as=268435456 --fsize=10485760 -- unshare --user --map-root-user --net …`. Use a pre-existing Windows job and network-isolation harness or record a blocker if those controls are unavailable. Record wall time, CPU time, peak memory, temp disk, exit status and output SHA-256 per case. Production adoption remains a separate G-04 decision.
