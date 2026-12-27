/**
 * AMBIENT WORLD AUDIO SYNTHESIZER
 * Implements Section 38 of TeleTerm Living Open World Master Spec v3.
 * Pure Web Audio API procedural environmental sound generator:
 * - Wind rustle & gentle pastoral breeze
 * - Running freshwater stream & river babble
 * - Coastal ocean surf swells
 * - Daytime forest songbird warbles
 * - Evening cicadas & night cricket pulses
 * Zero external mp3 dependencies, 0ms loading lag, responsive to player's current region.
 */

import { soundSettings } from './sound-settings-manager.js';

export class AmbientWorldAudioSystem {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.windGain = null;
        this.waterGain = null;
        this.oceanGain = null;
        this.birdsGain = null;
        this.cricketsGain = null;

        this.volumeLevel = 0.16; // gentle subtle ambient bed
        this.isInitialized = false;
        this.currentRegionId = 'developer_hub';
        this.timeOfDay = 17.5;
        this.isRaining = false;
        this._timers = [];

        soundSettings.addListener(() => {
            this.syncMasterVolume();
        });

        this.initContextOnInteraction();

        if (typeof window !== 'undefined') {
            window.ambientWorldAudio = this;
        }
    }

    syncMasterVolume() {
        if (!this.ctx || !this.masterGain) return;
        const targetVol = this.volumeLevel * soundSettings.getEffectiveAmbianceVolume();
        this.masterGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.05);
    }

    initContextOnInteraction() {
        if (typeof window === 'undefined') return;
        const unlock = () => {
            if (!this.ctx) {
                this.ctx = window.getSharedAudioContext
                    ? window.getSharedAudioContext()
                    : (window.audioContextManager?.getContext?.() || (window.AudioContext ? new window.AudioContext() : null));
                if (this.ctx) {
                    this.setupAudioGraph();
                }
            }
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
        };

        window.addEventListener('keydown', unlock, { once: true, passive: true });
        window.addEventListener('mousedown', unlock, { once: true, passive: true });
        window.addEventListener('touchstart', unlock, { once: true, passive: true });
    }

    /**
     * Strictly gated audio context accessor: returns null in Node or before user gesture unlock.
     */
    _getRunningContext() {
        if (typeof window === 'undefined') return null;
        if (!this.ctx) {
            const shared = window.getSharedAudioContext?.() || window.audioContextManager?.getContext?.() || null;
            if (shared && shared.state === 'running') {
                this.ctx = shared;
                this.setupAudioGraph();
            }
        }
        if (!this.ctx || this.ctx.state !== 'running') return null;
        if (!this.masterGain) this.setupAudioGraph();
        return this.ctx;
    }

    /**
     * Connect an audio node into either a 3D positional PannerNode or directly to masterGain.
     */
    _connectToMaster(sourceNode, position = null) {
        if (!this.ctx || !this.masterGain) return sourceNode;
        if (position && Number.isFinite(position.x) && Number.isFinite(position.z) && typeof this.ctx.createPanner === 'function') {
            try {
                const panner = this.ctx.createPanner();
                panner.panningModel = 'HRTF';
                panner.distanceModel = 'inverse';
                panner.refDistance = 4.0;
                panner.maxDistance = 65.0;
                panner.rolloffFactor = 1.25;
                if (panner.positionX) {
                    panner.positionX.setValueAtTime(position.x, this.ctx.currentTime);
                    panner.positionY.setValueAtTime(position.y ?? 1.5, this.ctx.currentTime);
                    panner.positionZ.setValueAtTime(position.z, this.ctx.currentTime);
                } else if (panner.setPosition) {
                    panner.setPosition(position.x, position.y ?? 1.5, position.z);
                }
                sourceNode.connect(panner);
                panner.connect(this.masterGain);
                return panner;
            } catch (_) {}
        }
        sourceNode.connect(this.masterGain);
        return this.masterGain;
    }

    setListenerPosition(pos, forward = null) {
        if (!this.ctx || this.ctx.state !== 'running' || !pos || !this.ctx.listener) return;
        const listener = this.ctx.listener;
        const now = this.ctx.currentTime;
        try {
            if (listener.positionX) {
                listener.positionX.setValueAtTime(pos.x || 0, now);
                listener.positionY.setValueAtTime(pos.y || 1.6, now);
                listener.positionZ.setValueAtTime(pos.z || 0, now);
            } else if (listener.setPosition) {
                listener.setPosition(pos.x || 0, pos.y || 1.6, pos.z || 0);
            }
            if (forward && listener.forwardX) {
                listener.forwardX.setValueAtTime(forward.x || 0, now);
                listener.forwardY.setValueAtTime(forward.y || 0, now);
                listener.forwardZ.setValueAtTime(forward.z || -1, now);
            }
        } catch (_) {}
    }

    setRaining(raining) {
        this.isRaining = Boolean(raining);
    }

    setupAudioGraph() {
        if (this.isInitialized || !this.ctx) return;
        this.isInitialized = true;
        const ctx = this.ctx;

        this.masterGain = ctx.createGain();
        const initialVol = this.volumeLevel * soundSettings.getEffectiveAmbianceVolume();
        this.masterGain.gain.setValueAtTime(initialVol, ctx.currentTime);
        this.masterGain.connect(ctx.destination);

        // Continuous lowpass noise drone nodes (windNoise, waterNoise, oceanNoise) eliminated
        // per user directive to completely eradicate the annoying 'ù ù ù' low-frequency humming noise.
        this.windGain = ctx.createGain();
        this.windGain.gain.setValueAtTime(0.0, ctx.currentTime);
        this.waterGain = ctx.createGain();
        this.waterGain.gain.setValueAtTime(0.0, ctx.currentTime);
        this.oceanGain = ctx.createGain();
        this.oceanGain.gain.setValueAtTime(0.0, ctx.currentTime);

        // 4. Procedural Bird Chirps Scheduler (Triggered during daytime in groves/forests)
        this.birdsGain = ctx.createGain();
        this.birdsGain.gain.setValueAtTime(0.05, ctx.currentTime);
        this.birdsGain.connect(this.masterGain);
        this.schedulePeriodicBirdWarble();

        // 5. Evening Crickets / Cicadas Generator
        this.cricketsGain = ctx.createGain();
        this.cricketsGain.gain.setValueAtTime(0.08, ctx.currentTime);
        this.cricketsGain.connect(this.masterGain);
        this.startCricketPulses();

        // 6. Zen Shishi-odoshi Bamboo Rocker Clack Scheduler
        this.startShishiOdoshiScheduler();

        // 7. Landmark Regional Ambient Soundscape Scheduler (Item 55)
        this.startLandmarkAmbientScheduler();
    }

    startLandmarkAmbientScheduler() {
        // Gentle intermittent regional texture (no constant drones):
        // - Itomori serene lakeside wind shimmer
        // - Wisteria rain pattering softly on timber eaves
        // - Delicate fūrin wind chime in hubs/pavilions
        // - Aburaya distant warm water hall droplet echo
        const id = setInterval(() => {
            if (!this.ctx || this.ctx.state !== 'running') return;
            const r = String(this.currentRegionId || '').toLowerCase();
            if (r === 'itomori' || r === 'hill_overlook' || r === 'alpine_pines') {
                this._synthesizeItomoriLakesideBreeze();
            } else if (r === 'wisteria' || this.isRaining) {
                this.playRaindropTick(null, false);
                if (Math.random() < 0.35) this.playFurinChime();
            } else if (r === 'aburaya' || r === 'aburaya_bath') {
                if (Math.random() < 0.65) this.playWaterSplash(null, 0.42);
            } else if (r === 'developer_hub' || r === 'cherry_grove' || r === 'bamboo_forest') {
                if (Math.random() < 0.28) this.playFurinChime();
            }
        }, 4200);
        this._timers.push(id);
    }

    /**
     * Item 55: Enoden 'kankan' railway crossing bell (twin-tone metallic warning chime).
     */
    playEnodenBell(position = null, cycles = 2) {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;
        const count = Math.max(1, Math.min(6, Math.floor(cycles)));
        for (let i = 0; i < count; i++) {
            const t = now + i * 0.46;
            for (const [freq, amp] of [[784, 0.14], [830, 0.11], [1568, 0.05], [2489, 0.025]]) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.0001, t);
                gain.gain.linearRampToValueAtTime(amp, t + 0.008);
                gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
                osc.connect(gain);
                this._connectToMaster(gain, position);
                osc.start(t);
                osc.stop(t + 0.45);
            }
        }
        return true;
    }

    /**
     * Item 55: Enoden rhythmic steel rail joint clack (ka-chunk ... ka-chunk).
     */
    playRailClack(position = null) {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;
        const offsets = [0, 0.14];
        for (const offset of offsets) {
            const t = now + offset;
            // Short bandpassed steel impulse
            const len = Math.max(1, Math.floor(ctx.sampleRate * 0.06));
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const ch = buf.getChannelData(0);
            for (let i = 0; i < len; i++) {
                ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.0);
            }
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(680, t);
            filter.Q.setValueAtTime(2.2, t);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.18, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
            src.connect(filter);
            filter.connect(gain);
            this._connectToMaster(gain, position);
            src.start(t);

            // Soft wooden sleeper resonance thump
            const osc = ctx.createOscillator();
            const oGain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(145, t);
            osc.frequency.exponentialRampToValueAtTime(72, t + 0.055);
            oGain.gain.setValueAtTime(0.11, t);
            oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
            osc.connect(oGain);
            this._connectToMaster(oGain, position);
            osc.start(t);
            osc.stop(t + 0.07);
        }
        return true;
    }

    /**
     * Item 55: Aburaya Bathhouse echoing warm bronze bell.
     */
    playBathBell(position = null) {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;
        const partials = [
            [220, 0.14, 2.8],
            [440, 0.085, 2.2],
            [659.25, 0.05, 1.7],
            [1108, 0.024, 1.1]
        ];
        // Direct strike + soft warm hall echo tap at +0.26s
        for (const [delay, scale] of [[0, 1.0], [0.26, 0.34]]) {
            const t = now + delay;
            for (const [freq, amp, dur] of partials) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.0001, t);
                gain.gain.linearRampToValueAtTime(amp * scale, t + 0.018);
                gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                osc.connect(gain);
                this._connectToMaster(gain, position);
                osc.start(t);
                osc.stop(t + dur + 0.05);
            }
        }
        return true;
    }

    /**
     * Item 55: Aburaya echoing warm water splash / hinoki ladle pour.
     */
    playWaterSplash(position = null, intensity = 1.0) {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;
        const amp = Math.max(0.15, Math.min(1.4, Number(intensity) || 1.0));

        // Short filtered splash burst
        const len = Math.max(1, Math.floor(ctx.sampleRate * 0.36));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
            ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.1);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1250, now);
        bp.frequency.exponentialRampToValueAtTime(640, now + 0.34);
        bp.Q.setValueAtTime(1.4, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.15 * amp, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        src.connect(bp);
        bp.connect(gain);
        this._connectToMaster(gain, position);
        src.start(now);

        // Echoing hall water-drop plinks
        for (let d = 0; d < 2; d++) {
            const t = now + 0.09 + d * 0.14;
            const osc = ctx.createOscillator();
            const dGain = ctx.createGain();
            osc.type = 'sine';
            const f0 = 760 + d * 240 + Math.random() * 120;
            osc.frequency.setValueAtTime(f0 * 0.72, t);
            osc.frequency.exponentialRampToValueAtTime(f0 * 1.45, t + 0.085);
            dGain.gain.setValueAtTime(0.0001, t);
            dGain.gain.linearRampToValueAtTime(0.065 * amp, t + 0.012);
            dGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
            osc.connect(dGain);
            this._connectToMaster(dGain, position);
            osc.start(t);
            osc.stop(t + 0.16);
        }
        return true;
    }

    /**
     * Item 55: Delicate Japanese wind chime (fūrin) crystalline bell shimmer.
     */
    playFurinChime(position = null) {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;
        const root = 2120 + (Math.random() - 0.5) * 260;
        const partials = [
            [root, 0.075, 1.45],
            [root * 1.56, 0.042, 1.05],
            [root * 2.28, 0.022, 0.75]
        ];
        for (const [freq, amp, dur] of partials) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(amp, now + 0.006);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            osc.connect(gain);
            this._connectToMaster(gain, position);
            osc.start(now);
            osc.stop(now + dur + 0.04);
        }
        return true;
    }

    /**
     * Item 55: Shrine suzu brass rattle & clear sacred bell resonance.
     */
    playShrineBell(position = null) {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;
        // 3 rapid brass jingle clusters followed by clear shrine resonance
        for (let k = 0; k < 4; k++) {
            const t = now + k * 0.075;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            const f = 1480 + k * 190 + Math.random() * 140;
            osc.frequency.setValueAtTime(f, t);
            osc.frequency.exponentialRampToValueAtTime(f * 0.94, t + 0.22);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(0.075, t + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
            osc.connect(gain);
            this._connectToMaster(gain, position);
            osc.start(t);
            osc.stop(t + 0.28);
        }
        for (const [freq, amp, dur] of [[528, 0.11, 2.2], [1056, 0.055, 1.6]]) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + 0.04);
            gain.gain.setValueAtTime(0.0001, now + 0.04);
            gain.gain.linearRampToValueAtTime(amp, now + 0.06);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            osc.connect(gain);
            this._connectToMaster(gain, position);
            osc.start(now + 0.04);
            osc.stop(now + dur + 0.05);
        }
        return true;
    }

    /**
     * Item 55: Cute shrine cat meow + soft happy purr synth.
     */
    playCatMeow(position = null) {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;

        // Expressive meow formant glide
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(510, now);
        osc.frequency.exponentialRampToValueAtTime(840, now + 0.11);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.34);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1150, now);
        filter.frequency.linearRampToValueAtTime(1650, now + 0.12);
        filter.frequency.linearRampToValueAtTime(980, now + 0.34);
        filter.Q.setValueAtTime(2.6, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.045);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

        osc.connect(filter);
        filter.connect(gain);
        this._connectToMaster(gain, position);
        osc.start(now);
        osc.stop(now + 0.40);

        // Gentle soft purr pulse right after meow
        for (let p = 0; p < 3; p++) {
            const t = now + 0.42 + p * 0.16;
            const pOsc = ctx.createOscillator();
            const pGain = ctx.createGain();
            pOsc.type = 'sine';
            pOsc.frequency.setValueAtTime(195 + p * 12, t);
            pGain.gain.setValueAtTime(0.0001, t);
            pGain.gain.linearRampToValueAtTime(0.032, t + 0.04);
            pGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
            pOsc.connect(pGain);
            this._connectToMaster(pGain, position);
            pOsc.start(t);
            pOsc.stop(t + 0.15);
        }
        return true;
    }

    /**
     * Item 55 / Item 53: Soft raindrop pattering on Wisteria timber eaves or player umbrella.
     */
    playRaindropTick(position = null, onUmbrella = false) {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;
        const drops = onUmbrella ? 2 : 3;
        for (let i = 0; i < drops; i++) {
            const t = now + i * (0.06 + Math.random() * 0.09);
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            const f0 = onUmbrella ? (1100 + Math.random() * 450) : (680 + Math.random() * 340);
            osc.frequency.setValueAtTime(f0, t);
            osc.frequency.exponentialRampToValueAtTime(f0 * 0.52, t + 0.028);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(onUmbrella ? 0.038 : 0.028, t + 0.004);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
            osc.connect(gain);
            this._connectToMaster(gain, position);
            osc.start(t);
            osc.stop(t + 0.045);
        }
        return true;
    }

    /**
     * Item 55: Itomori serene lakeside breeze (delicate airy high harmonic whisper, zero low drone).
     */
    _synthesizeItomoriLakesideBreeze() {
        const ctx = this._getRunningContext();
        if (!ctx) return false;
        const now = ctx.currentTime;
        const notes = [587.33, 659.25, 783.99, 880.0]; // D5, E5, G5, A5 serene pentatonic shimmer
        const freq = notes[Math.floor(Math.random() * notes.length)];
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 1.012, now + 1.8);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.022, now + 0.85);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 2.5);
        return true;
    }

    startShishiOdoshiScheduler() {
        setInterval(() => {
            if (!this.ctx || this.ctx.state !== 'running') return;
            if (this.currentRegionId === 'bamboo_forest') {
                this.synthesizeBambooClack();
            }
        }, 6500);
    }

    synthesizeBambooClack() {
        if (!this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;

        // Resonant hollow wood body
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.22, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.18);

        // Sharp stone strike transient click
        const clickOsc = this.ctx.createOscillator();
        const clickGain = this.ctx.createGain();
        clickOsc.type = 'triangle';
        clickOsc.frequency.setValueAtTime(950, now);
        clickOsc.frequency.exponentialRampToValueAtTime(320, now + 0.03);

        clickGain.gain.setValueAtTime(0.18, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

        clickOsc.connect(clickGain);
        clickGain.connect(this.masterGain);
        clickOsc.start(now);
        clickOsc.stop(now + 0.04);
    }

    createNoiseNode(ctx, loopDuration = 3.0) {
        const bufferSize = Math.floor(ctx.sampleRate * loopDuration);
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0.0;
        // Pink-ish noise filter
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            lastOut = (lastOut * 0.95) + (white * 0.05);
            data[i] = lastOut * 3.5;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        return source;
    }

    schedulePeriodicWindGust() {
        const scheduleNext = () => {
            // Natural cooldown between gusts: 18s to 35s (Section 32)
            const delay = 18000 + Math.random() * 17000;
            setTimeout(() => {
                if (this.ctx && this.windGain && this.ctx.state === 'running') {
                    const now = this.ctx.currentTime;
                    const gustDuration = 5.0 + Math.random() * 4.0;
                    const peakGain = 0.022 + Math.random() * 0.016; // Soft intermittent gust

                    this.windGain.gain.cancelScheduledValues(now);
                    this.windGain.gain.setValueAtTime(0.008, now);
                    this.windGain.gain.linearRampToValueAtTime(peakGain, now + gustDuration * 0.4);
                    this.windGain.gain.linearRampToValueAtTime(0.008, now + gustDuration);
                }
                scheduleNext();
            }, delay);
        };
        scheduleNext();
    }

    schedulePeriodicBirdWarble() {
        const scheduleNext = () => {
            const delay = 3500 + Math.random() * 6000;
            setTimeout(() => {
                if (this.ctx && this.birdsGain && (this.timeOfDay > 5.5 && this.timeOfDay < 18.0)) {
                    this.synthesizeBirdWarble();
                }
                scheduleNext();
            }, delay);
        };
        scheduleNext();
    }

    synthesizeBirdWarble() {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';

        // Sweet high frequency chirping trill
        const baseF = 2600 + Math.random() * 800;
        osc.frequency.setValueAtTime(baseF, now);
        osc.frequency.linearRampToValueAtTime(baseF + 600, now + 0.06);
        osc.frequency.linearRampToValueAtTime(baseF - 300, now + 0.12);
        osc.frequency.linearRampToValueAtTime(baseF + 400, now + 0.18);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

        osc.connect(gain);
        gain.connect(this.birdsGain);
        osc.start(now);
        osc.stop(now + 0.24);
    }

    startCricketPulses() {
        setInterval(() => {
            if (!this.ctx || this.ctx.state !== 'running') return;
            const isNight = this.timeOfDay > 18.0 || this.timeOfDay < 6.0;
            if (!isNight) return;

            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(4500, now);

            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.03, now + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

            osc.connect(gain);
            gain.connect(this.cricketsGain);
            osc.start(now);
            osc.stop(now + 0.09);
        }, 180);
    }

    updateRegionAndEnvironment(regionId, timeOfDay, options = {}) {
        this.currentRegionId = regionId;
        this.timeOfDay = timeOfDay;
        if (options && typeof options.isRaining === 'boolean') {
            this.isRaining = options.isRaining;
        }
        if (!this.ctx || !this.isInitialized) return;

        const now = this.ctx.currentTime;
        const t = timeOfDay;
        const isNight = t > 18.5 || t < 5.5;

        // Dynamic audio levels based on region
        let targetWater = 0.06;
        let targetOcean = 0.0;
        let targetBirds = isNight ? 0.0 : 0.12;
        let targetCrickets = isNight ? 0.09 : 0.0;

        if (regionId === 'river_valley') {
            targetWater = 0.28;
        } else if (regionId === 'rice_country') {
            targetWater = 0.14;
        } else if (regionId === 'coastal_beach' || regionId === 'umihara' || regionId === 'enoden') {
            targetOcean = 0.32;
            targetWater = 0.02;
        } else if (regionId === 'aburaya' || regionId === 'aburaya_bath') {
            targetWater = 0.22;
            targetBirds = 0.0;
            targetCrickets = 0.02;
        } else if (regionId === 'itomori') {
            targetWater = 0.10;
            targetBirds = isNight ? 0.0 : 0.14;
        } else if (regionId === 'wisteria') {
            targetWater = 0.16;
            targetBirds = isNight ? 0.0 : 0.15;
        } else if (regionId === 'sky_shrine' || regionId === 'ever_after') {
            targetWater = 0.0;
            targetBirds = 0.04;
            targetCrickets = 0.0;
        } else if (regionId === 'bamboo_forest') {
            targetWater = 0.09;
            targetBirds = isNight ? 0.0 : 0.18;
        } else if (regionId === 'maple_valley') {
            targetWater = 0.20; // babbling mountain stream
            targetBirds = isNight ? 0.0 : 0.24;
        } else if (regionId === 'alpine_pines' || regionId === 'hill_overlook') {
            targetWater = 0.0;
            targetBirds = isNight ? 0.0 : 0.08;
        } else if (regionId === 'cherry_grove' || regionId === 'deep_forest') {
            targetBirds = isNight ? 0.0 : 0.22;
        }

        this.waterGain?.gain.setTargetAtTime(targetWater, now, 1.5);
        this.oceanGain?.gain.setTargetAtTime(targetOcean, now, 1.5);
        this.birdsGain?.gain.setTargetAtTime(targetBirds, now, 1.5);
        this.cricketsGain?.gain.setTargetAtTime(targetCrickets, now, 1.5);
    }
}
