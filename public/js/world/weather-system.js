import * as THREE from 'three';
import { HUB_DECK, HUB_PERGOLA, HUB_BAR } from './hub-layout.js';
import { TEA_PAVILION, riverCenterZ } from './landmark-layout.js';

const riverRoofZ = riverCenterZ(-25) + 7.9;
const teaHalfSpan = TEA_PAVILION.roofRadius / Math.SQRT2;
const cloudTint = new THREE.Color(0x8096aa);
const stormTop = new THREE.Color(0x536979);
const nightCloud = new THREE.Color(0x23304a);
const MIN_SUN_ELEVATION = Math.sin(24 * Math.PI / 180); // ~0.4067 (24 deg floor for long dawn/dusk shadows inside frustum)
const SUN_LIGHT_DISTANCE = 48.0; // Centered within shadow camera [near=1, far=95]
const DAY_SUN_COLOR = new THREE.Color(0xfffaf0);
const GOLDEN_SUN_COLOR = new THREE.Color(0xffba7a);
const NIGHT_SUN_COLOR = new THREE.Color(0x7cc8f8);
const DAY_HEMI_SKY = new THREE.Color(0xfff5eb);
const GOLDEN_HEMI_SKY = new THREE.Color(0xffedd5);
const NIGHT_HEMI_SKY = new THREE.Color(0x1e293b);
const DAY_HEMI_GROUND = new THREE.Color(0xf6ede6);
const NIGHT_HEMI_GROUND = new THREE.Color(0x0f172a);

// Exclude entire columns so sloping drops cannot bleed through eaves, pergola, or brew bar overhang.
export function underRoof(x, z) {
    return (Math.abs(x - TEA_PAVILION.x) < teaHalfSpan && Math.abs(z - TEA_PAVILION.z) < teaHalfSpan)
        || (x > HUB_DECK.x + HUB_PERGOLA.left - .65 && x < HUB_DECK.x + HUB_PERGOLA.right + .65
            && z > HUB_DECK.z + HUB_PERGOLA.back - .75 && z < HUB_DECK.z + HUB_PERGOLA.front + .75)
        || (x > HUB_DECK.x + HUB_BAR.x - 1.85 && x < HUB_DECK.x + HUB_BAR.x + 2.35
            && z > HUB_DECK.z + HUB_BAR.z - HUB_BAR.length / 2 - .45 && z < HUB_DECK.z + HUB_BAR.z + HUB_BAR.length / 2 + .45)
        || (Math.abs(x + 25) < 2.5 && Math.abs(z - riverRoofZ) < 1.82);
}

// Preserve world-space trajectories when walking, even across a teleport.
function wrap(value, min, span) {
    return value - span * Math.floor((value - min) / span);
}

/**
 * WEATHER & TIME-OF-DAY ATMOSPHERIC SYSTEM
 * Implements Section 11, 38, and 39 of TeleTerm Living Open World Master Spec v3.
 * Features:
 * - Dynamic 24-hour cinematic lighting cycle: Dawn -> Morning -> Golden Hour -> Twilight -> Night
 * - Weather conditions: Clear, Cloudy, Rain, Mist
 * - Dynamic sun elevation, ambient sky tones, depth fog colors
 * - Weather particle systems: Falling rain streaks & Night firefly swarms
 */
export class WeatherSystem {
    constructor(scene) {
        this.scene = scene;
        this.timeOfDay = 11.5; // Starts at 11:30 (radiant midday anime sunlight)
        this.timeSpeed = 0.05; // ~20 real minutes per in-game day (or manually controllable)
        this.weather = 'clear'; // 'clear', 'cloudy', 'rain', 'mist'
        this.verificationStatus = null; // 'PASSED' | 'FAILED' | null
        this.rainTargetOpacity = 0.0;
        this.stormColor = new THREE.Color();
        this.weatherDimMultiplier = 1.0;
        this.targetWeatherDimMultiplier = 1.0;

        // Item 53: Dynamic rain surface wetness response & ripple/audio hooks
        this.rainWetness = 0.0;
        this.rainWetnessOverride = null;
        this.uRainWetness = { value: 0.0 };
        this._wettableMaterials = new Set();
        this._wettableScanTimer = 0;
        this._lastAppliedWetness = -1;
        this._umbrellaTickCooldown = 0;
        this.onUmbrellaRaindrop = null;

        this.sunLight = null;
        this.hemiLight = null;
        this.rainParticles = null;
        this.fireflies = null;
        this.sunDirectionSource = null;

        this._sunDir = new THREE.Vector3(0, 0.96, 0.27);
        this._dayDir = new THREE.Vector3();
        this._moonDir = new THREE.Vector3();
        this._lightDir = new THREE.Vector3(0, 0.96, 0.27);
        this._lightRight = new THREE.Vector3();
        this._lightUp = new THREE.Vector3();
        this._worldUp = new THREE.Vector3(0, 1, 0);

        this.initLights();
        this.initFireflies();
        this.initRain();
    }

    initLights() {
        // Hemispherical anime sky/ground fill light - luminous sky and soft warm bounce (eliminates greenish shadows)
        this.hemiLight = new THREE.HemisphereLight(0xfff5eb, 0xf6ede6, 0.45);
        this.hemiLight.name = 'AuthoritativeHemiLight';
        this.scene.add(this.hemiLight);

        // Main directional sun light (calibrated to 0.95 per Argon radiometric energy budget)
        this.sunLight = new THREE.DirectionalLight(0xfffaf0, 0.95);
        this.sunLight.name = 'AuthoritativeSunLight';
        this.sunLight.userData = { isPlayerTracking: true, isAuthoritativeShadow: true };
        this.sunLight.position.set(45, 30, -55);
        this.sunLight.castShadow = true;
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
        const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (typeof window !== 'undefined' && window.innerWidth <= 768);
        const shadowRes = isMobile ? 1024 : 2048;
        this.sunLight.shadow.mapSize.width = shadowRes;
        this.sunLight.shadow.mapSize.height = shadowRes;
        this.sunLight.shadow.camera.near = 1.0;
        this.sunLight.shadow.camera.far = 95; // Tightened to 95m for high depth precision and active player radius (Argon Spec)
        const d = 34; // Tightened from 50 to 34 for 2.15x higher shadow resolution & focused coverage (Argon Spec)
        this.sunLight.shadow.camera.left = -d;
        this.sunLight.shadow.camera.right = d;
        this.sunLight.shadow.camera.top = d;
        this.sunLight.shadow.camera.bottom = -d;
        this.sunLight.shadow.bias = -0.00012;
        this.sunLight.shadow.camera.updateProjectionMatrix();
        this.sunLight.shadow.normalBias = 0.030; // Eliminates shadow acne on character and trees
        this.scene.add(this.sunLight);
        this.sunLight.target.userData.isDynamic = true;
        this.scene.add(this.sunLight.target);
    }

    initFireflies() {
        // Night / Sunset glowing fireflies
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
        const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (typeof window !== 'undefined' && window.innerWidth <= 768);
        const pCount = isMobile ? 40 : 120;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(pCount * 3);
        const offsets = [];

        for (let i = 0; i < pCount; i++) {
            positions[i * 3]     = (Math.random() - 0.5) * 80;
            positions[i * 3 + 1] = 0.4 + Math.random() * 3.5;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
            offsets.push(Math.random() * Math.PI * 2);
        }
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        let tex = null;
        if (typeof document !== 'undefined') {
            const canvas = document.createElement('canvas');
            canvas.width = 64;
            canvas.height = 64;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                const rad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
                rad.addColorStop(0.0, '#fef08a');
                rad.addColorStop(0.4, 'rgba(163, 230, 53, 0.65)');
                rad.addColorStop(1.0, 'rgba(163, 230, 53, 0)');
                ctx.fillStyle = rad;
                ctx.fillRect(0, 0, 64, 64);
                tex = new THREE.CanvasTexture(canvas);
            }
        }
        const mat = new THREE.PointsMaterial({
            map: tex,
            size: 0.24,
            transparent: true,
            opacity: 0.62,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.fireflies = new THREE.Points(geo, mat);
        this.fireflies.userData = { offsets };
        this.scene.add(this.fireflies);
    }

    initRain() {
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
        const small = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (typeof window !== 'undefined' && window.innerWidth <= 768);
        const count = small ? 320 : 880;
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 6);
        for (let i = 0; i < positions.length; i += 6) {
            positions[i] = Math.random() * 26;
            positions[i + 1] = Math.random() * 12;
            positions[i + 2] = Math.random() * 26;
        }
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
        const material = new THREE.LineBasicMaterial({
            color: 0xc4dbed, transparent: true, depthWrite: false, opacity: 0
        });
        this.rainParticles = new THREE.LineSegments(geometry, material);
        this.rainParticles.visible = false;
        this.rainParticles.frustumCulled = false;
        this.scene.add(this.rainParticles);
    }

    updateRain(delta, player) {
        const rain = this.rainParticles;
        rain.visible = rain.material.opacity > .015;
        if (!rain.visible) return;
        const left = (player?.x ?? 0) - 13;
        const floor = (player?.y ?? 0) - 2;
        const back = (player?.z ?? 0) - 13;
        const pos = rain.geometry.attributes.position;
        const data = pos.array;
        for (let i = 0; i < data.length; i += 6) {
            const x = data[i] = wrap(data[i] + delta * 1.3, left, 26);
            const y = data[i + 1] = wrap(data[i + 1] - delta * (13 + i % 5), floor, 12);
            const z = data[i + 2] = wrap(data[i + 2], back, 26);
            const size = .18 + .026 * (i % 7);
            const length = underRoof(x, z) || underRoof(x - .09 * size, z) || underRoof(x + .09 * size, z) ? 0 : size;
            data[i + 3] = x - .09 * length;
            data[i + 4] = y + length;
            data[i + 5] = z;
        }
        pos.needsUpdate = true;
    }

    // Called immediately after the day/night cycle writes its fresh phase values.
    // Tint copies only, never mutate the shared palette or accumulate dimming.
    applyStormLight(cycle) {
        const strength = Math.min(1, this.rainParticles.material.opacity / .7);
        if (strength < .001) return;
        const sky = cycle.globalAtmosphereUniforms;
        const daylight = THREE.MathUtils.smoothstep(cycle.sunDirection.y, -.12, .26);
        const mix = .74 * strength;
        const tint = this.stormColor.copy(nightCloud).lerp(cloudTint, daylight);
        sky.uSkyHorizonColor.value.lerp(tint, mix);
        sky.uSkyTopColor.value.lerp(tint.lerp(stormTop, daylight), mix);
        sky.uWetnessIntensity.value = Math.max(sky.uWetnessIntensity.value, .85 * strength);
        if (sky.uRainWetness) {
            sky.uRainWetness.value = Math.max(sky.uRainWetness.value, this.getRainWetness());
        }
        this.sunLight.intensity *= 1 - .66 * strength;
        this.hemiLight.intensity *= 1 - .14 * strength;
        this.scene.fog?.color.copy(sky.uSkyHorizonColor.value);
        if (this.scene.background?.isColor) this.scene.background.copy(sky.uSkyHorizonColor.value);
        const dome = cycle.ghibliSkyDome?.skyMaterial?.uniforms;
        if (dome) {
            dome.uSkyTopColor.value.copy(sky.uSkyTopColor.value);
            dome.uSkyHorizonColor.value.copy(sky.uSkyHorizonColor.value);
            dome.uSunGlowColor.value.multiplyScalar(1 - .95 * strength);
        }
    }

    /**
     * Item 53: Dynamic Rain Surface Wetness Response
     * Subtly lowers roughness of outdoor road/stone/path materials so warm lantern reflections gleam,
     * updates uRainWetness uniform hook, and exposes manual override or automatic rain ramp.
     */
    setRainWetness(level) {
        if (level === null || level === undefined || level === 'auto') {
            this.rainWetnessOverride = null;
            return this.getRainWetness();
        }
        const clamped = THREE.MathUtils.clamp(Number(level) || 0, 0, 1);
        this.rainWetnessOverride = clamped;
        this.rainWetness = clamped;
        if (!this.uRainWetness) this.uRainWetness = { value: 0 };
        this.uRainWetness.value = clamped;
        this._applySurfaceWetness(clamped, true);
        return clamped;
    }

    getRainWetness() {
        return Number.isFinite(this.rainWetness) ? this.rainWetness : 0;
    }

    setUmbrellaRainAudioHook(fn) {
        this.onUmbrellaRaindrop = typeof fn === 'function' ? fn : null;
    }

    registerWettableMaterial(material) {
        if (!material || typeof material.roughness !== 'number') return;
        if (!this._wettableMaterials) this._wettableMaterials = new Set();
        if (!material.userData) material.userData = {};
        if (material.userData._weatherBaseRoughness === undefined) {
            material.userData._weatherBaseRoughness = material.roughness;
        }
        if (material.userData._weatherBaseEnvMapIntensity === undefined && typeof material.envMapIntensity === 'number') {
            material.userData._weatherBaseEnvMapIntensity = material.envMapIntensity;
        }
        this._wettableMaterials.add(material);
    }

    _collectWettableMaterials() {
        if (!this.scene || typeof this.scene.traverse !== 'function') return;
        const wettableRegex = /(road|stone|path|paver|cobble|bridge|seawall|plaza|courtyard|step|stair|ground|asphalt|deck|walkway|platform|wall)/i;
        this.scene.traverse((obj) => {
            if (!obj?.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            const objMatches = obj.userData?.wettable === true || wettableRegex.test(obj.name || '');
            for (const mat of mats) {
                if (!mat || typeof mat.roughness !== 'number') continue;
                if (objMatches || mat.userData?.wettable === true || wettableRegex.test(mat.name || '')) {
                    this.registerWettableMaterial(mat);
                }
            }
        });
    }

    _applySurfaceWetness(wetness, force = false) {
        if (!force && Math.abs(wetness - (this._lastAppliedWetness ?? -1)) < 0.008) return;
        this._lastAppliedWetness = wetness;

        if (!this._wettableMaterials || this._wettableMaterials.size === 0) {
            this._collectWettableMaterials();
        }
        if (this._wettableMaterials) {
            for (const mat of this._wettableMaterials) {
                const baseR = mat.userData?._weatherBaseRoughness;
                if (typeof baseR === 'number') {
                    const wetRoughness = Math.max(0.14, baseR * 0.44);
                    mat.roughness = THREE.MathUtils.lerp(baseR, wetRoughness, wetness);
                }
                const baseEnv = mat.userData?._weatherBaseEnvMapIntensity;
                if (typeof baseEnv === 'number') {
                    mat.envMapIntensity = baseEnv + wetness * 0.36;
                }
                if (mat.uniforms?.uRainWetness) {
                    mat.uniforms.uRainWetness.value = wetness;
                }
            }
        }
        if (typeof window !== 'undefined' && window.openWorld3D?.waterSystem?.uniforms?.uRainWetness) {
            window.openWorld3D.waterSystem.uniforms.uRainWetness.value = wetness;
        }
    }

    _updateRainWetnessAndAudio(delta, playerPos) {
        if (!this.uRainWetness) this.uRainWetness = { value: 0 };
        const rainOpacity = this.rainParticles?.material?.opacity ?? 0;
        const autoTarget = THREE.MathUtils.clamp(rainOpacity / 0.70, 0, 1);
        const target = this.rainWetnessOverride !== null && this.rainWetnessOverride !== undefined
            ? this.rainWetnessOverride
            : autoTarget;

        const rate = target >= this.rainWetness ? 0.55 : 0.16;
        const cur = Number.isFinite(this.rainWetness) ? this.rainWetness : 0;
        this.rainWetness = THREE.MathUtils.clamp(cur + (target - cur) * Math.min(1, delta * rate), 0, 1);
        this.uRainWetness.value = this.rainWetness;

        // Periodically refresh outdoor road/stone/path material cache when wetness is active
        this._wettableScanTimer = (this._wettableScanTimer || 0) + delta;
        if (this.rainWetness > 0.02 && this._wettableScanTimer > 6.0) {
            this._wettableScanTimer = 0;
            this._collectWettableMaterials();
        }
        this._applySurfaceWetness(this.rainWetness);

        // Optional umbrella / timber-eave raindrop audio tick hook when raining outdoors
        if (rainOpacity > 0.08 && (!playerPos || !underRoof(playerPos.x, playerPos.z))) {
            this._umbrellaTickCooldown = (this._umbrellaTickCooldown || 0) - delta;
            if (this._umbrellaTickCooldown <= 0) {
                this._umbrellaTickCooldown = 0.22 + Math.random() * 0.26;
                if (typeof this.onUmbrellaRaindrop === 'function') {
                    this.onUmbrellaRaindrop(this.rainWetness, playerPos);
                } else if (typeof window !== 'undefined' && window.ambientWorldAudio?.playRaindropTick) {
                    const holdingUmbrella = Boolean(window.openWorld3D?.retargeter?.holdingUmbrella);
                    window.ambientWorldAudio.playRaindropTick(playerPos, holdingUmbrella);
                }
            }
        }
    }

    setWeather(weatherType) {
        this.overrideWeather = weatherType === 'auto' ? null : weatherType;
        this.syncWeather(this.timeOfDay);
    }

    syncWeather(hour) {
        if (this.verificationStatus === 'FAILED' || this.verificationStatus === 'PASSED') return;
        // All guests use the same valley clock, including after a reconnect.
        const weatherType = this.overrideWeather ?? (hour >= 15.25 && hour < 16.5 ? 'rain' : 'clear');
        this.weather = weatherType;
        if (weatherType === 'rain' || weatherType === 'drizzle') {
            this.rainTargetOpacity = 0.70;
            this.targetWeatherDimMultiplier = 0.45;
        } else {
            this.rainTargetOpacity = 0.0;
            this.targetWeatherDimMultiplier = 1.0;
        }
    }

    /**
     * React dynamically to Verification Engine / Test state
     * FAILED: Overcast drizzle/rain, dimmed sky over Developer Hub
     * PASSED: Clear radiant sunny daylight with gentle breeze
     */
    setVerificationStatus(status) {
        this.verificationStatus = status;
        if (status === 'FAILED') {
            this.weather = 'drizzle';
            this.rainTargetOpacity = 0.25;
            this.targetWeatherDimMultiplier = 0.92;
        } else if (status === 'PASSED') {
            this.weather = 'clear';
            this.rainTargetOpacity = 0.0;
            this.targetWeatherDimMultiplier = 1.15;
        } else {
            this.syncWeather(this.timeOfDay);
        }
    }

    _resolveSunDirection(sunDirection = null) {
        const out = this._sunDir || (this._sunDir = new THREE.Vector3());
        const src = sunDirection || this.sunDirectionSource;
        if (src && Number.isFinite(src.x) && Number.isFinite(src.y) && Number.isFinite(src.z)) {
            out.set(src.x, src.y, src.z);
            if (out.lengthSq() > 1e-6) return out.normalize();
        }
        const t = Number.isFinite(this.timeOfDay) ? this.timeOfDay : 12.0;
        const angle = ((t - 6.0) / 12.0) * Math.PI;
        return out.set(Math.cos(angle) * 180.0, Math.sin(angle) * 180.0, 50.0).normalize();
    }

    /**
     * Aligns sunLight strictly along single-source celestial sunDirection (or elevated night moonlight)
     * and snaps the orthographic shadow frustum target to exact shadow-map texels in light-view space.
     */
    syncSunLight(playerPos = null, sunDirection = null) {
        const sl = this.sunLight;
        if (!sl) return null;

        const sunDir = this._resolveSunDirection(sunDirection);
        const dayDir = this._dayDir || (this._dayDir = new THREE.Vector3());
        const moonDir = this._moonDir || (this._moonDir = new THREE.Vector3());
        const lightDir = this._lightDir || (this._lightDir = new THREE.Vector3());

        // Smooth C-infinity vertical clamp >= sin(24 deg) while preserving exact horizontal sun azimuth
        const elevDiff = sunDir.y - MIN_SUN_ELEVATION;
        const clampedY = Math.min(0.998, MIN_SUN_ELEVATION + 0.5 * (elevDiff + Math.sqrt(elevDiff * elevDiff + 0.0049)));
        const hLen = Math.hypot(sunDir.x, sunDir.z);
        if (hLen > 1e-5) {
            const hScale = Math.sqrt(Math.max(0.0, 1.0 - clampedY * clampedY)) / hLen;
            dayDir.set(sunDir.x * hScale, clampedY, sunDir.z * hScale).normalize();
        } else {
            dayDir.set(0.0, 1.0, 0.0);
        }

        // Elevated soft moonlight vector opposite subterranean sun
        moonDir.set(
            -sunDir.x * 0.65,
            Math.max(0.55, Math.abs(sunDir.y) + 0.55),
            -sunDir.z * 0.65
        ).normalize();

        if (sunDir.y > 0.04) {
            lightDir.copy(dayDir);
        } else {
            const nightBlend = 1.0 - THREE.MathUtils.smoothstep(sunDir.y, -0.18, 0.04);
            lightDir.copy(dayDir).lerp(moonDir, nightBlend).normalize();
        }

        if (playerPos && sl.target) {
            const worldUp = this._worldUp || (this._worldUp = new THREE.Vector3(0, 1, 0));
            const right = this._lightRight || (this._lightRight = new THREE.Vector3());
            const up = this._lightUp || (this._lightUp = new THREE.Vector3());

            if (Math.abs(lightDir.y) > 0.999) worldUp.set(0, 0, 1);
            else worldUp.set(0, 1, 0);

            right.crossVectors(worldUp, lightDir).normalize();
            up.crossVectors(lightDir, right);

            const cam = sl.shadow?.camera;
            const mapW = sl.shadow?.mapSize?.width || 1024;
            const mapH = sl.shadow?.mapSize?.height || mapW;
            const texelX = cam ? (cam.right - cam.left) / mapW : 0;
            const texelY = cam ? (cam.top - cam.bottom) / mapH : 0;

            const px = playerPos.x;
            const py = playerPos.y;
            const pz = playerPos.z;
            const projR = px * right.x + py * right.y + pz * right.z;
            const projU = px * up.x + py * up.y + pz * up.z;
            const projF = px * lightDir.x + py * lightDir.y + pz * lightDir.z;

            const snappedR = texelX > 0 ? Math.round(projR / texelX) * texelX : projR;
            const snappedU = texelY > 0 ? Math.round(projU / texelY) * texelY : projU;

            sl.target.position
                .copy(right).multiplyScalar(snappedR)
                .addScaledVector(up, snappedU)
                .addScaledVector(lightDir, projF);
            sl.position
                .copy(sl.target.position)
                .addScaledVector(lightDir, SUN_LIGHT_DISTANCE);
            sl.target.updateMatrixWorld();
            sl.updateMatrixWorld();
        } else {
            sl.position.copy(lightDir).multiplyScalar(SUN_LIGHT_DISTANCE);
            sl.updateMatrixWorld();
        }

        return sunDir;
    }

    update(delta, time = null, playerPos = null, sunDirection = null) {
        // Advance time of day slowly
        if (time !== null) {
            this.timeOfDay = time;
        } else {
            this.timeOfDay = (this.timeOfDay + delta * this.timeSpeed) % 24;
        }
        const t = this.timeOfDay;
        this.syncWeather(t);

        // Smoothly interpolate weather dimming & rain opacity
        const blend = Math.min(1.0, delta * 2.2);
        this.weatherDimMultiplier += (this.targetWeatherDimMultiplier - this.weatherDimMultiplier) * blend;
        if (this.rainParticles && this.rainParticles.material) {
            this.rainParticles.material.opacity += (this.rainTargetOpacity - this.rainParticles.material.opacity) * blend;
        }

        // Animate Fireflies
        if (this.fireflies && this.fireflies.geometry) {
            const isNightOrSunset = t > 17.0 || t < 6.5;
            this.fireflies.visible = isNightOrSunset && this.verificationStatus !== 'FAILED' && this.rainParticles.material.opacity < .25;

            if (this.fireflies.visible) {
                const pos = this.fireflies.geometry.attributes.position;
                const offsets = this.fireflies.userData.offsets;
                const timeSec = performance.now() / 1000;
                for (let i = 0; i < pos.count; i++) {
                    let y = pos.getY(i) + Math.sin(timeSec * 2.0 + offsets[i]) * 0.005;
                    let x = pos.getX(i) + Math.cos(timeSec * 1.5 + offsets[i]) * 0.004;
                    pos.setXY(i, x, y);
                }
                pos.needsUpdate = true;
            }
        }

        this.updateRain(delta, playerPos);
        this._updateRainWetnessAndAudio(delta, playerPos);

        // Adjust Lighting smoothly along the single-source celestial sun/moon cycle
        if (this.sunLight && this.hemiLight) {
            const sunDir = this.syncSunLight(playerPos, sunDirection);

            if (this.verificationStatus === 'FAILED') {
                // Soft poetic drizzle over the hub: Sky remains luminous and bright
                this.sunLight.color.setHex(0xf8fafc);
                this.sunLight.intensity = 1.35 * this.weatherDimMultiplier;
                this.hemiLight.color.setHex(0xe2e8f0);
                this.hemiLight.groundColor.setHex(0xf6ede6);
                this.hemiLight.intensity = 0.65 * this.weatherDimMultiplier;
            } else {
                const isPassed = (this.verificationStatus === 'PASSED');
                const daylight = THREE.MathUtils.smoothstep(sunDir.y, -0.06, 0.28);
                const golden = THREE.MathUtils.smoothstep(sunDir.y, -0.04, 0.14) *
                    (1.0 - THREE.MathUtils.smoothstep(sunDir.y, 0.18, 0.42));

                this.sunLight.color
                    .copy(NIGHT_SUN_COLOR)
                    .lerp(DAY_SUN_COLOR, daylight)
                    .lerp(GOLDEN_SUN_COLOR, golden);
                const dayIntensity = isPassed ? 1.32 : 1.25;
                this.sunLight.intensity = THREE.MathUtils.lerp(
                    THREE.MathUtils.lerp(0.38, dayIntensity, daylight),
                    1.32,
                    golden
                ) * this.weatherDimMultiplier;

                this.hemiLight.color
                    .copy(NIGHT_HEMI_SKY)
                    .lerp(DAY_HEMI_SKY, daylight)
                    .lerp(GOLDEN_HEMI_SKY, golden);
                this.hemiLight.groundColor
                    .copy(NIGHT_HEMI_GROUND)
                    .lerp(DAY_HEMI_GROUND, daylight);
                const dayHemi = isPassed ? 0.60 : 0.52;
                this.hemiLight.intensity = THREE.MathUtils.lerp(
                    THREE.MathUtils.lerp(0.50, dayHemi, daylight),
                    0.68,
                    golden
                ) * this.weatherDimMultiplier;
            }
        }
    }
}
