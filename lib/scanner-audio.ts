/**
 * Go RoBo Cybernetic Hardware Scanner Audio Engine
 * Zero-dependency Web Audio API synthesizer for futuristic component scanning,
 * telemetry pulses, target locking chimes, and interactive tactile audio.
 */

// Singleton AudioContext reference
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    }

    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }

    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export interface ScannerSoundController {
  stop: () => void;
  isActive: () => boolean;
}

/**
 * Starts a continuous futuristic sci-fi component scanning sound.
 * Includes:
 * 1. Resonant sweeping laser optical beam (undulating bandpass filter)
 * 2. Micro-telemetry digital pulses (simulating pin & trace identification)
 * 3. Deep sub-harmonic hardware core hum
 */
export function startComponentScanSound(options?: {
  volume?: number;
  muted?: boolean;
}): ScannerSoundController {
  if (options?.muted) {
    return { stop: () => {}, isActive: () => false };
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return { stop: () => {}, isActive: () => false };
  }

  try {
    let active = true;
    const now = ctx.currentTime;
    const targetVol = (options?.volume ?? 1) * 0.055;

    // Master scan gain node with soft fade-in
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.exponentialRampToValueAtTime(Math.max(0.001, targetVol), now + 0.12);
    masterGain.connect(ctx.destination);

    // ── Layer 1: Resonant Sweeping Optical Laser Beam ──
    const laserOsc = ctx.createOscillator();
    laserOsc.type = "triangle";
    laserOsc.frequency.setValueAtTime(480, now);

    // Resonant bandpass filter
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.Q.setValueAtTime(4.2, now);
    bandpass.frequency.setValueAtTime(620, now);

    // LFO to modulate laser frequency and filter sweep
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.75, now); // ~0.75 Hz cycle (sweeps up & down every ~1.3s)

    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(260, now); // sweeps +-260 Hz

    lfo.connect(lfoGain);
    lfoGain.connect(laserOsc.frequency);
    lfoGain.connect(bandpass.frequency);

    const laserGain = ctx.createGain();
    laserGain.gain.setValueAtTime(0.7, now);

    laserOsc.connect(bandpass);
    bandpass.connect(laserGain);
    laserGain.connect(masterGain);

    laserOsc.start(now);
    lfo.start(now);

    // ── Layer 2: Deep Sub-Harmonic Hardware Core Hum ──
    const humOsc = ctx.createOscillator();
    humOsc.type = "sine";
    humOsc.frequency.setValueAtTime(58, now); // 58 Hz sub-bass

    const humFilter = ctx.createBiquadFilter();
    humFilter.type = "lowpass";
    humFilter.frequency.setValueAtTime(110, now);

    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.45, now);

    humOsc.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(masterGain);

    humOsc.start(now);

    // ── Layer 3: Micro-Telemetry Digital Identification Pips ──
    // Simulates optical vision detecting pins, traces, and chip markings
    const telemetryInterval = setInterval(() => {
      if (!active || !ctx || ctx.state === "closed") return;

      try {
        const tNow = ctx.currentTime;
        const pipOsc = ctx.createOscillator();
        const pipGain = ctx.createGain();

        // Random harmonic telemetry frequencies (D-pentatonic micro-beeps)
        const freqs = [1174.66, 1318.51, 1567.98, 1760.0, 2093.0, 2349.32];
        const chosenFreq = freqs[Math.floor(Math.random() * freqs.length)];

        pipOsc.type = "sine";
        pipOsc.frequency.setValueAtTime(chosenFreq, tNow);

        pipGain.gain.setValueAtTime(0.001, tNow);
        pipGain.gain.exponentialRampToValueAtTime(0.025, tNow + 0.006);
        pipGain.gain.exponentialRampToValueAtTime(0.0001, tNow + 0.035);

        pipOsc.connect(pipGain);
        pipGain.connect(ctx.destination);

        pipOsc.start(tNow);
        pipOsc.stop(tNow + 0.04);
      } catch {
        // Safe skip pip
      }
    }, 150);

    const stop = () => {
      if (!active) return;
      active = false;
      clearInterval(telemetryInterval);

      try {
        const stopTime = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(stopTime);
        masterGain.gain.setValueAtTime(masterGain.gain.value, stopTime);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, stopTime + 0.08);

        setTimeout(() => {
          try {
            laserOsc.stop();
            lfo.stop();
            humOsc.stop();
            laserOsc.disconnect();
            lfo.disconnect();
            lfoGain.disconnect();
            humOsc.disconnect();
            masterGain.disconnect();
          } catch {}
        }, 100);
      } catch {
        // Ignored
      }
    };

    return {
      stop,
      isActive: () => active,
    };
  } catch (err) {
    console.warn("[Scanner Audio Start Error]:", err);
    return { stop: () => {}, isActive: () => false };
  }
}

/**
 * Plays a triumphant cybernetic target lock chime when a component is verified.
 * Four ascending harmonic notes + resonant overtone shimmer.
 */
export function playTargetLockSound(options?: {
  volume?: number;
  muted?: boolean;
}): void {
  if (options?.muted) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const vol = (options?.volume ?? 1) * 0.08;

    // Harmonic chord notes: D5, F#5, A5, D6, A6 (shimmer)
    const notes = [
      { freq: 587.33, time: 0.0, dur: 0.32, type: "triangle" as OscillatorType },
      { freq: 739.99, time: 0.07, dur: 0.35, type: "triangle" as OscillatorType },
      { freq: 880.0, time: 0.14, dur: 0.42, type: "sine" as OscillatorType },
      { freq: 1174.66, time: 0.21, dur: 0.55, type: "sine" as OscillatorType },
      { freq: 1760.0, time: 0.28, dur: 0.45, type: "sine" as OscillatorType },
    ];

    notes.forEach(({ freq, time, dur, type }) => {
      const startT = now + time;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, startT);

      gain.gain.setValueAtTime(0.001, startT);
      gain.gain.exponentialRampToValueAtTime(vol, startT + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startT + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startT);
      osc.stop(startT + dur + 0.05);
    });

    // Confirmation lock sub-pulse
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(140, now + 0.21);
    subOsc.frequency.exponentialRampToValueAtTime(70, now + 0.45);

    subGain.gain.setValueAtTime(0.001, now + 0.21);
    subGain.gain.exponentialRampToValueAtTime(vol * 0.6, now + 0.23);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now + 0.21);
    subOsc.stop(now + 0.48);
  } catch {
    // AudioContext blocked
  }
}

/**
 * Plays a snappy sci-fi component click/hover chip blip.
 */
export function playComponentBlipSound(options?: {
  frequency?: number;
  volume?: number;
  muted?: boolean;
}): void {
  if (options?.muted) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const vol = (options?.volume ?? 1) * 0.04;
    const freq = options?.frequency ?? 960;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.035);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // AudioContext blocked
  }
}

/**
 * Plays a cautionary double-tone when a component scan fails or is unverified.
 */
export function playScanErrorSound(options?: {
  volume?: number;
  muted?: boolean;
}): void {
  if (options?.muted) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const vol = (options?.volume ?? 1) * 0.05;

    [
      { freq: 380, time: 0, dur: 0.12 },
      { freq: 280, time: 0.11, dur: 0.18 },
    ].forEach(({ freq, time, dur }) => {
      const startT = now + time;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, startT);

      // Lowpass to mellow the sawtooth
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(600, startT);

      gain.gain.setValueAtTime(0.001, startT);
      gain.gain.exponentialRampToValueAtTime(vol, startT + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startT + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startT);
      osc.stop(startT + dur + 0.02);
    });
  } catch {}
}

/**
 * Plays a sonar ping for radar/ranging sweeps.
 */
export function playRadarPingSound(options?: {
  volume?: number;
  muted?: boolean;
}): void {
  if (options?.muted) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const vol = (options?.volume ?? 1) * 0.04;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.35);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.42);
  } catch {}
}
