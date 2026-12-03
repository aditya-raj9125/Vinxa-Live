# Eval audio (not committed)

Do **not** commit recordings here. Record and keep them locally, then pass the path to
`pnpm eval:stt --audio <file.wav>`.

## Recording instructions

- 16 kHz mono WAV (PCM16). Convert with ffmpeg:
  `ffmpeg -i take.m4a -ac 1 -ar 16000 eval/audio/demo-meeting.wav`
- Two speakers, Indian English, real headset, quiet room.
- Read `eval/reference/demo-meeting.txt` at a natural pace (~3.5 min for the full script).
- Variants worth recording: noisy café, crosstalk, and one Hinglish code-switch.
- Keep each file under ~5 MB (or keep it out of git entirely).
- Ground truth lives in `eval/reference/`; do not edit it to match the transcript.
