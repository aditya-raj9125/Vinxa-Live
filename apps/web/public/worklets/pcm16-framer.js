/**
 * AudioWorklet: collects 128-sample render quanta and posts 100 ms Int16 LE
 * frames (1600 samples). sampleIndex is the sample-counter master clock.
 * Loaded as a separate asset from /worklets/pcm16-framer.js.
 */
class Pcm16Framer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(1600);
    this.offset = 0;
    this.sampleIndex = 0;
  }

  process(inputs) {
    const input = inputs[0];
    const channel = input && input[0];
    if (!channel) return true;

    for (let index = 0; index < channel.length; index += 1) {
      this.frame[this.offset] = channel[index];
      this.offset += 1;

      if (this.offset === this.frame.length) {
        const pcm = new Int16Array(this.frame.length);
        for (let sample = 0; sample < this.frame.length; sample += 1) {
          const clamped = Math.max(-1, Math.min(1, this.frame[sample]));
          pcm[sample] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
        }

        this.port.postMessage(
          { pcm: pcm.buffer, sampleIndex: this.sampleIndex },
          [pcm.buffer],
        );
        this.sampleIndex += this.frame.length;
        this.offset = 0;
      }
    }

    return true;
  }
}

registerProcessor('pcm16-framer', Pcm16Framer);
