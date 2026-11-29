/**
 * Extracts raw PCM audio bytes from a RIFF/WAVE container.
 * Crucially stops at the exact end of the 'data' chunk and discards any trailing
 * non-audio metadata chunks (such as Google Gemini's ~7.6 KB C2PA cryptographic provenance
 * signature chunk), which otherwise get played as harsh static/buzzing noise.
 */
function extractPcmFromContainer(buf: Buffer): Buffer {
  if (
    buf.length >= 12 &&
    buf.slice(0, 4).toString("ascii") === "RIFF" &&
    buf.slice(8, 12).toString("ascii") === "WAVE"
  ) {
    let offset = 12;
    while (offset + 8 <= buf.length) {
      const chunkId = buf.slice(offset, offset + 4).toString("ascii");
      const chunkSize = buf.readUInt32LE(offset + 4);
      if (chunkId === "data") {
        const dataStart = offset + 8;
        const dataEnd = Math.min(buf.length, dataStart + chunkSize);
        return buf.slice(dataStart, dataEnd);
      }
      offset += 8 + chunkSize + (chunkSize % 2 !== 0 ? 1 : 0);
    }
    // Fallback if 'data' chunk header was not cleanly found
    if (buf.length >= 44) {
      return buf.slice(44);
    }
  }
  return buf;
}

/**
 * Sanitizes 16-bit signed mono PCM audio buffer:
 * 1. Accurately extracts ONLY the 'data' chunk from RIFF/WAVE containers (discarding trailing C2PA metadata).
 * 2. Enforces even byte length (preventing 16-bit byte misalignment static).
 * 3. Removes global DC offset (centers audio around 0).
 * 4. Applies a smooth raised-cosine fade-in (8 ms) and fade-out (12 ms) to eliminate boundary pops and buzz.
 */
export function sanitizePcm16(pcmData: Buffer | Uint8Array, sampleRate = 24000): Buffer {
  let buf = Buffer.isBuffer(pcmData) ? pcmData : Buffer.from(pcmData);

  // 1. Accurately extract PCM samples from RIFF container if present
  buf = extractPcmFromContainer(buf);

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
  if (Math.abs(dcOffset) > 5) {
    for (let i = 0; i < numSamples; i++) {
      samples[i] = Math.max(-32768, Math.min(32767, samples[i] - dcOffset));
    }
  }

  // 4. Apply smooth raised-cosine fade-in (8 ms) and fade-out (12 ms)
  const fadeInSamples = Math.min(Math.round(sampleRate * 0.008), Math.floor(numSamples / 2));
  for (let i = 0; i < fadeInSamples; i++) {
    const factor = 0.5 * (1 - Math.cos((Math.PI * i) / fadeInSamples));
    samples[i] = Math.round(samples[i] * factor);
  }

  const fadeOutSamples = Math.min(Math.round(sampleRate * 0.012), Math.floor(numSamples / 2));
  for (let i = 0; i < fadeOutSamples; i++) {
    const factor = 0.5 * (1 - Math.cos((Math.PI * i) / fadeOutSamples));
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
