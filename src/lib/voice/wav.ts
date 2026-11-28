/**
 * Converts raw 24kHz 16-bit mono PCM audio to a valid RIFF/WAVE buffer.
 * Gemini TTS output is 24,000 Hz, 16-bit signed integer, 1 channel (mono).
 */
export function pcmToWav(pcmData: Buffer | Uint8Array, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
  const pcmBuffer = Buffer.isBuffer(pcmData) ? pcmData : Buffer.from(pcmData);
  const dataLength = pcmBuffer.length;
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

  return Buffer.concat([header, pcmBuffer]);
}
