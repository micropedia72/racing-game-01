// Sound, synthesised live with WebAudio: an engine hum that follows the player's speed, a
// hiss while the tyres slide, beeps for the start lights and a little fanfare at the finish.
// No audio files, no network — and nothing here runs until the player first presses a key,
// so the game stays silent (and fast) in a screenshot.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;

  /** Build the graph on the first user gesture; browsers block audio before one. */
  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();

      const noiseLength = context.sampleRate;
      const buffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(frequency, seconds, when = 0) {
    if (!context) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, context.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.25, context.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + seconds + 0.05);
  }

  return {
    /** Call from any key or pointer press; safe to call often. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Engine pitch and volume follow speed and throttle; call every frame. */
    engine(speed, throttle, drifting) {
      if (!context) return;
      const target = 0.05 + throttle * 0.05 + Math.min(speed / 430, 1) * 0.03;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.05);
      engineOsc.frequency.setTargetAtTime(55 + (speed / 430) * 165, context.currentTime, 0.05);
      skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, context.currentTime, 0.06);
    },
    /** One countdown light: a low beep, higher for GO. */
    countBeep(isGo) {
      if (!ensure()) return;
      beep(isGo ? 880 : 440, isGo ? 0.5 : 0.18);
    },
    /** A short three-note fanfare for the finish. */
    fanfare() {
      if (!ensure()) return;
      beep(523, 0.16, 0);
      beep(659, 0.16, 0.16);
      beep(784, 0.4, 0.32);
    },
  };
}
