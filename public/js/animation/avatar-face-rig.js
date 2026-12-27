/**
 * TELETERM 3D — AVATAR FACE RIG & BIOMECHANICAL EXPRESSION ENGINE
 * Controls 57 VRoid blendshapes/morph targets across all humanoid face meshes,
 * plus optional eye-bone micro-saccades when eye bones (e.g. J_Adj_L/R_FaceEye) exist.
 *
 * Features:
 * - Autonomous natural blinking with randomized intervals (2.4s - 5.2s) and smooth eyelid curves
 * - Double-blink micro-saccades for lifelike realism
 * - Autonomous subtle eye-gaze micro-saccades (gracefully no-ops if no eye bones exist)
 * - Smoothly blended emotional moods:
 *   'Neutral', 'Joy', 'Smile', 'Focus', 'Thinking', 'Relaxed', 'Pray', 'Sprint', 'Airborne'
 * - Synchronized Morph Multi-Mesh Binding across all face layers
 * - Phoneme/speech viseme cycling during dialogue and voice communication with smooth closed-mouth dampening
 */

const MOOD_MORPH_KEYS = [
    'Fcl_EYE_Joy',
    'Fcl_EYE_Angry',
    'Fcl_EYE_Surprised',
    'Fcl_EYE_Spread',
    'Fcl_BRW_Joy',
    'Fcl_BRW_Fun',
    'Fcl_BRW_Angry',
    'Fcl_BRW_Surprised',
    'Fcl_ALL_Neutral'
];

export class AvatarFaceRig {
    constructor(model) {
        this.model = model;
        this.faceMeshes = [];
        this.eyeBones = [];

        // Blinking system
        this.blinkTimer = 1.8 + Math.random() * 2.2;
        this.isBlinking = false;
        this.blinkProgress = 0;
        this.blinkDuration = 0.15; // 150ms realistic human blink
        this.isDoubleBlink = false;
        this.blinkCloseVal = 0;

        // Eye-gaze micro-saccades (subtle, anime-film alive eyes)
        this.saccadeTimer = 1.4 + Math.random() * 1.8;
        this.targetGazeYaw = 0;
        this.targetGazePitch = 0;
        this.gazeYaw = 0;
        this.gazePitch = 0;

        // Current target mood & smoothly damped per-morph expression values
        this.currentMood = 'Neutral';
        this.moodWeight = 0.0;
        this.targetMoodWeight = 1.0;
        this.moodEyeClose = 0.0;
        this.moodMorphState = {};
        for (let i = 0; i < MOOD_MORPH_KEYS.length; i++) {
            this.moodMorphState[MOOD_MORPH_KEYS[i]] = 0.0;
        }
        this._moodTargets = {};

        // Speech Visemes & Resting Mouth State (Natural Bind Pose Rest Position)
        this.isSpeaking = false;
        this.speechTime = 0;
        this.speechDuration = 0;
        this.currentMthClose = 0.0;
        this.currentMthFun = 0.0;

        this.findFaceMeshes();
    }

    findFaceMeshes() {
        if (!this.model) return;
        this.faceMeshes = [];
        this.eyeBones = [];
        this.model.traverse((child) => {
            if (child.isMesh && child.morphTargetDictionary && child.morphTargetInfluences) {
                // Ensure frustum culling doesn't clip face sub-meshes at screen boundaries
                child.frustumCulled = false;
                this.faceMeshes.push(child);
            }
            if (child.isBone && /(?:FaceEye|Eye_L|Eye_R|LeftEye|RightEye)/i.test(child.name)) {
                this.eyeBones.push({
                    bone: child,
                    restX: child.rotation.x,
                    restY: child.rotation.y,
                    restZ: child.rotation.z
                });
            }
        });
    }

    setMorph(name, value) {
        if (!this.faceMeshes || this.faceMeshes.length === 0) return;
        const clampedVal = Math.max(0.0, Math.min(1.0, value));
        for (let i = 0; i < this.faceMeshes.length; i++) {
            const mesh = this.faceMeshes[i];
            const dict = mesh.morphTargetDictionary;
            const inf = mesh.morphTargetInfluences;
            if (dict && inf) {
                const idx = dict[name];
                if (idx !== undefined) {
                    inf[idx] = clampedVal;
                }
            }
        }
    }

    getMorph(name) {
        if (!this.faceMeshes || this.faceMeshes.length === 0) return 0;
        for (let i = 0; i < this.faceMeshes.length; i++) {
            const mesh = this.faceMeshes[i];
            const dict = mesh.morphTargetDictionary;
            const inf = mesh.morphTargetInfluences;
            if (dict && inf) {
                const idx = dict[name];
                if (idx !== undefined) {
                    return inf[idx];
                }
            }
        }
        return 0;
    }

    triggerBlink() {
        this.isBlinking = true;
        this.blinkProgress = 0;
        this.blinkDuration = 0.15;
    }

    setMood(moodName, weight = 1.0) {
        this.currentMood = moodName;
        this.targetMoodWeight = weight;
    }

    startSpeaking(duration = 2.5) {
        this.isSpeaking = true;
        this.speechDuration = duration;
        this.speechTime = 0;
    }

    stopSpeaking() {
        this.isSpeaking = false;
        this.speechTime = 0;
        this.setMorph('Fcl_MTH_A', 0);
        this.setMorph('Fcl_MTH_I', 0);
        this.setMorph('Fcl_MTH_U', 0);
        this.setMorph('Fcl_MTH_E', 0);
        this.setMorph('Fcl_MTH_O', 0);
    }

    update(delta) {
        if (!Number.isFinite(delta) || delta <= 0) return;
        if (this.faceMeshes.length === 0 && this.eyeBones.length === 0 && this.model) {
            this.findFaceMeshes();
        }
        if (this.faceMeshes.length === 0 && this.eyeBones.length === 0) return;

        // 1. Update Autonomous Blinking
        this.updateBlinking(delta);

        // 2. Update Emotional Mood & Expression Layer (and composite eyelid closure cleanly)
        this.updateMood(delta);

        // 3. Update Subtle Eye-Gaze Micro-Saccades (eye bones when available)
        this.updateEyeSaccades(delta);

        // 4. Update Closed-Mouth Resting Posture & Speech Visemes
        this.updateSpeechAndMouth(delta);
    }

    updateBlinking(delta) {
        if (!this.isBlinking) {
            this.blinkCloseVal = 0;
            this.blinkTimer -= delta;
            if (this.blinkTimer <= 0) {
                this.isBlinking = true;
                this.blinkProgress = 0;
                this.blinkDuration = 0.13 + Math.random() * 0.04;
                this.isDoubleBlink = Math.random() < 0.22; // 22% chance of double blink
            }
        } else {
            this.blinkProgress += delta / this.blinkDuration;
            let closeVal = 0;
            if (this.blinkProgress <= 0.45) {
                closeVal = this.blinkProgress / 0.45;
            } else if (this.blinkProgress <= 1.0) {
                closeVal = 1.0 - (this.blinkProgress - 0.45) / 0.55;
            } else {
                closeVal = 0;
                this.isBlinking = false;
                if (this.isDoubleBlink) {
                    this.isDoubleBlink = false;
                    this.blinkTimer = 0.08;
                } else {
                    this.blinkTimer = 2.4 + Math.random() * 2.8;
                }
            }

            this.blinkCloseVal = Math.sin(closeVal * Math.PI * 0.5);
        }
    }

    updateMood(delta) {
        const moodAlpha = 1.0 - Math.exp(-delta * 6.5);
        this.moodWeight += (this.targetMoodWeight - this.moodWeight) * moodAlpha;
        const w = this.moodWeight;

        const targets = this._moodTargets;
        for (let i = 0; i < MOOD_MORPH_KEYS.length; i++) {
            targets[MOOD_MORPH_KEYS[i]] = 0.0;
        }
        let targetEyeClose = 0.0;

        switch (this.currentMood) {
            case 'Pray':
                // Peacefully closed eyes with serene brows & gentle warmth
                targetEyeClose = 0.92 * w;
                targets.Fcl_BRW_Joy = 0.20 * w;
                targets.Fcl_BRW_Fun = 0.18 * w;
                break;

            case 'Sprint':
                // Subtle focused athletic determination
                targets.Fcl_BRW_Angry = 0.22 * w;
                targets.Fcl_BRW_Fun = 0.12 * w;
                targets.Fcl_EYE_Angry = 0.14 * w;
                break;

            case 'Airborne':
                // Bright alert eyes and playful exhilaration mid-air
                targets.Fcl_EYE_Surprised = 0.24 * w;
                targets.Fcl_EYE_Spread = 0.16 * w;
                targets.Fcl_BRW_Surprised = 0.22 * w;
                targets.Fcl_EYE_Joy = 0.12 * w;
                break;

            case 'Joy':
            case 'Smile':
                targets.Fcl_EYE_Joy = 0.30 * w;
                targets.Fcl_BRW_Joy = 0.35 * w;
                break;

            case 'Focus':
            case 'Thinking':
                targets.Fcl_BRW_Fun = 0.30 * w;
                targets.Fcl_ALL_Neutral = 0.25 * w;
                break;

            case 'Relaxed':
                targets.Fcl_BRW_Fun = 0.15 * w;
                targets.Fcl_EYE_Joy = 0.15 * w;
                break;

            case 'Neutral':
            default:
                targets.Fcl_ALL_Neutral = 0.10 * w;
                break;
        }

        const morphAlpha = 1.0 - Math.exp(-delta * 9.0);
        for (let i = 0; i < MOOD_MORPH_KEYS.length; i++) {
            const key = MOOD_MORPH_KEYS[i];
            const next = this.moodMorphState[key] + (targets[key] - this.moodMorphState[key]) * morphAlpha;
            this.moodMorphState[key] = next;
            this.setMorph(key, next);
        }

        this.moodEyeClose += (targetEyeClose - this.moodEyeClose) * morphAlpha;
        // Composite peaceful closed-eye mood (e.g. Pray) with autonomous blinks seamlessly
        const combinedEyeClose = Math.max(this.blinkCloseVal, this.moodEyeClose);
        this.setMorph('Fcl_EYE_Close', combinedEyeClose);
    }

    updateEyeSaccades(delta) {
        if (!this.eyeBones || this.eyeBones.length === 0) return;

        // Calm gaze to center when eyes are closed (e.g. Pray) or sprinting intently forward
        const eyesClosed = this.moodEyeClose > 0.45;
        if (eyesClosed || this.currentMood === 'Sprint') {
            this.targetGazeYaw = 0;
            this.targetGazePitch = eyesClosed ? 0.015 : 0;
        } else {
            this.saccadeTimer -= delta;
            if (this.saccadeTimer <= 0) {
                this.saccadeTimer = 1.3 + Math.random() * 2.4;
                if (Math.random() < 0.52) {
                    // Return to clean forward focal point
                    this.targetGazeYaw = 0;
                    this.targetGazePitch = 0;
                } else {
                    const spread = this.currentMood === 'Thinking' ? 1.25 : 1.0;
                    this.targetGazeYaw = (Math.random() * 2 - 1) * 0.045 * spread;
                    this.targetGazePitch = (Math.random() * 2 - 1) * 0.022 * spread;
                }
            }
        }

        // Fast natural saccadic snap-ease between fixation points
        const saccadeBlend = 1.0 - Math.exp(-delta * 18.0);
        this.gazeYaw += (this.targetGazeYaw - this.gazeYaw) * saccadeBlend;
        this.gazePitch += (this.targetGazePitch - this.gazePitch) * saccadeBlend;

        for (let i = 0; i < this.eyeBones.length; i++) {
            const entry = this.eyeBones[i];
            if (!entry.bone) continue;
            entry.bone.rotation.x = entry.restX + this.gazePitch;
            entry.bone.rotation.y = entry.restY + this.gazeYaw;
        }
    }

    updateSpeechAndMouth(delta) {
        if (this.faceMeshes.length === 0) return;

        let openA = 0;
        let openO = 0;
        let openI = 0;
        let openU = 0;
        let openE = 0;

        if (this.isSpeaking) {
            this.speechTime += delta;
            if (this.speechTime >= this.speechDuration) {
                this.stopSpeaking();
            } else {
                // Natural multi-viseme speech cadence
                const cycle = Math.sin(this.speechTime * 14.0);
                const harmonic = Math.cos(this.speechTime * 9.5);
                openA = Math.max(0, cycle) * 0.38;
                openO = Math.max(0, -cycle) * 0.24;
                openI = Math.max(0, harmonic) * 0.16;
                openE = Math.max(0, -harmonic) * 0.14;

                // Viseme normalization: Total oral aperture clamped to <= 0.45 to prevent mesh distortion
                const totalAperture = openA + openO + openI + openE + openU;
                if (totalAperture > 0.45) {
                    const normFactor = 0.45 / totalAperture;
                    openA *= normFactor;
                    openO *= normFactor;
                    openI *= normFactor;
                    openE *= normFactor;
                    openU *= normFactor;
                }
            }
        }

        this.setMorph('Fcl_MTH_A', openA);
        this.setMorph('Fcl_MTH_O', openO);
        this.setMorph('Fcl_MTH_U', openU);
        this.setMorph('Fcl_MTH_I', openI);
        this.setMorph('Fcl_MTH_E', openE);
        this.setMorph('Fcl_MTH_Joy', 0); // Guarantee 0 to eliminate open gaping mouth hole

        // Dynamic expression mouth suppression:
        // When speech visemes open the mouth, expression mouth morphs smoothly yield to 0.0
        const totalAperture = openA + openO + openI + openE + openU;
        const visemeSuppression = 1.0 - Math.min(1.0, totalAperture / 0.25);
        const isSmiling = this.currentMood === 'Joy' || this.currentMood === 'Smile';
        const isSerene = this.currentMood === 'Pray' || this.currentMood === 'Relaxed' || this.currentMood === 'Airborne';
        const baseFun = isSmiling ? 0.14 : (isSerene ? 0.10 : 0.0);
        const targetFun = baseFun * (this.moodWeight || 1.0) * visemeSuppression;
        const targetClose = 0.0;

        // Framerate-independent exponential damping (120Hz robust)
        const decayClose = 1.0 - Math.exp(-14.0 * delta);
        const decayFun = 1.0 - Math.exp(-12.0 * delta);

        this.currentMthClose += (targetClose - this.currentMthClose) * decayClose;
        this.currentMthFun += (targetFun - this.currentMthFun) * decayFun;

        this.setMorph('Fcl_MTH_Close', this.currentMthClose);
        this.setMorph('Fcl_MTH_Fun', this.currentMthFun);
    }
}
