import * as fs from "fs";
import * as path from "path";
import { GeminiTTSProvider } from "../src/lib/providers/gemini-tts";
import { pcmToWav } from "../src/lib/voice/wav";

async function diagnose() {
  console.log("=== AUDIO DIAGNOSIS SCRIPT ===");
  const provider = new GeminiTTSProvider();
  const testPhrases = [
    "Your Hemoglobin is 9.2, slightly below the report's range of 12.0 to 15.0.",
    "First, an urgent result: your Serum Potassium is 6.6 mmol/L.",
    "I explain what your report says. I am not a doctor.",
  ];

  for (let i = 0; i < testPhrases.length; i++) {
    const phrase = testPhrases[i];
    console.log(`\nSynthesizing phrase ${i + 1}: "${phrase}"`);
    const res = await provider.synthesize(phrase);
    if (!res.ok) {
      console.log(`  Failed: ${(res as any).message} (code: ${(res as any).code})`);
      continue;
    }

    const wavBuf = res.data.audioBuffer;
    console.log(`  WAV Buffer size: ${wavBuf.length} bytes`);

    // Verify 44-byte RIFF header
    const headerStr = wavBuf.slice(0, 4).toString("ascii");
    const waveStr = wavBuf.slice(8, 12).toString("ascii");
    const fmtStr = wavBuf.slice(12, 16).toString("ascii");
    const dataStr = wavBuf.slice(36, 40).toString("ascii");
    const dataSize = wavBuf.readUInt32LE(40);
    const sampleRate = wavBuf.readUInt32LE(24);
    const channels = wavBuf.readUInt16LE(22);
    const bitsPerSample = wavBuf.readUInt16LE(34);

    console.log(`  Header: ${headerStr}/${waveStr}, format: ${fmtStr}, channels: ${channels}, sampleRate: ${sampleRate}, bits: ${bitsPerSample}`);
    console.log(`  data chunk: "${dataStr}", declared length: ${dataSize}, actual remaining: ${wavBuf.length - 44}`);

    // Extract PCM samples (16-bit signed mono at 24kHz)
    const pcm = wavBuf.slice(44);
    const isOdd = pcm.length % 2 !== 0;
    console.log(`  PCM length: ${pcm.length} bytes (is odd? ${isOdd})`);

    const numSamples = Math.floor(pcm.length / 2);
    const samples = new Int16Array(numSamples);
    for (let s = 0; s < numSamples; s++) {
      samples[s] = pcm.readInt16LE(s * 2);
    }

    // 100 ms is 2400 samples at 24kHz
    const windowSize = Math.min(2400, Math.floor(numSamples / 2));

    // First 100ms
    let firstSum = 0;
    let firstSquareSum = 0;
    for (let s = 0; s < windowSize; s++) {
      const val = samples[s];
      firstSum += val;
      firstSquareSum += val * val;
    }
    const firstDcOffset = firstSum / windowSize;
    const firstRms = Math.sqrt(firstSquareSum / windowSize);

    // Last 100ms
    let lastSum = 0;
    let lastSquareSum = 0;
    for (let s = numSamples - windowSize; s < numSamples; s++) {
      const val = samples[s];
      lastSum += val;
      lastSquareSum += val * val;
    }
    const lastDcOffset = lastSum / windowSize;
    const lastRms = Math.sqrt(lastSquareSum / windowSize);

    console.log(`  First sample value: ${samples[0]}, Last sample value: ${samples[numSamples - 1]}`);
    console.log(`  First 100ms: DC offset = ${firstDcOffset.toFixed(2)}, RMS = ${firstRms.toFixed(2)}`);
    console.log(`  Last 100ms:  DC offset = ${lastDcOffset.toFixed(2)}, RMS = ${lastRms.toFixed(2)}`);

    // Check for DC pop / click at boundary:
    // If samples[0] != 0 or samples[last] != 0, a sudden step from 0 creates a pop.
    // Also check if audio has high-frequency truncation or non-zero end.
    const outDir = path.join(process.cwd(), ".next");
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `clip-${i + 1}.wav`);
    fs.writeFileSync(outPath, wavBuf);
    console.log(`  Saved to ${outPath}`);
  }
}

diagnose().catch(console.error);
