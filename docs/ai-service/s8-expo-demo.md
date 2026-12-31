# Istigaba · Expo development demonstration

**Windows, Android development build, local services only.** Use fictional incidents. The demonstration writes to the local development database. Never use production credentials, actual incidents, restricted data, SYRA recordings or personal details. No environment file changes are needed.

The Windows launcher sets `max_execution_time=75` for the local PHP server. For an existing CPU installation or a separately started API, follow the [START-HERE update](START-HERE.md).

For both mobile clients, Admin, Web Ops and all four queues, use the [joint walkthrough](../verification/joint-acceptance.md) instead of starting a separate S8 server.

## Optional audio check

For S8-14 compare one change at a time. Keep the server filter off when comparing mobile microphone settings. The baseline command below needs no extra variables. For the separate server trial, stop the previous launcher and run this command from the root in Git Bash.

```bash
AI_LOCAL_DENOISE=1 node scripts/s8-demo.mjs --serve
```

This process-only switch enables an experimental filter on decoded, mono 16 kHz samples in memory. It attenuates steady energy and low-frequency rumble without trimming the recording. Clips shorter than one second bypass filtering. The trial path adds `+nr1` to the STT version for provenance. Whisper settings and the raw text contract stay unchanged. Omit the switch on restart to return to baseline.

Use a fictional report and the owner's voice with consent. Compare quiet speech, a fan and unrelated playback separately. Check negations, injury counts, place names, background words and intelligibility before confirming. This filter cannot identify a speaker. Do not infer a speech accuracy improvement from signal-level tests. Do not retain recordings.

## Start the local stack

From the repository root in PowerShell run

```powershell
node scripts/s8-demo.mjs --serve
```

Wait for the worker queues line. Leave this terminal open. The launcher starts the pinned local inference environment on 8001, Laravel on 8000, Reverb on 8080, Web Ops on 5173 and the database worker for the local `broadcasts` queue. It uses an ephemeral internal key, checks the frozen candidate manifest and probes extraction and speech. All services bind to loopback. No separate API, AI, worker or Vite terminal is needed. For a readiness check without a worker, use `--check` instead. It shuts down automatically.

1. Open [Web Ops](http://127.0.0.1:5173) and sign in as `dispatcher@demo.istigaba.test`. Use the local demo password from the API development configuration. Keep credentials off screen.
2. Open Reports. Clear old filters or select the AI source. Check the live indicator. Leave the queue visible beside the emulator.
3. Start the existing **Pixel_8** Android virtual device from Device Manager. If the saved snapshot stalls, choose Cold Boot. The emulator needs the existing citizen development build. Use the documented Track B command in a second PowerShell terminal at the repository root.

```powershell
$env:ANDROID_HOME = 'C:\Android\Sdk'
$env:Path = "$env:ANDROID_HOME\platform-tools;$env:Path"
$env:EXPO_PUBLIC_API_BASE_URL = 'http://10.0.2.2:8000/api/v1'
$env:EXPO_PUBLIC_REVERB_HOST = '10.0.2.2'
$env:EXPO_PUBLIC_REVERB_PORT = '8080'
$env:EXPO_PUBLIC_REVERB_SCHEME = 'http'
pnpm --filter mobile-citizen android:api
```

Use the existing development build and public Reverb configuration. The real API badge must be visible. If the badge shows Prism, stop Metro and use the API command above. The internal AI port, internal key, database credentials and Reverb secret never belong in Expo. Android uses `10.0.2.2` to reach this computer. If Metro alone cannot connect, use `adb reverse tcp:8081 tcp:8081` and reconnect the development client. Keep the API on port 8000.

4. Sign in as `citizen1@demo.istigaba.test` using the local demo password. The second seeded citizen is `citizen2@demo.istigaba.test`. Do not share a screen while entering credentials.
5. For voice, enable host microphone input in the emulator and grant microphone access to the citizen app. Keep unrelated conversations away from the microphone.

## Present the two paths

| Step | Citizen in Expo | Dispatcher in Web Ops |
|---|---|---|
| Text | Home → AI assistant. Send the fictional text below. Review the proposed fields. | Verify no new report before confirmation. |
| Review | Correct the description and location. Select Fire if needed. Choose a severity and hide identity. Read the sharing notice before confirming. | The draft and source text are private. |
| Confirm | Press Confirm once. Record the new report number. | Match the new received report, AI source, reviewed description and anonymous reporter. No name, phone, raw input or model metadata should appear. |
| Voice | Start a new assistant session, open the microphone and speak the second line. Stop after the sentence. Check the transcript, then open Review. | The new draft must still be absent. |
| Correct and send | Fix any misheard words, choose the incident type if absent, edit the description, hide identity and confirm. | Match the second report by number. Check the corrected description and severity. The queue should contain one new report for each confirmation. |

**Text**

> في حريق بالمزة والدخان عم يطلع من الطابق الأول.

**Suggested reviewed description**

> تمرين محلي فقط، حريق افتراضي في المزة، الدخان ظاهر من الطابق الأول.

**Voice**

> في حادث سير عند دوار المواساة بدمشق، في شخص مصاب وبدنا إسعاف.

**Suggested reviewed description**

> تمرين محلي فقط، حادث سير افتراضي عند دوار المواساة، مع إصابة واحدة.

These are original demonstration prompts. Model suggestions can vary and may be blank. The citizen controls the final content. Decline device location for this demonstration unless using a simulated position. Without coordinates, use the queue and detail view to verify delivery. Do not dispatch a real unit.

## Recovery and shutdown

- **Missing notice before Confirm** — pause that path and record the mobile gap. Confirmation shares the reviewed description with operations and the assigned field unit.
- **No speech** — check the host input and permission, then deliberately make a new recording. Keep it under 59 seconds and 5 MB. For a text-only rehearsal, use the first prompt.
- **503** — show the manual fallback. Check CUDA memory, model availability, FFprobe and launcher output. Avoid automatic retries. The ordinary backend keeps the assistant disabled.
- **Missing live update** — refresh the queue and check filters. A report visible after refresh demonstrates REST delivery only. Verify the live indicator, worker and Reverb before claiming a live update. Do not confirm again to force a refresh.
- **Timeout or 429** — check My Reports before another submission. Respect the displayed wait. Text and audio drafts share the 10-per-hour creation limit.
- **Finish** — sign out, stop Metro with Ctrl+C, then enter `stop` in the launcher terminal. Close the emulator. Development reports persist. No database reset is part of the demonstration.

[Local evidence and limitations](s8-local-results.md) · [API environments](../engineering/API_ENVIRONMENTS.md) · [Citizen contract](../api/CONTRACT_NOTES_TRACK_B.md) · [S8 status](../plans/S8.md)

The backend flows and launcher were checked on this computer. The live microphone, review notice, two device submissions and automatic dashboard refresh remain to be observed in the existing Track B client.
