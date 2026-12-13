export type Sound = "rain" | "wind";

// Original procedural audio under the project's license. The loop contains
// generated noise with a smooth envelope and does not use recordings or samples.
export function createAmbientSound(sound: Sound) {
  const context = new AudioContext();
  const length = context.sampleRate * 6;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let smooth = 0;
  for (let i = 0; i < length; i++) {
    const noise = Math.random() * 2 - 1;
    smooth = smooth * 0.99 + noise * 0.01;
    const fade = Math.min(1, i / 2000, (length - i - 1) / 2000);
    const envelope =
      sound === "rain" ? 1 : 0.65 + 0.3 * Math.cos((i * 2 * Math.PI) / length);
    samples[i] = (sound === "rain" ? noise : smooth * 5) * fade * envelope;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = sound === "rain" ? 1700 : 270;
  const gain = context.createGain();
  gain.gain.value = sound === "rain" ? 0.1 : 0.16;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
  return context;
}
