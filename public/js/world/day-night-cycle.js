import * as THREE from '/vendor/three/build/three.module.js';
import { persistenceManager } from '../core/persistence-manager.js';
import { spatialAudioZoneManager } from './spatial-audio-zone-manager.js';
import { GhibliSkyDome } from './ghibli-sky-dome.js?v=44';
import { FireflySwarmSystem } from './firefly-swarm-system.js?v=43';
import { setEnvironmentMood } from './pc-max-materials.js';

/**
 * TELETERM 3D — GLOBAL TIME-OF-DAY & ATMOSPHERIC SHADER SYNC
 * Engineered according to Argon Architecture Spec:
 * 1. Zero Shader Recompilation: Shared globalAtmosphereUniforms object for sky, fog, and emissive windows.
 * 2. Seamless Shadow Handoff: Single directional light transitioning from Sun (Day) to Moon (Night),
 *    smoothly zeroing shadow intensity near the horizon to avoid long shadow artifacts.
 * 3. Dynamic Wetness Shader Reflection: Modulates surface wetness specular boost when raining at Hub.
 * 4. Day/Night Audio Variant Sync: Smooth 1.8s spatial crossfade between day and night ambient mixes.
 */

export class DayNightCycleSystem {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.timeSpeed = options.timeSpeed || (1.0 / 60.0); // 1 real sec = 1 game min (24 real mins = 24h)
        this.time = 12.0; // Starts at high noon (12:00)
        this.isLocked = false;
        this.lockedHour = null;
        this.environmentMoodOverride = null;
        this.environmentIntensityOverride = undefined;
        this._lastAppliedEnvMood = null;

        // Shared Uniforms (Zero reallocation / Zero material recompilation)
        this.globalAtmosphereUniforms = {
            uSunPosition: { value: new THREE.Vector3(0, 100, 0) },
            uSkyTopColor: { value: new THREE.Color(0x3a7bd5) },
            uSkyHorizonColor: { value: new THREE.Color(0xdceefb) },
            uNightGlowIntensity: { value: 0.0 },
            uWetnessIntensity: { value: 0.0 },
            uKatawareFactor: { value: 0.0 }
        };

        // Main Celestial Directional Light (Acts as Sun by day, Moon by night)
        this.celestialLight = options.directionalLight || null;
        if (!this.celestialLight && this.scene) {
            this.celestialLight = new THREE.DirectionalLight(0xfff5ea, 1.4);
            this.celestialLight.position.set(50, 100, 50);
            this.celestialLight.castShadow = true;
            this.celestialLight.shadow.mapSize.width = 2048;
            this.celestialLight.shadow.mapSize.height = 2048;
            this.celestialLight.shadow.bias = -0.0003;
            this.scene.add(this.celestialLight);
        }

        // Ambient / Hemisphere Light
        this.ambientLight = options.ambientLight || null;
        if (!this.ambientLight && this.scene) {
            this.ambientLight = new THREE.HemisphereLight(0xffffff, 0x444455, 0.7);
            this.scene.add(this.ambientLight);
        }

        // Color palettes for 4 astronomical phases
        this.phases = {
            dawn: {
                start: 5.0, peak: 6.5, end: 8.0,
                skyTop: new THREE.Color(0x2b32b2),
                skyHorizon: new THREE.Color(0xff8f70),
                sunColor: new THREE.Color(0xff9d6c),
                ambientColor: new THREE.Color(0xffc79e),
                groundColor: new THREE.Color(0x9b867a),
                lightIntensity: 1.22,
                ambientIntensity: 0.54,
                glow: 0.2
            },
            midday: {
                start: 8.0, peak: 12.0, end: 17.0,
                skyTop: new THREE.Color(0x1976d2),
                skyHorizon: new THREE.Color(0xbbdefb),
                sunColor: new THREE.Color(0xfff6e3),
                ambientColor: new THREE.Color(0xb8d7ff),
                groundColor: new THREE.Color(0x9a876f),
                lightIntensity: 1.78,
                ambientIntensity: 0.62,
                glow: 0.0
            },
            twilight: {
                start: 17.0, peak: 18.5, end: 20.0,
                skyTop: new THREE.Color(0x4a148c),
                skyHorizon: new THREE.Color(0xff5722),
                sunColor: new THREE.Color(0xff7446),
                ambientColor: new THREE.Color(0xf0b58f),
                groundColor: new THREE.Color(0x84707d),
                lightIntensity: 1.15,
                ambientIntensity: 0.48,
                glow: 0.5
            },
            cyberNight: {
                start: 20.0, peak: 24.0, end: 5.0,
                skyTop: new THREE.Color(0x050814),
                skyHorizon: new THREE.Color(0x0d1b2a),
                sunColor: new THREE.Color(0x80d8ff), // Soft moon cyan
                ambientColor: new THREE.Color(0x9fb5f0),
                groundColor: new THREE.Color(0x6e5c78),
                lightIntensity: 0.56,
                ambientIntensity: 0.48,
                glow: 1.0
            }
        };
        this.sunDirection = new THREE.Vector3();
        this.updateSunDirection();
        this.interpolatedPhase = {
            skyTop: new THREE.Color(), skyHorizon: new THREE.Color(), sunColor: new THREE.Color(),
            ambientColor: new THREE.Color(), groundColor: new THREE.Color(), lightIntensity: 0, ambientIntensity: 0, glow: 0
        };

        // Server Time-Sync State
        this.targetServerTime = null;
        this.lastServerSyncTimestamp = 0;
        this.cycleMinutes = 24;

        // Milestone 3: Ghibli Atmospheric Sky Dome & Starfield System
        this.ghibliSkyDome = new GhibliSkyDome(this.scene);

        // Milestone 3: Bioluminescent Firefly Swarm System
        this.fireflySwarm = new FireflySwarmSystem(this.scene);

        this._loadSavedTime();

        if (typeof window !== 'undefined') {
            window.dayNightCycleSystem = this;
        }
    }

    async _loadSavedTime() {
        const saved = await persistenceManager.get('world_state', 'timeOfDay', null);
        if (!this.isLocked && this.targetServerTime === null && typeof saved === 'number' && saved >= 0 && saved <= 24) {
            this.time = saved;
        }
    }

    advance(delta) {
        // Simulation delta is clamped for physics. The shared clock must keep
        // running through shader compilation and background tab throttling.
        const now = performance.now();
        const elapsed = (this.lastClockSample == null ? delta :
            Math.max(0, now - this.lastClockSample) / 1000) * this.timeSpeed;
        if (this.targetServerTime != null) this.lastClockSample = now;
        if (!this.isLocked) {
            if (this.targetServerTime != null) {
                let diff = this.targetServerTime - this.time;
                if (diff > 12.0) diff -= 24.0;
                else if (diff < -12.0) diff += 24.0;
                this.time += diff * (1 - Math.exp(-8 * delta));
            }
            this.time = (this.time + elapsed + 24) % 24;
        } else if (this.lockedHour !== null) {
            this.time = this.lockedHour;
        }
        // Keep the server estimate moving between packets, even during photo mode.
        if (this.targetServerTime != null) this.targetServerTime = (this.targetServerTime + elapsed) % 24;
        this.updateSunDirection();
    }

    updateSunDirection(t = this.time) {
        if (!this.sunDirection) return null;
        const angle = ((t - 6.0) / 12.0) * Math.PI;
        const sunX = Math.cos(angle) * 180.0;
        const sunY = Math.sin(angle) * 180.0;
        const sunZ = 50.0;
        const len = Math.hypot(sunX, sunY, sunZ) || 1.0;
        this.sunDirection.set(sunX / len, sunY / len, sunZ / len);
        return this.sunDirection;
    }

    update(delta, currentWeatherType = 'none') {
        this.advance(delta);
        this.updateLighting(delta, currentWeatherType);
    }

    updateLighting(delta, currentWeatherType) {
        const t = this.time;

        // 1. Calculate astronomical celestial angle (t = 12 -> theta = PI/2, zenith)
        const angle = ((t - 6.0) / 12.0) * Math.PI;
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        // Sun radius & position
        const radius = 180.0;
        const sunX = cosA * radius;
        const sunY = sinA * radius;
        const sunZ = 50.0;

        // Shared uniform sun position
        this.globalAtmosphereUniforms.uSunPosition.value.set(sunX, Math.max(5.0, sunY), sunZ);

        // 2. Evaluate interpolated phase colors & Kataware-doki twilight factor (17:30-18:45)
        const colors = this._evaluatePhaseColors(t);
        const katawareFactor =
            THREE.MathUtils.smoothstep(t, 17.5, 17.95) *
            (1.0 - THREE.MathUtils.smoothstep(t, 18.4, 18.75));
        this.globalAtmosphereUniforms.uKatawareFactor.value = katawareFactor;

        // Milestone 3: Update Ghibli Sky Dome & Firefly Swarm
        const sunDir = this.sunDirection.set(sunX, sunY, sunZ).normalize();
        if (this.ghibliSkyDome) {
            this.ghibliSkyDome.update(delta, sunDir, t, colors, katawareFactor);
        }
        if (this.fireflySwarm) {
            this.fireflySwarm.update(delta, t);
        }

        // Update uniforms
        this.globalAtmosphereUniforms.uSkyTopColor.value.copy(colors.skyTop);
        this.globalAtmosphereUniforms.uSkyHorizonColor.value.copy(colors.skyHorizon);
        this.globalAtmosphereUniforms.uNightGlowIntensity.value = colors.glow;

        // Dynamic surface wetness reflection when raining
        const isRaining = currentWeatherType === 'neon_rain';
        const targetWetness = isRaining ? 0.85 : 0.0;
        this.globalAtmosphereUniforms.uWetnessIntensity.value += (targetWetness - this.globalAtmosphereUniforms.uWetnessIntensity.value) * Math.min(1.0, delta * 1.5);

        // 3. Shadow Handoff: Smooth fade only right at exact horizon crossing (caster elevation is clamped >= 24 deg)
        const elevation = Math.abs(sunY) / radius; // 0 at horizon, 1 at peak
        const shadowFade = THREE.MathUtils.clamp((elevation - 0.04) / 0.12, 0.0, 1.0);

        if (this.celestialLight) {
            // Position light either as Sun (day) or Moon (night) unless governed by authoritative player-tracking shadow caster
            if (!this.celestialLight.userData?.isPlayerTracking) {
                if (sunY >= 0) {
                    this.celestialLight.position.set(sunX, sunY, sunZ);
                } else {
                    // Invert for Moon
                    this.celestialLight.position.set(-sunX, -sunY, -sunZ);
                }
            }
            this.celestialLight.color.copy(colors.sunColor);
            this.celestialLight.intensity = colors.lightIntensity;

            // Apply smooth shadow fade near horizon to prevent long shadow artifacts
            if (this.celestialLight.shadow) {
                this.celestialLight.shadow.intensity = sunDir.y <= 0.04 ? shadowFade * 0.62 : shadowFade;
            }
        }

        if (this.ambientLight) {
            this.ambientLight.color.copy(colors.ambientColor);
            if (this.ambientLight.groundColor && colors.groundColor) {
                this.ambientLight.groundColor.copy(colors.groundColor);
            }
            this.ambientLight.intensity = colors.ambientIntensity;
        }

        // Update Three.js scene fog, background, and dynamic PMREM IBL mood if present
        if (this.scene) {
            if (this.scene.background && this.scene.background.isColor) {
                this.scene.background.copy(colors.skyHorizon);
            }
            if (this.scene.fog && this.scene.fog.color) {
                this.scene.fog.color.copy(colors.skyHorizon);
            }
            this._syncEnvironmentMood(t, false);
        }
    }

    /**
     * Override automatic time-of-day PMREM IBL mood for isolated realms (pass null to restore).
     * @param {string|null} moodKey
     * @param {number} [intensity]
     */
    setEnvironmentMoodOverride(moodKey, intensity) {
        this.environmentMoodOverride = moodKey || null;
        this.environmentIntensityOverride = Number.isFinite(intensity) ? intensity : undefined;
        this._syncEnvironmentMood(this.time, true);
    }

    _resolveTimeEnvironmentMood(t) {
        if (t >= 5.0 && t < 8.0) return 'dawn';
        if (t >= 8.0 && t < 17.0) return 'midday';
        if (t >= 17.0 && t < 20.0) return 'kataware';
        return 'night';
    }

    _syncEnvironmentMood(t, force = false) {
        if (!this.scene || typeof setEnvironmentMood !== 'function') return;
        const targetMood = this.environmentMoodOverride || this._resolveTimeEnvironmentMood(t);
        const targetIntensity = this.environmentMoodOverride ? this.environmentIntensityOverride : undefined;
        if (!force && targetMood === this._lastAppliedEnvMood && this.scene.environment) return;

        setEnvironmentMood(this.scene, targetMood, targetIntensity);
        this._lastAppliedEnvMood = targetMood;
        if (typeof window !== 'undefined') {
            window.openWorld3D?.postProcessing?.setGradingMood?.(targetMood);
        }
    }

    _evaluatePhaseColors(t) {
        // Dawn (05:00 - 08:00)
        if (t >= 5.0 && t < 8.0) {
            const p = (t - 5.0) / 3.0;
            return this._lerpPhases(this.phases.cyberNight, this.phases.dawn, this.phases.midday, p);
        }
        // Midday (08:00 - 17:00)
        else if (t >= 8.0 && t < 17.0) {
            return this.phases.midday;
        }
        // Twilight (17:00 - 20:00)
        else if (t >= 17.0 && t < 20.0) {
            const p = (t - 17.0) / 3.0;
            return this._lerpPhases(this.phases.midday, this.phases.twilight, this.phases.cyberNight, p);
        }
        // Cyberpunk Night (20:00 - 05:00)
        else {
            return this.phases.cyberNight;
        }
    }

    _lerpPhases(from, mid, to, p) {
        const start = p <= 0.5 ? from : mid;
        const end = p <= 0.5 ? mid : to;
        const t = p <= 0.5 ? p * 2 : (p - 0.5) * 2;
        const phase = this.interpolatedPhase;
        phase.skyTop.lerpColors(start.skyTop, end.skyTop, t);
        phase.skyHorizon.lerpColors(start.skyHorizon, end.skyHorizon, t);
        phase.sunColor.lerpColors(start.sunColor, end.sunColor, t);
        phase.ambientColor.lerpColors(start.ambientColor, end.ambientColor, t);
        phase.groundColor.lerpColors(start.groundColor, end.groundColor, t);
        phase.lightIntensity = THREE.MathUtils.lerp(start.lightIntensity, end.lightIntensity, t);
        phase.ambientIntensity = THREE.MathUtils.lerp(start.ambientIntensity, end.ambientIntensity, t);
        phase.glow = THREE.MathUtils.lerp(start.glow, end.glow, t);
        return phase;
    }

    /**
     * Authoritative Server Time Synchronization
     */
    syncServerTime(packet) {
        if (!packet || typeof packet.gameTime !== 'number') return;
        const first = this.targetServerTime == null;
        this.lastClockSample = performance.now();
        this.targetServerTime = packet.gameTime;
        this.lastServerSyncTimestamp = packet.serverTime || Date.now();
        this.cycleMinutes = packet.cycleMinutes || 24;
        this.timeSpeed = 24.0 / (this.cycleMinutes * 60);

        // Snap if severe drift
        const drift = Math.abs(this.time - this.targetServerTime);
        if (!this.isLocked && (first || (drift > 1.0 && drift < 23.0))) {
            this.time = this.targetServerTime;
        }
    }

    setTime(hour) {
        this.time = Math.max(0, Math.min(24, hour));
        persistenceManager.set('world_state', 'timeOfDay', this.time);
    }

    lockTime(hour) {
        if (!Number.isFinite(hour)) return this.unlock();
        hour = ((hour % 24) + 24) % 24;
        this.isLocked = true;
        this.lockedHour = hour;
        this.setTime(hour);
    }

    unlock() {
        this.isLocked = false;
        this.lockedHour = null;
    }

    getTimeString() {
        const hours = Math.floor(this.time);
        const minutes = Math.floor((this.time - hours) * 60);
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }

    getCurrentPhase() {
        const t = this.time;
        if (t >= 5.0 && t < 8.0) return { id: 'dawn', name: 'Dawn', ...this.phases.dawn };
        if (t >= 8.0 && t < 17.0) return { id: 'midday', name: 'Midday', ...this.phases.midday };
        if (t >= 17.0 && t < 20.0) return { id: 'twilight', name: 'Twilight', ...this.phases.twilight };
        return { id: 'night', name: 'Cyberpunk Night', ...this.phases.cyberNight };
    }

    getPhase() {
        return this.getCurrentPhase();
    }

    isNight() {
        return this.time < 5.0 || this.time >= 20.0;
    }
}
