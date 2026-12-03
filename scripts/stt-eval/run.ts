/**
 * STT quality harness (docs/04 §9).
 *
 *   pnpm eval:stt --help
 *   pnpm eval:stt --hypothesis <transcript.txt> --reference <truth.txt>
 *   pnpm eval:stt --audio <16k-mono.wav> --reference <truth.txt>
 *
 * With audio + DEEPGRAM_API_KEY it streams the file at real-time speed and
 * records final-result latency. Without audio/key it writes a pending report —
 * never invented numbers.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_LISTEN_CONFIG,
  buildListenUrl,
  wordErrorRate,
  type WerResult,
} from '@vinxa/capture-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const HELP = `Vinxa Live STT evaluation

Usage:
  pnpm eval:stt --help
  pnpm eval:stt --hypothesis <file.txt> [--reference <file.txt>] [--out <report.md>]
  pnpm eval:stt --audio <file.wav> [--reference <file.txt>] [--out <report.md>]

Options:
  --reference   Ground-truth text (default eval/reference/demo-meeting.txt)
  --hypothesis  Compare an existing transcript (no network)
  --audio       16 kHz mono PCM16 WAV streamed to Deepgram at real-time speed
  --out         Report path (default docs/TRANSCRIPTION-REPORT.md)

Environment:
  DEEPGRAM_API_KEY  Member-scoped key (required for --audio)
`;

interface Options {
  reference: string;
  hypothesis?: string;
  audio?: string;
  out: string;
}

function parseArgs(argv: string[]): Options | null {
  if (argv.length === 0 || argv.includes('--help')) return null;

  const options: Options = {
    reference: resolve(ROOT, 'eval/reference/demo-meeting.txt'),
    out: resolve(ROOT, 'docs/TRANSCRIPTION-REPORT.md'),
  };

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (flag === undefined || value === undefined) break;
    if (flag === '--reference') options.reference = resolve(value);
    else if (flag === '--hypothesis') options.hypothesis = resolve(value);
    else if (flag === '--audio') options.audio = resolve(value);
    else if (flag === '--out') options.out = resolve(value);
    else {
      console.error(`Unknown option: ${flag}\n\n${HELP}`);
      process.exit(2);
    }
    index += 1;
  }

  return options;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))] ?? 0;
}

interface WavData {
  pcm: Int16Array;
  sampleRate: number;
}

function readWav(path: string): WavData {
  const buffer = readFileSync(path);
  if (buffer.toString('ascii', 0, 4) !== 'RIFF') throw new Error('Not a RIFF/WAV file');

  let offset = 12;
  let sampleRate = 16_000;
  let dataOffset = -1;
  let dataLength = 0;

  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const body = offset + 8;

    if (id === 'fmt ') {
      const channels = buffer.readUInt16LE(body + 2);
      sampleRate = buffer.readUInt32LE(body + 4);
      if (channels !== 1) throw new Error(`Expected mono audio, found ${channels} channels`);
    }
    if (id === 'data') {
      dataOffset = body;
      dataLength = size;
      break;
    }
    offset = body + size + (size % 2);
  }

  if (dataOffset < 0) throw new Error('WAV data chunk not found');

  const samples = Math.floor(dataLength / 2);
  const pcm = new Int16Array(samples);
  for (let index = 0; index < samples; index += 1) {
    pcm[index] = buffer.readInt16LE(dataOffset + index * 2);
  }
  return { pcm, sampleRate };
}

interface GrantResponse {
  access_token?: unknown;
}

async function grantToken(apiKey: string): Promise<string> {
  const response = await fetch('https://api.deepgram.com/v1/auth/grant', {
    method: 'POST',
    headers: { Authorization: `Token ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ttl_seconds: 120 }),
  });
  if (!response.ok) throw new Error(`Deepgram grant failed (${response.status})`);
  const json = (await response.json()) as GrantResponse;
  if (typeof json.access_token !== 'string') throw new Error('Grant response had no access_token');
  return json.access_token;
}

interface StreamResult {
  transcript: string;
  latencies: number[];
}

async function transcribeRealtime(pcm: Int16Array, apiKey: string): Promise<StreamResult> {
  const token = await grantToken(apiKey);
  const url = buildListenUrl({ ...DEFAULT_LISTEN_CONFIG, diarize: false });
  const socket = new WebSocket(url, ['bearer', token]);
  const words: string[] = [];
  const latencies: number[] = [];
  const captureTimes = new Map<number, number>();

  await new Promise<void>((resolveOpen, rejectOpen) => {
    socket.addEventListener('open', () => resolveOpen(), { once: true });
    socket.addEventListener('error', () => rejectOpen(new Error('Deepgram WebSocket error')), {
      once: true,
    });
  });

  socket.addEventListener('message', (event: MessageEvent) => {
    if (typeof event.data !== 'string') return;
    let message: unknown;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    const typed = message as {
      type?: unknown;
      is_final?: unknown;
      channel?: { alternatives?: Array<{ transcript?: unknown; words?: Array<{ start?: number }> }> };
    };
    if (typed.type !== 'Results' || typed.is_final !== true) return;

    const alternative = typed.channel?.alternatives?.[0];
    if (alternative === undefined) return;
    if (typeof alternative.transcript === 'string' && alternative.transcript.trim().length > 0) {
      words.push(alternative.transcript.trim());
    }

    const firstStart = alternative.words?.[0]?.start;
    if (typeof firstStart === 'number') {
      const target = Math.round(firstStart * 16_000);
      let best = -1;
      let bestTime: number | null = null;
      for (const [index, time] of captureTimes) {
        if (index <= target && index > best) {
          best = index;
          bestTime = time;
        }
      }
      if (bestTime !== null) latencies.push(Math.max(0, performance.now() - bestTime));
    }
  });

  const closed = new Promise<void>((resolveClose) => {
    socket.addEventListener('close', () => resolveClose(), { once: true });
    setTimeout(
      () => {
        try {
          socket.close();
        } catch {
          // Already closed.
        }
        resolveClose();
      },
      Math.ceil((pcm.length / 16_000) * 1000) + 15_000,
    );
  });

  let sampleIndex = 0;
  const frameSize = 1600;
  const sender = setInterval(() => {
    if (sampleIndex >= pcm.length) {
      clearInterval(sender);
      socket.send(JSON.stringify({ type: 'Finalize' }));
      socket.send(JSON.stringify({ type: 'CloseStream' }));
      return;
    }
    const frame = pcm.slice(sampleIndex, sampleIndex + frameSize);
    captureTimes.set(sampleIndex, performance.now());
    socket.send(frame.buffer);
    sampleIndex += frameSize;
  }, 100);

  await closed;
  clearInterval(sender);
  return { transcript: words.join(' '), latencies };
}

interface ReportInput {
  status: string;
  audio?: string;
  hypothesis?: string;
  wer?: WerResult;
  latencies?: number[];
  note?: string;
}

function writeReport(path: string, input: ReportInput): void {
  const lines = [
    '# Transcription quality report',
    '',
    `**Generated:** ${new Date().toISOString()}`,
    `**Status:** ${input.status}`,
    `**Model:** nova-3 · en-IN · smart_format`,
    input.audio === undefined ? '' : `**Audio:** \`${input.audio}\``,
    input.hypothesis === undefined ? '' : `**Hypothesis:** \`${input.hypothesis}\``,
    '',
  ];

  if (input.wer !== undefined) {
    lines.push(
      '| Metric | Value |',
      '|---|---|',
      `| WER | ${(input.wer.wer * 100).toFixed(2)}% |`,
      `| Substitutions | ${input.wer.substitutions} |`,
      `| Insertions | ${input.wer.insertions} |`,
      `| Deletions | ${input.wer.deletions} |`,
      `| Reference words | ${input.wer.referenceWords} |`,
      `| Hypothesis words | ${input.wer.hypothesisWords} |`,
      '',
    );
  }

  if (input.latencies !== undefined && input.latencies.length > 0) {
    lines.push(
      '| Latency (final result, first word) | Value |',
      '|---|---|',
      `| p50 | ${Math.round(percentile(input.latencies, 50))} ms |`,
      `| p95 | ${Math.round(percentile(input.latencies, 95))} ms |`,
      `| Samples | ${input.latencies.length} |`,
      '',
    );
  }

  if (input.note !== undefined) lines.push(input.note, '');
  writeFileSync(path, lines.join('\n'));
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options === null) {
    console.log(HELP);
    return;
  }

  if (!existsSync(options.reference)) {
    throw new Error(`Reference not found: ${options.reference}`);
  }
  const reference = readFileSync(options.reference, 'utf8');

  if (options.hypothesis !== undefined) {
    if (!existsSync(options.hypothesis)) {
      throw new Error(`Hypothesis not found: ${options.hypothesis}`);
    }
    const hypothesis = readFileSync(options.hypothesis, 'utf8');
    const wer = wordErrorRate(reference, hypothesis);
    writeReport(options.out, {
      status: 'measured from a text hypothesis (no audio stream)',
      hypothesis: options.hypothesis,
      wer,
    });
    console.log(`WER ${(wer.wer * 100).toFixed(2)}% — report written to ${options.out}`);
    return;
  }

  if (options.audio === undefined) {
    writeReport(options.out, {
      status: 'pending audio',
      note: 'No --audio file was provided. Record the demo script (eval/audio/README.md) and rerun.',
    });
    console.log(`PENDING: no audio file. Report written to ${options.out}`);
    return;
  }

  if (!existsSync(options.audio)) throw new Error(`Audio not found: ${options.audio}`);
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (apiKey === undefined || apiKey.length < 10) {
    writeReport(options.out, {
      status: 'pending a Member-scoped DEEPGRAM_API_KEY',
      audio: options.audio,
      note: 'Set DEEPGRAM_API_KEY (Member scope) and rerun to measure latency and WER.',
    });
    console.log(`PENDING: DEEPGRAM_API_KEY missing. Report written to ${options.out}`);
    return;
  }

  const { pcm, sampleRate } = readWav(options.audio);
  if (sampleRate !== 16_000) {
    throw new Error(`Expected 16 kHz audio, found ${sampleRate} Hz. Convert with ffmpeg.`);
  }

  console.log(`Streaming ${(pcm.length / 16_000).toFixed(1)}s of audio at real-time speed…`);
  const result = await transcribeRealtime(pcm, apiKey);
  const wer = wordErrorRate(reference, result.transcript);
  writeReport(options.out, {
    status: 'measured from a real-time Deepgram stream',
    audio: options.audio,
    wer,
    latencies: result.latencies,
    note:
      'Latency is measured from when the first word of a final result was sent to when that result arrived. Speaker-turn accuracy is not included in this run.',
  });
  console.log(
    `WER ${(wer.wer * 100).toFixed(2)}% · latency p50 ${Math.round(percentile(result.latencies, 50))} ms · p95 ${Math.round(percentile(result.latencies, 95))} ms`,
  );
  console.log(`Report written to ${options.out}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
