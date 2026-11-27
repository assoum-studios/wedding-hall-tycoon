// Original procedural music and sound effects with the Web Audio API (no audio files to license),
// plus haptic vibration on taps and key moments.
let ctx: AudioContext | null = null; let master: GainNode | null = null; let musicGain: GainNode | null = null; let sfxGain: GainNode | null = null;
let musicVol = 0.6, sfxVol = 0.8, hapticsOn = true; let track: 'day' | 'party' | 'none' = 'none'; let timer: number | null = null; let step = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    master = ctx.createGain(); master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = musicVol * 0.35; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = sfxVol * 0.6; sfxGain.connect(master);
  } catch { ctx = null; }
  // Music asked for before the first tap starts now that sound is allowed.
  if (ctx && track !== 'none' && !timer) { const k = track; startTrack(k, nextTrack(k)); }
}
export function setVolumes(music: number, sound: number, haptics = true) { musicVol = music; sfxVol = sound; hapticsOn = haptics; if (musicGain) musicGain.gain.value = music * 0.35; if (sfxGain) sfxGain.gain.value = sound * 0.6; }
export function haptic(ms = 10) { if (hapticsOn && navigator.vibrate) try { navigator.vibrate(ms); } catch {} }
export function suspend(s: boolean) { if (!ctx) return; if (s) ctx.suspend(); else ctx.resume(); }

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, dest: AudioNode | null = sfxGain, attack = 0.005, slide = 0) {
  if (!ctx || !dest) return; const t0 = ctx.currentTime + when; const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t0 + dur);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(dur: number, vol: number, when = 0, filter = 1200, dest: AudioNode | null = sfxGain) {
  if (!ctx || !dest) return; const t0 = ctx.currentTime + when; const len = Math.floor(ctx.sampleRate * dur); const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = ctx.createBufferSource(); s.buffer = buf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filter; f.Q.value = 0.8; const g = ctx.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(dest); s.start(t0);
}
export function sfx(kind: 'tap' | 'coin' | 'cheer' | 'firework' | 'alert' | 'ring' | 'open' | 'success' | 'fail' | 'fix' | 'moment') {
  if (!ctx) return;
  switch (kind) {
    case 'tap': tone(880, 0.06, 'triangle', 0.15); break;
    case 'open': tone(520, 0.08, 'sine', 0.15); tone(780, 0.1, 'sine', 0.12, 0.05); break;
    case 'coin': tone(988, 0.08, 'square', 0.12); tone(1319, 0.25, 'square', 0.12, 0.07); break;
    case 'success': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.18, i * 0.09)); break;
    case 'fail': tone(330, 0.25, 'sawtooth', 0.12, 0, sfxGain, 0.01, 0.6); break;
    case 'alert': tone(740, 0.12, 'square', 0.12); tone(740, 0.12, 'square', 0.12, 0.18); haptic(40); break;
    case 'fix': tone(660, 0.1, 'triangle', 0.15); tone(990, 0.18, 'triangle', 0.15, 0.08); break;
    case 'moment': tone(1047, 0.3, 'sine', 0.2); tone(1568, 0.4, 'sine', 0.15, 0.1); haptic(25); break;
    case 'cheer': for (let i = 0; i < 6; i++) noise(0.6, 0.18, i * 0.05, 900 + Math.random() * 1200); break;
    case 'firework': noise(0.08, 0.4, 0, 3000); noise(1.2, 0.25, 0.08, 400); break;
    case 'ring': for (let i = 0; i < 4; i++) { tone(1320, 0.08, 'sine', 0.18, i * 0.16); tone(1660, 0.08, 'sine', 0.18, i * 0.16 + 0.08); } haptic(200); break;
  }
}

// ---- Music: a shuffled playlist of many generated tracks (calm day music, party music for the dancing) ----
// Every track has its own key, tempo, chord progression, two melody sections (A and B), instruments and rhythm,
// and after a few loops the next track in the shuffled playlist starts, so the music never feels repetitive.
interface Track { bpm: number; chords: number[][]; melA: number[]; melB: number[]; lead: OscillatorType; pad: OscillatorType; arp: boolean; swing: number; }
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
const PROGS_MAJ = [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 4], [5, 3, 0, 4], [0, 2, 3, 4], [0, 4, 3, 4], [3, 4, 0, 5], [0, 5, 1, 4]];
const PROGS_MIN = [[0, 5, 2, 6], [0, 3, 4, 4], [0, 6, 5, 4], [0, 5, 3, 4], [0, 2, 5, 4]];
function makeTrack(seed: number, party: boolean): Track {
  let x = seed * 9301 + 49297; const rnd = () => { x = (x * 9301 + 49297) % 233280; return x / 233280; };
  const minor = party ? rnd() < 0.5 : rnd() < 0.2; const scale = minor ? MINOR : MAJOR; const root = 55 + Math.floor(rnd() * 9);
  const prog = (minor ? PROGS_MIN : PROGS_MAJ)[Math.floor(rnd() * (minor ? PROGS_MIN.length : PROGS_MAJ.length))];
  const prog2 = rnd() < 0.5 ? prog : (minor ? PROGS_MIN : PROGS_MAJ)[Math.floor(rnd() * (minor ? PROGS_MIN.length : PROGS_MAJ.length))];
  const deg = (d: number, oct = 0) => root + scale[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);
  const chords = [...prog, ...prog2].map((d) => [deg(d), deg(d + 2), deg(d + 4), ...(rnd() < 0.4 ? [deg(d + 6)] : [])]);
  const mel = (len: number) => { const out: number[] = []; let d = 7 + Math.floor(rnd() * 4); for (let i = 0; i < len; i++) { if (rnd() < (party ? 0.22 : 0.18)) { out.push(0); continue; } d += Math.round((rnd() - 0.5) * 4); d = Math.max(5, Math.min(13, d)); out.push(deg(d, 1)); } return out; };
  const melA = mel(16); const melB = rnd() < 0.5 ? [...melA.slice(0, 8), ...mel(8)] : mel(16);
  const leads: OscillatorType[] = party ? ['square', 'sawtooth', 'triangle'] : ['triangle', 'sine', 'triangle'];
  return { bpm: party ? 112 + Math.floor(rnd() * 18) : 68 + Math.floor(rnd() * 28), chords, melA, melB, lead: leads[Math.floor(rnd() * leads.length)], pad: party ? 'triangle' : 'sine', arp: rnd() < 0.55, swing: rnd() < 0.3 ? 0.12 : 0 };
}
const DAY_TRACKS = Array.from({ length: 10 }, (_, i) => makeTrack(11 + i * 37, false));
const PARTY_TRACKS = Array.from({ length: 8 }, (_, i) => makeTrack(503 + i * 53, true));
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
let playlist: number[] = []; let lastIdx = -1;
function nextTrack(kind: 'day' | 'party') {
  const n = kind === 'day' ? DAY_TRACKS.length : PARTY_TRACKS.length;
  if (!playlist.length) { playlist = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5); if (playlist[0] === lastIdx && n > 1) playlist.push(playlist.shift()!); }
  lastIdx = playlist.shift()!; return (kind === 'day' ? DAY_TRACKS : PARTY_TRACKS)[lastIdx];
}
export function playMusic(kind: 'day' | 'party' | 'none') {
  if (track === kind) return; track = kind; playlist = []; if (timer) { clearTimeout(timer); timer = null; } if (kind === 'none' || !ctx) return;
  startTrack(kind, nextTrack(kind));
}
function startTrack(kind: 'day' | 'party', s: Track) {
  const beat = 60 / s.bpm / 2; step = 0; const total = s.chords.length * 8 * (kind === 'day' ? 4 : 6); // a few loops, then the next song
  const tick = () => {
    if (track !== kind) return;
    if (ctx && ctx.state === 'running') {
      const bar = Math.floor(step / 8) % s.chords.length; const ch = s.chords[bar]; const inB = Math.floor(step / (s.chords.length * 8)) % 2 === 1;
      if (step % 8 === 0) for (const n of ch) tone(mtof(n - 12), beat * 7.5, s.pad, kind === 'day' ? 0.05 : 0.045, 0, musicGain, 0.08);
      const mel = inB ? s.melB : s.melA; const m = mel[step % mel.length];
      if (m) tone(mtof(m), beat * (kind === 'day' ? 1.7 : 1.1), s.lead, kind === 'day' ? 0.06 : 0.035, 0, musicGain, 0.01);
      if (s.arp && step % 2 === 1) tone(mtof(ch[(step >> 1) % ch.length]), beat * 0.9, 'sine', kind === 'day' ? 0.025 : 0.02, 0, musicGain, 0.005);
      if (kind === 'party') { if (step % 2 === 0) tone(60, 0.15, 'sine', 0.32, 0, musicGain, 0.002, 0.4); if (step % 4 === 2) noise(0.12, 0.11, 0, 2500, musicGain); noise(0.03, 0.045, 0, 8000, musicGain); tone(mtof(ch[0] - 24), beat * 0.9, 'sawtooth', 0.045, 0, musicGain); }
      else if (step % 4 === 2) tone(mtof(ch[1]), beat, 'sine', 0.03, 0, musicGain);
    }
    step++;
    if (step >= total) { startTrack(kind, nextTrack(kind)); return; }
    timer = window.setTimeout(tick, beat * 1000 * (step % 2 ? 1 + s.swing : 1 - s.swing));
  };
  tick();
}
