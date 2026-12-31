# S8 local AI bundle · Windows PHP startup update

For an installed Track B bundle, this replaces the PHP launch step in the original START-HERE. Keep your verified model files, CPU or CUDA settings, FFprobe path and existing process-only AI configuration. No download, database reset or global `php.ini` change is needed.

## Start one API server

- **Track A CUDA demo.** Run `node scripts/s8-demo.mjs --serve` from the repository root. It already starts PHP with the 75-second limit. Follow the [Expo walkthrough](s8-expo-demo.md).
- **Separate API, including CPU setups.** Stop your previous local API first. In the terminal configured for local Laravel and the running loopback AI service, add `-d max_execution_time=75` before `-S` in the original PHP command. Keep any working upload temp directory override. The example below starts from the repository root and uses port 8000.

```powershell
cd apps/api/public
php -d upload_max_filesize=51M -d post_max_size=253M -d memory_limit=256M -d max_file_uploads=6 -d max_execution_time=75 -d display_errors=0 -S 127.0.0.1:8000 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
```

Check [Laravel health](http://127.0.0.1:8000/health) for `status` equal to `ok`. This confirms API reachability only. Use a fictional draft to check AI connectivity. Keep the internal key out of Expo, shell history and logs.

## What the limit changes

On Windows, a short PHP execution limit can terminate the request before Laravel returns its fallback and cleans up. The 75-second setting applies only to the PHP server process above. Laravel still allows up to 40 seconds for transcription within the 60-second audio request budget. A slow CPU can still trigger HTTP 503 and the manual form. See [S8 §3.6](../plans/S8.md) for the approved deadlines.
