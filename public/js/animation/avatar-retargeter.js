import { aimRod, carryPose } from '../inventory/handheld-items.js';
import * as THREE from 'three';
import { HumanoidContract } from './humanoid-contract.js?v=36';
import { AnimationLibrary } from './animation-library.js?v=45';
import { GRIP_PROFILES } from '../inventory/player-inventory.js?v=28';
import { AvatarFaceRig } from './avatar-face-rig.js?v=40';
import { SecondaryMotionSolver } from './secondary-motion.js?v=2';
import { SkirtCloth } from './skirt-cloth.js';
import { aimBone, FootContact, placeLimbEnd } from './foot-contact.js';
import { solveCyclePose } from '../world/cycle-rig.js';
import { getGaitSpeed, WALK_SPEED, SPRINT_SPEED } from '../interaction/player-locomotion.js?v=5';
import { HUB_DESK } from '../world/hub-layout.js';
import { HOLOGRAM_KEYBOARD } from '../ui/hologram-layout.js';

const STEP_CYCLE = Math.PI * 2;
const CYCLE_BLEND_DURATION = 0.22;

// Zero-Allocation Module Scratchpad (Argon Task #3)
const _invLLeg = new THREE.Quaternion();
const _invRLeg = new THREE.Quaternion();
const _compQuat = new THREE.Quaternion();
const hairDelta = new THREE.Quaternion();
const hairAngles = new THREE.Euler();
const lapTarget = new THREE.Vector3();
const lapKnee = new THREE.Vector3();
const lapWrist = new THREE.Vector3();
const typingTarget = new THREE.Vector3();
const typingPole = new THREE.Vector3();
const typingWrist = new THREE.Vector3();
const typingFinger = new THREE.Vector3();
const typingForward = new THREE.Vector3();
const typingYaw = new THREE.Quaternion();
const emoteAnchor = new THREE.Vector3();
const emoteTarget = new THREE.Vector3();
const emotePole = new THREE.Vector3();
const emoteWrist = new THREE.Vector3();
const emoteFinger = new THREE.Vector3();
const emoteAim = new THREE.Vector3();
const emoteIdxPos = new THREE.Vector3();
const emoteLitPos = new THREE.Vector3();
const emoteSideCur = new THREE.Vector3();
const emoteSideDst = new THREE.Vector3();
const emoteTwistQuat = new THREE.Quaternion();
const emoteWorldQ = new THREE.Quaternion();
const emoteParentInvQ = new THREE.Quaternion();
const emoteCross = new THREE.Vector3();
const _thighClearanceScratch = { left: 0, right: 0 };

const PHOTO_V_SIGN_CURL = {
    thumb: [
        { x: 0.16, y: 0.44, z: 0.42 },
        { x: 0.08, y: 0.30, z: 0.36 },
        { x: 0.04, y: 0.20, z: 0.28 }
    ],
    index: [
        { x: 0.00, y: 0.16, z: 0.04 },
        { x: 0.00, y: 0.00, z: 0.05 },
        { x: 0.00, y: 0.00, z: 0.04 }
    ],
    middle: [
        { x: 0.00, y: -0.16, z: 0.04 },
        { x: 0.00, y: 0.00, z: 0.05 },
        { x: 0.00, y: 0.00, z: 0.04 }
    ],
    ring: [
        { x: 0.00, y: 0.00, z: 1.05 },
        { x: 0.00, y: 0.00, z: 1.22 },
        { x: 0.00, y: 0.00, z: 0.78 }
    ],
    little: [
        { x: 0.00, y: 0.00, z: 1.08 },
        { x: 0.00, y: 0.00, z: 1.24 },
        { x: 0.00, y: 0.00, z: 0.80 }
    ]
};

const EMOTE_TOAST_CURL = {
    thumb: [
        { x: -0.12, y: 0.22, z: 0.24 },
        { x: 0.00, y: 0.14, z: 0.20 },
        { x: 0.00, y: 0.10, z: 0.14 }
    ],
    index: [
        { x: 0.00, y: -0.04, z: 0.42 },
        { x: 0.00, y: 0.00, z: 0.56 },
        { x: 0.00, y: 0.00, z: 0.30 }
    ],
    middle: [
        { x: 0.00, y: 0.00, z: 0.46 },
        { x: 0.00, y: 0.00, z: 0.62 },
        { x: 0.00, y: 0.00, z: 0.34 }
    ],
    ring: [
        { x: 0.00, y: 0.04, z: 0.50 },
        { x: 0.00, y: 0.00, z: 0.66 },
        { x: 0.00, y: 0.00, z: 0.36 }
    ],
    little: [
        { x: 0.00, y: 0.05, z: 0.52 },
        { x: 0.00, y: 0.00, z: 0.68 },
        { x: 0.00, y: 0.00, z: 0.38 }
    ]
};

// Pre-allocated Module Scratch Target Dictionaries (Argon Task #3 - Zero-Allocation Blend Tree)
const _scratchIdleTargets = {};
const _scratchLocoTargets = {};
const _scratchGroundTargets = {};
const _scratchAirTargets = {};

function _clearTargetDict(dict) {
    for (const k in dict) {
        delete dict[k];
    }
}

function _copyTarget(destDict, bone, src) {
    if (!destDict[bone]) {
        destDict[bone] = { x: src.x || 0, y: src.y || 0, z: src.z || 0 };
    } else {
        const d = destDict[bone];
        d.x = src.x || 0;
        d.y = src.y || 0;
        d.z = src.z || 0;
    }
    if (src.posY !== undefined) destDict[bone].posY = src.posY;
    else if (destDict[bone].posY !== undefined) delete destDict[bone].posY;
    if (src.posX !== undefined) destDict[bone].posX = src.posX;
    else if (destDict[bone].posX !== undefined) delete destDict[bone].posX;
}

function _getOrAllocTarget(dict, bone) {
    if (!dict[bone]) {
        dict[bone] = { x: 0, y: 0, z: 0 };
    }
    return dict[bone];
}

// Fixed-Timestep Physics Configuration (Argon Task #2)
export const FIXED_PHYSICS_DT = 1 / 60; // 16.666ms per sub-step
export const MAX_PHYSICS_DELTA = 0.1;   // Clamps lag spikes/tab-switching to max 6 sub-steps (100ms) to prevent spring explosion

/**
 * AVATAR RETARGETER & KINEMATICS ENGINE
 * Implements Section 24, 25, 28, and 30 of TeleTerm Living Open World Master Spec v3.
 * Normalizes bone rotations, scale, and applies procedural semantic animations
 * to any compatible humanoid skeleton.
 */
export class AvatarRetargeter {
    constructor(model, options = {}) {
        this.model = model;
        this.remote = options.remote === true;
        const inspection = HumanoidContract.mapSkeleton(model);
        this.mappedBones = inspection.mapped;
        this.status = inspection.status;
        this.footContact = new FootContact(this.mappedBones);
        this.hasAliceBoots = false;
        model.traverse(mesh => {
            if (mesh.isSkinnedMesh && /Body.*_7$/.test(mesh.name)) this.hasAliceBoots = true;
        });

        this.mouthTarget = model.getObjectByName('AvatarMouth');
        if (this.mappedBones.Head && !this.mouthTarget) {
            this.mouthTarget = new THREE.Object3D();
            this.mouthTarget.name = 'mouthTarget';
            this.mouthTarget.position.set(0, -0.05, 0.12);
            this.mappedBones.Head.add(this.mouthTarget);
        }

        // The avatar's available shape keys & eye bones drive blinks, micro-saccades, expression and speech.
        this.faceRig = new AvatarFaceRig(model);
        this.turnVelocity = 0;
        this.prevRotY = undefined;
        this.smoothedBank = 0;
        this.smoothedLookAhead = 0;
        this.prevSpeedNorm = 0;
        this.stopSettle = 0;
        this.stopSettleVel = 0;

        this.currentAnim = options.defaultAnim || 'Idle';
        this.time = options.phaseOffset ?? 0;
        this.hasPose = false;
        this.lapWeight = 0;
        this.hologramTypingWeight = 0;
        this.deskTypingWeight = 0;
        this.cycleBlendWeight = 0;
        this.fishingStatePrev = 'IDLE';
        this.fishingStateTime = 0;
        this.typingArms = ['Left', 'Right'].map((side, i) => {
            const wrist = this.mappedBones[`${side}Hand`];
            return {
                wrist,
                shoulder: this.mappedBones[`${side}UpperArm`],
                elbow: this.mappedBones[`${side}LowerArm`],
                finger: wrist?.children.find(bone => /middle/i.test(bone.name)),
                index: wrist?.children.find(bone => /index/i.test(bone.name)),
                little: wrist?.children.find(bone => /little|pinky/i.test(bone.name)),
                side: i === 0 ? 1 : -1
            };
        }).filter(arm => arm.shoulder && arm.elbow && arm.wrist);
        this.emoteIkWeights = { pray: 0, photo: 0, meditate: 0, drink: 0 };
        this.emoteFingerWeight = 0;
        this.poseStartedAt = 0;
        this.gaitPhase = 0;
        this.speedNorm = 0;
        this.targetSpeedNorm = 0;
        this.onFootPlant = null;
        this.drinkHoldState = null;

        // Biomechanical Aerial & Jump State (Continuous Blend Tree - Argon Spec #2 & #3)
        this.jumpState = 'GROUNDED'; // 'GROUNDED', 'ANTICIPATION', 'AIRBORNE', 'LANDING'
        this.jumpVerticalVelocity = 0;
        this.jumpPoseTime = 0;
        this.jumpLead = 1;
        this.landingSquashFactor = 0;
        this.airBlendWeight = 0;
        this.airTime = 0;
        this.landingSpringTime = 999;
        this.landingImpactIntensity = 0;
        this.landingRunSpeedNorm = 0;

        // Base resting height
        const hips = this.mappedBones.Hips;
        this.restHipsY = hips ? hips.position.y : 0.75;
        this.restHipsX = hips ? hips.position.x : 0;
        this.restHipsZ = hips ? hips.position.z : 0;
        const fallbackLegLength = this.restHipsY * 0.42;
        this.leftThigh = this.mappedBones.LeftLowerLeg?.position.length() || fallbackLegLength;
        this.leftShin = this.mappedBones.LeftFoot?.position.length() || fallbackLegLength;
        this.rightThigh = this.mappedBones.RightLowerLeg?.position.length() || fallbackLegLength;
        this.rightShin = this.mappedBones.RightFoot?.position.length() || fallbackLegLength;

        // Current smoothed bone rotations
        this.currentRots = {};
        for (const name in this.mappedBones) {
            const b = this.mappedBones[name];
            this.currentRots[name] = { x: b.rotation.x, y: b.rotation.y, z: b.rotation.z };
        }

        // Secondary Motion & Spring-Damper Dynamics Engine (Argon Task #2 - Consolidated with AvatarRetargeter)
        this.secondaryMotion = new SecondaryMotionSolver(model, { skipHairAndSkirt: true });

        // Animation Crossfader 0.35s S-Curve Blending State
        this.crossfadeElapsed = 0;
        this.crossfadeDuration = 0.35;
        this.isCrossfading = false;
        this.prevTargets = {};
        this.lastRawTargets = {};

        // Secondary VRM Skirt Bones & Procedural Cloth Draping Engine
        this.skirtBones = { front: [], back: [], side: [] };
        // Secondary VRM Hair & Ribbon Bones for Depth-Tiered Multi-Chain Spring Dynamics
        this.hairBones = [];
        this.hairNodes = [];

        // Fixed-Timestep Physics Accumulator State (Argon Task #2)
        this.physicsAccumulator = 0;
        this.physicsTime = 0;
        this.physicsGaitPhase = 0;
        this.prevPhysicsSpeed = 0;

        // Hand & Finger Bones for Grip Socket & Poses (Master Spec v4 Section 75-76)
        this.fingerBones = {
            rightThumb: [],
            rightIndex: [],
            rightMiddle: [],
            rightRing: [],
            rightLittle: []
        };
        this.currentHandPose = 'empty_hand';
        this.handPoseCurl = 0;
        this.drinkAnimState = null;

        model.traverse(child => {
            if (child.isBone && child.name.includes('Skirt')) {
                if (/Skirt(Back|Side)0/.test(child.name)) {
                    child.userData.drapeOrigin = child.position.clone();
                    child.userData.drapeScale = child.scale.y;
                }
                child.userData.restRotation = { x: child.rotation.x, y: child.rotation.y, z: child.rotation.z };
                child.userData.restQuaternion = child.quaternion.clone();
                if (child.name.includes('SkirtFront')) {
                    this.skirtBones.front.push(child);
                } else if (child.name.includes('SkirtBack')) {
                    this.skirtBones.back.push(child);
                } else if (child.name.includes('SkirtSide')) {
                    this.skirtBones.side.push(child);
                }
            } else if (child.isBone && (child.name.includes('Hair') || child.name.includes('Ribbon'))) {
                child.userData.restRotation = { x: child.rotation.x, y: child.rotation.y, z: child.rotation.z };
                child.userData.restQuaternion = child.quaternion.clone();
                child.userData.springAngle = 0;
                child.userData.springVel = 0;
                child.userData.springRoll = 0;
                child.userData.springRollVel = 0;
                this.hairBones.push(child);
            } else if (child.isBone) {
                const name = child.name;
                if (name.includes('R_Thumb') || name.includes('RightHandThumb')) this.fingerBones.rightThumb.push(child);
                else if (name.includes('R_Index') || name.includes('RightHandIndex')) this.fingerBones.rightIndex.push(child);
                else if (name.includes('R_Middle') || name.includes('RightHandMiddle')) this.fingerBones.rightMiddle.push(child);
                else if (name.includes('R_Ring') || name.includes('RightHandRing')) this.fingerBones.rightRing.push(child);
                else if (name.includes('R_Little') || name.includes('RightHandPinky')) this.fingerBones.rightLittle.push(child);
            }
        });

        this._buildHairChains();

        if (this.mappedBones.LeftUpperLeg && this.mappedBones.RightUpperLeg) {
            this.skirtCloth = new SkirtCloth(this.skirtBones);
        }

        // Ensure finger joints are strictly sorted in proximal -> intermediate -> distal order
        for (const k in this.fingerBones) {
            this.fingerBones[k].sort((a, b) => a.name.localeCompare(b.name));
        }
    }

    /**
     * Groups hair & ribbon bones into depth-tiered kinematic chains (root -> mid -> lower/tips)
     * classified by lateral side (left/right/center) and front bangs vs flowing back/side strands.
     */
    _buildHairChains() {
        this.hairNodes = [];
        if (!this.hairBones || this.hairBones.length === 0) return;

        const hairSet = new Set(this.hairBones);
        const nodeByBone = new Map();
        const rootPhaseMap = new Map();
        let chainCounter = 0;

        for (let i = 0; i < this.hairBones.length; i++) {
            const bone = this.hairBones[i];
            let depth = 0;
            let rootBone = bone;
            while (rootBone.parent && hairSet.has(rootBone.parent)) {
                depth++;
                rootBone = rootBone.parent;
            }

            if (!rootPhaseMap.has(rootBone)) {
                rootPhaseMap.set(rootBone, (chainCounter++ * 0.71) % (Math.PI * 2));
            }
            const chainPhase = rootPhaseMap.get(rootBone);
            const isRibbon = /ribbon/i.test(bone.name);
            const isBangs = !isRibbon && (/bang|front/i.test(rootBone.name) || rootBone.position.z > 0.065);

            let lateralSign = 0;
            let side = 'center';
            if (/_L_|Left/i.test(rootBone.name) || rootBone.position.x > 0.025) {
                lateralSign = 1;
                side = 'left';
            } else if (/_R_|Right/i.test(rootBone.name) || rootBone.position.x < -0.025) {
                lateralSign = -1;
                side = 'right';
            }

            // Depth-tiered stiffness & damping: roots hold form, lower segments ripple gracefully like silk
            let stiffness;
            let damping;
            let maxAngle;
            let parentFollow;
            if (isBangs) {
                stiffness = depth === 0 ? 78.0 : (depth === 1 ? 62.0 : 48.0);
                damping = depth === 0 ? 12.5 : (depth === 1 ? 10.2 : 8.5);
                maxAngle = depth === 0 ? 0.14 : (depth === 1 ? 0.20 : 0.24);
                parentFollow = depth === 0 ? 0 : (depth === 1 ? 0.32 : 0.42);
            } else {
                stiffness = depth === 0 ? 54.0 : (depth === 1 ? 39.0 : (depth === 2 ? 29.0 : 22.0));
                damping = depth === 0 ? 10.2 : (depth === 1 ? 8.0 : (depth === 2 ? 6.5 : 5.4));
                maxAngle = depth === 0 ? 0.28 : (depth === 1 ? 0.38 : (depth === 2 ? 0.48 : 0.56));
                parentFollow = depth === 0 ? 0 : (depth === 1 ? 0.42 : (depth === 2 ? 0.50 : 0.56));
            }
            if (isRibbon) {
                stiffness *= 0.84;
                damping *= 0.88;
                maxAngle = Math.min(0.62, maxAngle * 1.18);
            }

            const node = {
                bone,
                depth,
                side,
                lateralSign,
                isBangs,
                isRibbon,
                chainPhase,
                parentBone: hairSet.has(bone.parent) ? bone.parent : null,
                parentNode: null,
                stiffness,
                damping,
                maxAngle,
                parentFollow,
                angleX: 0,
                velX: 0,
                angleZ: 0,
                velZ: 0
            };
            nodeByBone.set(bone, node);
            this.hairNodes.push(node);
        }

        for (let i = 0; i < this.hairNodes.length; i++) {
            const node = this.hairNodes[i];
            if (node.parentBone) {
                node.parentNode = nodeByBone.get(node.parentBone) || null;
            }
        }
        // Sort ascending by hierarchy depth so parents always step before their children
        this.hairNodes.sort((a, b) => a.depth - b.depth);
    }

    setHandPose(poseName) {
        this.currentHandPose = GRIP_PROFILES[poseName] ? poseName : 'empty_hand';
    }

    setJumpState(state, verticalVel = 0, squashFactor = 0) {
        const next = state || 'GROUNDED';
        if (next !== this.jumpState) this.jumpPoseTime = 0;
        if (next !== this.jumpState && (next === 'ANTICIPATION' || next === 'AIRBORNE')) {
            // Let the jump pose take over from any outgoing gesture; joint damping handles the blend.
            this.isCrossfading = false;
            if (next === 'AIRBORNE') {
                this.jumpLead = Math.cos(this.gaitPhase) >= 0 ? 1 : -1;
            }
        }
        this.jumpState = next;
        this.jumpVerticalVelocity = verticalVel;
        this.landingSquashFactor = squashFactor;
    }

    triggerLanding(impactVy = 0, currentHorizSpeedNorm = 0) {
        this.landingSpringTime = 0;
        const runMitigation = 1.0 - 0.35 * currentHorizSpeedNorm;
        this.landingImpactIntensity = Math.min(1.0, Math.abs(impactVy) / 11.0) * runMitigation;
        this.landingRunSpeedNorm = currentHorizSpeedNorm;
    }

    startDrinkingHold(onSip = null, onFinish = null) {
        this.drinkHoldState = {
            state: 'RAISING', // 'RAISING', 'DRINKING', 'LOWERING'
            elapsed: 0,
            raiseDuration: 0.55,
            lowerDuration: 0.45,
            holdDuration: 0,
            sipped: false,
            finished: false,
            onSip,
            onFinish
        };
    }

    stopDrinkingHold() {
        if (this.drinkHoldState && this.drinkHoldState.state !== 'LOWERING') {
            this.drinkHoldState.releaseHeight = Math.min(1, this.drinkHoldState.elapsed / this.drinkHoldState.raiseDuration);
            if (this.drinkHoldState.sipped) this.drinkHoldState.releaseHeight = 1;
            this.drinkHoldState.state = 'LOWERING';
            this.drinkHoldState.elapsed = 0;
        }
    }

    playDrinkAnimation(duration = 2.4, onMidpoint = null, onComplete = null) {
        this.drinkAnimState = {
            elapsed: 0,
            duration: duration,
            midpointTriggered: false,
            onMidpoint,
            onComplete
        };
    }

    applyFingerCurl(delta) {
        const hasItemPose = this.currentHandPose !== 'empty_hand';
        const emotePose = !hasItemPose && this.currentAnim === 'PhotoPose'
            ? PHOTO_V_SIGN_CURL
            : (!hasItemPose && this.currentAnim === 'DrinkCan' ? EMOTE_TOAST_CURL : null);
        const profile = GRIP_PROFILES[this.currentHandPose] || GRIP_PROFILES.empty_hand;
        const targetCurl = hasItemPose ? 1.0 : 0.0;
        const targetEmoteCurl = emotePose ? 1.0 : 0.0;
        const step = Math.min(1.0, delta * 12.0);
        this.handPoseCurl += (targetCurl - this.handPoseCurl) * step;
        this.emoteFingerWeight += (targetEmoteCurl - this.emoteFingerWeight) * step;

        const useEmote = !hasItemPose && this.emoteFingerWeight > 0.005 && emotePose;
        const c = useEmote ? this.emoteFingerWeight : this.handPoseCurl;
        const curls = useEmote ? emotePose : (profile.fingerCurl || GRIP_PROFILES.empty_hand.fingerCurl);

        const applyBones = (bones, curlList) => {
            if (!bones || !curlList) return;
            for (let i = 0; i < bones.length; i++) {
                const b = bones[i];
                const curl = Array.isArray(curlList) ? (curlList[i] || curlList[curlList.length - 1]) : curlList;
                if (!curl) continue;
                b.rotation.x = (curl.x || 0) * c;
                b.rotation.y = (curl.y || 0) * c;
                b.rotation.z = (curl.z || 0) * c;
            }
        };

        applyBones(this.fingerBones.rightThumb, curls.thumb);
        applyBones(this.fingerBones.rightIndex, curls.index);
        applyBones(this.fingerBones.rightMiddle, curls.middle);
        applyBones(this.fingerBones.rightRing, curls.ring);
        applyBones(this.fingerBones.rightLittle, curls.little);
    }

    setAnimation(animName) {
        if (this.currentAnim !== animName) {
            const wasSitting = this.isSeated || (this.currentAnim && this.currentAnim.startsWith('Sit'));

            // Snapshot previous raw bone pose for seamless S-curve transition (including stand-up legs!)
            if (this.lastRawTargets && Object.keys(this.lastRawTargets).length > 0) {
                if (!this.prevTargets) this.prevTargets = {};
                for (const b in this.lastRawTargets) {
                    const src = this.lastRawTargets[b];
                    if (!this.prevTargets[b]) {
                        this.prevTargets[b] = { x: src.x || 0, y: src.y || 0, z: src.z || 0 };
                    } else {
                        const pt = this.prevTargets[b];
                        pt.x = src.x || 0;
                        pt.y = src.y || 0;
                        pt.z = src.z || 0;
                    }
                    if (src.posY !== undefined) this.prevTargets[b].posY = src.posY;
                    else delete this.prevTargets[b].posY;
                    if (src.posX !== undefined) this.prevTargets[b].posX = src.posX;
                    else delete this.prevTargets[b].posX;
                }
                this.crossfadeElapsed = 0;
                this.crossfadeDuration = wasSitting ? 0.32 : 0.35;
                this.isCrossfading = true;
            }

            this.currentAnim = animName;
            this.poseStartedAt = this.time;
            if (animName && !animName.startsWith('Sit')) {
                this.seatConfig = null;
                this.isSeated = false;
                // Keep this.currentRots intact so seated legs & hips interpolate smoothly via the S-curve crossfader (zero 1-frame snap!)
            }
        }
    }

    setSeatConfig(anchor) {
        this.seatConfig = anchor || null;
        if (!anchor) {
            const wasSeated = this.isSeated || (this.currentAnim && this.currentAnim.startsWith('Sit'));
            this.isSeated = false;
            if (wasSeated) {
                this.setAnimation('Idle');
            }
        }
    }

    getAnimation() {
        return this.currentAnim;
    }

    playEmote(animName) {
        return this.setAnimation(animName);
    }

    update(delta, isMoving = false, isSprinting = false, lodOptions = {}) {
        this.time += delta;
        this.jumpPoseTime += delta;

        const prevSpeed = this.speedNorm;
        if (lodOptions.moveSpeed !== undefined) {
            this.speedNorm = this.targetSpeedNorm = getGaitSpeed(lodOptions.moveSpeed);
        } else {
            this.targetSpeedNorm = isMoving ? (isSprinting ? 1 : 0.45) : 0;
            const response = this.speedNorm < this.targetSpeedNorm ? 6.5 : 11;
            this.speedNorm += (this.targetSpeedNorm - this.speedNorm) * (1 - Math.exp(-delta * response));
            if (!isMoving && this.speedNorm < 0.02) this.speedNorm = 0;
        }

        // Subtle deceleration settle weight shift when braking from a walk/run into a stop
        const speedDrop = prevSpeed - this.speedNorm;
        if (speedDrop > 0.002 && this.jumpState === 'GROUNDED') {
            this.stopSettleVel += Math.min(0.65, speedDrop * 3.8);
        }
        const safeDelta = Math.min(Math.max(delta, 0), 0.05);
        this.stopSettleVel += (-78.0 * this.stopSettle - 14.0 * this.stopSettleVel) * safeDelta;
        this.stopSettle = THREE.MathUtils.clamp(this.stopSettle + this.stopSettleVel * safeDelta, -0.14, 0.14);
        this.prevSpeedNorm = this.speedNorm;

        const turnDistance = lodOptions.turnDistance ?? 0;
        const gaitSpeed = Math.max(this.speedNorm, Math.min(0.32, getGaitSpeed(turnDistance / Math.max(delta, 0.001))));
        const gaitDistance = lodOptions.travelDistance === undefined ? undefined : Math.max(lodOptions.travelDistance, turnDistance);
        const pivotWeight = gaitDistance > 0 ? 1 - lodOptions.travelDistance / gaitDistance : 0;

        // Smoothly damp gaitPhase toward the nearest neutral stance (0 or PI) instead of hard-snapping
        if (gaitSpeed < 0.024 && this.jumpState === 'GROUNDED') {
            const nearestNeutral = Math.round(this.gaitPhase / Math.PI) * Math.PI;
            let phaseErr = nearestNeutral - this.gaitPhase;
            phaseErr = Math.atan2(Math.sin(phaseErr), Math.cos(phaseErr));
            const settleDamp = 1 - Math.exp(-delta * 8.5);
            this.gaitPhase = (this.gaitPhase + phaseErr * settleDamp + STEP_CYCLE) % STEP_CYCLE;
        }

        // Calculate angular turning velocity for dynamic turn banking & head look-ahead
        const rootObj = this.model?.parent || this.model;
        if (rootObj && rootObj.rotation) {
            const currentRotY = rootObj.rotation.y || 0;
            if (this.prevRotY !== undefined) {
                let diff = currentRotY - this.prevRotY;
                while (diff < -Math.PI) diff += Math.PI * 2;
                while (diff > Math.PI) diff -= Math.PI * 2;
                const rawTurnRate = diff / Math.max(0.001, delta);
                this.turnVelocity = THREE.MathUtils.lerp(this.turnVelocity, rawTurnRate, Math.min(1.0, delta * 8.0));
            }
            this.prevRotY = currentRotY;
        }

        // Smoothly track cycling mount/dismount blend weight over 0.22s
        const targetCycleWeight = lodOptions.cycling ? 1 : 0;
        const cycleStep = delta / CYCLE_BLEND_DURATION;
        if (this.cycleBlendWeight < targetCycleWeight) {
            this.cycleBlendWeight = Math.min(1, this.cycleBlendWeight + cycleStep);
        } else if (this.cycleBlendWeight > targetCycleWeight) {
            this.cycleBlendWeight = Math.max(0, this.cycleBlendWeight - cycleStep);
        }

        // Track active fishing FSM state duration for cast arc & bite timing
        const rawFishState = lodOptions.fishingState ? String(lodOptions.fishingState).toUpperCase() : 'IDLE';
        if (rawFishState !== this.fishingStatePrev) {
            this.fishingStatePrev = rawFishState;
            this.fishingStateTime = 0;
        } else {
            this.fishingStateTime += delta;
        }

        // Update Face Rig (blinking, eye-gaze micro-saccades, moods, visemes)
        if (this.faceRig && !lodOptions.skipFaceRig) {
            if (this.currentAnim === 'Pray' || this.currentAnim === 'Meditate' || this.currentAnim === 'Zen' ||
                this.currentAnim === 'TieKumihimo' || this.currentAnim === 'ReleaseLantern') {
                this.faceRig.setMood('Pray', 0.95);
            } else if (this.jumpState === 'AIRBORNE') {
                this.faceRig.setMood('Airborne', 0.90);
            } else if (this.speedNorm > 0.72) {
                this.faceRig.setMood('Sprint', 0.82);
            } else if (this.currentAnim === 'Bow' || this.currentAnim === 'PourBucket') {
                this.faceRig.setMood('Relaxed', 0.85);
            } else if (this.currentAnim === 'DrinkCan' || this.currentAnim === 'Coffee' ||
                       this.currentAnim === 'PetCat' || this.currentAnim === 'RoastMarshmallow' ||
                       this.currentAnim === 'SitRoastMarshmallow' || this.drinkTargets) {
                this.faceRig.setMood('Smile', 0.90);
            } else if (this.isSeated || this.currentAnim === 'Celebrate' || this.currentAnim === 'PhotoPose' ||
                       this.currentAnim === 'Wave' || this.currentAnim === 'VibeDance' || this.currentAnim === 'Dance' ||
                       this.currentAnim === 'EatRamen') {
                this.faceRig.setMood('Joy', 0.88);
            } else if (this.currentAnim === 'Typing' || this.currentAnim === 'SitTyping' ||
                       this.currentAnim === 'Binoculars' ||
                       rawFishState === 'BITE' || rawFishState === 'REELING') {
                this.faceRig.setMood('Focus', 0.78);
            } else if (this.currentAnim === 'Thinking' || this.currentAnim === 'SitThinking' ||
                       this.currentAnim === 'Reading' || this.currentAnim === 'SitReading') {
                this.faceRig.setMood('Thinking', 0.85);
            } else {
                this.faceRig.setMood('Neutral', 0.4);
            }
            this.faceRig.update(delta);
        }

        if (!this._frameTargets) this._frameTargets = {};
        const targets = this._frameTargets;
        _clearTargetDict(targets);

        // Solve Drinking State Machine (Hold RMB or One-Shot)
        let drinkTargets = null;
        if (this.drinkHoldState) {
            const dh = this.drinkHoldState;
            dh.elapsed += delta;
            let raise = 0;
            let tilt = 0;

            if (dh.state === 'RAISING') {
                const p = Math.min(1.0, dh.elapsed / dh.raiseDuration);
                raise = p;
                tilt = p * 0.7;
                if (p >= 1.0) {
                    dh.state = 'DRINKING';
                    dh.elapsed = 0;
                    if (!dh.sipped) {
                        dh.sipped = true;
                        if (dh.onSip) dh.onSip();
                    }
                }
            } else if (dh.state === 'DRINKING') {
                raise = 1.0;
                dh.holdDuration += delta;
                tilt = 0.85 + Math.sin(dh.holdDuration * 3.5) * 0.15;
                if (dh.holdDuration >= 1.15 && !dh.finished) {
                    dh.finished = true;
                    if (dh.onFinish) dh.onFinish();
                    dh.state = 'LOWERING';
                    dh.elapsed = 0;
                }
            } else if (dh.state === 'LOWERING') {
                const p = Math.min(1.0, dh.elapsed / dh.lowerDuration);
                raise = (1.0 - p) * (dh.releaseHeight ?? 1);
                tilt = raise * 0.7;
                if (p >= 1.0) {
                    this.drinkHoldState = null;
                }
            }

            drinkTargets = {};
            AnimationLibrary.solveDrinkingPose(raise, tilt, drinkTargets, this.restHipsY);
        } else if (this.drinkAnimState) {
            this.drinkAnimState.elapsed += delta;
            const progress = Math.min(1.0, this.drinkAnimState.elapsed / this.drinkAnimState.duration);
            if (progress >= 0.45 && !this.drinkAnimState.midpointTriggered) {
                this.drinkAnimState.midpointTriggered = true;
                if (this.drinkAnimState.onMidpoint) this.drinkAnimState.onMidpoint();
            }
            drinkTargets = {};
            AnimationLibrary.solveDrinkCan(progress, drinkTargets, this.restHipsY);
            if (progress >= 1.0) {
                const cb = this.drinkAnimState.onComplete;
                this.drinkAnimState = null;
                if (cb) cb();
            }
        }

        this.drinkTargets = drinkTargets;
        if (isMoving) {
            const wasSeatedMove = this.isSeated || !!this.seatConfig || (this.currentAnim && this.currentAnim.startsWith('Sit'));
            this.seatConfig = null;
            if (wasSeatedMove) {
                this.setAnimation(isSprinting ? 'Run' : 'Walk');
            }
        }
        const isSeated = !isMoving && (!!this.seatConfig || (this.currentAnim && this.currentAnim.startsWith('Sit')));
        this.isSeated = isSeated;
        if (this.heldMesh) {
            this.setHandPose(carryPose(this));
            this.heldMesh.visible = this.currentHandPose !== 'empty_hand';
        }

        if (isSeated) {
            this.speedNorm = 0.0;
            this.targetSpeedNorm = 0.0;
        }

        // Continuous Biomechanical Blend Tree Pipeline (Argon Spec #2, #3, #6)
        if (isSeated) {
            // Precise biomechanical seating height derived from physical seat geometry (sitHeightOffset)
            const isFloorMat = this.seatConfig?.category === 'tatami' || this.seatConfig?.isFloorMat || (this.seatConfig?.sitHeightOffset !== undefined && this.seatConfig?.sitHeightOffset <= 0.1);
            const seatSurfaceOffset = (this.seatConfig?.sitHeightOffset !== undefined) ? this.seatConfig.sitHeightOffset : 0.44;
            const isHighStool = !!this.seatConfig?.isBarStool;
            let sitHipsY;
            if (isHighStool) {
                sitHipsY = seatSurfaceOffset / this.model.scale.y + 0.112;
            } else if (isFloorMat) {
                sitHipsY = 0.28;
            } else {
                sitHipsY = seatSurfaceOffset / this.model.scale.y + 0.112;
            }

            const sitAnim = (this.currentAnim && this.currentAnim.startsWith('Sit'))
                ? this.currentAnim
                : (this.seatConfig?.defaultAnim || 'SitIdle');

            // A café stool does not give the player a cup. Keep empty hands
            // resting on the lap until an actual item or sip takes over.
            const emptyCafe = sitAnim === 'SitCoffee' && this.currentHandPose === 'empty_hand' && !drinkTargets;
            switch (emptyCafe ? 'SitIdle' : sitAnim) {
                case 'SitIdle':
                case 'SitRelaxed':
                    AnimationLibrary.solveSitIdle(this.time, targets, sitHipsY, isHighStool);
                    break;
                case 'SitTyping':
                    AnimationLibrary.solveSitTyping(this.time, targets, sitHipsY, isHighStool);
                    break;
                case 'SitReading':
                    AnimationLibrary.solveSitReading(this.time, targets, sitHipsY, isHighStool);
                    break;
                case 'SitThinking':
                    AnimationLibrary.solveSitThinking(this.time, targets, sitHipsY, isHighStool);
                    break;
                case 'SitCoffee':
                    AnimationLibrary.solveSitCoffee(this.time, targets, sitHipsY, isHighStool);
                    break;
                case 'SitVibing':
                    AnimationLibrary.solveSitVibing(this.time, targets, sitHipsY, isHighStool);
                    break;
                case 'SitLookingAtView':
                    AnimationLibrary.solveSitLookingAtView(this.time, targets, sitHipsY, isHighStool);
                    break;
                case 'SitRoastMarshmallow':
                case 'RoastMarshmallow':
                    AnimationLibrary.solveRoastMarshmallow(this.time, targets, sitHipsY, true, isHighStool);
                    break;
                default:
                    AnimationLibrary.solveSitIdle(this.time, targets, sitHipsY, isHighStool);
                    break;
            }
        } else {
            // 1. Solve Idle Ground Base (In-Place Zero-Allocation)
            _clearTargetDict(_scratchIdleTargets);
            AnimationLibrary.solveIdle(this.time, _scratchIdleTargets, this.restHipsY);

            // Standing Emotes overlay when idle
            if (!drinkTargets) {
                const poseTime = this.time - this.poseStartedAt;

                switch (this.currentAnim) {
                    case 'Thinking':
                        AnimationLibrary.solveThinking(this.time, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Reading':
                        AnimationLibrary.solveReading(this.time, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Typing':
                        AnimationLibrary.solveTyping(this.time, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Coffee':
                        AnimationLibrary.solveCoffee(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'DrinkCan':
                        AnimationLibrary.solveDrinkCan(Math.min(1, poseTime / 2.4), _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Vibing':
                        AnimationLibrary.solveVibing(this.time, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Celebrate':
                        AnimationLibrary.solveCelebrate(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Wave':
                        AnimationLibrary.solveWave(poseTime, _scratchIdleTargets, this.restHipsY,
                            this.currentHandPose !== 'empty_hand' ? 'Left' : 'Right');
                        break;
                    case 'Bow':
                        AnimationLibrary.solveBow(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Pray':
                        AnimationLibrary.solvePray(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Meditate':
                    case 'Zen':
                        AnimationLibrary.solveMeditate(this.time, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'VibeDance':
                    case 'Dance': {
                        const danceTime = this.phaseLockEmoteTime ?? poseTime;
                        AnimationLibrary.solveVibeDance(danceTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    }
                    case 'PhotoPose':
                        AnimationLibrary.solvePhotoPose(this.time, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Stretch':
                        AnimationLibrary.solveStretch(this.time, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Chatting':
                        AnimationLibrary.solveChatting(this.time, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'TieKumihimo':
                        AnimationLibrary.solveTieKumihimo(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'PetCat':
                        AnimationLibrary.solvePetCat(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'PourBucket':
                        AnimationLibrary.solvePourBucket(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'RoastMarshmallow':
                        AnimationLibrary.solveRoastMarshmallow(this.time, _scratchIdleTargets, this.restHipsY, false);
                        break;
                    case 'Binoculars':
                        AnimationLibrary.solveBinoculars(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'ReleaseLantern':
                        AnimationLibrary.solveReleaseLantern(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'EatRamen':
                        AnimationLibrary.solveEatRamen(poseTime, _scratchIdleTargets, this.restHipsY);
                        break;
                    case 'Idle':
                    default:
                        break;
                }
            }

            // 2. Continuous Locomotion Blend Tree (Argon Spec #2 - Hermite smoothstep between Idle and Locomotion)
            const isAirborne = this.jumpState === 'AIRBORNE';
            if (isAirborne && this.jumpVerticalVelocity < 0 && this.speedNorm > 0.24) {
                const landingPhase = this.jumpLead === 1 ? 0 : Math.PI;
                const difference = landingPhase - this.gaitPhase;
                const offset = Math.atan2(Math.sin(difference), Math.cos(difference));
                this.gaitPhase = (this.gaitPhase + offset * (1 - Math.exp(-16 * delta)) + STEP_CYCLE) % STEP_CYCLE;
            }
            const tLoco = THREE.MathUtils.clamp((gaitSpeed - 0.01) / 0.17, 0, 1);
            const wLoco = tLoco * tLoco * (3.0 - 2.0 * tLoco);

            _clearTargetDict(_scratchGroundTargets);
            if (wLoco > 0.001) {
                _clearTargetDict(_scratchLocoTargets);
                this.solveLocomotion(delta, _scratchLocoTargets, wLoco, gaitDistance, lodOptions.groundHeight, gaitSpeed, pivotWeight);

                for (const bone in _scratchIdleTargets) {
                    _copyTarget(_scratchGroundTargets, bone, _scratchIdleTargets[bone]);
                }
                for (const bone in _scratchLocoTargets) {
                    const idl = _scratchIdleTargets[bone];
                    const loc = _scratchLocoTargets[bone];
                    if (!idl) {
                        _copyTarget(_scratchGroundTargets, bone, loc);
                    } else {
                        const tgt = _getOrAllocTarget(_scratchGroundTargets, bone);
                        tgt.x = THREE.MathUtils.lerp(idl.x || 0, loc.x || 0, wLoco);
                        tgt.y = THREE.MathUtils.lerp(idl.y || 0, loc.y || 0, wLoco);
                        tgt.z = THREE.MathUtils.lerp(idl.z || 0, loc.z || 0, wLoco);
                        if (idl.posY !== undefined || loc.posY !== undefined) {
                            tgt.posY = THREE.MathUtils.lerp(idl.posY ?? this.restHipsY, loc.posY ?? this.restHipsY, wLoco);
                        } else if (tgt.posY !== undefined) {
                            delete tgt.posY;
                        }
                        if (idl.posX !== undefined || loc.posX !== undefined) {
                            tgt.posX = THREE.MathUtils.lerp(idl.posX ?? 0, loc.posX ?? 0, wLoco);
                        } else if (tgt.posX !== undefined) {
                            delete tgt.posX;
                        }
                    }
                }
            } else {
                // Smoothly relax banking & look-ahead when stationary
                this.smoothedBank = THREE.MathUtils.damp(this.smoothedBank, 0, 10, delta);
                const idleLook = THREE.MathUtils.clamp(this.turnVelocity * 0.065, -0.22, 0.22);
                this.smoothedLookAhead = THREE.MathUtils.damp(this.smoothedLookAhead, idleLook, 9.0, delta);
                for (const bone in _scratchIdleTargets) {
                    _copyTarget(_scratchGroundTargets, bone, _scratchIdleTargets[bone]);
                }
                if (Math.abs(this.smoothedLookAhead) > 0.001) {
                    if (_scratchGroundTargets.Neck) _scratchGroundTargets.Neck.y += this.smoothedLookAhead * 0.35;
                    if (_scratchGroundTargets.Head) _scratchGroundTargets.Head.y += this.smoothedLookAhead * 0.65;
                }
            }

            // Apply subtle deceleration settle weight absorption when stopping
            if (Math.abs(this.stopSettle) > 0.001) {
                if (_scratchGroundTargets.Hips) {
                    _scratchGroundTargets.Hips.posY = (_scratchGroundTargets.Hips.posY ?? this.restHipsY) - Math.max(0, this.stopSettle) * 0.045;
                }
                if (_scratchGroundTargets.Spine) _scratchGroundTargets.Spine.x += this.stopSettle * 0.38;
                if (_scratchGroundTargets.Chest) _scratchGroundTargets.Chest.x += this.stopSettle * 0.26;
                if (_scratchGroundTargets.Head) _scratchGroundTargets.Head.x -= this.stopSettle * 0.22;
            }

            // 3. Continuous Airborne Blend (Argon Spec #3 - zero-hitch smooth air entry/exit)
            const approachingGround = isAirborne && this.jumpVerticalVelocity < -0.6 && lodOptions.groundClearance !== undefined
                ? 1 - THREE.MathUtils.smoothstep(lodOptions.groundClearance, 0.025, 0.46) : 0;
            const targetAir = isAirborne ? 1 - approachingGround * 0.72 : 0;
            const airResponse = this.jumpState === 'LANDING' || approachingGround > 0 ? 24 : 15;
            this.airBlendWeight += (targetAir - this.airBlendWeight) * (1 - Math.exp(-delta * airResponse));
            if (this.jumpState === 'AIRBORNE') {
                this.airTime += delta;
            } else if (this.airBlendWeight < 0.01) {
                this.airTime = 0;
            }

            if (this.airBlendWeight > 0.001) {
                _clearTargetDict(_scratchAirTargets);
                AnimationLibrary.solveJumpAirborne(this.jumpVerticalVelocity, _scratchAirTargets, this.restHipsY,
                    this.airTime, this.speedNorm, this.jumpLead);
                const wAir = this.airBlendWeight;

                for (const bone in _scratchGroundTargets) {
                    _copyTarget(targets, bone, _scratchGroundTargets[bone]);
                }
                for (const bone in _scratchAirTargets) {
                    const gnd = _scratchGroundTargets[bone];
                    const air = _scratchAirTargets[bone];
                    if (!gnd) {
                        _copyTarget(targets, bone, air);
                    } else {
                        const tgt = _getOrAllocTarget(targets, bone);
                        tgt.x = THREE.MathUtils.lerp(gnd.x || 0, air.x || 0, wAir);
                        tgt.y = THREE.MathUtils.lerp(gnd.y || 0, air.y || 0, wAir);
                        tgt.z = THREE.MathUtils.lerp(gnd.z || 0, air.z || 0, wAir);
                        if (gnd.posY !== undefined || air.posY !== undefined) {
                            tgt.posY = THREE.MathUtils.lerp(gnd.posY ?? this.restHipsY, air.posY ?? this.restHipsY, wAir);
                        } else if (tgt.posY !== undefined) {
                            delete tgt.posY;
                        }
                        if (gnd.posX !== undefined || air.posX !== undefined) {
                            tgt.posX = THREE.MathUtils.lerp(gnd.posX ?? 0, air.posX ?? 0, wAir);
                        } else if (tgt.posX !== undefined) {
                            delete tgt.posX;
                        }
                    }
                }
            } else {
                for (const bone in _scratchGroundTargets) {
                    _copyTarget(targets, bone, _scratchGroundTargets[bone]);
                }
            }

            if (this.jumpState === 'ANTICIPATION' && targets.Hips) {
                const load = THREE.MathUtils.smoothstep(this.jumpPoseTime, 0, 0.07);
                targets.Hips.posY = (targets.Hips.posY ?? this.restHipsY) - 0.062 * load;
                if (targets.Spine) targets.Spine.x += 0.14 * load;
                if (targets.LeftUpperArm) targets.LeftUpperArm.x += 0.24 * load;
                if (targets.RightUpperArm) targets.RightUpperArm.x += 0.24 * load;
                if (targets.LeftUpperLeg) targets.LeftUpperLeg.x -= 0.22 * load;
                if (targets.RightUpperLeg) targets.RightUpperLeg.x -= 0.22 * load;
                if (targets.LeftLowerLeg) targets.LeftLowerLeg.x += 0.42 * load;
                if (targets.RightLowerLeg) targets.RightLowerLeg.x += 0.42 * load;
                if (targets.LeftFoot) targets.LeftFoot.x -= 0.20 * load;
                if (targets.RightFoot) targets.RightFoot.x -= 0.20 * load;
            }

            // 4. Additive Landing Spring (Argon Spec #6 - Damped Harmonic Gamma Impulse)
            if (this.landingSpringTime < 0.65) {
                this.landingSpringTime += delta;
                const t = this.landingSpringTime;
                const tau = 0.065; // Peak compression at 65ms
                const envelope = (t / tau) * Math.exp(1.0 - t / tau);
                const rebound = Math.cos(t * 9.5);
                const squashFactor = this.landingImpactIntensity * envelope * rebound;

                if (targets.Hips) {
                    targets.Hips.posY = (targets.Hips.posY ?? this.restHipsY) - 0.105 * squashFactor;
                    targets.Hips.x = (targets.Hips.x || 0) + 0.18 * squashFactor;
                }
                if (targets.Spine) {
                    targets.Spine.x = (targets.Spine.x || 0) + 0.24 * squashFactor;
                }
                if (targets.LeftLowerLeg) {
                    targets.LeftLowerLeg.x = (targets.LeftLowerLeg.x || 0) + 0.40 * Math.max(0, squashFactor);
                }
                if (targets.RightLowerLeg) {
                    targets.RightLowerLeg.x = (targets.RightLowerLeg.x || 0) + 0.40 * Math.max(0, squashFactor);
                }
                if (targets.LeftUpperLeg) {
                    targets.LeftUpperLeg.x = (targets.LeftUpperLeg.x || 0) - 0.20 * Math.max(0, squashFactor);
                }
                if (targets.RightUpperLeg) {
                    targets.RightUpperLeg.x = (targets.RightUpperLeg.x || 0) - 0.20 * Math.max(0, squashFactor);
                }
                if (targets.LeftFoot) targets.LeftFoot.x -= 0.20 * Math.max(0, squashFactor);
                if (targets.RightFoot) targets.RightFoot.x -= 0.20 * Math.max(0, squashFactor);
            }
        }

        const windIntensity = Number.isFinite(lodOptions.windIntensity) ? Math.max(0, Math.min(3.0, lodOptions.windIntensity)) : 1.0;

        // Controlled Upper Body Layer: Overlay drinking, fishing, or item carrying pose cleanly over any lower body posture
        const activeFishing = !drinkTargets && !this.holdingUmbrella && !isSeated && !isMoving &&
            this.currentHandPose === 'fishing_rod' &&
            (rawFishState === 'CASTING' || rawFishState === 'WAITING' || rawFishState === 'FLOATING' ||
             rawFishState === 'NIBBLE' || rawFishState === 'BITE' || rawFishState === 'REELING');

        if (drinkTargets) {
            if (drinkTargets.RightUpperArm) targets.RightUpperArm = drinkTargets.RightUpperArm;
            if (drinkTargets.RightLowerArm) targets.RightLowerArm = drinkTargets.RightLowerArm;
            if (drinkTargets.RightHand) targets.RightHand = drinkTargets.RightHand;
            if (drinkTargets.Head) targets.Head = drinkTargets.Head;
        } else if (activeFishing) {
            AnimationLibrary.solveFishing(rawFishState, this.fishingStateTime, this.time, targets, this.restHipsY);
        } else if (this.currentHandPose !== 'empty_hand' && !['DrinkCan', 'Coffee', 'Reading'].includes(this.currentAnim)) {
            // Natural relaxed carry posture:
            // Upper arm rests comfortably down beside ribcage with gentle gait damping / breath
            const breathSway = Math.sin(this.time * 1.8) * 0.008;
            const carrySway = Math.sin(this.gaitPhase) * (0.018 * this.speedNorm);
            targets.RightUpperArm = { x: -0.14 + carrySway, y: 0.24, z: 1.34 + breathSway };
            // Forearm flexed comfortably forward and slightly inward at waist height (~65° bend)
            targets.RightLowerArm = { x: -0.18, y: 1.08 - carrySway * 0.25, z: -0.22 - breathSway };
            targets.RightHand = { x: 0.12, y: -0.18, z: 0.35 };
            if (this.currentHandPose === 'fishing_rod') {
                // Open the elbow outboard so the grip and reel clear the torso.
                targets.RightUpperArm.z -= 0.16;
                targets.RightLowerArm.y += 0.16;
                targets.RightHand.z = 0.12;
            } else if (lodOptions.clink) {
                targets.RightLowerArm.y += 0.34 * lodOptions.clink;
            }
            // Left arm relaxes naturally beside torso (eliminates the rigid A-pose)
            if (!isMoving && (this.currentAnim === 'Idle' || !targets.LeftUpperArm)) {
                targets.LeftUpperArm = { x: -0.08, y: 0.02, z: -1.28 - breathSway };
                targets.LeftLowerArm = { x: -0.04, y: -0.15, z: 0.15 };
            }
        }

        // Living Umbrella Carry: gait bob, gentle forearm counter-sway, and dynamic breeze lean
        if (this.holdingUmbrella) {
            const umbBreath = Math.sin(this.time * 1.75) * 0.012;
            const gaitBob = Math.sin(this.gaitPhase * 2.0) * 0.028 * this.speedNorm;
            const gaitSway = Math.cos(this.gaitPhase) * 0.036 * this.speedNorm;
            const gust = (Math.sin(this.time * 2.3) * 0.026 + Math.cos(this.time * 4.1) * 0.012) * windIntensity;
            const speedLean = this.speedNorm * 0.095;

            targets.RightUpperArm = {
                x: -0.36 - speedLean + gaitBob * 0.75 + umbBreath,
                y: -0.07 + gaitSway * 0.45,
                z: 1.43 + gust * 0.5 + umbBreath * 0.5
            };
            targets.RightLowerArm = {
                x: -0.16 - gaitBob * 0.45 + gust * 0.35,
                y: 1.14 + gaitSway * 0.65 - umbBreath * 0.4,
                z: -0.04 + gust * 0.45
            };
            targets.RightHand = {
                x: 0.16 + speedLean * 0.65 - gaitBob * 0.3 + gust * 0.4,
                y: 0.10 - gaitSway * 0.3,
                z: -0.12 + gust * 0.55
            };
        }

        const atKeyboard = isSeated && this.seatConfig?.category === 'coding_desk' &&
            this.currentAnim === 'SitTyping' && !drinkTargets && !this.holdingUmbrella &&
            (!this.currentHandPose || this.currentHandPose === 'empty_hand');
        this.deskTypingWeight = isSeated
            ? THREE.MathUtils.damp(this.deskTypingWeight, Number(atKeyboard), 14, delta) : 0;
        const typing = lodOptions.hologramTyping && !isMoving && !isSeated && !this.holdingUmbrella && !drinkTargets &&
            this.jumpState === 'GROUNDED' && (!this.currentAnim || this.currentAnim === 'Idle') &&
            (!this.currentHandPose || this.currentHandPose === 'empty_hand');
        this.hologramTypingWeight = THREE.MathUtils.damp(this.hologramTypingWeight, Number(Boolean(typing)), 14, delta);
        if (this.hologramTypingWeight > 0.01 && targets.Head) {
            targets.Head.x += 0.13 * this.hologramTypingWeight;
        }

        // Update Secondary Motion Physics & Spring-Damper Dynamics (Smooth continuous LOD blend)
        const physicsWeight = lodOptions.physicsWeight !== undefined ? lodOptions.physicsWeight : (lodOptions.skipSecondaryMotion ? 0.0 : 1.0);
        if (this.secondaryMotion && physicsWeight > 0.001) {
            const rootPos = rootObj?.position;
            this.secondaryMotion.update(delta, rootPos, rootObj?.rotation?.y || 0, 0.6 * windIntensity * physicsWeight);
            const spineFollow = this.secondaryMotion.getSpineFollowThrough();
            if (spineFollow) {
                if (targets.Spine) {
                    targets.Spine.x = (targets.Spine.x || 0) + spineFollow.pitch * 0.7 * physicsWeight;
                    targets.Spine.z = (targets.Spine.z || 0) + spineFollow.roll * 0.7 * physicsWeight;
                    targets.Spine.y = (targets.Spine.y || 0) - spineFollow.turnLag * 0.4 * physicsWeight;
                }
                if (targets.Head) {
                    targets.Head.z = (targets.Head.z || 0) + spineFollow.roll * 0.3 * physicsWeight;
                    targets.Head.y = (targets.Head.y || 0) - spineFollow.turnLag * 0.6 * physicsWeight;
                }
            }
        }

        // Cache raw targets for crossfade transitions (zero-allocation in-place update)
        if (!this.lastRawTargets) this.lastRawTargets = {};
        for (const boneName in targets) {
            const t = targets[boneName];
            if (!this.lastRawTargets[boneName]) {
                this.lastRawTargets[boneName] = { x: t.x || 0, y: t.y || 0, z: t.z || 0 };
            } else {
                const rt = this.lastRawTargets[boneName];
                rt.x = t.x || 0;
                rt.y = t.y || 0;
                rt.z = t.z || 0;
            }
            if (t.posY !== undefined) this.lastRawTargets[boneName].posY = t.posY;
            else delete this.lastRawTargets[boneName].posY;
            if (t.posX !== undefined) this.lastRawTargets[boneName].posX = t.posX;
            else delete this.lastRawTargets[boneName].posX;
        }

        // 0.32s-0.35s S-Curve Animation Crossfader (Eliminates abrupt snapping between animations, emotes, and stand-up)
        if (this.isCrossfading && this.prevTargets) {
            this.crossfadeElapsed += delta;
            const progress = Math.min(1.0, this.crossfadeElapsed / this.crossfadeDuration);
            // Cubic Hermite smoothstep S-curve ease (3p^2 - 2p^3)
            const sCurve = progress * progress * (3.0 - 2.0 * progress);

            for (const boneName in this.prevTargets) {
                const prev = this.prevTargets[boneName];
                const next = targets[boneName];
                if (prev && next) {
                    if (typeof prev.x === 'number' && typeof next.x === 'number') {
                        next.x = prev.x + (next.x - prev.x) * sCurve;
                        next.y = prev.y + (next.y - prev.y) * sCurve;
                        next.z = prev.z + (next.z - prev.z) * sCurve;
                    }
                    if (prev.posY !== undefined && next.posY !== undefined) {
                        next.posY = prev.posY + (next.posY - prev.posY) * sCurve;
                    }
                    if (prev.posX !== undefined && next.posX !== undefined) {
                        next.posX = prev.posX + (next.posX - prev.posX) * sCurve;
                    }
                }
            }
            if (progress >= 1.0) {
                this.isCrossfading = false;
            }
        }

        // Apply smoothed targets to semantic bones
        const blendFactor = this.hasPose ? 1 - Math.exp(-20 * delta) : 1;
        const legBlend = this.hasPose && !isSeated && gaitSpeed > 0.12 ? 1 - Math.exp(-32 * delta) : blendFactor;
        this.hasPose = true;
        const hips = this.mappedBones.Hips;

        if (targets.Hips && hips) {
            if (targets.Hips.posY !== undefined) {
                hips.position.y += (targets.Hips.posY - hips.position.y) * blendFactor;
            }
            if (targets.Hips.posX !== undefined) {
                hips.position.x += (targets.Hips.posX - hips.position.x) * blendFactor;
            }
        }

        for (const boneName in targets) {
            const bone = this.mappedBones[boneName];
            if (!bone) continue;

            const t = targets[boneName];
            const jointBlend = /(?:Leg|Foot|Toes)$/.test(boneName) ? legBlend : blendFactor;
            const cur = this.currentRots[boneName] || { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z };

            cur.x += (t.x - cur.x) * jointBlend;
            cur.y += (t.y - cur.y) * jointBlend;
            cur.z += (t.z - cur.z) * jointBlend;

            bone.rotation.set(cur.x, cur.y, cur.z);
            this.currentRots[boneName] = cur;
        }

        if (!lodOptions.cycling && this.cycleBlendWeight <= 0.01 && !isSeated && lodOptions.groundHeight && gaitDistance > 0.0003 &&
            this.jumpState === 'GROUNDED' && gaitSpeed > 0.11) {
            this.footContact.apply(this.gaitPhase / STEP_CYCLE, this.gaitStance, rootObj.rotation.y);
        } else {
            this.footContact.reset();
        }

        const isMeditating = !isMoving && !isSeated && (this.currentAnim === 'Meditate' || this.currentAnim === 'Zen');

        if (this.hasAliceBoots && !lodOptions.reduced && !isSeated && !isMeditating && !lodOptions.cycling && this.cycleBlendWeight <= 0.01 &&
            lodOptions.groundHeight && this.jumpState === 'GROUNDED') {
            this.footContact.fitBoots(lodOptions.groundHeight, rootObj.rotation.y, gaitSpeed < .03, delta);
        }

        // Precision 2-bone arm IK & palm orientation for contact-critical standing/seated emotes
        // (Pray Gassho palm-to-palm, PhotoPose cheek V-sign + hip hand, Meditate lap hands, DrinkCan toast/sip)
        const allowEmoteIK = !isMoving && !isSeated && !this.holdingUmbrella && !drinkTargets &&
            this.jumpState === 'GROUNDED' && this.cycleBlendWeight <= 0.01 && !lodOptions.skipSecondaryMotion;
        const wPray = THREE.MathUtils.damp(this.emoteIkWeights.pray, Number(allowEmoteIK && this.currentAnim === 'Pray'), 14, delta);
        const wPhoto = THREE.MathUtils.damp(this.emoteIkWeights.photo, Number(allowEmoteIK && this.currentAnim === 'PhotoPose'), 14, delta);
        const wMeditate = THREE.MathUtils.damp(this.emoteIkWeights.meditate, Number(allowEmoteIK && isMeditating), 14, delta);
        const wDrink = THREE.MathUtils.damp(this.emoteIkWeights.drink, Number(allowEmoteIK && this.currentAnim === 'DrinkCan'), 14, delta);
        this.emoteIkWeights.pray = wPray;
        this.emoteIkWeights.photo = wPhoto;
        this.emoteIkWeights.meditate = wMeditate;
        this.emoteIkWeights.drink = wDrink;

        if (wPray > 0.01 || wPhoto > 0.01 || wMeditate > 0.01 || wDrink > 0.01) {
            this.applyEmoteArmIK(rootObj, wPray, wPhoto, wMeditate, wDrink);
        }

        const lapPose = isSeated && !drinkTargets && (
            this.currentAnim === 'SitIdle' || this.currentAnim === 'SitRelaxed' ||
            this.currentAnim === 'SitLookingAtView' || (this.currentAnim === 'SitCoffee' && this.currentHandPose === 'empty_hand')
        );
        this.lapWeight += (Number(lapPose) - this.lapWeight) * blendFactor;
        if (this.lapWeight > 0.01 && !lodOptions.skipSecondaryMotion) {
            const kneeling = this.seatConfig?.category === 'tatami';
            rootObj.getWorldQuaternion(typingYaw);
            for (const {side,shoulder,elbow,wrist,finger} of this.typingArms) {
                if (side < 0 && (this.holdingUmbrella || this.currentHandPose !== 'empty_hand')) continue;
                const thigh = side > 0 ? this.mappedBones.LeftUpperLeg : this.mappedBones.RightUpperLeg;
                const knee = side > 0 ? this.mappedBones.LeftLowerLeg : this.mappedBones.RightLowerLeg;
                if (!thigh || !knee) continue;
                thigh.getWorldPosition(lapTarget);
                lapTarget.lerp(knee.getWorldPosition(lapKnee), side > 0 ? .66 : .59);
                lapTarget.y += (kneeling || this.seatConfig?.isBarStool) ? .235 : .205;
                lapTarget.lerp(wrist.getWorldPosition(lapWrist), 1 - this.lapWeight);
                placeLimbEnd(shoulder, elbow, wrist, lapTarget, false);
                // Follow the fabric toward the knee rather than pointing down
                // through the apron as the elbow folds.
                if (finger) {
                    wrist.getWorldPosition(lapWrist);
                    finger.getWorldPosition(typingFinger).sub(lapWrist).normalize();
                    typingForward.set(-side * .24, kneeling ? -.35 : -.12, 1).applyQuaternion(typingYaw);
                    aimBone(wrist, typingFinger, typingForward.lerp(typingFinger, 1-this.lapWeight));
                }
            }
        }

        // Procedural Skirt Draping & Inverse-Kinematic Cloth Compensation
        // Smoothly blend cycling pose over 0.22s on mount and dismount
        if (this.cycleBlendWeight > 0.001) {
            solveCyclePose(this, rootObj, this.cycleBlendWeight);
        }
        const isSitting = isSeated || isMeditating || this.cycleBlendWeight > 0.5;
        const lLeg = this.mappedBones.LeftUpperLeg;
        const rLeg = this.mappedBones.RightUpperLeg;

        if (lLeg && rLeg) {
            _invLLeg.copy(lLeg.quaternion).invert();
            _invRLeg.copy(rLeg.quaternion).invert();

            const isHighStool = this.seatConfig?.isBarStool || false;
            const isFloorMat = isMeditating || this.seatConfig?.category === 'tatami' || this.seatConfig?.isFloorMat || (this.seatConfig?.sitHeightOffset !== undefined && this.seatConfig?.sitHeightOffset <= 0.1);

            this.solveDynamicSkirtPhysics(isSitting, isHighStool, isFloorMat, (isSeated || isMeditating) && !lodOptions.cycling);
        }

        // Apply procedural hand pose finger curls (small_can grip / empty_hand)
        if (!lodOptions.skipFingerCurl) {
            this.applyFingerCurl(delta);
        }
        if (this.hologramTypingWeight > 0.01 && !drinkTargets && !this.holdingUmbrella) {
            this.alignHologramHands(rootObj);
        } else if (this.deskTypingWeight > .01 && !drinkTargets && !this.holdingUmbrella && !lodOptions.skipSecondaryMotion) {
            this.alignHologramHands(rootObj, true);
        }

        if (this.heldMesh && this.currentHandPose === 'fishing_rod') {
            let pitch;
            if (rawFishState === 'CASTING') {
                // Wind up high behind shoulder, then whip smoothly forward into the cast
                const t = this.fishingStateTime;
                pitch = t < 0.20 ? THREE.MathUtils.lerp(0.42, 1.12, t / 0.20)
                    : t < 0.44 ? THREE.MathUtils.lerp(1.12, 0.26, (t - 0.20) / 0.24)
                    : 0.24;
            } else if (rawFishState === 'BITE') {
                pitch = 0.64 + Math.sin(this.time * 16.0) * 0.04;
            } else if (rawFishState === 'REELING') {
                pitch = 0.56 + Math.sin(this.time * 3.8) * 0.035;
            } else if (!lodOptions.fishingState || rawFishState === 'IDLE') {
                pitch = 0.38 + this.speedNorm * 0.18;
            } else {
                pitch = rawFishState === 'NIBBLE' ? 0.22 + Math.sin(this.time * 13.0) * 0.025 : 0.17;
            }
            this.rodPitch = THREE.MathUtils.damp(this.rodPitch ?? pitch, pitch, 14, delta);
            aimRod(this.heldMesh, rootObj, this.rodPitch);
        }

        // Apply secondary hierarchical hair/ribbon and skirt cloth dynamics
        this.solveSecondaryMotion(delta, lodOptions);

        // Apply dynamic katana & scabbard clearance for Kimono Robin
        // The scabbard is a local accessory, absent on replicated avatars.
        if (!this.remote) this.solveDynamicKatanaClearance();
    }

    _orientEmoteHand(arm, fingerAimWorld, sideAimWorld, weight) {
        const { wrist, finger, index, little } = arm;
        if (!wrist || !finger || weight <= 0.005) return;
        wrist.updateWorldMatrix(true, true);
        wrist.getWorldPosition(emoteWrist);
        finger.getWorldPosition(emoteFinger).sub(emoteWrist);
        if (emoteFinger.lengthSq() < 1e-8) return;
        emoteFinger.normalize();
        emoteAim.copy(fingerAimWorld).normalize().lerp(emoteFinger, 1 - weight).normalize();
        aimBone(wrist, emoteFinger, emoteAim);

        if (index && little && sideAimWorld) {
            wrist.updateWorldMatrix(true, true);
            wrist.getWorldPosition(emoteWrist);
            finger.getWorldPosition(emoteFinger).sub(emoteWrist).normalize();
            index.getWorldPosition(emoteIdxPos);
            little.getWorldPosition(emoteLitPos);
            emoteSideCur.subVectors(emoteLitPos, emoteIdxPos);
            // Project both current and desired index->little vectors orthogonal to finger axis
            emoteSideCur.addScaledVector(emoteFinger, -emoteSideCur.dot(emoteFinger));
            emoteSideDst.copy(sideAimWorld).addScaledVector(emoteFinger, -sideAimWorld.dot(emoteFinger));
            if (emoteSideCur.lengthSq() > 1e-8 && emoteSideDst.lengthSq() > 1e-8) {
                emoteSideCur.normalize();
                emoteSideDst.normalize();
                const dot = THREE.MathUtils.clamp(emoteSideCur.dot(emoteSideDst), -1, 1);
                emoteCross.crossVectors(emoteSideCur, emoteSideDst);
                const sign = emoteCross.dot(emoteFinger) >= 0 ? 1 : -1;
                const twistAngle = Math.acos(dot) * sign * weight;
                if (Math.abs(twistAngle) > 1e-4) {
                    emoteTwistQuat.setFromAxisAngle(emoteFinger, twistAngle);
                    wrist.getWorldQuaternion(emoteWorldQ).premultiply(emoteTwistQuat);
                    wrist.parent.getWorldQuaternion(emoteParentInvQ).invert();
                    wrist.quaternion.copy(emoteParentInvQ).multiply(emoteWorldQ);
                }
            }
        }
    }

    /**
     * Precision 2-bone arm IK & anatomical palm alignment for contact-critical emotes
     * (Pray Gassho, PhotoPose cheek V-sign & hip hand, Meditate dhyana lap, DrinkCan toast/sip).
     * Zero-allocation per frame using module scratch vectors.
     */
    applyEmoteArmIK(root, wPray, wPhoto, wMeditate, wDrink) {
        if (!this.typingArms || this.typingArms.length === 0) return;
        this.model.updateWorldMatrix(true, true);
        root.getWorldQuaternion(typingYaw);

        const chestBone = this.mappedBones.Chest || this.mappedBones.UpperChest || this.mappedBones.Spine;
        const headBone = this.mappedBones.Head;
        const hipsBone = this.mappedBones.Hips;
        const poseTime = this.time - this.poseStartedAt;

        // 1. PRAY (Gassho): Both palms meet cleanly at sternum centerline with tucked elbows
        if (wPray > 0.01 && chestBone) {
            chestBone.getWorldPosition(emoteAnchor);
            const breath = (Math.sin(poseTime * 1.14) * 0.5 + 0.5) * 0.010;
            for (let i = 0; i < this.typingArms.length; i++) {
                const arm = this.typingArms[i];
                const { side, shoulder, elbow, wrist } = arm;
                emoteTarget.set(side * 0.015, 0.088 + breath, 0.225).applyQuaternion(typingYaw).add(emoteAnchor);
                wrist.getWorldPosition(emoteWrist);
                emoteTarget.lerp(emoteWrist, 1 - wPray);
                emotePole.set(side * 0.44, -0.89, 0.12).applyQuaternion(typingYaw);
                placeLimbEnd(shoulder, elbow, wrist, emoteTarget, false, emotePole);
                // Fingers point up & gently forward; index->little points forward (+Z) so palms press inward together
                emoteAim.set(-side * 0.06, 0.90, 0.43).applyQuaternion(typingYaw);
                emoteSideDst.set(0, -0.43, 0.90).applyQuaternion(typingYaw);
                this._orientEmoteHand(arm, emoteAim, emoteSideDst, wPray);
            }
            return;
        }

        // 2. PHOTO POSE: Right V-sign tucked cleanly beside right cheek; left hand poised on left waist/hip
        if (wPhoto > 0.01 && headBone && hipsBone) {
            const bob = Math.sin(this.time * 2.4 - 0.4) * 0.008;
            for (let i = 0; i < this.typingArms.length; i++) {
                const arm = this.typingArms[i];
                const { side, shoulder, elbow, wrist } = arm;
                if (side < 0) {
                    // Right arm: cute Peace V-sign framed right beside cheek without occluding right eye
                    headBone.getWorldPosition(emoteAnchor);
                    emoteTarget.set(-0.154, -0.022 + bob, 0.134).applyQuaternion(typingYaw).add(emoteAnchor);
                    wrist.getWorldPosition(emoteWrist);
                    emoteTarget.lerp(emoteWrist, 1 - wPhoto);
                    emotePole.set(-0.44, -0.84, 0.32).applyQuaternion(typingYaw);
                    placeLimbEnd(shoulder, elbow, wrist, emoteTarget, false, emotePole);
                    // Fingers upright tilted slightly outward; palm facing camera (+Z) => index->little points -X
                    emoteAim.set(-0.22, 0.95, 0.12).applyQuaternion(typingYaw);
                    emoteSideDst.set(-0.95, -0.22, 0.10).applyQuaternion(typingYaw);
                    this._orientEmoteHand(arm, emoteAim, emoteSideDst, wPhoto);
                } else {
                    // Left arm: daintily poised on left waist / hip with stylish elbow triangle
                    hipsBone.getWorldPosition(emoteAnchor);
                    emoteTarget.set(0.162, 0.088, 0.045).applyQuaternion(typingYaw).add(emoteAnchor);
                    wrist.getWorldPosition(emoteWrist);
                    emoteTarget.lerp(emoteWrist, 1 - wPhoto);
                    emotePole.set(0.92, -0.24, -0.24).applyQuaternion(typingYaw);
                    placeLimbEnd(shoulder, elbow, wrist, emoteTarget, false, emotePole);
                    emoteAim.set(-0.35, -0.78, 0.52).applyQuaternion(typingYaw);
                    emoteSideDst.set(0.25, -0.52, -0.82).applyQuaternion(typingYaw);
                    this._orientEmoteHand(arm, emoteAim, emoteSideDst, wPhoto);
                }
            }
            return;
        }

        // 3. MEDITATE (Seiza / Dhyana): Hands resting visibly & peacefully on top of skirt-draped lap
        if (wMeditate > 0.01 && hipsBone) {
            hipsBone.getWorldPosition(emoteAnchor);
            const breath = Math.sin(this.time * 1.15) * 0.005;
            for (let i = 0; i < this.typingArms.length; i++) {
                const arm = this.typingArms[i];
                const { side, shoulder, elbow, wrist } = arm;
                emoteTarget.set(side * 0.068, 0.068 + breath, 0.245).applyQuaternion(typingYaw).add(emoteAnchor);
                wrist.getWorldPosition(emoteWrist);
                emoteTarget.lerp(emoteWrist, 1 - wMeditate);
                emotePole.set(side * 0.56, -0.80, -0.16).applyQuaternion(typingYaw);
                placeLimbEnd(shoulder, elbow, wrist, emoteTarget, false, emotePole);
                // Serene lap hands resting cleanly above apron fabric
                emoteAim.set(-side * 0.45, -0.14, 0.88).applyQuaternion(typingYaw);
                emoteSideDst.set(side * 0.88, -0.08, 0.45).applyQuaternion(typingYaw);
                this._orientEmoteHand(arm, emoteAim, emoteSideDst, wMeditate);
            }
            return;
        }

        // 4. DRINK CAN / KANPAI: Cheerful toast raise -> natural mouth sip arc -> graceful lower
        if (wDrink > 0.01 && chestBone && (this.mouthTarget || headBone)) {
            const p = Math.max(0, Math.min(1, poseTime / 2.4));
            let toastW = 0;
            let sipW = 0;
            if (p < 0.28) {
                const u = p / 0.28;
                toastW = u * u * (3 - 2 * u);
            } else if (p < 0.72) {
                const u = (p - 0.28) / 0.44;
                const toSip = Math.min(1, u * 2.4);
                const easeSip = toSip * toSip * (3 - 2 * toSip);
                toastW = 1 - easeSip;
                sipW = easeSip;
            } else {
                const u = (p - 0.72) / 0.28;
                const down = 1 - u * u * (3 - 2 * u);
                sipW = down;
            }
            const activeW = Math.min(1, toastW + sipW) * wDrink;
            if (activeW > 0.01) {
                const rightArm = this.typingArms.find(a => a.side < 0);
                if (rightArm) {
                    const { shoulder, elbow, wrist } = rightArm;
                    chestBone.getWorldPosition(emoteAnchor);
                    emoteTarget.set(-0.18, 0.20, 0.34).applyQuaternion(typingYaw).add(emoteAnchor);
                    if (this.mouthTarget) this.mouthTarget.getWorldPosition(emoteWrist);
                    else {
                        headBone.getWorldPosition(emoteWrist);
                        emoteAim.set(0, -0.05, 0.12).applyQuaternion(typingYaw);
                        emoteWrist.add(emoteAim);
                    }
                    // Sip target slightly right-below-front of mouth so hand/cup never clips face or blocks eyes
                    emoteAim.set(-0.042, -0.045, 0.075).applyQuaternion(typingYaw);
                    emoteWrist.add(emoteAim);

                    const sipRatio = activeW > 1e-4 ? (sipW / (toastW + sipW)) : 0;
                    emoteTarget.lerp(emoteWrist, sipRatio);
                    wrist.getWorldPosition(emoteWrist);
                    emoteTarget.lerp(emoteWrist, 1 - activeW);
                    // Keep elbow comfortably low & forward-outward (NEVER blocking eyes!)
                    emotePole.set(-0.56, -0.80, 0.22).applyQuaternion(typingYaw);
                    placeLimbEnd(shoulder, elbow, wrist, emoteTarget, false, emotePole);

                    emoteAim.set(0.35 * sipRatio - 0.08 * (1 - sipRatio), 0.78, 0.50).applyQuaternion(typingYaw);
                    emoteSideDst.set(-0.25, -0.55, 0.80).applyQuaternion(typingYaw);
                    this._orientEmoteHand(rightArm, emoteAim, emoteSideDst, activeW);
                }
            }
        }
    }

    alignHologramHands(root, desk = false) {
        const { y, z } = HOLOGRAM_KEYBOARD;
        const weight = desk ? this.deskTypingWeight : this.hologramTypingWeight;
        root.getWorldQuaternion(typingYaw);
        for (const { wrist, shoulder, elbow, finger, side } of this.typingArms) {
            const tap = 0.007 * (1 + Math.sin(this.time * (side > 0 ? 9 : 11) + side));
            if (desk) {
                // Seat-local coordinates, looking down the laptop along +Z.
                const reach = HUB_DESK.chairZ - .24 + .014 * Math.sin(this.time * 2 + side);
                typingTarget.set(side * (.105 + .012 * Math.sin(this.time * 3 + side)), HUB_DESK.topY + .08 + tap, reach);
            } else {
                typingTarget.set(side * 0.126, y + 0.031 + tap, z - 0.092);
            }
            root.localToWorld(typingTarget).lerp(wrist.getWorldPosition(typingWrist), 1 - weight);
            typingPole.set(side * 0.32, -1, -0.16).applyQuaternion(typingYaw);
            placeLimbEnd(shoulder, elbow, wrist, typingTarget, false, typingPole);
            if (finger) {
                wrist.getWorldPosition(typingWrist);
                finger.getWorldPosition(typingFinger).sub(typingWrist);
                typingForward.set(-side * 0.10, -0.21, 1).applyQuaternion(typingYaw);
                aimBone(wrist, typingFinger, typingForward.lerp(typingFinger.normalize(), 1 - weight));
            }
        }
    }

    /**
     * DYNAMIC KATANA & SCABBARD CLEARANCE SOLVER (Kimono Robin / Ronin)
     * Automatically cants the scabbard exterior to the thigh during sitting, walking, running, and jumping,
     * preventing any clipping through the skirt cloth, thigh mesh, or chair seat.
     */
    solveDynamicKatanaClearance() {
        const root = this.model?.parent || this.model;
        if (!root) return;
        const katanaAnchor = root.getObjectByName('katana_scabbard_anchor');
        if (!katanaAnchor) return;

        const leftLeg = this.mappedBones.LeftUpperLeg;
        const legPitch = leftLeg ? leftLeg.rotation.x : 0;
        // In Three.js humanoid rig, thigh swing forward/up corresponds to negative rotation.x:
        const legForward = Math.max(0, -legPitch);
        const isSitting = this.isSeated || (this.currentAnim && this.currentAnim.startsWith('Sit'));

        if (isSitting) {
            katanaAnchor.rotation.x = 0.58 + legForward * 0.05;
            katanaAnchor.rotation.z = 0.22;
            katanaAnchor.position.z = -0.015;
            katanaAnchor.position.x = -0.135; // slightly wider clearance along hip
        } else {
            // Standing, walking, sprinting, jumping: dynamic outward yaw/roll following thigh swing
            katanaAnchor.rotation.x = 0.35 + legForward * 0.18;
            katanaAnchor.rotation.z = 0.18 + legForward * 0.10;
            katanaAnchor.position.z = 0.010 - legForward * 0.018;
            katanaAnchor.position.x = -0.125 - legForward * 0.012;
        }
    }

    /**
     * Solves procedural thigh compensation and draped resting poses across skirt segments.
     * Evaluated every frame on the current pose to ensure tight collision adherence at 30-144Hz.
     */
    solveDynamicSkirtPhysics(isSitting, isHighStool, isFloorMat, supported) {
        const onChair = supported && !isFloorMat;
        const released = this.supportedDrape && !supported;
        this.supportedDrape = supported;
        // 1. SkirtBack: Cancel leg pitch when sitting on chair/bench.
        // On tatami/floor mats in Seiza, drape radially along calves and mat surface.
        // When walking/standing, compensate leg swing so skirt back hangs naturally straight down under gravity.
        if (this.skirtBones.back.length > 0) {
            for (let i = 0; i < this.skirtBones.back.length; i++) {
                const b = this.skirtBones.back[i];
                const isLeft = b.name.includes('_L_');
                const invLeg = isLeft ? _invLLeg : _invRLeg;
                if (b.name.includes('SkirtBack0')) {
                    if (released) {
                        b.position.copy(b.userData.drapeOrigin);
                        b.scale.y = b.userData.drapeScale;
                    }
                    if (isSitting) {
                        if (isFloorMat) {
                            // Radial segment draping for Seiza on floor mat:
                            b.position.copy(b.userData.drapeOrigin);
                            b.scale.y = b.userData.drapeScale * .54;
                            b.quaternion.copy(b.userData.restQuaternion);
                            // The petticoat and dress share the same seam.
                            b.rotateX(0.10);
                            b.rotateZ(isLeft ? 0.05 : -0.05);
                        } else {
                            // On standard chair/bench: Cancel leg pitch so skirt rests against chair backrest
                            b.quaternion.copy(invLeg).multiply(b.userData.restQuaternion);
                            if (onChair) {
                                // Back roots ride on the thighs. Undo their translation
                                // around the hip as well as their rotation, then gather
                                // the rear folds into the space above the seat.
                                b.position.copy(b.userData.drapeOrigin).applyQuaternion(invLeg);
                                b.scale.y = b.userData.drapeScale * (isHighStool ? .40 : .33);
                                b.rotateX(.35);
                            }
                        }
                    } else {
                        // In standing/locomotion: compensate parent leg rotation so the skirt hangs straight down
                        _compQuat.copy(invLeg).multiply(b.userData.restQuaternion);
                        b.quaternion.copy(_compQuat);
                    }
                } else {
                    // Child segments of SkirtBack chain (SkirtBack1, SkirtBack2)
                    b.quaternion.copy(b.userData.restQuaternion);
                    if (isFloorMat && isSitting) {
                        b.rotateX(0.05);
                    }
                }
            }
        }

        // 2. SkirtFront: Follow thigh forward with enhanced sprint/jump/landing clearance so knees never poke through
        if (this.skirtBones.front.length > 0) {
            if (isSitting) {
                if (isFloorMat) {
                    for (let i = 0; i < this.skirtBones.front.length; i++) {
                        const b = this.skirtBones.front[i];
                        const isLeft = b.name.includes('_L_');
                        b.quaternion.copy(b.userData.restQuaternion);
                        if (b.name.includes('SkirtFront0')) {
                            b.rotateX(0.20);
                            b.rotateZ(isLeft ? .06 : -.06);
                        } else if (b.name.includes('SkirtFront1')) {
                            b.rotateX(0.22);
                        } else if (b.name.includes('SkirtFront2') && !b.name.includes('end')) {
                            b.rotateX(0.18);
                        }
                    }
                } else {
                    const f0 = onChair ? .08 : .18;
                    const f1 = onChair ? .10 : .52;
                    const f2 = onChair ? (isHighStool ? .24 : .40) : .62;
                    const z0 = onChair ? 0 : .18;
                    const z1 = onChair ? .045 : .32;
                    const z2 = onChair ? 0 : .26;

                    for (let i = 0; i < this.skirtBones.front.length; i++) {
                        const b = this.skirtBones.front[i];
                        const isLeft = b.name.includes('_L_');
                        b.quaternion.copy(b.userData.restQuaternion);
                        if (b.name.includes('SkirtFront0')) {
                            b.rotateX(f0);
                            b.rotateZ(isLeft ? z0 : -z0);
                        } else if (b.name.includes('SkirtFront1')) {
                            b.rotateX(f1);
                            b.rotateZ(isLeft ? z1 : -z1);
                        } else if (b.name.includes('SkirtFront2') && !b.name.includes('end')) {
                            b.rotateX(f2);
                            b.rotateZ(isLeft ? z2 : -z2);
                        }
                    }
                }
            } else {
                const lThighFwd = Math.max(0, -(this.mappedBones.LeftUpperLeg?.rotation.x || 0));
                const rThighFwd = Math.max(0, -(this.mappedBones.RightUpperLeg?.rotation.x || 0));
                for (let i = 0; i < this.skirtBones.front.length; i++) {
                    const b = this.skirtBones.front[i];
                    const isLeft = b.name.includes('_L_');
                    const thighFwd = isLeft ? lThighFwd : rThighFwd;
                    b.quaternion.copy(b.userData.restQuaternion);
                    if (b.name.includes('SkirtFront0')) {
                        // Smoothly release inverse leg compensation as thigh lifts high during sprint/jump/landing
                        const invWeight = Math.max(0, 0.66 - Math.min(thighFwd, 0.90) * 0.78);
                        _compQuat.identity().slerp(isLeft ? _invLLeg : _invRLeg, invWeight);
                        b.quaternion.premultiply(_compQuat);
                        // Extra proactive forward clearance for high knees (sprint, jump apex tuck, landing squash)
                        if (thighFwd > 0.34) {
                            b.rotateX(-(thighFwd - 0.34) * 0.32);
                        }
                        b.rotateZ(isLeft ? -0.04 : 0.04);
                    } else if (b.name.includes('SkirtFront1')) {
                        if (thighFwd > 0.42) {
                            b.rotateX(-(thighFwd - 0.42) * 0.22);
                        }
                        b.rotateZ(isLeft ? -0.03 : 0.03);
                    }
                }
            }
        }

        // 3. SkirtSide: Pull forward along thighs and hug inward to drape naturally along seat
        if (this.skirtBones.side.length > 0) {
            if (isSitting) {
                const sZ1 = isFloorMat ? -0.06 : (isHighStool ? 0.22 : 0.30);
                const sX1 = isFloorMat ? -0.25 : (isHighStool ? 0.10 : 0.15);
                const sZ2 = isFloorMat ? -0.04 : (isHighStool ? 0.18 : 0.24);
                const sX2 = isFloorMat ? -0.20 : (isHighStool ? 0.08 : 0.10);

                for (let i = 0; i < this.skirtBones.side.length; i++) {
                    const b = this.skirtBones.side[i];
                    if (b.userData.drapeOrigin) {
                        const fold = onChair ? (isHighStool ? .42 : .35) : .60;
                        b.scale.y = b.userData.drapeScale * (supported ? fold : 1);
                    }
                    const isLeft = b.name.includes('_L_');
                    b.quaternion.copy(b.userData.restQuaternion);
                    if (b.name.includes('SkirtSide1')) {
                        b.rotateZ(isFloorMat ? (isLeft ? sZ1 : -sZ1) : (isLeft ? -sZ1 : sZ1));
                        b.rotateX(sX1);
                    } else if (b.name.includes('SkirtSide2') && !b.name.includes('end')) {
                        b.rotateZ(isFloorMat ? (isLeft ? sZ2 : -sZ2) : (isLeft ? -sZ2 : sZ2));
                        b.rotateX(sX2);
                    }
                }
            } else {
                for (let i = 0; i < this.skirtBones.side.length; i++) {
                    const b = this.skirtBones.side[i];
                    if (released && b.userData.drapeOrigin) b.scale.y = b.userData.drapeScale;
                    const isLeft = b.name.includes('_L_');
                    b.quaternion.copy(b.userData.restQuaternion);
                    // Gentle inward adduction: reduces outward bell-tent puff for an elegant tailored silhouette
                    if (b.name.includes('SkirtSide1')) {
                        b.rotateZ(isLeft ? 0.08 : -0.08);
                    } else if (b.name.includes('SkirtSide2') && !b.name.includes('end')) {
                        b.rotateZ(isLeft ? 0.06 : -0.06);
                    }
                }
            }
        }
    }

    /**
     * Fixed-Timestep Spring Physics Sub-step (Semi-Implicit Symplectic Euler)
     * Hierarchical per-bone depth-tiered hair/ribbon chains + skirt cloth dynamics.
     * Guaranteed multi-Hz determinism (30 / 60 / 120 / 144 FPS) and zero-explosion stability.
     */
    stepSpringPhysicsFixed(dt, lodOptions = {}) {
        this.physicsTime += dt;
        const speed = this.speedNorm;
        const speedAccel = THREE.MathUtils.clamp((speed - this.prevPhysicsSpeed) / dt, -8.0, 8.0);
        this.prevPhysicsSpeed = speed;

        const cadence = THREE.MathUtils.lerp(8.2, 13.6, THREE.MathUtils.clamp((speed - 0.35) / 0.65, 0, 1));
        this.physicsGaitPhase = ((this.physicsGaitPhase || 0) + dt * cadence) % (Math.PI * 2);

        const windIntensity = Number.isFinite(lodOptions.windIntensity) ? THREE.MathUtils.clamp(lodOptions.windIntensity, 0, 3.0) : 1.0;

        // 1. Hierarchical Multi-Chain Hair & Ribbon Wave Physics (depth 0 -> 1 -> 2+ parent->child cascade)
        if (!lodOptions.skipHairSprings && this.hairNodes && this.hairNodes.length > 0) {
            const turnVel = THREE.MathUtils.clamp(this.turnVelocity || 0, -10.0, 10.0);
            const absTurn = Math.abs(turnVel);
            const isAirborne = this.jumpState === 'AIRBORNE';
            const jumpFloat = isAirborne ? THREE.MathUtils.clamp(-this.jumpVerticalVelocity * 0.044, -0.32, 0.32) : 0;
            const landingWaveBase = this.landingSpringTime < 0.55
                ? this.landingImpactIntensity * Math.exp(-this.landingSpringTime * 9.0) * 0.22
                : 0;

            for (let i = 0; i < this.hairNodes.length; i++) {
                const node = this.hairNodes[i];
                const d = node.depth;
                const depthScale = node.isBangs ? (0.42 + d * 0.14) : (0.78 + Math.min(d, 4) * 0.16);
                const ribbonBoost = node.isRibbon ? 1.24 : 1.0;

                // Traveling wind wave cascading down scalp -> mid -> tips with gentle gust swell
                const windPhase = this.physicsTime * 2.15 - d * 0.62 + node.chainPhase;
                const gustSwell = 0.78 + 0.22 * Math.sin(this.physicsTime * 0.58 + node.chainPhase * 0.5);
                const windPitch = (Math.sin(windPhase) * 0.048 + Math.cos(windPhase * 1.73 + node.chainPhase) * 0.024)
                    * windIntensity * gustSwell * depthScale * ribbonBoost;
                const windRoll = (Math.sin(windPhase * 1.29 + 0.8) * 0.040 + Math.cos(windPhase * 2.12) * 0.016)
                    * windIntensity * gustSwell * depthScale * ribbonBoost;

                // Linear velocity drag + deceleration/acceleration forward-whip impulse
                const motionInertia = -(speed * (node.isBangs ? 0.09 : 0.23) + speedAccel * 0.014) * depthScale;

                // Phase-lagged vertical gait bounce traveling down the hair shaft
                const bounce = Math.sin(this.physicsGaitPhase * 2.0 - d * 0.52) * (0.026 * speed) * (node.isBangs ? 0.42 : 1.0);

                // Vertical jump float & damped landing wave impulse
                const landingImpulse = landingWaveBase > 0.0005
                    ? landingWaveBase * Math.cos(this.landingSpringTime * 11.0 - d * 0.45) * (node.isBangs ? 0.5 : 1.0)
                    : 0;
                const verticalPitch = (jumpFloat + landingImpulse) * (node.isBangs ? 0.45 : 1.0);

                // Centrifugal yaw whip from turning: lateral whip + subtle outward flare
                const yawWhipRoll = THREE.MathUtils.clamp(-turnVel * (0.042 + d * 0.022), -0.42, 0.42) * (node.isBangs ? 0.45 : 1.0) * ribbonBoost;
                const centrifugalFlarePitch = -Math.min(0.16, absTurn * 0.020) * (node.isBangs ? 0.2 : 1.0);
                const centrifugalFlareRoll = node.lateralSign * Math.min(0.12, absTurn * 0.016) * (node.isBangs ? 0.35 : 1.0);

                // Inherit lagged parent motion so long hair flows like animated silk
                const parentPitch = node.parentNode ? node.parentNode.angleX * node.parentFollow : 0;
                const parentRoll = node.parentNode ? node.parentNode.angleZ * node.parentFollow : 0;

                const targetPitch = THREE.MathUtils.clamp(
                    motionInertia + windPitch + bounce + verticalPitch + centrifugalFlarePitch + parentPitch,
                    -node.maxAngle,
                    node.maxAngle
                );
                const targetRoll = THREE.MathUtils.clamp(
                    windRoll + yawWhipRoll + centrifugalFlareRoll + parentRoll,
                    -node.maxAngle,
                    node.maxAngle
                );

                // Semi-implicit Euler spring integration with velocity & angle clamps
                node.velX = THREE.MathUtils.clamp(
                    node.velX + ((targetPitch - node.angleX) * node.stiffness - node.velX * node.damping) * dt,
                    -4.5, 4.5
                );
                node.angleX = THREE.MathUtils.clamp(node.angleX + node.velX * dt, -node.maxAngle, node.maxAngle);

                node.velZ = THREE.MathUtils.clamp(
                    node.velZ + ((targetRoll - node.angleZ) * node.stiffness - node.velZ * node.damping) * dt,
                    -4.5, 4.5
                );
                node.angleZ = THREE.MathUtils.clamp(node.angleZ + node.velZ * dt, -node.maxAngle, node.maxAngle);

                // Retain per-bone telemetry on userData
                const data = node.bone.userData;
                data.springAngle = node.angleX;
                data.springVel = node.velX;
                data.springRoll = node.angleZ;
                data.springRollVel = node.velZ;
            }
        }

        const landing = this.landingImpactIntensity * Math.exp(-this.landingSpringTime * 12) * 0.085;
        _thighClearanceScratch.left = Math.max(0, -(this.mappedBones.LeftUpperLeg?.rotation.x || 0));
        _thighClearanceScratch.right = Math.max(0, -(this.mappedBones.RightUpperLeg?.rotation.x || 0));
        this.skirtCloth?.step(
            dt,
            this.secondaryMotion,
            this.mappedBones.Hips?.rotation,
            this.isSeated,
            landing,
            this.physicsTime,
            windIntensity,
            _thighClearanceScratch
        );
    }

    solveSecondaryMotion(delta, lodOptions = {}) {
        const pWeight = lodOptions.physicsWeight !== undefined ? lodOptions.physicsWeight : (lodOptions.skipHairSprings ? 0.0 : 1.0);

        // System-level Early-Exit CPU Culling: When distant (physicsWeight <= 0.001), skip all math
        if (pWeight <= 0.001) {
            if (!this.isSecondaryResetToRest) {
                if (this.hairNodes) {
                    for (let i = 0; i < this.hairNodes.length; i++) {
                        const node = this.hairNodes[i];
                        node.angleX = node.velX = node.angleZ = node.velZ = 0;
                        node.bone.userData.springAngle = 0;
                        node.bone.userData.springVel = 0;
                        node.bone.userData.springRoll = 0;
                        node.bone.userData.springRollVel = 0;
                        node.bone.quaternion.copy(node.bone.userData.restQuaternion);
                    }
                }
                this.skirtCloth?.reset();
                this.isSecondaryResetToRest = true;
            }
            return;
        }
        this.isSecondaryResetToRest = false;

        // Accumulator Loop with anti-death-spiral clamping (Argon Task #2)
        const clampedDelta = delta > MAX_PHYSICS_DELTA ? MAX_PHYSICS_DELTA : delta;
        this.physicsAccumulator = (this.physicsAccumulator || 0) + clampedDelta;
        while (this.physicsAccumulator >= FIXED_PHYSICS_DT) {
            this.stepSpringPhysicsFixed(FIXED_PHYSICS_DT, lodOptions);
            this.physicsAccumulator -= FIXED_PHYSICS_DT;
        }

        // Apply per-bone hierarchical pitch & roll quaternion (zero-allocation)
        if (this.hairNodes && this.hairNodes.length > 0) {
            for (let i = 0; i < this.hairNodes.length; i++) {
                const node = this.hairNodes[i];
                const b = node.bone;
                hairDelta.setFromEuler(hairAngles.set(node.angleX * pWeight, 0, node.angleZ * pWeight, 'XYZ'));
                b.quaternion.multiplyQuaternions(b.userData.restQuaternion, hairDelta);
            }
        }

        this.skirtCloth?.apply(pWeight);
    }

    solveLocomotion(delta, targets, weight = 1, travelDistance, groundHeight, speed = this.speedNorm, pivotWeight = 0) {
        const run = THREE.MathUtils.smoothstep(speed, 0.45, 1);
        const walk = Math.min(1, speed / 0.45);
        const turnStride = Math.max(0.73, 1 - Math.abs(this.turnVelocity) * 0.055);
        const stride = Math.sqrt(weight) * (0.48 + walk * 0.52);
        // Keep the distance traversed in stance equal to the ankle sweep.
        // At full walk this gives 180 steps/min, with shorter steps on turns.
        const cycleDistance = THREE.MathUtils.lerp(0.71 + walk * 0.72, 3.32, run) * turnStride;
        const fallbackSpeed = speed <= 0.45 ? WALK_SPEED * walk : WALK_SPEED + (SPRINT_SPEED - WALK_SPEED) * run;
        const distance = travelDistance ?? fallbackSpeed * delta;
        const previousPhase = this.gaitPhase;
        const isGrounded = this.jumpState === 'GROUNDED' || this.jumpState === 'LANDING';
        if (isGrounded) this.gaitPhase = (previousPhase + distance / cycleDistance * STEP_CYCLE) % STEP_CYCLE;
        const p = this.gaitPhase;

        if (isGrounded && speed > 0.12 && distance > 0 && this.onFootPlant &&
            (this.jumpState !== 'LANDING' || this.landingSpringTime > 0.09)) {
            if (p < previousPhase) this.onFootPlant('left', run > 0.45);
            else if (previousPhase < Math.PI && p >= Math.PI) this.onFootPlant('right', run > 0.45);
        }

        const root = groundHeight && this.jumpState === 'GROUNDED' ? this.model.parent : null;
        const slopeLean = root ? THREE.MathUtils.clamp((groundHeight(
            root.position.x + Math.sin(root.rotation.y) * 0.55,
            root.position.z + Math.cos(root.rotation.y) * 0.55
        ) - root.position.y) * 0.19, -0.045, 0.085) : 0;
        const lean = (0.038 + run * 0.14 + slopeLean) * stride;
        const yaw = Math.cos(p - 0.24) * (0.061 + run * 0.031) * stride;
        const roll = Math.sin(p - 0.19) * (0.027 - run * 0.006) * stride;

        // Smoothly damped cornering banking & natural head/neck look-ahead into turns
        const rawBank = THREE.MathUtils.clamp(-this.turnVelocity * (0.040 + run * 0.022), -0.16, 0.16) * stride;
        this.smoothedBank = THREE.MathUtils.damp(this.smoothedBank, rawBank, 10.0, delta);
        const bank = this.smoothedBank;

        const rawLookAhead = THREE.MathUtils.clamp(this.turnVelocity * (0.075 + run * 0.025), -0.26, 0.26) * (0.35 + 0.65 * stride);
        this.smoothedLookAhead = THREE.MathUtils.damp(this.smoothedLookAhead, rawLookAhead, 9.5, delta);
        const lookAhead = this.smoothedLookAhead;

        const legLength = (this.leftThigh + this.leftShin + this.rightThigh + this.rightShin) * 0.5;
        const stance = THREE.MathUtils.lerp(0.58, 0.39, run);
        this.gaitStance = stance;
        const modelScale = Math.abs(this.model.scale.y) || 1;
        const reach = Math.min(legLength * 0.62, cycleDistance * stance * 0.5 / modelScale) * Math.sqrt(weight) * (1 - pivotWeight * 0.66);
        // Lower the hips at contact so the planted leg can extend without lifting the shoe.
        const reachDrop = legLength - Math.sqrt(legLength * legLength - reach * reach);
        const hipHeight = -reachDrop * (0.54 + 0.46 * Math.cos(p - .09) ** 2) - legLength * 0.015 * stride;
        const hipPitch = lean * 0.24;
        targets.Hips = {
            x: hipPitch, y: yaw, z: roll + bank * 0.38,
            posY: this.restHipsY + hipHeight,
            posX: this.restHipsX + Math.sin(p - 0.35) * stride * (0.020 - run * 0.008)
        };
        targets.Spine = { x: lean * 0.46, y: -yaw * 0.28, z: -roll * 0.52 + bank * 0.38 };
        targets.Chest = { x: lean * 0.30, y: -yaw * 0.72, z: -roll * 0.30 + bank * 0.35 };
        targets.UpperChest = { x: lean * 0.14, y: lookAhead * 0.12, z: bank * 0.14 };
        targets.Neck = { x: -lean * 0.26, y: lookAhead * 0.35, z: -bank * 0.14 };
        targets.Head = { x: -lean * 0.72, y: yaw * 0.21 + lookAhead * 0.65, z: -bank * 0.44 };

        const cycle = p / STEP_CYCLE;
        solveStrideLeg(targets, 'Left', cycle, stance, reach, stride, run, hipHeight, this.leftThigh, this.leftShin,
            root, groundHeight, this.mappedBones.LeftUpperLeg?.position.x ?? 0.06, modelScale);
        solveStrideLeg(targets, 'Right', (cycle + 0.5) % 1, stance, reach, stride, run, hipHeight, this.rightThigh, this.rightShin,
            root, groundHeight, this.mappedBones.RightUpperLeg?.position.x ?? -0.06, modelScale);

        // The arms counter the legs, with elbow bend and forward reach increasing into a run.
        const leftSwing = Math.cos(p - 0.24) + .065 * Math.sin(p * 2 - .21);
        const armSwing = (0.31 + run * 0.23) * stride;
        const elbow = (0.24 + run * 0.62) * stride;
        const shoulderTwist = leftSwing * (0.032 + run * 0.052) * stride;
        const armsDown = 1.395 - run * 0.06 - .045 * leftSwing ** 2;
        const armArc = Math.sin(p - .32) * .065 * stride;
        targets.LeftShoulder = { x: 0, y: shoulderTwist, z: -0.016 * stride };
        targets.RightShoulder = { x: 0, y: -shoulderTwist, z: 0.016 * stride };
        const armSet = -0.045 - run * 0.12;
        targets.LeftUpperArm = { x: leftSwing * armSwing + armSet, y: 0.035 + armArc, z: -armsDown };
        targets.RightUpperArm = { x: -leftSwing * armSwing + armSet, y: -0.035 + armArc, z: armsDown };
        const elbowSwing = Math.cos(p - 0.48) * (0.09 + run * 0.18) * stride;
        targets.LeftLowerArm = { x: -0.03, y: -elbow + elbowSwing, z: 0 };
        targets.RightLowerArm = { x: -0.03, y: elbow + elbowSwing, z: 0 };
        const wristSwing = Math.cos(p - 0.73) * (0.04 + run * 0.046) * stride;
        targets.LeftHand = { x: wristSwing, y: 0, z: -0.034 };
        targets.RightHand = { x: -wristSwing, y: 0, z: 0.034 };
    }

}

// Sagittal two-bone IK. Sweep the stance foot back at a steady rate and arc the swing foot forward.
function solveStrideLeg(targets, side, phase, stance, reach, stride, run, hipHeight, thigh, shin,
    root, groundHeight, lateral, scale) {
    const legLength = thigh + shin;
    const swing = phase > stance;
    const t = swing ? (phase - stance) / (1 - stance) : phase / stance;
    const smooth = t * t * (3 - 2 * t);
    // Match the stance speed at lift-off and touchdown to avoid snapping the ankle.
    const tangent = -2 * (1 - stance) / stance;
    const swingCurve = 2 * smooth - 1 + tangent * t * (1 - t) * (1 - 2 * t);
    const forward = (swing ? swingCurve : 1 - 2 * t) * reach;
    const clearance = swing ? Math.sin(t * Math.PI) ** 1.35 * legLength * (0.088 + run * 0.16) * stride : 0;
    const heel = 0.17 - run * 0.035;
    const push = 0.29 + run * 0.14;
    const pitch = swing
        ? THREE.MathUtils.lerp(push, -heel, smooth)
        : -heel * Math.max(0, 1 - t * 5) ** 2 + push * Math.max(0, (t - 0.64) / 0.36) ** 2;

    let terrainLift = 0;
    if (root) {
        const sine = Math.sin(root.rotation.y);
        const cosine = Math.cos(root.rotation.y);
        const x = root.position.x + (lateral * cosine + forward * sine) * scale;
        const z = root.position.z + (forward * cosine - lateral * sine) * scale;
        terrainLift = THREE.MathUtils.clamp(groundHeight(x, z) - root.position.y, -0.15, 0.18) / scale;
    }
    const rollAngle = pitch * stride;
    const rockerLift = Math.abs(Math.sin(rollAngle)) * legLength * (rollAngle < 0 ? 0.075 : 0.15);
    const ankleLift = clearance + rockerLift + terrainLift;
    const down = legLength * 0.992 + hipHeight - ankleLift;
    const length = THREE.MathUtils.clamp(Math.hypot(forward, down), Math.abs(thigh - shin) + 0.001, legLength - 0.001);
    const cosine = THREE.MathUtils.clamp((thigh * thigh + length * length - shin * shin) / (2 * thigh * length), -1, 1);
    const kneeCosine = THREE.MathUtils.clamp((thigh * thigh + shin * shin - length * length) / (2 * thigh * shin), -1, 1);
    const knee = Math.PI - Math.acos(kneeCosine);
    const upper = -Math.atan2(forward, down) - Math.acos(cosine) - targets.Hips.x;
    targets[side + 'UpperLeg'] = { x: upper, y: 0, z: -targets.Hips.z * 0.55 };
    targets[side + 'LowerLeg'] = { x: knee, y: 0, z: 0 };
    targets[side + 'Foot'] = { x: rollAngle - (upper + knee + targets.Hips.x), y: 0, z: 0 };
}

if (typeof window !== 'undefined') {
    window.AvatarRetargeter = AvatarRetargeter;
    window.AvatarFaceRig = AvatarFaceRig;
}
