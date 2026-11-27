/* ==========================================================================
   ADAMO FIBER QUEST — KEYCOM-90 Engine
   Vanilla ES6+, Zero external assets, Procedural SVG/Canvas + Web Audio 8-bit
   ========================================================================== */
(() => {
  'use strict';

  // ==================== PORT BITMASK CONSTANTS ====================
  const N = 1, E = 2, S = 4, W = 8;
  const OPPOSITE = { [N]: S, [E]: W, [S]: N, [W]: E };
  const DIRS = [
    { bit: N, dr: -1, dc: 0 },
    { bit: E, dr: 0, dc: 1 },
    { bit: S, dr: 1, dc: 0 },
    { bit: W, dr: 0, dc: -1 }
  ];

  const BASE_MASK = {
    straight: N | S,
    curve: N | E,
    tee: N | E | S,
    cross: N | E | S | W
  };

  function rotateMask(mask, steps) {
    let m = mask;
    const n = ((steps % 4) + 4) % 4;
    for (let i = 0; i < n; i++) {
      let next = 0;
      if (m & N) next |= E;
      if (m & E) next |= S;
      if (m & S) next |= W;
      if (m & W) next |= N;
      m = next;
    }
    return m;
  }

  function tileMask(tile) {
    if (!tile) return 0;
    if (tile.kind === 'olt' || tile.kind === 'cto' || tile.kind === 'house') {
      return tile.ports || 0;
    }
    if (tile.kind === 'cable') {
      if (tile.underground === 'rock' || tile.underground === 'pipe') return 0;
      if ((tile.underground === 'mole' || tile.underground === 'water') && !tile.repaired) return 0;
      return rotateMask(BASE_MASK[tile.shape], tile.rot);
    }
    return 0;
  }

  function tileSurfaceMask(tile) {
    if (!tile) return 0;
    if (tile.kind === 'cable') {
      return rotateMask(BASE_MASK[tile.shape], tile.rot);
    }
    return tile.ports || 0;
  }

  function minRotationsToMatch(shape, currentRot, targetRot) {
    const targetMask = rotateMask(BASE_MASK[shape], targetRot);
    for (let k = 0; k < 4; k++) {
      if (rotateMask(BASE_MASK[shape], currentRot + k) === targetMask) return k;
    }
    return 0;
  }

  // ==================== WEB AUDIO 8-BIT SYNTH + CHIPTUNE BGM ====================
  const Sound = (() => {
    let ctx = null;
    let enabled = true;
    let musicEnabled = true;
    let musicTimer = null;
    let stepIdx = 0;
    let duckUntil = 0;

    // Cheerful 90s retro puzzle-adventure melody (32 eighth-note steps, C major / A minor)
    // Frequencies in Hz (0 = rest)
    const LEAD_SEQ = [
      523.25, 659.25, 783.99, 659.25,  880.00, 783.99, 659.25, 0,
      587.33, 659.25, 698.46, 587.33,  783.99, 0,      659.25, 0,
      523.25, 659.25, 783.99, 1046.50, 987.77, 880.00, 783.99, 659.25,
      587.33, 783.99, 659.25, 587.33,  523.25, 0,      392.00, 0
    ];
    const BASS_SEQ = [
      130.81, 0, 196.00, 0,  164.81, 0, 196.00, 0,
      146.83, 0, 174.61, 0,  196.00, 0, 146.83, 0,
      130.81, 0, 196.00, 0,  220.00, 0, 164.81, 0,
      174.61, 0, 196.00, 0,  130.81, 0, 196.00, 0
    ];

    function ensure(forMusic = false) {
      if (!forMusic && !enabled) return null;
      if (forMusic && !musicEnabled) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function tone(freq, dur, type = 'square', gainVal = 0.09, delay = 0, freqEnd = null, forMusic = false) {
      const c = ensure(forMusic);
      if (!c) return;
      const now = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    function playMusicStep() {
      if (!musicEnabled || document.hidden) return;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const volScale = now < duckUntil ? 0.25 : 1;
      const lead = LEAD_SEQ[stepIdx % LEAD_SEQ.length];
      const bass = BASS_SEQ[stepIdx % BASS_SEQ.length];
      if (lead > 0) {
        tone(lead, 0.16, 'triangle', 0.042 * volScale, 0, null, true);
        tone(lead, 0.11, 'square', 0.012 * volScale, 0, null, true);
      }
      if (bass > 0) {
        tone(bass, 0.2, 'triangle', 0.036 * volScale, 0, null, true);
      }
      stepIdx = (stepIdx + 1) % LEAD_SEQ.length;
    }

    function startMusic() {
      if (!musicEnabled) return;
      ensure(true);
      if (!musicTimer) {
        musicTimer = setInterval(playMusicStep, 235); // ~127 BPM cheerful chiptune
      }
    }

    function stopMusic() {
      if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
    }

    function duck(seconds = 1.4) {
      if (ctx) duckUntil = ctx.currentTime + seconds;
    }

    return {
      isEnabled: () => enabled,
      isMusicEnabled: () => musicEnabled,
      unlockAndStartMusic() {
        ensure(true);
        if (musicEnabled) startMusic();
      },
      toggle() {
        enabled = !enabled;
        if (enabled) this.blip();
        return enabled;
      },
      toggleMusic() {
        musicEnabled = !musicEnabled;
        if (musicEnabled) {
          startMusic();
        } else {
          stopMusic();
        }
        return musicEnabled;
      },
      blip() {
        tone(520, 0.06, 'square', 0.07, 0, 680);
      },
      layer(on) {
        tone(on ? 320 : 520, 0.09, 'triangle', 0.09, 0, on ? 720 : 280);
      },
      repair() {
        tone(330, 0.08, 'sawtooth', 0.08, 0, 520);
        tone(520, 0.1, 'square', 0.08, 0.07, 880);
        tone(880, 0.12, 'triangle', 0.09, 0.14, 1175);
      },
      pulseStep(step) {
        const scale = [392, 440, 494, 523, 587, 659, 784, 880, 988, 1046];
        const f = scale[step % scale.length];
        tone(f, 0.07, 'triangle', 0.07);
      },
      boing() {
        tone(280, 0.16, 'triangle', 0.1, 0, 140);
        tone(170, 0.18, 'sine', 0.09, 0.12, 220);
      },
      win() {
        duck(1.6);
        const notes = [523, 659, 784, 1046, 784, 1046];
        const durs = [0.09, 0.09, 0.09, 0.18, 0.09, 0.28];
        let t = 0;
        notes.forEach((n, i) => {
          tone(n, durs[i], 'square', 0.08, t);
          t += durs[i] + 0.02;
        });
      },
      grandWin() {
        duck(2.2);
        const notes = [523, 659, 784, 1046, 988, 1046, 1318, 1568];
        let t = 0;
        notes.forEach((n, i) => {
          const d = i === notes.length - 1 ? 0.35 : 0.1;
          tone(n, d, 'square', 0.085, t);
          tone(n / 2, d, 'triangle', 0.06, t);
          t += d + 0.02;
        });
      }
    };
  })();

  // ==================== PROCEDURAL SVG SPRITES ====================
  const SVG = {
    keybot(mood = 'happy') {
      const mouth = mood === 'oops'
        ? '<rect x="26" y="42" width="12" height="4" fill="#FFD166"/>'
        : '<rect x="24" y="41" width="16" height="3" fill="#00F5FF"/><rect x="22" y="39" width="3" height="3" fill="#00F5FF"/><rect x="39" y="39" width="3" height="3" fill="#00F5FF"/>';
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
        <rect x="29" y="2" width="6" height="8" fill="#00F5FF"/>
        <rect x="26" y="0" width="12" height="4" fill="#FFD166"/>
        <rect x="14" y="10" width="36" height="10" fill="#D7244E"/>
        <rect x="10" y="18" width="44" height="5" fill="#9B1636"/>
        <rect x="16" y="23" width="32" height="26" fill="#F5F5F5"/>
        <rect x="20" y="27" width="24" height="19" fill="#29235C"/>
        <rect x="23" y="31" width="6" height="6" fill="#00F5FF"/>
        <rect x="35" y="31" width="6" height="6" fill="#00F5FF"/>
        ${mouth}
        <rect x="10" y="30" width="6" height="12" fill="#529ED8"/>
        <rect x="48" y="30" width="6" height="12" fill="#529ED8"/>
        <rect x="20" y="49" width="24" height="11" fill="#D7244E"/>
        <rect x="26" y="52" width="12" height="5" fill="#FFD166"/>
      </svg>`;
    },

    avatar(id) {
      if (id === 'keybot') return this.keybot('happy');
      if (id === 'tech_f') {
        return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <rect x="16" y="10" width="32" height="10" fill="#E30613"/>
          <rect x="12" y="18" width="40" height="4" fill="#A5040E"/>
          <rect x="14" y="22" width="36" height="24" fill="#5C3A21"/>
          <rect x="20" y="22" width="24" height="22" fill="#FFCC99"/>
          <rect x="24" y="29" width="4" height="5" fill="#1A1C2B"/>
          <rect x="36" y="29" width="4" height="5" fill="#1A1C2B"/>
          <rect x="26" y="37" width="12" height="3" fill="#C94C4C"/>
          <rect x="16" y="44" width="32" height="18" fill="#E30613"/>
          <rect x="24" y="44" width="16" height="18" fill="#FFD166"/>
          <rect x="28" y="48" width="8" height="10" fill="#00F5FF"/>
        </svg>`;
      }
      if (id === 'tech_m') {
        return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <rect x="16" y="8" width="32" height="12" fill="#FFD166"/>
          <rect x="12" y="18" width="40" height="4" fill="#E0A800"/>
          <rect x="26" y="11" width="12" height="5" fill="#E30613"/>
          <rect x="20" y="22" width="24" height="22" fill="#F2B880"/>
          <rect x="24" y="29" width="4" height="5" fill="#1A1C2B"/>
          <rect x="36" y="29" width="4" height="5" fill="#1A1C2B"/>
          <rect x="26" y="37" width="12" height="3" fill="#8C4A27"/>
          <rect x="16" y="44" width="32" height="18" fill="#2B2D42"/>
          <rect x="22" y="44" width="20" height="18" fill="#E30613"/>
          <rect x="28" y="48" width="8" height="10" fill="#00F5FF"/>
        </svg>`;
      }
      // Friendly mole
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
        <rect x="10" y="46" width="44" height="14" fill="#6D4C41"/>
        <rect x="18" y="16" width="28" height="32" fill="#8D6E63"/>
        <rect x="22" y="10" width="20" height="8" fill="#E30613"/>
        <rect x="23" y="24" width="5" height="5" fill="#111"/>
        <rect x="36" y="24" width="5" height="5" fill="#111"/>
        <rect x="27" y="31" width="10" height="7" fill="#FF8FA3"/>
        <rect x="26" y="39" width="5" height="5" fill="#FFF"/>
        <rect x="33" y="39" width="5" height="5" fill="#FFF"/>
      </svg>`;
    },

    cable(shape) {
      let paths = '';
      if (shape === 'straight') {
        paths = '<line x1="32" y1="0" x2="32" y2="64"/>';
      } else if (shape === 'curve') {
        paths = '<path d="M32 0 L32 32 L64 32" fill="none"/>';
      } else if (shape === 'tee') {
        paths = '<path d="M32 0 L32 64 M32 32 L64 32" fill="none"/>';
      } else if (shape === 'cross') {
        paths = '<path d="M32 0 L32 64 M0 32 L64 32" fill="none"/>';
      }
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <g stroke="#222634" stroke-width="18" stroke-linecap="butt" stroke-linejoin="miter">${paths}</g>
        <g class="fiber-core" stroke="#6C757D" stroke-width="10" stroke-linecap="butt" stroke-linejoin="miter">${paths}</g>
        <g class="fiber-pulse" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity="0">${paths}</g>
        <circle cx="32" cy="32" r="5" fill="#222634"/>
        <circle class="fiber-core" cx="32" cy="32" r="3" fill="#6C757D"/>
      </svg>`;
    },

    portStubs(ports) {
      let lines = '';
      if (ports & N) lines += '<line x1="32" y1="0" x2="32" y2="32"/>';
      if (ports & E) lines += '<line x1="32" y1="32" x2="64" y2="32"/>';
      if (ports & S) lines += '<line x1="32" y1="32" x2="32" y2="64"/>';
      if (ports & W) lines += '<line x1="0" y1="32" x2="32" y2="32"/>';
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <g stroke="#222634" stroke-width="16">${lines}</g>
        <g class="fiber-core" stroke="#6C757D" stroke-width="9">${lines}</g>
        <g class="fiber-pulse" stroke="#FFFFFF" stroke-width="3.5" opacity="0">${lines}</g>
      </svg>`;
    },

    olt() {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
        <rect x="29" y="4" width="6" height="10" fill="#CFD8DC"/>
        <rect x="24" y="2" width="16" height="4" fill="#00F5FF"/>
        <rect x="10" y="14" width="44" height="40" fill="#D7244E"/>
        <rect x="14" y="18" width="36" height="10" fill="#FFFFFF"/>
        <rect x="18" y="21" width="28" height="4" fill="#D7244E"/>
        <rect x="16" y="33" width="10" height="10" fill="#C3F8F9"/>
        <rect x="38" y="33" width="10" height="10" fill="#C3F8F9"/>
        <rect x="28" y="38" width="8" height="16" fill="#29235C"/>
        <rect x="8" y="54" width="48" height="6" fill="#29235C"/>
      </svg>`;
    },

    cto() {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
        <rect x="14" y="12" width="36" height="40" fill="#FFD166"/>
        <rect x="18" y="16" width="28" height="32" fill="#29235C"/>
        <rect x="22" y="20" width="20" height="8" fill="#D7244E"/>
        <rect x="24" y="32" width="6" height="6" fill="#00F5FF"/>
        <rect x="34" y="32" width="6" height="6" fill="#2DC26E"/>
        <rect x="22" y="41" width="20" height="4" fill="#FFD166"/>
      </svg>`;
    },

    house(variant = 'house') {
      if (variant === 'school') {
        return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <rect x="28" y="4" width="8" height="10" fill="#FFD166"/>
          <polygon points="32,12 8,28 56,28" fill="#D9534F"/>
          <rect x="12" y="28" width="40" height="28" fill="#FFF3D6"/>
          <rect x="16" y="34" width="8" height="8" fill="#2196F3"/>
          <rect x="40" y="34" width="8" height="8" fill="#2196F3"/>
          <rect x="27" y="40" width="10" height="16" fill="#8D5524"/>
        </svg>`;
      }
      if (variant === 'townhall') {
        return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <rect x="24" y="6" width="16" height="14" fill="#E0E6F0"/>
          <circle cx="32" cy="13" r="4" fill="#FFD166"/>
          <rect x="10" y="20" width="44" height="6" fill="#C9302C"/>
          <rect x="12" y="26" width="40" height="30" fill="#EDEFF5"/>
          <rect x="16" y="32" width="6" height="20" fill="#90A4AE"/>
          <rect x="42" y="32" width="6" height="20" fill="#90A4AE"/>
          <rect x="27" y="38" width="10" height="18" fill="#5D4037"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
        <polygon points="32,8 8,28 56,28" fill="#E65100"/>
        <rect x="42" y="10" width="8" height="12" fill="#8D6E63"/>
        <rect x="14" y="28" width="36" height="28" fill="#FFF8E1"/>
        <rect x="20" y="34" width="9" height="9" fill="#4FC3F7"/>
        <rect x="35" y="38" width="10" height="18" fill="#795548"/>
      </svg>`;
    },

    wifi() {
      return `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
        <circle cx="16" cy="16" r="15" fill="#0B132B" stroke="#00F5FF" stroke-width="2"/>
        <path d="M7 13 C12 8, 20 8, 25 13" fill="none" stroke="#00F5FF" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M10 17 C13.5 14, 18.5 14, 22 17" fill="none" stroke="#00F5FF" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="16" cy="22" r="2.4" fill="#39FF14"/>
      </svg>`;
    },

    obstacle(kind) {
      if (kind === 'river') {
        return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <rect x="0" y="0" width="64" height="64" fill="#1E88E5"/>
          <rect x="6" y="14" width="22" height="5" fill="#64B5F6"/>
          <rect x="34" y="30" width="24" height="5" fill="#64B5F6"/>
          <rect x="12" y="46" width="26" height="5" fill="#90CAF9"/>
        </svg>`;
      }
      if (kind === 'mountain') {
        return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <polygon points="32,8 6,56 58,56" fill="#607D8B"/>
          <polygon points="32,8 21,28 43,28" fill="#ECEFF1"/>
          <polygon points="48,22 30,56 62,56" fill="#455A64"/>
        </svg>`;
      }
      // tree
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
        <rect x="27" y="42" width="10" height="16" fill="#6D4C41"/>
        <rect x="14" y="24" width="36" height="20" fill="#1B5E20"/>
        <rect x="20" y="12" width="24" height="16" fill="#2E7D32"/>
        <rect x="24" y="16" width="8" height="6" fill="#66BB6A"/>
      </svg>`;
    },

    underground(kind) {
      if (kind === 'rock') {
        return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <polygon points="14,48 10,28 24,14 46,16 54,32 48,50 24,52" fill="#8D6E63" stroke="#FF4D6D" stroke-width="3"/>
          <polygon points="22,22 38,20 44,30 26,32" fill="#BCAAA4"/>
          <line x1="16" y1="16" x2="48" y2="48" stroke="#FF4D6D" stroke-width="5"/>
          <line x1="48" y1="16" x2="16" y2="48" stroke="#FF4D6D" stroke-width="5"/>
        </svg>`;
      }
      if (kind === 'pipe') {
        return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <rect x="8" y="20" width="48" height="24" fill="#1976D2" stroke="#FFD166" stroke-width="3"/>
          <rect x="12" y="26" width="40" height="6" fill="#64B5F6"/>
          <line x1="16" y1="14" x2="48" y2="50" stroke="#FF4D6D" stroke-width="5"/>
          <line x1="48" y1="14" x2="16" y2="50" stroke="#FF4D6D" stroke-width="5"/>
        </svg>`;
      }
      if (kind === 'mole') {
        return `<svg class="fault-pulse" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <circle cx="32" cy="32" r="28" fill="rgba(255,77,109,0.22)" stroke="#FFD166" stroke-width="3" stroke-dasharray="6 4"/>
          <rect x="18" y="20" width="28" height="28" fill="#6D4C41"/>
          <rect x="22" y="25" width="5" height="5" fill="#111"/>
          <rect x="37" y="25" width="5" height="5" fill="#111"/>
          <rect x="27" y="32" width="10" height="6" fill="#FF8FA3"/>
          <rect x="26" y="39" width="5" height="5" fill="#FFF"/>
          <rect x="33" y="39" width="5" height="5" fill="#FFF"/>
        </svg>`;
      }
      // water (flooded conduit)
      return `<svg class="fault-pulse" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
        <circle cx="32" cy="32" r="28" fill="rgba(33,150,243,0.32)" stroke="#00F5FF" stroke-width="3" stroke-dasharray="6 4"/>
        <path d="M32 14 C42 28, 46 36, 46 42 C46 50, 40 54, 32 54 C24 54, 18 50, 18 42 C18 36, 22 28, 32 14 Z" fill="#29B6F6"/>
        <rect x="26" y="36" width="5" height="8" fill="#B3E5FC"/>
      </svg>`;
    },

    spark(color = '#FFD166') {
      return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
        <polygon points="24,2 29,18 46,24 29,30 24,46 19,30 2,24 19,18" fill="${color}"/>
        <circle cx="24" cy="24" r="6" fill="#FFFFFF"/>
      </svg>`;
    }
  };

  // ==================== 6 STORY LEVELS (GUARANTEED SOLVABLE) ====================
  // Helper constructors
  const OLT = (r, c, ports) => ({ r, c, kind: 'olt', ports });
  const CTO = (r, c, ports) => ({ r, c, kind: 'cto', ports });
  const HOUSE = (r, c, ports, variant = 'house') => ({ r, c, kind: 'house', ports, variant });
  const CAB = (r, c, shape, solRot, underground = null) => ({
    r, c, kind: 'cable', shape, solRot, underground
  });
  const OBS = (r, c, obs) => ({ r, c, kind: 'obstacle', obs });

  const LEVELS = [
    {
      id: 1,
      size: 5,
      speedLabel: '1.000 Mb',
      title: '2007: ¡Nace la Fibra!',
      brief: '¡Hola! En 2007 Adamo empezó a traer internet superrápido. Toca los cables para conectar la Central con la primera casa.',
      winMsg: '¡Genial! La primera familia ya navega a 1.000 Mb con Adamo.',
      tiles: [
        OLT(2, 0, E),
        CAB(2, 1, 'curve', 3),
        CAB(1, 1, 'curve', 1),
        CAB(1, 2, 'straight', 1),
        CAB(1, 3, 'curve', 2),
        CAB(2, 3, 'curve', 0),
        HOUSE(2, 4, W, 'house'),
        OBS(2, 2, 'tree'), OBS(3, 2, 'tree'), OBS(0, 4, 'tree'), OBS(4, 0, 'tree'), OBS(4, 3, 'tree')
      ]
    },
    {
      id: 2,
      size: 5,
      speedLabel: '1.000 Mb',
      title: '¡Conectando el Barrio!',
      brief: '¡Más familias quieren fibra! Pasa por la Caja CTO para repartir luz a las dos casas a la vez.',
      winMsg: '¡Brillante! La caja CTO ha repartido señal perfecta por todo el barrio.',
      tiles: [
        OLT(2, 0, E),
        CAB(2, 1, 'straight', 1),
        CTO(2, 2, W | E),
        CAB(2, 3, 'tee', 2),
        CAB(1, 3, 'straight', 0),
        CAB(0, 3, 'curve', 1),
        HOUSE(0, 4, W, 'house'),
        CAB(3, 3, 'straight', 0),
        CAB(4, 3, 'curve', 0),
        HOUSE(4, 4, W, 'house'),
        OBS(0, 1, 'tree'), OBS(1, 1, 'tree'), OBS(3, 1, 'tree'), OBS(4, 1, 'tree'), OBS(2, 4, 'tree')
      ]
    },
    {
      id: 3,
      size: 6,
      speedLabel: '1.000 Mb',
      title: '¡Fibra para los Pueblos!',
      brief: 'Adamo lleva fibra a pueblos entre montañas y ríos. ¡Ojo! Activa la capa SUBSUELO de KeyCom para ver qué rocas bloquean los atajos.',
      winMsg: '¡Bien visto en KeyCom! Esquivaste las rocas subterráneas como un auténtico pro.',
      tiles: [
        OLT(2, 0, E),
        CAB(2, 1, 'tee', 3),
        CAB(2, 2, 'straight', 1, 'rock'),
        CAB(1, 1, 'curve', 1),
        CAB(1, 2, 'straight', 1),
        CAB(1, 3, 'curve', 2),
        CTO(2, 3, N | E | S | W),
        CAB(2, 4, 'tee', 2),
        CAB(1, 4, 'curve', 1),
        HOUSE(1, 5, W, 'house'),
        CAB(3, 4, 'straight', 0),
        CAB(4, 4, 'tee', 3),
        HOUSE(4, 5, W, 'house'),
        CAB(3, 3, 'straight', 0, 'pipe'),
        CAB(4, 3, 'curve', 0),
        OBS(0, 2, 'mountain'), OBS(0, 3, 'mountain'), OBS(0, 4, 'mountain'),
        OBS(4, 0, 'river'), OBS(5, 0, 'river'), OBS(5, 1, 'river'), OBS(5, 2, 'river'),
        OBS(3, 0, 'tree'), OBS(3, 1, 'tree'), OBS(0, 5, 'tree'), OBS(5, 5, 'tree')
      ]
    },
    {
      id: 4,
      size: 6,
      speedLabel: '1.000 Mb',
      title: '¡Alerta! El Topo Travieso',
      brief: '¡Alarma en KeyCom! Un topo juguetón ha mordido cables bajo tierra. Activa SUBSUELO, tócalos para repararlos y devuelve el Wi-Fi al pueblo.',
      winMsg: '¡Empalme perfecto! El colegio rural y las casas vuelven a tener Wi-Fi a tope.',
      tiles: [
        OLT(0, 1, S),
        CAB(1, 1, 'straight', 0, 'mole'),
        CAB(2, 1, 'curve', 0),
        CTO(2, 2, W | E | S),
        CAB(2, 3, 'straight', 1),
        CAB(2, 4, 'tee', 2),
        CAB(1, 4, 'straight', 0),
        HOUSE(0, 4, S, 'house'),
        CAB(3, 4, 'tee', 2, 'mole'),
        CAB(4, 4, 'curve', 0),
        HOUSE(4, 5, W, 'school'),
        CAB(3, 2, 'tee', 0),
        CAB(3, 3, 'straight', 1, 'rock'),
        CAB(4, 2, 'straight', 0),
        CAB(5, 2, 'curve', 3),
        HOUSE(5, 1, E, 'house'),
        OBS(0, 0, 'mountain'), OBS(0, 5, 'mountain'), OBS(1, 5, 'mountain'),
        OBS(4, 0, 'river'), OBS(5, 0, 'river'),
        OBS(0, 2, 'tree'), OBS(0, 3, 'tree'), OBS(1, 0, 'tree'), OBS(3, 0, 'tree'), OBS(5, 4, 'tree'), OBS(5, 5, 'tree')
      ]
    },
    {
      id: 5,
      size: 6,
      speedLabel: '5.000 Mb',
      title: '¡Tormenta en el Valle!',
      brief: '¡Ha llovido mucho y hay conductos inundados bajo tierra! Usa SUBSUELO para bombear el agua, ahuyentar al topo y conectar el ayuntamiento.',
      winMsg: '¡Imparable! Ni la tormenta pudo frenar la red de fibra de Adamo.',
      tiles: [
        OLT(5, 0, E),
        CAB(5, 1, 'tee', 3),
        CAB(4, 1, 'straight', 0, 'water'),
        CAB(3, 1, 'curve', 1),
        CAB(3, 2, 'tee', 2),
        CAB(5, 2, 'curve', 3),
        CAB(4, 2, 'straight', 0, 'rock'),
        CTO(2, 2, N | E | S | W),
        CAB(1, 2, 'straight', 0, 'mole'),
        HOUSE(0, 2, S, 'townhall'),
        CAB(2, 3, 'straight', 1),
        CAB(2, 4, 'tee', 2),
        CAB(1, 4, 'straight', 0),
        CAB(0, 4, 'curve', 1),
        HOUSE(0, 5, W, 'house'),
        CAB(3, 4, 'straight', 0, 'water'),
        CAB(4, 4, 'straight', 0),
        CAB(5, 4, 'curve', 0),
        HOUSE(5, 5, W, 'house'),
        OBS(0, 0, 'mountain'), OBS(0, 1, 'mountain'), OBS(1, 5, 'mountain'), OBS(2, 5, 'mountain'),
        OBS(1, 0, 'river'), OBS(2, 0, 'river'), OBS(3, 0, 'river'),
        OBS(4, 0, 'tree'), OBS(3, 5, 'tree'), OBS(4, 5, 'tree'), OBS(1, 3, 'tree'), OBS(4, 3, 'tree')
      ]
    },
    {
      id: 6,
      size: 7,
      speedLabel: '10.000 Mb',
      title: '¡Misión Final: 10.000 Mb!',
      brief: '¡El gran reto final! Conecta las dos cajas CTO, esquiva las rocas ocultas y repara las averías para encender la fibra de 10.000 Mb.',
      winMsg: '¡LEYENDA DE KEYCOM! Has llevado 10.000 Mb a todo el valle. ¡Tu Carnet Oficial te espera!',
      tiles: [
        OLT(3, 0, E),
        CAB(3, 1, 'straight', 1, 'mole'),
        CTO(3, 2, N | E | S | W),
        CAB(2, 2, 'tee', 0),
        CAB(1, 2, 'straight', 0),
        HOUSE(0, 2, S, 'house'),
        CAB(4, 2, 'tee', 0, 'water'),
        CAB(5, 2, 'straight', 0),
        HOUSE(6, 2, N, 'house'),
        CAB(3, 3, 'straight', 1, 'rock'),
        CAB(3, 4, 'straight', 1),
        CAB(2, 3, 'straight', 1),
        CAB(2, 4, 'straight', 1, 'mole'),
        CAB(2, 5, 'tee', 2),
        CAB(1, 5, 'straight', 0),
        CAB(0, 5, 'curve', 1),
        HOUSE(0, 6, W, 'school'),
        CTO(3, 5, N | E | S | W),
        CAB(4, 3, 'straight', 1),
        CAB(4, 4, 'straight', 1, 'pipe'),
        CAB(4, 5, 'tee', 2),
        CAB(5, 5, 'straight', 0),
        CAB(6, 5, 'curve', 0),
        HOUSE(6, 6, W, 'townhall'),
        OBS(0, 0, 'mountain'), OBS(0, 1, 'mountain'), OBS(1, 0, 'mountain'), OBS(0, 4, 'mountain'),
        OBS(6, 0, 'mountain'), OBS(6, 1, 'mountain'),
        OBS(4, 0, 'river'), OBS(5, 0, 'river'), OBS(5, 1, 'river'),
        OBS(1, 6, 'river'), OBS(2, 6, 'river'), OBS(4, 6, 'river'), OBS(5, 6, 'river'),
        OBS(1, 3, 'tree'), OBS(1, 4, 'tree'), OBS(5, 3, 'tree'), OBS(5, 4, 'tree'), OBS(2, 0, 'tree'), OBS(2, 1, 'tree')
      ]
    }
  ];

  // ==================== PROCEDURAL INFINITE LEVEL GENERATOR ====================
  function maskToShapeAndRot(mask) {
    for (const shape of ['straight', 'curve', 'tee', 'cross']) {
      for (let rot = 0; rot < 4; rot++) {
        if (rotateMask(BASE_MASK[shape], rot) === mask) {
          return { shape, solRot: rot };
        }
      }
    }
    return null;
  }

  function generateInfiniteLevel(streak) {
    const size = streak >= 3 ? 7 : 6;
    const targetHouses = Math.min(4, 2 + Math.floor(streak / 2));

    for (let attempt = 0; attempt < 30; attempt++) {
      // Randomized spanning tree via DFS from OLT
      const oltR = Math.floor(Math.random() * size);
      const oltC = 0;
      const visited = Array.from({ length: size }, () => Array(size).fill(false));
      const adj = Array.from({ length: size }, () => Array(size).fill(0));
      const parent = Array.from({ length: size }, () => Array(size).fill(null));
      const depth = Array.from({ length: size }, () => Array(size).fill(0));

      const stack = [[oltR, oltC]];
      visited[oltR][oltC] = true;

      while (stack.length) {
        const [r, c] = stack[stack.length - 1];
        const neighbors = DIRS
          .map(d => ({ nr: r + d.dr, nc: c + d.dc, bit: d.bit }))
          .filter(n => n.nr >= 0 && n.nr < size && n.nc >= 0 && n.nc < size && !visited[n.nr][n.nc]);
        if (!neighbors.length) {
          stack.pop();
          continue;
        }
        const pick = neighbors[Math.floor(Math.random() * neighbors.length)];
        visited[pick.nr][pick.nc] = true;
        adj[r][c] |= pick.bit;
        adj[pick.nr][pick.nc] |= OPPOSITE[pick.bit];
        parent[pick.nr][pick.nc] = [r, c];
        depth[pick.nr][pick.nc] = depth[r][c] + 1;
        stack.push([pick.nr, pick.nc]);
      }

      // Pick far cells as houses
      const candidates = [];
      for (let r = 0; r < size; r++) {
        for (let c = 2; c < size; c++) {
          if (depth[r][c] >= size) candidates.push({ r, c, d: depth[r][c] });
        }
      }
      candidates.sort((a, b) => b.d - a.d);
      const houses = [];
      for (const cand of candidates) {
        if (houses.length >= targetHouses) break;
        const tooClose = houses.some(h => Math.abs(h.r - cand.r) + Math.abs(h.c - cand.c) < 2);
        if (!tooClose) houses.push(cand);
      }
      if (houses.length < 2) continue;

      // Prune tree to only keep paths from OLT to chosen houses
      const usedMask = Array.from({ length: size }, () => Array(size).fill(0));
      const onPath = Array.from({ length: size }, () => Array(size).fill(false));
      onPath[oltR][oltC] = true;

      for (const h of houses) {
        let cur = [h.r, h.c];
        while (cur && !(cur[0] === oltR && cur[1] === oltC)) {
          const [cr, cc] = cur;
          const p = parent[cr][cc];
          if (!p) break;
          const [pr, pc] = p;
          onPath[cr][cc] = true;
          onPath[pr][pc] = true;
          const dir = DIRS.find(d => pr + d.dr === cr && pc + d.dc === cc);
          usedMask[pr][pc] |= dir.bit;
          usedMask[cr][cc] |= OPPOSITE[dir.bit];
          cur = p;
        }
      }

      // Ensure no house has degree > 1 (pick only leaf houses)
      const houseSet = new Set(houses.map(h => `${h.r},${h.c}`));
      const validHouses = houses.filter(h => {
        const m = usedMask[h.r][h.c];
        return m === N || m === E || m === S || m === W;
      });
      if (validHouses.length < 2) continue;
      const finalHouseSet = new Set(validHouses.map(h => `${h.r},${h.c}`));

      // Pick 1 internal node as CTO
      const internalNodes = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const key = `${r},${c}`;
          if (onPath[r][c] && !(r === oltR && c === oltC) && !finalHouseSet.has(key)) {
            internalNodes.push({ r, c, mask: usedMask[r][c] });
          }
        }
      }
      if (internalNodes.length < 4) continue;

      const ctoNode = internalNodes[Math.floor(internalNodes.length / 2)];
      const tiles = [];
      tiles.push(OLT(oltR, oltC, usedMask[oltR][oltC]));
      tiles.push(CTO(ctoNode.r, ctoNode.c, usedMask[ctoNode.r][ctoNode.c]));

      const variants = ['house', 'school', 'townhall', 'house'];
      validHouses.forEach((h, idx) => {
        tiles.push(HOUSE(h.r, h.c, usedMask[h.r][h.c], variants[idx % variants.length]));
      });

      const cableNodes = internalNodes.filter(n => !(n.r === ctoNode.r && n.c === ctoNode.c));
      // Pick 1-2 faults (mole or water)
      const faultCount = Math.min(2, 1 + Math.floor(streak / 2));
      const shuffledCables = [...cableNodes].sort(() => Math.random() - 0.5);
      const faultKeys = new Map();
      for (let i = 0; i < Math.min(faultCount, shuffledCables.length); i++) {
        const fn = shuffledCables[i];
        faultKeys.set(`${fn.r},${fn.c}`, i % 2 === 0 ? 'mole' : 'water');
      }

      for (const cn of cableNodes) {
        const sr = maskToShapeAndRot(cn.mask);
        if (!sr) continue;
        const ug = faultKeys.get(`${cn.r},${cn.c}`) || null;
        tiles.push(CAB(cn.r, cn.c, sr.shape, sr.solRot, ug));
      }

      // Add scenic obstacles and 1 decoy rock on empty cells
      const occupied = new Set(tiles.map(t => `${t.r},${t.c}`));
      const empties = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!occupied.has(`${r},${c}`)) empties.push({ r, c });
        }
      }
      empties.sort(() => Math.random() - 0.5);
      const obsTypes = ['tree', 'mountain', 'river'];
      empties.slice(0, Math.min(empties.length, size + 2)).forEach((e, i) => {
        if (i === 0) {
          tiles.push(CAB(e.r, e.c, 'straight', Math.random() < 0.5 ? 0 : 1, 'rock'));
        } else {
          tiles.push(OBS(e.r, e.c, obsTypes[i % obsTypes.length]));
        }
      });

      return {
        id: 'inf',
        size,
        speedLabel: '10.000 Mb',
        title: `Reto Infinito #${streak + 1}`,
        brief: `¡Nuevo sector rural generado por KeyCom! Conecta todas las casas y revisa SUBSUELO si detectas averías.`,
        winMsg: `¡Racha ${streak + 1}! KeyCom ha validado la nueva red al instante.`,
        tiles
      };
    }

    // Fallback to Level 6 if generator ever retries out
    return { ...LEVELS[5], id: 'inf', title: `Reto Infinito #${streak + 1}` };
  }

  // ==================== BFS ENGINE ====================
  function runBFS(grid, size) {
    const powered = Array.from({ length: size }, () => Array(size).fill(false));
    const dist = Array.from({ length: size }, () => Array(size).fill(-1));
    const queue = [];

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const t = grid[r][c];
        if (t && t.kind === 'olt') {
          powered[r][c] = true;
          dist[r][c] = 0;
          queue.push([r, c]);
        }
      }
    }

    let head = 0;
    const visitOrder = [];
    let blockedReason = null;

    while (head < queue.length) {
      const [r, c] = queue[head++];
      visitOrder.push({ r, c, d: dist[r][c] });
      const mask = tileMask(grid[r][c]);

      for (const d of DIRS) {
        if (!(mask & d.bit)) continue;
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const nt = grid[nr][nc];
        if (!nt) continue;

        // Detect if signal hits a hidden underground fault or rock!
        if (nt.kind === 'cable' && (tileSurfaceMask(nt) & OPPOSITE[d.bit])) {
          if ((nt.underground === 'mole' || nt.underground === 'water') && !nt.repaired) {
            blockedReason = nt.underground;
          } else if (nt.underground === 'rock' || nt.underground === 'pipe') {
            blockedReason = 'rock';
          }
        }

        const nMask = tileMask(nt);
        if ((nMask & OPPOSITE[d.bit]) && !powered[nr][nc]) {
          powered[nr][nc] = true;
          dist[nr][nc] = dist[r][c] + 1;
          queue.push([nr, nc]);
        }
      }
    }

    let totalTargets = 0;
    let litTargets = 0;
    let allCtosLit = true;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const t = grid[r][c];
        if (!t) continue;
        if (t.kind === 'house') {
          totalTargets++;
          if (powered[r][c]) litTargets++;
        }
        if (t.kind === 'cto' && !powered[r][c]) {
          allCtosLit = false;
        }
      }
    }

    const solved = totalTargets > 0 && litTargets === totalTargets && allCtosLit;
    return { powered, dist, visitOrder, solved, litTargets, totalTargets, allCtosLit, blockedReason };
  }

  // ==================== STORAGE (PROGRESS & RECORDS) ====================
  const STORAGE_KEY = 'adamo_fiber_quest_v1';
  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      unlocked: 1,
      stars: {},
      completedCampaign: false,
      bestInfinite: 0,
      playerName: '',
      avatar: 'keybot'
    };
  }

  function writeSave(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  // ==================== GAME STATE ====================
  const state = {
    save: loadSave(),
    mode: 'campaign', // 'campaign' | 'infinite'
    levelIdx: 0,
    infiniteStreak: 0,
    levelDef: null,
    size: 5,
    grid: [],
    moves: 0,
    parMoves: 0,
    layers: { map: true, subsoil: false, fiber: true },
    busy: false,
    hintTile: null,
    lastBFS: null,
    customPhotoDataUrl: null
  };

  // ==================== DOM REFERENCES ====================
  const $ = id => document.getElementById(id);
  const screens = {
    title: $('screen-title'),
    levels: $('screen-levels'),
    game: $('screen-game'),
    carnet: $('screen-carnet')
  };

  const els = {
    btnHome: $('btn-home'),
    btnMusic: $('btn-music'),
    btnSound: $('btn-sound'),
    btnStart: $('btn-start'),
    btnLevels: $('btn-levels'),
    btnInfiniteHome: $('btn-infinite-home'),
    btnCarnetHome: $('btn-carnet-home'),
    btnLevelsBack: $('btn-levels-back'),
    btnInfiniteSelect: $('btn-infinite-select'),
    levelsGrid: $('levels-grid'),
    totalStarsPill: $('total-stars-pill'),
    infiniteDesc: $('infinite-desc'),
    hudLevel: $('hud-level'),
    hudTitle: $('hud-title'),
    hudSpeed: $('hud-speed'),
    hudMoves: $('hud-moves'),
    toggleMap: $('toggle-map'),
    toggleSubsoil: $('toggle-subsoil'),
    toggleFiber: $('toggle-fiber'),
    keybotMsg: $('keybot-msg'),
    boardFrame: $('board-frame'),
    gridBoard: $('grid-board'),
    fxLayer: $('fx-layer'),
    btnSend: $('btn-send'),
    btnSendText: $('btn-send-text'),
    btnHint: $('btn-hint'),
    btnReset: $('btn-reset'),
    modalBackdrop: $('modal-backdrop'),
    modalKeybot: $('modal-keybot'),
    modalTag: $('modal-tag'),
    modalTitle: $('modal-title'),
    modalStars: $('modal-stars'),
    modalText: $('modal-text'),
    modalStats: $('modal-stats'),
    modalBtnPrimary: $('modal-btn-primary'),
    modalBtnSecondary: $('modal-btn-secondary'),
    cardAvatarPreview: $('card-avatar-preview'),
    cardNamePreview: $('card-name-preview'),
    cardRankPreview: $('card-rank-preview'),
    cardStarsPreview: $('card-stars-preview'),
    cardSpeed: $('card-speed'),
    playerNameInput: $('player-name-input'),
    avatarPicker: $('avatar-picker'),
    selfieFileInput: $('selfie-file-input'),
    btnTakeSelfie: $('btn-take-selfie'),
    btnClearSelfie: $('btn-clear-selfie'),
    btnSaveCarnet: $('btn-save-carnet'),
    btnShareCarnet: $('btn-share-carnet'),
    btnCarnetInfinite: $('btn-carnet-infinite'),
    btnPlayAgain: $('btn-play-again'),
    confettiCanvas: $('confetti-canvas'),
    exportCanvas: $('carnet-export-canvas')
  };

  // ==================== NAVIGATION ====================
  function showScreen(name) {
    Object.entries(screens).forEach(([k, el]) => {
      el.classList.toggle('active', k === name);
    });
    if (name === 'title') refreshTitleUI();
    if (name === 'levels') renderLevelSelect();
    if (name === 'carnet') renderCarnetScreen();
  }

  function getTotalStars() {
    return Object.values(state.save.stars).reduce((a, b) => a + b, 0);
  }

  function refreshTitleUI() {
    const done = state.save.completedCampaign;
    els.btnInfiniteHome.classList.toggle('hidden', !done);
    els.btnCarnetHome.classList.toggle('hidden', !done);
  }

  function renderLevelSelect() {
    els.totalStarsPill.textContent = `★ ${getTotalStars()} / ${LEVELS.length * 3}`;
    els.levelsGrid.innerHTML = '';

    LEVELS.forEach((lvl, idx) => {
      const unlocked = lvl.id <= state.save.unlocked;
      const earned = state.save.stars[lvl.id] || 0;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'level-card';
      card.disabled = !unlocked;
      const starsStr = unlocked
        ? '★'.repeat(earned) + '☆'.repeat(3 - earned)
        : '🔒';
      card.innerHTML = `
        <span class="level-card-num">NIVEL ${lvl.id} · ${lvl.size}x${lvl.size}</span>
        <span class="level-card-title">${lvl.title}</span>
        <span class="level-card-stars">${starsStr}</span>
      `;
      card.addEventListener('click', () => {
        Sound.blip();
        startCampaignLevel(idx);
      });
      els.levelsGrid.appendChild(card);
    });

    if (state.save.completedCampaign) {
      els.infiniteDesc.textContent = `Tableros infinitos de KeyCom · Mejor racha: ${state.save.bestInfinite}`;
      els.btnInfiniteSelect.disabled = false;
      els.btnInfiniteSelect.textContent = '▶ JUGAR INFINITO';
    } else {
      els.infiniteDesc.textContent = 'Completa los 6 niveles para desbloquear tableros infinitos';
      els.btnInfiniteSelect.disabled = true;
      els.btnInfiniteSelect.textContent = '🔒 BLOQUEADO';
    }
  }

  // ==================== BUILD & SCRAMBLE LEVEL ====================
  function buildGridFromDef(def) {
    const grid = Array.from({ length: def.size }, () => Array(def.size).fill(null));
    for (const item of def.tiles) {
      grid[item.r][item.c] = {
        ...item,
        rot: item.solRot !== undefined ? item.solRot : 0,
        visualDeg: item.solRot !== undefined ? item.solRot * 90 : 0,
        repaired: false
      };
    }
    return grid;
  }

  function scrambleGrid(grid, size) {
    let par = 0;
    const rotatable = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const t = grid[r][c];
        if (!t || t.kind !== 'cable') continue;
        if (t.underground === 'mole' || t.underground === 'water') {
          par += 1; // 1 tap to repair
        }
        if (t.shape === 'cross') continue;
        rotatable.push(t);
      }
    }

    // Rotate each rotatable tile 1..3 times (1 for straight)
    for (let attempt = 0; attempt < 10; attempt++) {
      for (const t of rotatable) {
        const turns = t.shape === 'straight' ? 1 : (1 + Math.floor(Math.random() * 3));
        t.rot = (t.solRot + turns) % 4;
        t.visualDeg = t.rot * 90;
      }
      if (!runBFS(grid, size).solved) break;
    }

    for (const t of rotatable) {
      if (t.underground === 'rock' || t.underground === 'pipe') continue;
      par += minRotationsToMatch(t.shape, t.rot, t.solRot);
    }
    return Math.max(1, par);
  }

  function startCampaignLevel(idx, showBrief = true) {
    state.mode = 'campaign';
    state.levelIdx = idx;
    loadLevel(LEVELS[idx], showBrief);
  }

  function startInfiniteMode(resetStreak = true) {
    state.mode = 'infinite';
    if (resetStreak) state.infiniteStreak = 0;
    const def = generateInfiniteLevel(state.infiniteStreak);
    loadLevel(def, true);
  }

  function loadLevel(def, showBrief) {
    state.levelDef = def;
    state.size = def.size;
    state.grid = buildGridFromDef(def);
    state.parMoves = scrambleGrid(state.grid, def.size);
    state.moves = 0;
    state.busy = false;
    state.hintTile = null;
    state.layers = { map: true, subsoil: false, fiber: true };

    els.hudLevel.textContent = state.mode === 'infinite'
      ? `RACHA ${state.infiniteStreak + 1}`
      : `NIVEL ${def.id}/${LEVELS.length}`;
    els.hudTitle.textContent = def.title;
    els.hudSpeed.textContent = def.speedLabel;
    els.hudMoves.textContent = 'GIROS: 0';
    els.btnSendText.textContent = `¡ENVIAR LUZ ${def.speedLabel}!`;
    setKeybotMessage(def.brief);

    syncLayerUI();
    renderBoard();
    updateBFSAndVisuals();
    showScreen('game');

    if (showBrief) {
      openModal({
        tag: state.mode === 'infinite' ? 'MODO INFINITO KEYCOM' : `MISIÓN ${def.id} DE ${LEVELS.length}`,
        title: def.title,
        text: def.brief,
        primaryLabel: '¡A CONECTAR!',
        onPrimary: closeModal
      });
    }
  }

  // ==================== BOARD RENDERING ====================
  function renderBoard() {
    const size = state.size;
    els.gridBoard.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    els.gridBoard.style.gridTemplateRows = `repeat(${size}, 1fr)`;
    els.gridBoard.innerHTML = '';

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const tile = state.grid[r][c];
        const cell = document.createElement('div');
        cell.className = 'tile';
        cell.dataset.r = r;
        cell.dataset.c = c;
        cell.setAttribute('role', 'gridcell');

        if (tile) {
          populateTileDOM(cell, tile);
        }

        cell.addEventListener('click', () => handleTileTap(r, c));
        els.gridBoard.appendChild(cell);
      }
    }
  }

  function populateTileDOM(cell, tile) {
    cell.innerHTML = '';
    cell.classList.remove('rotatable', 'has-fault', 'has-rock');

    if (tile.kind === 'obstacle') {
      cell.innerHTML = `<div class="tile-layer surface-deco">${SVG.obstacle(tile.obs)}</div>`;
      return;
    }

    if (tile.kind === 'olt') {
      cell.innerHTML = `
        <div class="tile-layer">${SVG.portStubs(tile.ports)}</div>
        <div class="tile-layer">${SVG.olt()}</div>
      `;
      return;
    }

    if (tile.kind === 'cto') {
      cell.innerHTML = `
        <div class="tile-layer">${SVG.portStubs(tile.ports)}</div>
        <div class="tile-layer">${SVG.cto()}</div>
      `;
      return;
    }

    if (tile.kind === 'house') {
      cell.innerHTML = `
        <div class="tile-layer">${SVG.portStubs(tile.ports)}</div>
        <div class="tile-layer">${SVG.house(tile.variant)}</div>
        <div class="wifi-badge">${SVG.wifi()}</div>
      `;
      return;
    }

    if (tile.kind === 'cable') {
      const hasActiveFault = (tile.underground === 'mole' || tile.underground === 'water') && !tile.repaired;
      const hasRock = tile.underground === 'rock' || tile.underground === 'pipe';

      if (!hasActiveFault) cell.classList.add('rotatable');
      if (hasActiveFault) cell.classList.add('has-fault');
      if (hasRock) cell.classList.add('has-rock');

      const cableHtml = `
        <div class="tile-layer">
          <div class="cable-rotor" style="transform: rotate(${tile.visualDeg}deg)">
            ${SVG.cable(tile.shape)}
          </div>
        </div>
      `;

      let ugHtml = '';
      if (hasActiveFault || hasRock) {
        ugHtml = `<div class="tile-layer subsoil-sprite">${SVG.underground(tile.underground)}</div>`;
      }

      cell.innerHTML = cableHtml + ugHtml;
    }
  }

  function getCellEl(r, c) {
    return els.gridBoard.children[r * state.size + c];
  }

  // ==================== INTERACTION ====================
  function handleTileTap(r, c) {
    if (state.busy) return;
    const tile = state.grid[r][c];
    if (!tile || tile.kind !== 'cable') return;

    clearHint();

    // Case 1: Underground fault (mole/water)
    if ((tile.underground === 'mole' || tile.underground === 'water') && !tile.repaired) {
      if (state.layers.subsoil) {
        tile.repaired = true;
        state.moves++;
        els.hudMoves.textContent = `GIROS: ${state.moves}`;
        Sound.repair();
        vibrate(25);
        spawnSpark(r, c, '#00F5FF');
        populateTileDOM(getCellEl(r, c), tile);
        setKeybotMessage(
          tile.underground === 'mole'
            ? '¡Zas! Topo ahuyentado y fibra empalmada. ¡Ahora puedes girar este cable!'
            : '¡Agua bombeada! Conducto seco y listo para transmitir luz.'
        );
        updateBFSAndVisuals();
      } else {
        Sound.boing();
        setKeybotMessage('¡Uy! Este cable está atascado bajo tierra. Activa 🔍 SUBSUELO en KeyCom.');
        els.toggleSubsoil.classList.add('hint-glow');
      }
      return;
    }

    // Case 2: Underground rock/pipe when subsoil is ON
    if ((tile.underground === 'rock' || tile.underground === 'pipe') && state.layers.subsoil) {
      Sound.boing();
      spawnSpark(r, c, '#FF4D6D');
      setKeybotMessage('¡Aquí hay una roca o tubería bajo tierra! La fibra no pasa por aquí, busca un desvío.');
      return;
    }

    // Case 3: Normal cable rotation
    tile.rot = (tile.rot + 1) % 4;
    tile.visualDeg += 90;
    state.moves++;
    els.hudMoves.textContent = `GIROS: ${state.moves}`;
    Sound.blip();
    vibrate(10);

    const cell = getCellEl(r, c);
    const rotor = cell.querySelector('.cable-rotor');
    if (rotor) {
      rotor.style.transform = `rotate(${tile.visualDeg}deg)`;
    }

    updateBFSAndVisuals();
  }

  function updateBFSAndVisuals() {
    const res = runBFS(state.grid, state.size);
    state.lastBFS = res;

    for (let r = 0; r < state.size; r++) {
      for (let c = 0; c < state.size; c++) {
        const cell = getCellEl(r, c);
        if (cell) cell.classList.toggle('powered', res.powered[r][c]);
      }
    }

    els.btnSend.classList.toggle('ready', res.solved);
    if (res.solved) {
      els.btnSendText.textContent = `¡PULSA PARA ENVIAR ${state.levelDef.speedLabel}! ✨`;
      setKeybotMessage('¡Circuito completo! Pulsa el botón verde para lanzar el pulso de fibra.');
    } else {
      els.btnSendText.textContent = `¡ENVIAR LUZ ${state.levelDef.speedLabel}!`;
    }
  }

  // ==================== LAYERS ====================
  function syncLayerUI() {
    els.toggleMap.classList.toggle('active', state.layers.map);
    els.toggleMap.setAttribute('aria-pressed', String(state.layers.map));
    els.toggleSubsoil.classList.toggle('active', state.layers.subsoil);
    els.toggleSubsoil.setAttribute('aria-pressed', String(state.layers.subsoil));
    els.toggleFiber.classList.toggle('active', state.layers.fiber);
    els.toggleFiber.setAttribute('aria-pressed', String(state.layers.fiber));

    els.boardFrame.classList.toggle('map-off', !state.layers.map);
    els.boardFrame.classList.toggle('subsoil-on', state.layers.subsoil);
    els.boardFrame.classList.toggle('fiber-off', !state.layers.fiber);
  }

  function toggleLayer(name) {
    if (state.busy) return;
    state.layers[name] = !state.layers[name];
    els.toggleSubsoil.classList.remove('hint-glow');
    Sound.layer(state.layers[name]);
    vibrate(12);
    syncLayerUI();

    if (name === 'subsoil' && state.layers.subsoil) {
      setKeybotMessage('Modo Rayos X activado: toca topos o agua para reparar, y esquiva las rocas con X roja.');
    } else if (name === 'map' && !state.layers.map) {
      setKeybotMessage('Vista Plano Técnico GIS activada. ¡Así ven la red los ingenieros de KeyCom!');
    }
  }

  // ==================== SEND LIGHT WAVE ====================
  function handleSendLight() {
    if (state.busy) return;
    clearHint();
    state.busy = true;

    const res = runBFS(state.grid, state.size);
    const maxDist = res.visitOrder.reduce((m, item) => Math.max(m, item.d), 0);

    // Group tiles by BFS distance for clean wave animation
    for (let d = 0; d <= maxDist; d++) {
      setTimeout(() => {
        Sound.pulseStep(d);
        res.visitOrder
          .filter(item => item.d === d)
          .forEach(item => {
            const cell = getCellEl(item.r, item.c);
            if (!cell) return;
            cell.classList.remove('wave-flash');
            void cell.offsetWidth;
            cell.classList.add('wave-flash');
          });
      }, d * 85);
    }

    setTimeout(() => {
      state.busy = false;
      if (res.solved) {
        handleLevelWin();
      } else {
        // Spark at last reached tile
        const last = res.visitOrder[res.visitOrder.length - 1];
        if (last) spawnSpark(last.r, last.c, '#FFD166');
        Sound.boing();
        vibrate([20, 40, 20]);

        if (res.blockedReason === 'mole' || res.blockedReason === 'water') {
          setKeybotMessage('¡La señal choca con una avería oculta! Activa 🔍 SUBSUELO en KeyCom y tócala para repararla.');
          els.toggleSubsoil.classList.add('hint-glow');
        } else if (res.blockedReason === 'rock') {
          setKeybotMessage('¡Algo bajo tierra bloquea ese cable! Activa 🔍 SUBSUELO en KeyCom para ver la roca y rodearla.');
          els.toggleSubsoil.classList.add('hint-glow');
        } else if (!res.allCtosLit) {
          setKeybotMessage('¡Casi! Asegúrate de conectar primero la Caja CTO para repartir luz a todas las casas.');
        } else {
          setKeybotMessage(`¡Uy! La luz se escapa antes de llegar (${res.litTargets}/${res.totalTargets} casas). Gira las piezas o pulsa 💡 PISTA.`);
        }
      }
    }, (maxDist + 1) * 85 + 180);
  }

  function handleLevelWin() {
    const isFinalCampaign = state.mode === 'campaign' && state.levelIdx === LEVELS.length - 1;
    if (isFinalCampaign) {
      Sound.grandWin();
    } else {
      Sound.win();
    }
    launchConfetti();

    // Calculate stars (generous for kids, rewarding for adults)
    let stars = 1;
    if (state.moves <= state.parMoves + 3) stars = 3;
    else if (state.moves <= state.parMoves + 8) stars = 2;

    if (state.mode === 'campaign') {
      const id = state.levelDef.id;
      const prev = state.save.stars[id] || 0;
      if (stars > prev) state.save.stars[id] = stars;
      if (id + 1 > state.save.unlocked && id < LEVELS.length) {
        state.save.unlocked = id + 1;
      }
      if (isFinalCampaign) state.save.completedCampaign = true;
      writeSave(state.save);

      openModal({
        tag: `¡NIVEL ${id} SUPERADO!`,
        title: state.levelDef.title,
        text: state.levelDef.winMsg,
        stars,
        stats: `GIROS: ${state.moves} · VELOCIDAD: ${state.levelDef.speedLabel}`,
        primaryLabel: isFinalCampaign ? '🪪 VER MI CARNET' : 'SIGUIENTE NIVEL ▶',
        secondaryLabel: 'MAPA',
        onPrimary: () => {
          closeModal();
          if (isFinalCampaign) {
            showScreen('carnet');
          } else {
            startCampaignLevel(state.levelIdx + 1, true);
          }
        },
        onSecondary: () => {
          closeModal();
          showScreen('levels');
        }
      });
    } else {
      state.infiniteStreak++;
      if (state.infiniteStreak > state.save.bestInfinite) {
        state.save.bestInfinite = state.infiniteStreak;
        writeSave(state.save);
      }
      openModal({
        tag: `¡RACHA ${state.infiniteStreak}!`,
        title: 'RED KEYCOM VALIDADA',
        text: state.levelDef.winMsg,
        stars,
        stats: `MEJOR RACHA: ${state.save.bestInfinite} · GIROS: ${state.moves}`,
        primaryLabel: 'SIGUIENTE RETO ▶',
        secondaryLabel: 'MENÚ',
        onPrimary: () => {
          closeModal();
          startInfiniteMode(false);
        },
        onSecondary: () => {
          closeModal();
          showScreen('title');
        }
      });
    }
  }

  // ==================== SMART HINT ====================
  function clearHint() {
    if (state.hintTile) {
      const el = getCellEl(state.hintTile.r, state.hintTile.c);
      if (el) el.classList.remove('hint-glow');
      state.hintTile = null;
    }
    els.toggleSubsoil.classList.remove('hint-glow');
  }

  function handleHint() {
    if (state.busy) return;
    clearHint();
    Sound.blip();

    // 1. Check for unrepaired mole/water faults first
    for (let r = 0; r < state.size; r++) {
      for (let c = 0; c < state.size; c++) {
        const t = state.grid[r][c];
        if (t && t.kind === 'cable' && (t.underground === 'mole' || t.underground === 'water') && !t.repaired) {
          if (!state.layers.subsoil) {
            els.toggleSubsoil.classList.add('hint-glow');
            setKeybotMessage('¡Pista! Pulsa 🔍 SUBSUELO para encontrar y reparar una avería oculta.');
          } else {
            highlightTile(r, c);
            setKeybotMessage('¡Pista! Toca la casilla brillante para reparar esta avería.');
          }
          return;
        }
      }
    }

    // 2. Find a solution cable that isn't aligned to its solution mask
    const candidates = [];
    for (let r = 0; r < state.size; r++) {
      for (let c = 0; c < state.size; c++) {
        const t = state.grid[r][c];
        if (!t || t.kind !== 'cable') continue;
        if (t.underground === 'rock' || t.underground === 'pipe') continue;
        if (minRotationsToMatch(t.shape, t.rot, t.solRot) > 0) {
          const nearPowered = DIRS.some(d => {
            const nr = r + d.dr, nc = c + d.dc;
            return nr >= 0 && nr < state.size && nc >= 0 && nc < state.size && state.lastBFS.powered[nr][nc];
          });
          candidates.push({ r, c, prio: nearPowered ? 0 : 1 });
        }
      }
    }

    if (candidates.length) {
      candidates.sort((a, b) => a.prio - b.prio);
      const pick = candidates[0];
      highlightTile(pick.r, pick.c);
      setKeybotMessage('¡Pista! Prueba a girar la casilla que brilla en dorado.');
    } else {
      setKeybotMessage('¡Todo conectado! Pulsa el botón verde para enviar la luz.');
    }
  }

  function highlightTile(r, c) {
    state.hintTile = { r, c };
    const el = getCellEl(r, c);
    if (el) el.classList.add('hint-glow');
  }

  // ==================== UI HELPERS ====================
  let toastTimer = null;
  function setKeybotMessage(msg) {
    els.keybotMsg.textContent = msg;
    // On narrow mobile screens where sidebar keybot-bar is hidden, show brief toast over board
    if (window.innerWidth < 780) {
      let toast = els.boardFrame.querySelector('.mobile-keybot-toast');
      if (!toast) {
        toast = document.createElement('div');
        toast.className = 'mobile-keybot-toast';
        els.boardFrame.appendChild(toast);
      }
      toast.textContent = `🤖 ${msg}`;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, 3600);
    }
  }

  function spawnSpark(r, c, color = '#FFD166') {
    const sp = document.createElement('div');
    sp.className = 'spark-burst';
    sp.style.left = `${((c + 0.5) / state.size) * 100}%`;
    sp.style.top = `${((r + 0.5) / state.size) * 100}%`;
    sp.innerHTML = SVG.spark(color);
    els.fxLayer.appendChild(sp);
    setTimeout(() => sp.remove(), 600);
  }

  function vibrate(pattern) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (_) {}
    }
  }

  // ==================== MODAL ====================
  let modalPrimaryHandler = null;
  let modalSecondaryHandler = null;

  function openModal({ tag, title, text, stars = 0, stats = '', primaryLabel = 'OK', secondaryLabel = '', onPrimary, onSecondary }) {
    els.modalKeybot.innerHTML = SVG.keybot('happy');
    els.modalTag.textContent = tag;
    els.modalTitle.textContent = title;
    els.modalText.textContent = text;

    if (stars > 0) {
      els.modalStars.classList.remove('hidden');
      els.modalStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    } else {
      els.modalStars.classList.add('hidden');
    }

    if (stats) {
      els.modalStats.classList.remove('hidden');
      els.modalStats.textContent = stats;
    } else {
      els.modalStats.classList.add('hidden');
    }

    els.modalBtnPrimary.textContent = primaryLabel;
    modalPrimaryHandler = onPrimary || closeModal;

    if (secondaryLabel) {
      els.modalBtnSecondary.classList.remove('hidden');
      els.modalBtnSecondary.textContent = secondaryLabel;
      modalSecondaryHandler = onSecondary || closeModal;
    } else {
      els.modalBtnSecondary.classList.add('hidden');
      modalSecondaryHandler = null;
    }

    els.modalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    els.modalBackdrop.classList.add('hidden');
  }

  // ==================== CONFETTI ====================
  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext('2d');
    const colors = ['#D7244E', '#F43663', '#00F5FF', '#2DC26E', '#529ED8', '#FFD166', '#FFFFFF'];
    const parts = Array.from({ length: 75 }, () => ({
      x: Math.random() * canvas.width,
      y: -10 - Math.random() * 80,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 2.2 + Math.random() * 3.8,
      size: 6 + Math.floor(Math.random() * 6),
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    let frames = 0;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      frames++;
      if (frames < 110) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(tick);
  }

  // ==================== CARNET OFICIAL (LIVE + PNG EXPORT + SHARE) ====================
  const AVATARS = [
    { id: 'keybot', label: 'KeyBot' },
    { id: 'tech_f', label: 'Técnica' },
    { id: 'tech_m', label: 'Técnico' },
    { id: 'mole', label: 'Topo' }
  ];

  function getRankLabel(totalStars) {
    if (totalStars >= 16) return 'Leyenda 10.000 Mb';
    if (totalStars >= 11) return 'Crack de KeyCom';
    return 'Aprendiz de la Luz';
  }

  function renderCarnetScreen() {
    els.playerNameInput.value = state.save.playerName || '';
    els.avatarPicker.innerHTML = '';

    AVATARS.forEach(av => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = !state.customPhotoDataUrl && state.save.avatar === av.id;
      btn.className = 'avatar-option' + (isSelected ? ' selected' : '');
      btn.innerHTML = `${SVG.avatar(av.id)}<span>${av.label}</span>`;
      btn.addEventListener('click', () => {
        Sound.blip();
        state.customPhotoDataUrl = null;
        state.save.avatar = av.id;
        writeSave(state.save);
        renderCarnetScreen();
      });
      els.avatarPicker.appendChild(btn);
    });

    const hasPhoto = Boolean(state.customPhotoDataUrl);
    els.btnTakeSelfie.classList.toggle('has-photo', hasPhoto);
    els.btnTakeSelfie.textContent = hasPhoto ? '📷 CAMBIAR SELFIE' : '📷 HACER SELFIE / FOTO';
    els.btnClearSelfie.classList.toggle('hidden', !hasPhoto);

    updateCarnetPreview();
  }

  function handleSelfieFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const size = 360;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const ctx = off.getContext('2d');
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        state.customPhotoDataUrl = off.toDataURL('image/jpeg', 0.9);
        Sound.repair();
        renderCarnetScreen();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function updateCarnetPreview() {
    const name = (els.playerNameInput.value.trim() || 'TU NOMBRE').toUpperCase();
    const totalStars = getTotalStars();
    els.cardNamePreview.textContent = name;
    els.cardRankPreview.textContent = getRankLabel(totalStars);
    els.cardStarsPreview.textContent = `★ ${totalStars} / ${LEVELS.length * 3} · KEYCOM GIS`;

    if (state.customPhotoDataUrl) {
      els.cardAvatarPreview.classList.add('has-photo');
      els.cardAvatarPreview.innerHTML = `<img class="carnet-photo" src="${state.customPhotoDataUrl}" alt="Foto de carnet">`;
    } else {
      els.cardAvatarPreview.classList.remove('has-photo');
      els.cardAvatarPreview.innerHTML = SVG.avatar(state.save.avatar || 'keybot');
    }
  }

  function renderCarnetToCanvas() {
    return new Promise(resolve => {
      const canvas = els.exportCanvas;
      const ctx = canvas.getContext('2d');
      const Wc = canvas.width;
      const Hc = canvas.height;
      const name = (els.playerNameInput.value.trim() || 'EQUIPO ADAMO').toUpperCase();
      const totalStars = getTotalStars();
      const rank = getRankLabel(totalStars);

      // Background: Official Adamo Indigo Gradient
      const grad = ctx.createLinearGradient(0, 0, Wc, Hc);
      grad.addColorStop(0, '#29235C');
      grad.addColorStop(0.65, '#191542');
      grad.addColorStop(1, '#120E30');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, Wc, Hc);

      // Subtle sky-blue glow top-right
      const glow = ctx.createRadialGradient(Wc * 0.85, Hc * 0.28, 20, Wc * 0.85, Hc * 0.28, 320);
      glow.addColorStop(0, 'rgba(82, 158, 216, 0.28)');
      glow.addColorStop(1, 'rgba(82, 158, 216, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, Wc, Hc);

      // Outer Sky-Blue Frame
      ctx.strokeStyle = '#529ED8';
      ctx.lineWidth = 10;
      ctx.strokeRect(16, 16, Wc - 32, Hc - 32);

      // Top Official Adamo Magenta Banner
      const topGrad = ctx.createLinearGradient(22, 0, Wc - 22, 0);
      topGrad.addColorStop(0, '#D7244E');
      topGrad.addColorStop(1, '#F43663');
      ctx.fillStyle = topGrad;
      ctx.fillRect(21, 21, Wc - 42, 82);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 24px "Exo", "Poppins", system-ui, sans-serif';
      ctx.fillText('CARNET OFICIAL · EQUIPO FIBRA ADAMO', 48, 71);

      // Speed Pill (10.000 Mb)
      ctx.fillStyle = '#17133B';
      ctx.fillRect(Wc - 226, 39, 178, 46);
      ctx.strokeStyle = '#C3F8F9';
      ctx.lineWidth = 2;
      ctx.strokeRect(Wc - 226, 39, 178, 46);
      ctx.fillStyle = '#C3F8F9';
      ctx.font = '800 22px "Exo", system-ui, sans-serif';
      ctx.fillText('10.000 Mb', Wc - 196, 70);

      // Photo/Avatar Box with Cyan Glow Border
      ctx.fillStyle = '#110E2A';
      ctx.fillRect(54, 140, 210, 210);
      ctx.strokeStyle = '#00F5FF';
      ctx.lineWidth = 7;
      ctx.strokeRect(54, 140, 210, 210);

      // Retro Barcode under photo
      const bars = [4, 2, 6, 3, 2, 5, 3, 2, 7, 3, 4, 2, 6, 2, 3, 5, 2, 4, 6, 2, 3, 4];
      let bx = 56;
      ctx.fillStyle = 'rgba(195, 248, 249, 0.78)';
      bars.forEach((bw, idx) => {
        if (idx % 2 === 0) ctx.fillRect(bx, 366, bw * 2.4, 22);
        bx += bw * 2.4 + 3;
      });

      // Verified Adamo Green Seal Pill
      ctx.fillStyle = 'rgba(45, 194, 110, 0.22)';
      ctx.fillRect(302, 142, 248, 38);
      ctx.strokeStyle = '#2DC26E';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(302, 142, 248, 38);
      ctx.fillStyle = '#CDF4E1';
      ctx.font = '800 18px "Exo", system-ui, sans-serif';
      ctx.fillText('VERIFICADO ADAMO ✓', 322, 168);

      // Player Name
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 46px "Exo", "Poppins", system-ui, sans-serif';
      ctx.fillText(name.slice(0, 18), 302, 240);

      // Fun Rank
      ctx.fillStyle = '#C3F8F9';
      ctx.font = '700 30px "Poppins", system-ui, sans-serif';
      ctx.fillText(rank, 302, 294);

      // Stars + KeyCom GIS
      ctx.fillStyle = '#FFD166';
      ctx.font = '800 26px "Exo", system-ui, sans-serif';
      ctx.fillText(`★ ${totalStars} / ${LEVELS.length * 3} ESTRELLAS · KEYCOM GIS`, 302, 348);

      // Footer Tagline
      ctx.fillStyle = 'rgba(12, 9, 32, 0.88)';
      ctx.fillRect(21, Hc - 84, Wc - 42, 63);
      ctx.fillStyle = '#D5D4F0';
      ctx.font = '600 21px "Poppins", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Conectando pueblos y familias a la velocidad de la luz', Wc / 2, Hc - 44);
      ctx.textAlign = 'left';

      // Draw custom selfie photo OR SVG avatar into box
      const img = new Image();
      if (state.customPhotoDataUrl) {
        img.onload = () => {
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(img, 58, 144, 202, 202);
          resolve(canvas);
        };
        img.onerror = () => resolve(canvas);
        img.src = state.customPhotoDataUrl;
      } else {
        const svgStr = SVG.avatar(state.save.avatar || 'keybot');
        img.onload = () => {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 69, 155, 180, 180);
          resolve(canvas);
        };
        img.onerror = () => resolve(canvas);
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
      }
    });
  }

  async function saveCarnetPNG() {
    Sound.blip();
    const canvas = await renderCarnetToCanvas();
    const link = document.createElement('a');
    link.download = 'carnet-adamo-fiber-quest.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  async function shareCarnetPNG() {
    Sound.blip();
    const canvas = await renderCarnetToCanvas();
    canvas.toBlob(async blob => {
      if (blob && navigator.canShare) {
        const file = new File([blob], 'carnet-adamo-fiber-quest.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              title: 'Mi Carnet GIS de Adamo Fiber Quest',
              text: '¡He completado Adamo Fiber Quest llevando 10.000 Mb de fibra con KeyCom!',
              files: [file]
            });
            return;
          } catch (_) {}
        }
      }
      // Graceful fallback to PNG download
      saveCarnetPNG();
    }, 'image/png');
  }

  // ==================== EVENT BINDINGS & INIT ====================
  function init() {
    $('title-keybot').innerHTML = SVG.keybot('happy');
    $('keybot-mini-avatar').innerHTML = SVG.keybot('happy');

    // Unlock Web Audio and start cheerful 8-bit melody on first user tap/click
    const unlockOnce = () => {
      Sound.unlockAndStartMusic();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    els.btnHome.addEventListener('click', () => {
      Sound.blip();
      closeModal();
      showScreen('title');
    });

    els.btnMusic.addEventListener('click', () => {
      const on = Sound.toggleMusic();
      els.btnMusic.classList.toggle('muted', !on);
      els.btnMusic.textContent = on ? '🎵' : '🔕';
    });

    els.btnSound.addEventListener('click', () => {
      const on = Sound.toggle();
      els.btnSound.classList.toggle('muted', !on);
      els.btnSound.textContent = on ? '🔊' : '🔇';
    });

    els.btnStart.addEventListener('click', () => {
      Sound.blip();
      startCampaignLevel(0, true);
    });

    els.btnLevels.addEventListener('click', () => {
      Sound.blip();
      showScreen('levels');
    });

    els.btnInfiniteHome.addEventListener('click', () => {
      Sound.blip();
      startInfiniteMode(true);
    });

    els.btnCarnetHome.addEventListener('click', () => {
      Sound.blip();
      showScreen('carnet');
    });

    els.btnLevelsBack.addEventListener('click', () => {
      Sound.blip();
      showScreen('title');
    });

    els.btnInfiniteSelect.addEventListener('click', () => {
      Sound.blip();
      startInfiniteMode(true);
    });

    els.toggleMap.addEventListener('click', () => toggleLayer('map'));
    els.toggleSubsoil.addEventListener('click', () => toggleLayer('subsoil'));
    els.toggleFiber.addEventListener('click', () => toggleLayer('fiber'));

    els.btnSend.addEventListener('click', handleSendLight);
    els.btnHint.addEventListener('click', handleHint);
    els.btnReset.addEventListener('click', () => {
      if (state.busy) return;
      Sound.blip();
      loadLevel(state.levelDef, false);
    });

    els.modalBtnPrimary.addEventListener('click', () => {
      Sound.blip();
      if (modalPrimaryHandler) modalPrimaryHandler();
    });

    els.modalBtnSecondary.addEventListener('click', () => {
      Sound.blip();
      if (modalSecondaryHandler) modalSecondaryHandler();
    });

    els.playerNameInput.addEventListener('input', () => {
      state.save.playerName = els.playerNameInput.value;
      writeSave(state.save);
      updateCarnetPreview();
    });

    els.btnTakeSelfie.addEventListener('click', () => {
      Sound.blip();
      els.selfieFileInput.value = '';
      els.selfieFileInput.click();
    });

    els.selfieFileInput.addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      handleSelfieFile(file);
    });

    els.btnClearSelfie.addEventListener('click', () => {
      Sound.blip();
      state.customPhotoDataUrl = null;
      renderCarnetScreen();
    });

    els.btnSaveCarnet.addEventListener('click', saveCarnetPNG);
    els.btnShareCarnet.addEventListener('click', shareCarnetPNG);
    els.btnCarnetInfinite.addEventListener('click', () => {
      Sound.blip();
      startInfiniteMode(true);
    });
    els.btnPlayAgain.addEventListener('click', () => {
      Sound.blip();
      startCampaignLevel(0, true);
    });

    refreshTitleUI();
  }

  // Expose internal verifier hook for automated level checks if needed
  window.__ADAMO_VERIFY__ = () => LEVELS.map(def => {
    const grid = buildGridFromDef(def);
    for (let r = 0; r < def.size; r++) {
      for (let c = 0; c < def.size; c++) {
        const t = grid[r][c];
        if (t && (t.underground === 'mole' || t.underground === 'water')) {
          t.repaired = true;
        }
      }
    }
    const res = runBFS(grid, def.size);
    return { id: def.id, title: def.title, solved: res.solved, litTargets: res.litTargets, totalTargets: res.totalTargets, allCtosLit: res.allCtosLit };
  });

  document.addEventListener('DOMContentLoaded', init);
})();
