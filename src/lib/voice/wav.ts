/**
 * Sanitizes 16-bit signed mono PCM audio buffer:
 * 1. Strips embedded 44-byte RIFF headers if present (preventing header static noise).
 * 2. Enforces even byte length (preventing 16-bit byte misalignment static).
 * 3. Removes global DC offset (centers audio around 0).
 * 4. Applies an 8 ms smooth fade-in and fade-out to eliminate boundary pops and buzz.
 */
export function sanitizePcm16(pcmData: Buffer | Uint8Array, sampleRate = 24000): Buffer {
  let buf = Buffer.isBuffer(pcmData) ? pcmData : Buffer.from(pcmData);

  // 1. Strip embedded RIFF/WAVE header if present
  if (buf.length >= 44 && buf.slice(0, 4).toString("ascii") === "RIFF") {
    buf = buf.slice(44);
  }

  // 2. Enforce even byte length for 16-bit samples
  if (buf.length % 2 !== 0) {
    buf = buf.slice(0, buf.length - 1);
  }

  const numSamples = Math.floor(buf.length / 2);
  if (numSamples === 0) return buf;

  // Read samples into Int16Array
  const samples = new Int16Array(numSamples);
  let sum = 0;
  for (let i = 0; i < numSamples; i++) {
    const s = buf.readInt16LE(i * 2);
    samples[i] = s;
    sum += s;
  }

  // 3. Remove DC offset
  const dcOffset = Math.round(sum / numSamples);
  if (Math.abs(dcOffset) > 10) {
    for (let i = 0; i < numSamples; i++) {
      samples[i] = Math.max(-32768, Math.min(32767, samples[i] - dcOffset));
    }
  }

  // 4. Apply 8 ms fade-in and fade-out (at 24kHz, 8ms = ~192 samples)
  const fadeSamples = Math.min(Math.round(sampleRate * 0.008), Math.floor(numSamples / 2));
  for (let i = 0; i < fadeSamples; i++) {
    // Smooth raised-cosine window: 0.5 * (1 - cos(pi * i / fadeSamples))
    const factor = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));

    // Fade-in at start
    samples[i] = Math.round(samples[i] * factor);

    // Fade-out at end
    const endIdx = numSamples - 1 - i;
    samples[endIdx] = Math.round(samples[endIdx] * factor);
  }

  // Write back to buffer
  const outBuf = Buffer.alloc(numSamples * 2);
  for (let i = 0; i < numSamples; i++) {
    outBuf.writeInt16LE(samples[i], i * 2);
  }

  return outBuf;
}

/**
 * Converts raw 24kHz 16-bit mono PCM audio to a valid RIFF/WAVE buffer.
 * Automatically applies sanitizePcm16 to ensure clean boundary transitions.
 * Gemini TTS output is 24,000 Hz, 16-bit signed integer, 1 channel (mono).
 */
export function pcmToWav(
  pcmData: Buffer | Uint8Array,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  const cleanPcm =
    bitsPerSample === 16
      ? sanitizePcm16(pcmData, sampleRate)
      : Buffer.isBuffer(pcmData)
      ? pcmData
      : Buffer.from(pcmData);

  const dataLength = cleanPcm.length;
  const header = Buffer.alloc(44);

  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  // RIFF identifier
  header.write("RIFF", 0);
  // File length minus 8 bytes of RIFF and size fields
  header.writeUInt32LE(36 + dataLength, 4);
  // WAVE identifier
  header.write("WAVE", 8);
  // Format chunk marker 'fmt '
  header.write("fmt ", 12);
  // Format chunk length (16 for PCM)
  header.writeUInt32LE(16, 16);
  // Audio format (1 = PCM)
  header.writeUInt16LE(1, 20);
  // Number of channels
  header.writeUInt16LE(numChannels, 22);
  // Sample rate
  header.writeUInt32LE(sampleRate, 24);
  // Byte rate
  header.writeUInt32LE(byteRate, 28);
  // Block align
  header.writeUInt16LE(blockAlign, 32);
  // Bits per sample
  header.writeUInt16LE(bitsPerSample, 34);
  // Data chunk header 'data'
  header.write("data", 36);
  // Data length
  header.writeUInt32LE(dataLength, 40);

  return Buffer.concat([header, cleanPcm]);
}
