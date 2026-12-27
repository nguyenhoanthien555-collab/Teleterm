/**
 * ANIMATION LIBRARY — REUSABLE SEMANTIC PROCEDURAL ANIMATIONS & POSES
 * Implements Section 27, 28, 30, and 31 of TeleTerm Living Open World Master Spec v3.
 * Pure procedural biomechanical solvers targeting semantic bones.
 */

export class AnimationLibrary {
    /**
     * IDLE: Natural asymmetrical respiration (cascaded chest -> upper chest -> shoulders -> arms),
     * 7-9s organic hip weight-shift sway, and occasional subtle scenic glances.
     */
    static solveIdle(time, targets, restHipsY = 0.75) {
        // 1. Cascaded Asymmetrical Organic Respiration (38% inhale, 62% relaxed exhale)
        const evalBreath = (t) => {
            const cycle = ((t * 0.26) % 1.0 + 1.0) % 1.0;
            if (cycle < 0.38) {
                const p = cycle / 0.38;
                const s = Math.sin(p * Math.PI * 0.5);
                return s * s;
            }
            const p = (cycle - 0.38) / 0.62;
            const c = Math.cos(p * Math.PI * 0.5);
            return c * c;
        };
        const breathCore = evalBreath(time);
        const breathUpper = evalBreath(time - 0.14);
        const breathShoulders = evalBreath(time - 0.26);
        const breathArms = evalBreath(time - 0.38);

        const breathChest = breathCore * 0.025;
        const breathUpperChest = breathUpper * 0.028;
        const breathShoulder = breathShoulders * 0.018;
        const breathArmLag = breathArms * 0.015;

        // 2. Gentle 8.2s Weight-Shift Micro-Cycle (lingers organically on left/right stance foot)
        const shiftWave = Math.sin(time * 0.766); // ~8.2s full period (within 7-9s range)
        const shiftSecondary = Math.sin(time * 0.383 + 0.7) * 0.18;
        const weightShift = Math.tanh((shiftWave + shiftSecondary) * 1.9) * 0.027;
        const hipRoll = -weightShift * 1.85;
        const spineCounterRoll = weightShift * 1.25;

        // 3. Occasional subtle scenic glance (slow natural curiosity with gentle hold)
        const glanceRaw = Math.sin(time * 0.34) * 0.65 + Math.sin(time * 0.19 + 1.4) * 0.35;
        const glanceYaw = Math.tanh(glanceRaw * 1.7) * 0.095 + Math.sin(time * 0.62) * 0.018;
        const glancePitch = Math.sin(time * 0.27 + 0.5) * 0.028;

        targets.Hips = {
            x: 0.01,
            y: weightShift * 0.48,
            z: hipRoll,
            posY: restHipsY - 0.009 + breathCore * 0.006,
            posX: weightShift
        };

        targets.Spine = { x: breathChest * 0.32, y: -weightShift * 0.32, z: spineCounterRoll };
        targets.Chest = { x: breathChest * 0.72, y: glanceYaw * 0.08, z: spineCounterRoll * 0.52 };
        targets.UpperChest = { x: breathUpperChest, y: glanceYaw * 0.10, z: spineCounterRoll * 0.18 };
        targets.Neck = {
            x: -breathUpperChest * 0.18 + glancePitch * 0.35,
            y: glanceYaw * 0.34,
            z: -spineCounterRoll * 0.18
        };
        targets.Head = {
            x: -0.035 - breathUpperChest * 0.22 + glancePitch * 0.65,
            y: glanceYaw * 0.66,
            z: -spineCounterRoll * 0.38 + glanceYaw * 0.09
        };

        // Shoulders rise subtly on inhale, relax on exhale (phase-cascaded)
        targets.LeftShoulder = { x: 0, y: breathShoulder * 0.18, z: -breathShoulder };
        targets.RightShoulder = { x: 0, y: -breathShoulder * 0.18, z: breathShoulder };

        // Subtle stance leg vs free leg relaxation during weight shift
        const kneeFlexL = 0.06 + Math.max(0, -weightShift * 2.6);
        const kneeFlexR = 0.06 + Math.max(0, weightShift * 2.6);
        const nz = (v) => (v === 0 ? 0 : v);
        targets.LeftUpperLeg = { x: nz(-kneeFlexL * 0.5), y: 0, z: nz(-hipRoll * 0.4) };
        targets.RightUpperLeg = { x: nz(-kneeFlexR * 0.5), y: 0, z: nz(-hipRoll * 0.4) };
        targets.LeftLowerLeg = { x: nz(kneeFlexL), y: 0, z: 0 };
        targets.RightLowerLeg = { x: nz(kneeFlexR), y: 0, z: 0 };
        targets.LeftFoot = { x: nz(-kneeFlexL * 0.3), y: 0, z: 0 };
        targets.RightFoot = { x: nz(-kneeFlexR * 0.3), y: 0, z: 0 };

        // Naturally hanging arms with cascaded breath lag and gentle weight-shift sway
        targets.LeftUpperArm = { x: -0.11 + weightShift * 1.1, y: 0.05, z: -1.42 - breathShoulder * 0.55 - breathArmLag * 0.4 };
        targets.RightUpperArm = { x: -0.06 - weightShift * 1.1, y: -0.035, z: 1.39 + breathShoulder * 0.55 + breathArmLag * 0.4 };
        targets.LeftLowerArm = { x: -0.04, y: -0.23 - breathArmLag * 0.9, z: 0.035 + weightShift * 0.25 };
        targets.RightLowerArm = { x: -0.07, y: 0.18 + breathArmLag * 0.9, z: -0.03 + weightShift * 0.25 };
        targets.LeftHand = { x: -0.02 + breathArmLag * 0.35, y: 0, z: -0.02 - breathArmLag * 0.25 };
        targets.RightHand = { x: -0.02 + breathArmLag * 0.35, y: 0, z: 0.02 + breathArmLag * 0.25 };
    }

    /**
     * PRAY (Gassho): Reverent shrine prayer with hands clasped gently at sternum height,
     * tucked elbows, serene spinal/head bow, and calm slow breathing.
     */
    static solvePray(time, targets, restHipsY = 0.75) {
        // Gentle entry blend over first 0.35s, then serene slow ~5.5s breathing
        const settle = Math.max(0, Math.min(1, time / 0.35));
        const ease = settle * settle * (3 - 2 * settle);
        const breath = Math.sin(time * 1.14) * 0.5 + 0.5; // 0..1 calm ~5.5s cycle
        const breathLift = breath * 0.018;
        const microSway = Math.sin(time * 0.57) * 0.006;

        targets.Hips = {
            x: 0.015 * ease,
            y: 0,
            z: microSway * 0.5,
            posY: restHipsY - 0.010 * ease + breath * 0.004,
            posX: 0
        };

        // Slight reverent bow of upper spine, neck, and head
        targets.Spine = { x: 0.055 * ease + breathLift * 0.25, y: 0, z: -microSway * 0.4 };
        targets.Chest = { x: 0.065 * ease + breathLift * 0.65, y: 0, z: 0 };
        targets.UpperChest = { x: 0.045 * ease + breathLift, y: 0, z: 0 };
        targets.Neck = { x: 0.075 * ease - breathLift * 0.15, y: 0, z: 0 };
        targets.Head = { x: 0.165 * ease - breathLift * 0.2, y: 0, z: microSway * 0.4 };

        targets.LeftShoulder = { x: 0.04 * ease, y: 0.10 * ease, z: -0.025 * ease - breathLift * 0.4 };
        targets.RightShoulder = { x: 0.04 * ease, y: -0.10 * ease, z: 0.025 * ease + breathLift * 0.4 };

        // Calm grounded stance with gentle symmetrical knee ease
        targets.LeftUpperLeg = { x: -0.03, y: 0, z: -0.015 };
        targets.RightUpperLeg = { x: -0.03, y: 0, z: 0.015 };
        targets.LeftLowerLeg = { x: 0.06, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0.06, y: 0, z: 0 };
        targets.LeftFoot = { x: -0.03, y: 0, z: 0 };
        targets.RightFoot = { x: -0.03, y: 0, z: 0 };

        // Gassho clasp: upper arms tucked softly forward-inward, forearms meeting at sternum centerline
        const handBreath = breathLift * 0.55;
        targets.LeftUpperArm = { x: -0.58 * ease - handBreath, y: 0.34 * ease, z: -1.10 + 0.14 * ease };
        targets.RightUpperArm = { x: -0.58 * ease - handBreath, y: -0.34 * ease, z: 1.10 - 0.14 * ease };
        targets.LeftLowerArm = { x: -0.26 * ease, y: -1.42 * ease, z: 0.52 * ease + handBreath * 0.4 };
        targets.RightLowerArm = { x: -0.26 * ease, y: 1.42 * ease, z: -0.52 * ease - handBreath * 0.4 };
        // Palms upright together at chest height
        targets.LeftHand = { x: 0.22 * ease, y: 0.28 * ease, z: -0.34 * ease };
        targets.RightHand = { x: 0.22 * ease, y: -0.28 * ease, z: 0.34 * ease };
    }

    /**
     * FISHING: Expressive multi-state angling overlay (CASTING, WAITING/FLOATING/NIBBLE, BITE, REELING)
     * Layers natural torso bracing, shoulder wind-up/whip, and circular reel cranking onto grounded pose.
     */
    static solveFishing(state, stateTime, time, targets, restHipsY = 0.75) {
        const mode = String(state || 'WAITING').toUpperCase();
        const breath = Math.sin(time * 1.9) * 0.014;
        const sway = Math.sin(time * 1.15) * 0.012;

        if (mode === 'CASTING') {
            // 3-phase cast arc: wind-up (0..0.20s) -> whip forward (0.20..0.44s) -> follow-through (0.44s+)
            const t = Math.max(0, stateTime);
            let windUp = 0;
            let whip = 0;
            let follow = 0;
            if (t < 0.20) {
                const p = t / 0.20;
                windUp = p * p * (3 - 2 * p);
            } else if (t < 0.44) {
                const p = (t - 0.20) / 0.24;
                const s = p * p * (3 - 2 * p);
                windUp = 1 - s;
                whip = s;
            } else {
                const p = Math.min(1, (t - 0.44) / 0.28);
                const settle = 1 - Math.exp(-p * 6.0) * Math.cos(p * Math.PI * 1.5);
                whip = 1 - p * 0.35;
                follow = settle;
            }

            if (targets.Hips) {
                targets.Hips.y = (targets.Hips.y || 0) - 0.14 * windUp + 0.12 * whip;
                targets.Hips.x = (targets.Hips.x || 0) - 0.05 * windUp + 0.07 * whip;
                targets.Hips.posY = (targets.Hips.posY ?? restHipsY) - 0.014 * windUp - 0.008 * whip;
            }
            targets.Spine = { x: -0.09 * windUp + 0.12 * whip + 0.03 * follow, y: -0.18 * windUp + 0.14 * whip, z: -0.04 * windUp };
            targets.Chest = { x: -0.08 * windUp + 0.10 * whip, y: -0.16 * windUp + 0.12 * whip, z: 0 };
            targets.UpperChest = { x: -0.04 * windUp + 0.05 * whip + breath, y: 0, z: 0 };
            targets.Head = { x: -0.08 * windUp + 0.04 * whip, y: 0.10 * windUp - 0.06 * whip, z: 0 };

            // Right arm winds back overhead, then whips briskly forward through the cast arc
            targets.RightShoulder = { x: -0.08 * windUp + 0.06 * whip, y: -0.12 * windUp + 0.10 * whip, z: 0.06 * windUp };
            targets.RightUpperArm = {
                x: THREE_LERP(-0.24, -1.32, windUp) + 0.56 * whip - 0.10 * follow,
                y: THREE_LERP(0.18, -0.22, windUp) + 0.32 * whip,
                z: THREE_LERP(1.18, 1.48, windUp) - 0.26 * whip
            };
            targets.RightLowerArm = {
                x: -0.18 - 0.22 * windUp + 0.14 * whip,
                y: THREE_LERP(1.18, 1.65, windUp) - 0.72 * whip + 0.24 * follow,
                z: -0.18 - 0.16 * windUp + 0.12 * whip
            };
            targets.RightHand = {
                x: -0.28 * windUp + 0.42 * whip - 0.12 * follow,
                y: -0.12,
                z: 0.12
            };

            // Left arm counter-balances naturally
            targets.LeftUpperArm = { x: -0.18 + 0.16 * windUp - 0.14 * whip, y: 0.12, z: -1.24 - 0.10 * windUp };
            targets.LeftLowerArm = { x: -0.08, y: -0.42 - 0.24 * windUp + 0.18 * whip, z: 0.12 };
            targets.LeftHand = { x: 0.04, y: 0, z: -0.04 };
            return;
        }

        if (mode === 'BITE') {
            // Tense lean-back & upward rod-set tug with both shoulders engaged
            const tugPulse = Math.sin(time * 16.0) * 0.045;
            const setEase = Math.min(1, stateTime / 0.16);
            const s = setEase * setEase * (3 - 2 * setEase);

            if (targets.Hips) {
                targets.Hips.x = -0.06 * s;
                targets.Hips.y = -0.08 * s;
                targets.Hips.posY = (targets.Hips.posY ?? restHipsY) - 0.028 * s;
            }
            targets.Spine = { x: -0.14 * s + tugPulse * 0.25, y: -0.06 * s, z: -0.03 * s };
            targets.Chest = { x: -0.10 * s + tugPulse * 0.35, y: -0.04 * s, z: -0.02 * s };
            targets.UpperChest = { x: -0.05 * s, y: 0, z: 0 };
            targets.Head = { x: 0.08 * s, y: 0.05 * s, z: 0.02 };

            // Both shoulders engaged upward & back for the strike set
            targets.RightShoulder = { x: -0.06 * s, y: -0.10 * s, z: 0.09 * s };
            targets.LeftShoulder = { x: -0.04 * s, y: 0.08 * s, z: -0.06 * s };

            targets.RightUpperArm = { x: -0.78 * s + tugPulse, y: 0.16, z: 1.06 + tugPulse * 0.4 };
            targets.RightLowerArm = { x: -0.26 + tugPulse * 0.6, y: 1.44 + tugPulse, z: -0.18 };
            targets.RightHand = { x: -0.24 + tugPulse * 0.8, y: -0.14, z: 0.14 };

            // Left arm rises to brace & grip the rod handle
            targets.LeftUpperArm = { x: -0.52 * s + tugPulse * 0.5, y: 0.34 * s, z: -1.04 };
            targets.LeftLowerArm = { x: -0.24, y: -1.16 * s, z: 0.36 * s };
            targets.LeftHand = { x: 0.10, y: 0.15, z: -0.10 };
            return;
        }

        if (mode === 'REELING') {
            // Braced lean-back stance while right hand performs a smooth circular cranking motion
            const crankAngle = time * 11.5;
            const crankSin = Math.sin(crankAngle);
            const crankCos = Math.cos(crankAngle);
            const pullWave = Math.sin(time * 3.8) * 0.03;

            if (targets.Hips) {
                targets.Hips.x = -0.045;
                targets.Hips.y = -0.06 + crankCos * 0.015;
                targets.Hips.posY = (targets.Hips.posY ?? restHipsY) - 0.022 + pullWave * 0.08;
            }
            targets.Spine = { x: -0.11 + pullWave * 0.4, y: -0.05 + crankSin * 0.02, z: -0.025 };
            targets.Chest = { x: -0.08 + pullWave * 0.5, y: -0.04 + crankSin * 0.025, z: -0.02 };
            targets.UpperChest = { x: -0.03 + breath, y: 0, z: 0 };
            targets.Head = { x: 0.11, y: 0.04, z: crankCos * 0.018 };

            targets.RightShoulder = { x: -0.03 + crankSin * 0.03, y: -0.06, z: 0.05 + crankCos * 0.025 };
            targets.LeftShoulder = { x: -0.02, y: 0.07, z: -0.04 };

            // Circular cranking motion on right forearm & wrist while holding rod line taut
            targets.RightUpperArm = {
                x: -0.44 + crankSin * 0.11 + pullWave,
                y: 0.24 + crankCos * 0.08,
                z: 1.12 + crankCos * 0.07
            };
            targets.RightLowerArm = {
                x: -0.22 + crankCos * 0.18,
                y: 1.32 + crankSin * 0.24,
                z: -0.20 + crankCos * 0.14
            };
            targets.RightHand = {
                x: 0.06 + crankSin * 0.16,
                y: -0.16 + crankCos * 0.12,
                z: 0.12 + crankCos * 0.10
            };

            // Left hand steadies the rod fore-grip
            targets.LeftUpperArm = { x: -0.46 + pullWave * 0.5, y: 0.36, z: -1.06 };
            targets.LeftLowerArm = { x: -0.22, y: -1.18, z: 0.34 };
            targets.LeftHand = { x: 0.10, y: 0.14, z: -0.08 };
            return;
        }

        // WAITING / FLOATING / NIBBLE: Relaxed braced stance with calm breathing & optional nibble alert
        const nibble = mode === 'NIBBLE' ? Math.sin(time * 13.0) * 0.035 : 0;
        const alertLean = mode === 'NIBBLE' ? 0.05 : 0;

        if (targets.Hips) {
            targets.Hips.y = (targets.Hips.y || 0) - 0.05 + sway * 0.5;
            targets.Hips.posY = (targets.Hips.posY ?? restHipsY) - 0.012 + breath * 0.25;
        }
        targets.Spine = { x: 0.045 + alertLean + breath * 0.35, y: -0.04, z: sway * 0.5 };
        targets.Chest = { x: 0.035 + alertLean * 0.6 + breath * 0.7, y: -0.03, z: sway * 0.3 };
        targets.UpperChest = { x: 0.02 + breath, y: 0, z: 0 };
        targets.Head = { x: 0.10 + alertLean * 0.8 - breath * 0.2, y: 0.04 + Math.sin(time * 0.45) * 0.04, z: 0 };

        targets.RightUpperArm = { x: -0.24 + sway + nibble * 0.5, y: 0.22, z: 1.18 + breath * 0.5 };
        targets.RightLowerArm = { x: -0.18 + nibble * 0.6, y: 1.24 - sway * 0.5 + nibble, z: -0.20 };
        targets.RightHand = { x: 0.10 + nibble, y: -0.16, z: 0.12 };

        // Left arm relaxed, lightly poised near hip/reel
        targets.LeftUpperArm = { x: -0.22 - sway * 0.4, y: 0.18, z: -1.24 - breath * 0.4 };
        targets.LeftLowerArm = { x: -0.10, y: -0.58 - alertLean * 1.4, z: 0.18 };
        targets.LeftHand = { x: 0.05, y: 0.06, z: -0.05 };
    }

    /**
     * JUMP AIRBORNE: Continuous Hyperbolic Tangent Aerial Pose Solver
     * Implements continuous C1/C2 smooth aerial blending across vertical velocity spectrum vy in [-16, 6.5]
     * (Argon Biomechanics Spec #3 - eliminates discrete popping).
     */
    static solveJumpAirborne(verticalVelocity, targets, restHipsY = 0.75, airTime = 0, moveSpeed = 0, leadSide = 1) {
        const vy = verticalVelocity || 0;
        // Continuous mapping into [-1, 1] without derivative discontinuities
        const u = Math.tanh(vy / 3.5);
        const wRise = u > 0 ? (u * u) : 0;
        const wApex = 1.0 - (u * u);
        const wFall = u < 0 ? (u * u) : 0;

        const moving = Math.min(1, moveSpeed * 1.25);
        const airFlutter = Math.sin(airTime * 11) * 0.012 * wApex;

        // Continuous Torso Pitch: arched back slightly on upward thrust, neutral at apex, inclined forward on descent
        const torsoPitch = 0.015 + moving * 0.11 + 0.06 * wFall;
        const twist = leadSide * moving * (.065 * wRise + .105 * wApex);
        targets.Hips = { x: torsoPitch * 0.5, y: twist, z: -.28 * twist, posY: restHipsY };
        targets.Spine = { x: torsoPitch * 0.5, y: -.5 * twist, z: .15 * twist };
        targets.Chest = { x: torsoPitch * 0.3, y: -.9 * twist, z: .13 * twist };
        targets.UpperChest = { x: torsoPitch * 0.2, y: 0, z: 0 };
        // Head looks towards trajectory / landing target
        targets.Head = { x: (-0.06 * wRise) + (0.02 * wApex) + (0.16 * wFall), y: 0, z: 0 };
        targets.Neck = { x: 0.02, y: 0, z: 0 };

        // Continuous Organic Leg Motion:
        // Rise: Legs trail back with energetic toe thrust
        // Apex: Expressive anime tucked knees
        // Fall: Legs extend forward-downward preparing for impact cushion
        const leftUpperLegX  = (0.02 - 0.41 * moving) * wRise - (0.26 + moving * 0.47) * wApex - 0.12 * wFall;
        const rightUpperLegX = (0.10 + 0.15 * moving) * wRise - (0.18 - moving * 0.14) * wApex - 0.08 * wFall;
        const leftLowerLegX  = 0.27 * wRise + (0.52 + moving * 0.26) * wApex + 0.18 * wFall;
        const rightLowerLegX = (0.36 + moving * .23) * wRise + (0.49 + moving * 0.45) * wApex + 0.16 * wFall;
        const leftFootX      = -0.14 * wRise - 0.17 * wApex + 0.06 * wFall;
        const rightFootX     = -0.16 * wRise - 0.17 * wApex + 0.06 * wFall;

        const leftLeads = leadSide > 0;
        targets.LeftUpperLeg = { x: leftLeads ? leftUpperLegX : rightUpperLegX, y: 0.02, z: -0.08 };
        targets.RightUpperLeg = { x: leftLeads ? rightUpperLegX : leftUpperLegX, y: -0.02, z: 0.08 };
        targets.LeftLowerLeg = { x: leftLeads ? leftLowerLegX : rightLowerLegX, y: 0, z: 0 };
        targets.RightLowerLeg = { x: leftLeads ? rightLowerLegX : leftLowerLegX, y: 0, z: 0 };
        targets.LeftFoot = { x: leftLeads ? leftFootX : rightFootX, y: 0, z: 0 };
        targets.RightFoot = { x: leftLeads ? rightFootX : leftFootX, y: 0, z: 0 };

        // Continuous Arm Sweeping:
        // Rise: Swept upward & outward for momentum
        // Apex: Balanced wide mid-air wingspan
        // Fall: Lowering towards sides with gentle wrist drag
        const armPitch = -0.53 * wRise - 0.29 * wApex + 0.06 * wFall;
        const armSpread = 1.32 - 0.14 * wApex + airFlutter;
        const armLead = leadSide * moving * (0.46 * wRise + 0.39 * wApex + 0.09 * wFall);
        const elbowBend = 0.22 + 0.19 * wRise + 0.28 * wApex;
        targets.LeftUpperArm = { x: armPitch + armLead, y: 0.03, z: -armSpread };
        targets.RightUpperArm = { x: armPitch - armLead, y: -0.03, z: armSpread };
        targets.LeftLowerArm = { x: -0.11, y: -elbowBend + armLead * 0.2, z: 0.045 };
        targets.RightLowerArm = { x: -0.11, y: elbowBend + armLead * 0.2, z: -0.045 };
        targets.LeftHand = { x: 0.05 * wFall, y: 0, z: -0.05 * wRise };
        targets.RightHand = { x: 0.05 * wFall, y: 0, z: 0.05 * wRise };
    }

    /**
     * LANDING SQUASH: Biomechanical impact absorption solver
     * Pelvis compresses downward, knees flex, torso absorbs shock, then springs back.
     */
    static solveLandingSquash(squashFactor = 0.08, targets, restHipsY = 0.75) {
        const s = Math.max(0, Math.min(0.20, squashFactor));
        // Pelvis compression
        targets.Hips = { x: s * 1.5, y: 0, z: 0, posY: restHipsY - s * 1.2 };
        targets.Spine = { x: s * 2.2, y: 0, z: 0 }; // Torso pitches forward to absorb momentum
        targets.Chest = { x: s * 1.6, y: 0, z: 0 };
        targets.UpperChest = { x: s * 0.8, y: 0, z: 0 };
        targets.Head = { x: s * 1.0, y: 0, z: 0 };
        targets.Neck = { x: s * 0.4, y: 0, z: 0 };

        // Knees cushion shock with forward and slight outward flexion
        const kneeBend = s * 7.5;
        targets.LeftUpperLeg = { x: -kneeBend * 0.55, y: 0.02, z: -0.06 };
        targets.RightUpperLeg = { x: -kneeBend * 0.55, y: -0.02, z: 0.06 };
        targets.LeftLowerLeg = { x: kneeBend, y: 0, z: 0 };
        targets.RightLowerLeg = { x: kneeBend, y: 0, z: 0 };
        targets.LeftFoot = { x: -s * 1.5, y: 0, z: 0 }; // Feet flat on ground
        targets.RightFoot = { x: -s * 1.5, y: 0, z: 0 };

        // Arms drop forward-down to cushion impact
        targets.LeftUpperArm = { x: -0.25 - s * 1.5, y: 0.10, z: -1.30 };
        targets.RightUpperArm = { x: -0.25 - s * 1.5, y: -0.10, z: 1.30 };
        targets.LeftLowerArm = { x: -0.12 - s * 1.2, y: -0.30, z: 0.12 };
        targets.RightLowerArm = { x: -0.12 - s * 1.2, y: 0.30, z: -0.12 };
        targets.LeftHand = { x: 0.06, y: 0, z: 0 };
        targets.RightHand = { x: 0.06, y: 0, z: 0 };
    }

    /**
     * THINKING: Standing reflection pose with hand to chin and subtle pondering breath
     */
    static solveThinking(time, targets, restHipsY = 0.75) {
        const breath = Math.sin(time * 1.6) * 0.015;
        const ponder = Math.sin(time * 0.7) * 0.035;
        targets.Hips = { x: 0, y: ponder * 0.25, z: -ponder * 0.3, posY: restHipsY + breath * 0.15 };
        targets.Spine = { x: breath * 0.3, y: 0, z: ponder * 0.2 };
        targets.Chest = { x: breath * 0.7, y: 0, z: 0 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Head = { x: 0.02 + Math.sin(time * 1.1) * 0.02, y: -0.16 + ponder, z: 0.10 + ponder * 0.25 };
        targets.Neck = { x: 0, y: ponder * 0.3, z: 0.02 };

        targets.LeftUpperLeg = { x: 0, y: 0, z: 0 };
        targets.RightUpperLeg = { x: 0, y: 0, z: 0 };
        targets.LeftLowerLeg = { x: 0, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0, y: 0, z: 0 };
        targets.LeftFoot = { x: 0, y: 0, z: 0 };
        targets.RightFoot = { x: 0, y: 0, z: 0 };

        // Right hand to chin with gentle breath lift
        targets.RightUpperArm = { x: -1.15 - breath * 0.5, y: 0.10, z: 1.45 };
        targets.RightLowerArm = { x: -0.20, y: -0.30, z: 1.85 + breath * 0.4 };
        // Left arm resting at side with skirt clearance
        targets.LeftUpperArm = { x: -0.16, y: 0.08, z: -1.06 - breath * 0.3 };
        targets.LeftLowerArm = { x: -0.12, y: -0.24, z: 0.06 };
        targets.LeftHand = { x: -0.05, y: 0, z: -0.04 };
        targets.RightHand = { x: 0.04 * Math.sin(time * 1.6), y: 0, z: 0 };
    }

    /**
     * TYPING: Ergonomic standing typing at interactive holographic terminal console
     */
    static solveTyping(time, targets, restHipsY = 0.75) {
        const tapL = Math.sin(time * 11.0) * 0.035;
        const tapR = Math.cos(time * 13.0) * 0.035;
        const breath = Math.sin(time * 1.9) * 0.010;

        // Grounded standing legs (slight relaxed natural stance)
        targets.Hips = { x: 0.03, y: 0, z: 0, posY: restHipsY };
        targets.LeftUpperLeg = { x: 0, y: 0, z: -0.04 };
        targets.RightUpperLeg = { x: 0, y: 0, z: 0.04 };
        targets.LeftLowerLeg = { x: 0, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0, y: 0, z: 0 };
        targets.LeftFoot = { x: 0, y: 0, z: 0 };
        targets.RightFoot = { x: 0, y: 0, z: 0 };

        // Torso inclined slightly forward toward holographic console screen
        targets.Spine = { x: 0.06 + breath * 0.3, y: 0, z: 0 };
        targets.Chest = { x: 0.04 + breath * 0.6, y: 0, z: 0 };
        targets.UpperChest = { x: 0.02 + breath, y: 0, z: 0 };
        targets.Head = { x: 0.18, y: Math.sin(time * 1.4) * 0.03, z: 0 }; // Scanning console
        targets.Neck = { x: 0.03, y: 0, z: 0 };

        // Upper arms held close to ribcage, reaching slightly forward towards kiosk console (no flared T-pose)
        targets.LeftUpperArm = { x: -0.46, y: 0.12, z: -1.20 };
        targets.RightUpperArm = { x: -0.46, y: -0.12, z: 1.20 };
        // Forearms horizontal forward over console surface, reaching inward towards holographic keys
        targets.LeftLowerArm = { x: -0.18 + tapL, y: -0.76, z: 0.16 };
        targets.RightLowerArm = { x: -0.18 + tapR, y: 0.76, z: -0.16 };
        // Hands hovering over holographic keyboard with animated typing tap cycles
        targets.LeftHand = { x: 0.16 - tapL * 0.4, y: 0, z: -0.02 };
        targets.RightHand = { x: 0.16 - tapR * 0.4, y: 0, z: 0.02 };
    }

    /**
     * VIBING: Relaxed musical head and torso groove
     */
    static solveVibing(time, targets, restHipsY = 0.75) {
        const nod = Math.sin(time * 4.2) * 0.12;
        const sway = Math.sin(time * 2.1) * 0.05;
        const wristLag = Math.sin(time * 4.2 - 0.55) * 0.06;

        targets.Hips = { x: 0, y: sway * 0.5, z: sway * 0.4, posY: restHipsY + Math.abs(nod) * 0.01 };
        targets.Spine = { x: 0.02, y: sway, z: -sway * 0.3 };
        targets.Chest = { x: 0, y: sway, z: 0 };
        targets.UpperChest = { x: nod * 0.3, y: 0, z: 0 };
        targets.Head = { x: nod, y: sway * 0.8, z: -sway * 0.35 };

        targets.LeftUpperArm = { x: -0.16, y: 0.08, z: -1.08 + sway * 0.08 };
        targets.RightUpperArm = { x: -0.16, y: -0.08, z: 1.08 - sway * 0.08 };
        targets.LeftLowerArm = { x: -0.10, y: -0.28 + wristLag * 0.5, z: 0.05 };
        targets.RightLowerArm = { x: -0.10, y: 0.28 - wristLag * 0.5, z: -0.05 };
        targets.LeftHand = { x: wristLag, y: 0, z: -0.02 };
        targets.RightHand = { x: wristLag, y: 0, z: 0.02 };
    }

    /**
     * COFFEE: Holding coffee mug and taking occasional sips
     */
    static solveCoffee(time, targets, restHipsY = 0.75) {
        const sipCycle = (time * 0.4) % (Math.PI * 2);
        const isSipping = Math.sin(sipCycle) > 0.65;
        const sipBlend = Math.max(0, (Math.sin(sipCycle) - 0.65) / 0.35);
        const breath = Math.sin(time * 1.7) * 0.012;

        targets.Hips = { x: 0, y: 0, z: 0, posY: restHipsY + breath * 0.15 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Head = { x: isSipping ? -0.15 * sipBlend : -0.02, y: 0, z: 0 };

        // Right arm holding mug up to mouth when sipping
        const armX = THREE_LERP(-0.55, -1.05, sipBlend);
        const armZ = THREE_LERP(0.65, 0.95, sipBlend);
        targets.RightUpperArm = { x: armX, y: -0.25, z: armZ };
        targets.RightLowerArm = { x: -0.15, y: 0.85 + sipBlend * 0.35, z: -0.25 };

        // Left arm relaxed with skirt clearance
        targets.LeftUpperArm = { x: -0.16, y: 0.08, z: -1.06 };
        targets.LeftLowerArm = { x: -0.12, y: -0.24, z: 0.06 };
        targets.LeftHand = { x: -0.05, y: 0, z: -0.04 };
    }

    /**
     * DRINKING POSE SOLVER: Explicit mouth alignment with anatomically accurate arm raise,
     * elbow flexion, wrist tilt toward lips, and head tilt back.
     * Implements Sections 13, 14, 15 of Master Interaction & Inventory Spec.
     */
    static solveDrinkingPose(raiseFactor, tiltFactor, targets, restHipsY = 0.75) {
        const s = raiseFactor * raiseFactor * (3 - 2 * raiseFactor);
        const t = tiltFactor * tiltFactor * (3 - 2 * tiltFactor);

        if (targets.Hips && targets.Hips.posY === undefined) {
            targets.Hips = { x: 0, y: 0, z: 0, posY: restHipsY };
        }
        // Head tilts gently back to drink as can reaches mouth
        targets.Head = { x: -0.22 * t, y: 0, z: 0 };

        // Right arm raises smoothly from idle to mouth
        const armX = THREE_LERP(-0.16, -1.20, s);
        const armY = THREE_LERP(-0.08, 1.10, s);
        const armZ = THREE_LERP(1.06, 0.94, s);

        // Forearm flexes upward and inward directly toward the lips
        const foreX = THREE_LERP(-0.12, -0.16, s);
        const foreY = THREE_LERP(0.24, 2.20, s);
        const foreZ = THREE_LERP(-0.06, 0.10, s);

        // Wrist tilts can rim to mouth contact
        const handX = THREE_LERP(-0.05, -0.48, s);
        const handY = THREE_LERP(0.0, -0.56, s);
        const handZ = THREE_LERP(0.04, -0.48, s);

        targets.RightUpperArm = { x: armX, y: armY, z: armZ };
        targets.RightLowerArm = { x: foreX, y: foreY, z: foreZ };
        targets.RightHand = { x: handX, y: handY, z: handZ };

        if (!targets.LeftUpperArm) {
            targets.LeftUpperArm = { x: -0.16, y: 0.08, z: -1.06 };
            targets.LeftLowerArm = { x: -0.12, y: -0.24, z: 0.06 };
            targets.LeftHand = { x: -0.05, y: 0, z: -0.04 };
        }
    }

    /**
     * DRINK CAN: One-shot progress evaluation
     */
    static solveDrinkCan(progress, targets, restHipsY = 0.75) {
        const p = Math.max(0, Math.min(1, progress));
        let raiseFactor = 0;
        let tiltFactor = 0;

        if (p < 0.35) {
            raiseFactor = p / 0.35;
            tiltFactor = raiseFactor * 0.5;
        } else if (p < 0.70) {
            raiseFactor = 1.0;
            const sipProgress = (p - 0.35) / 0.35;
            tiltFactor = 0.5 + Math.sin(sipProgress * Math.PI) * 0.5;
        } else {
            raiseFactor = 1.0 - (p - 0.70) / 0.30;
            tiltFactor = raiseFactor * 0.5;
        }

        this.solveDrinkingPose(raiseFactor, tiltFactor, targets, restHipsY);
    }

    /**
     * CELEBRATE: Joyful anime cheer with energetic bounce, alternating arm pump, and wrist flourish
     */
    static solveCelebrate(time, targets, restHipsY = 0.75) {
        const beat = time * 6.2;
        const bounce = Math.sin(beat) * 0.028;
        const sway = Math.sin(beat * 0.5) * 0.045;
        const armPump = Math.sin(beat - 0.25) * 0.14;
        const wristLag = Math.sin(beat - 0.65) * 0.18;
        const kneeSpring = Math.max(0, -Math.sin(beat)) * 0.14;

        targets.Hips = { x: -0.03, y: sway * 0.5, z: sway * 0.45, posY: restHipsY + bounce, posX: sway * 0.22 };
        targets.Spine = { x: -0.05 + bounce * 0.8, y: -sway * 0.4, z: -sway * 0.3 };
        targets.Chest = { x: -0.04 + bounce * 0.6, y: 0, z: -sway * 0.2 };
        targets.UpperChest = { x: 0.03 + Math.sin(beat - 0.2) * 0.03, y: 0, z: 0 };
        targets.Neck = { x: -0.04, y: 0, z: sway * 0.3 };
        targets.Head = { x: -0.20 + Math.sin(beat - 0.4) * 0.05, y: sway * 0.8, z: sway * 1.1 };

        targets.LeftShoulder = { x: 0, y: 0, z: -0.06 - armPump * 0.15 };
        targets.RightShoulder = { x: 0, y: 0, z: 0.06 + armPump * 0.15 };

        targets.LeftUpperLeg = { x: -kneeSpring * 0.5, y: 0, z: -0.04 };
        targets.RightUpperLeg = { x: -kneeSpring * 0.5, y: 0, z: 0.04 };
        targets.LeftLowerLeg = { x: kneeSpring, y: 0, z: 0 };
        targets.RightLowerLeg = { x: kneeSpring, y: 0, z: 0 };
        targets.LeftFoot = { x: -kneeSpring * 0.4, y: 0, z: 0 };
        targets.RightFoot = { x: -kneeSpring * 0.4, y: 0, z: 0 };

        targets.LeftUpperArm = { x: -1.52 + armPump, y: 0.06, z: -2.42 - armPump * 0.35 };
        targets.LeftLowerArm = { x: -0.06, y: -0.42 + armPump * 0.4, z: 0.08 + wristLag * 0.25 };
        targets.LeftHand = { x: 0.08 + wristLag * 0.5, y: 0, z: -0.10 - wristLag };

        targets.RightUpperArm = { x: -1.52 - armPump, y: -0.06, z: 2.42 - armPump * 0.35 };
        targets.RightLowerArm = { x: -0.06, y: 0.42 - armPump * 0.4, z: -0.08 - wristLag * 0.25 };
        targets.RightHand = { x: 0.08 - wristLag * 0.5, y: 0, z: 0.10 + wristLag };
    }

    /**
     * WAVE: Friendly lively greeting with organic shoulder lead, breathing, and delayed wrist follow-through
     */
    static solveWave(time, targets, restHipsY = 0.75, hand = 'Right') {
        const other = hand === 'Right' ? 'Left' : 'Right';
        const side = hand === 'Right' ? 1 : -1;
        const lift = Math.max(0, Math.min(1, time / .28, (2.4 - time) / .40));
        const raised = lift * lift * (3 - 2 * lift);
        const breath = Math.sin(time * 2.1) * 0.012;
        const sway = Math.sin(time * 3.5) * 0.014 * raised;
        const wave = Math.sin((time - .25) * 8.7) * 0.21 * raised;
        const wristWave = Math.sin((time - .35) * 8.7) * 0.24 * raised;

        targets.Hips = { x: 0, y: sway * 0.5, z: sway, posY: restHipsY + Math.abs(sway) * 0.005 + breath * 0.15 };
        targets.Spine = { x: 0.02 + breath * 0.3, y: sway * 0.8, z: -sway * 0.35 };
        targets.Chest = { x: 0.02 + breath * 0.7, y: 0, z: -sway * 0.2 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Head = { x: -0.04, y: -0.10 * side, z: (0.08 + Math.sin(time * 3.5 - 0.3) * 0.045) * side };
        targets.Neck = { x: 0, y: -0.03 * side, z: 0.025 * side };

        // A small shoulder lift leads the elbow; the wrist follows the forearm with phase delay.
        targets[hand + 'Shoulder'] = { x: 0, y: 0, z: (0.05 * raised + breath * 0.4) * side };
        targets[other + 'Shoulder'] = { x: 0, y: 0, z: (-0.015 - breath * 0.4) * side };

        targets[hand + 'UpperArm'] = { x: -.08 - raised * .36, y: (-.04 + raised * .16) * side, z: (1.26 - raised * 1.45) * side };
        targets[hand + 'LowerArm'] = { x: -.06 - raised * .12, y: (.18 + wave * .5) * side, z: (-.12 - raised * .84 + wave) * side };
        targets[hand + 'Hand'] = { x: raised * .12, y: wave * .24 * side, z: wristWave * side };

        targets[other + 'UpperArm'] = { x: -.14 + sway * 0.6, y: .06 * side, z: (-1.20 - breath * 0.3) * side };
        targets[other + 'LowerArm'] = { x: -.08, y: (-.22 + sway * 0.8) * side, z: .08 * side };
        targets[other + 'Hand'] = { x: -.04, y: 0, z: -.02 * side };
    }

    /**
     * BOW: Respectful Japanese anime bow with graceful spinal curvature and delayed arm follow-through
     */
    static solveBow(time, targets, restHipsY = 0.75) {
        // Smooth cyclical bow curve: descend, hold, rise
        const cycle = (time * 1.5) % (Math.PI * 2);
        const bowCurve = Math.max(0, Math.sin(cycle));
        const s = bowCurve * bowCurve * (3 - 2 * bowCurve); // S-curve ease
        const lagCurve = Math.max(0, Math.sin(Math.max(0, cycle - 0.14)));
        const sLag = lagCurve * lagCurve * (3 - 2 * lagCurve);
        const breath = Math.sin(time * 1.7) * 0.010 * (1 - s * 0.7);

        targets.Hips = { x: -0.08 * s, y: 0, z: 0, posY: restHipsY - 0.03 * s + breath * 0.1 };
        targets.Spine = { x: 0.34 * s + breath * 0.3, y: 0, z: 0 };
        targets.Chest = { x: 0.22 * s + breath * 0.6, y: 0, z: 0 };
        targets.UpperChest = { x: 0.12 * s + breath, y: 0, z: 0 };
        targets.Head = { x: 0.24 * sLag, y: 0, z: 0 }; // Natural gaze lowered slightly lagging spine
        targets.Neck = { x: 0.08 * sLag, y: 0, z: 0 };

        targets.LeftShoulder = { x: 0.05 * s, y: 0, z: -0.02 * s };
        targets.RightShoulder = { x: 0.05 * s, y: 0, z: 0.02 * s };

        // Grounded stance with slight knee flex
        targets.LeftUpperLeg = { x: 0.06 * s, y: 0, z: -0.02 };
        targets.RightUpperLeg = { x: 0.06 * s, y: 0, z: 0.02 };
        targets.LeftLowerLeg = { x: -0.04 * s, y: 0, z: 0 };
        targets.RightLowerLeg = { x: -0.04 * s, y: 0, z: 0 };

        // Hands slide gracefully along front of thighs with soft elbow/wrist lag
        targets.LeftUpperArm = { x: -0.26 * s - 0.10, y: 0.15 * s, z: -1.10 + 0.25 * s };
        targets.RightUpperArm = { x: -0.26 * s - 0.10, y: -0.15 * s, z: 1.10 - 0.25 * s };
        targets.LeftLowerArm = { x: -0.15 * sLag, y: -0.45 * sLag, z: 0.12 * sLag };
        targets.RightLowerArm = { x: -0.15 * sLag, y: 0.45 * sLag, z: -0.12 * sLag };
        targets.LeftHand = { x: 0.10 * sLag, y: 0, z: -0.03 * sLag };
        targets.RightHand = { x: 0.10 * sLag, y: 0, z: 0.03 * sLag };
    }

    /**
     * MEDITATE / ZEN: Serene seated lotus/kneeling posture with deep calm breathing
     */
    static solveMeditate(time, targets, restHipsY = 0.75) {
        const deepBreath = Math.sin(time * 1.15) * 0.024;
        const upperBreath = Math.sin(time * 1.15 - 0.22) * 0.026;

        // Hips grounded in lotus / tatami seiza
        targets.Hips = { x: 0.02, y: 0, z: 0, posY: 0.30 + deepBreath * 0.005 };
        targets.Spine = { x: -0.02 + deepBreath * 0.2, y: 0, z: 0 }; // Straight serene posture
        targets.Chest = { x: deepBreath * 0.8, y: 0, z: 0 };
        targets.UpperChest = { x: upperBreath, y: 0, z: 0 };
        targets.Head = { x: 0.08 - upperBreath * 0.15, y: 0, z: 0 }; // Eyes gently closed / lowered
        targets.Neck = { x: 0.02, y: 0, z: 0 };
        targets.LeftShoulder = { x: 0, y: 0, z: -upperBreath * 0.45 };
        targets.RightShoulder = { x: 0, y: 0, z: upperBreath * 0.45 };

        // Traditional Japanese folded knees / crossed legs
        targets.LeftUpperLeg = { x: -0.92, y: 0.04, z: -0.10 };
        targets.RightUpperLeg = { x: -0.92, y: -0.04, z: 0.10 };
        targets.LeftLowerLeg = { x: 2.25, y: 0, z: -0.02 };
        targets.RightLowerLeg = { x: 2.25, y: 0, z: 0.02 };
        targets.LeftFoot = { x: -1.35, y: 0, z: 0 };
        targets.RightFoot = { x: -1.35, y: 0, z: 0 };

        // Hands resting peacefully on thighs in serene dhyana mudra
        targets.LeftUpperArm = { x: -0.22, y: 0.08, z: -1.22 };
        targets.RightUpperArm = { x: -0.22, y: -0.08, z: 1.22 };
        targets.LeftLowerArm = { x: -0.18, y: -0.72, z: 0.18 };
        targets.RightLowerArm = { x: -0.18, y: 0.72, z: -0.18 };
        targets.LeftHand = { x: 0.12, y: 0.08, z: -0.05 };
        targets.RightHand = { x: 0.12, y: -0.08, z: 0.05 };
    }

    /**
     * VIBE DANCE: Expressive rhythmic anime dance with dynamic hip sway, shoulder groove, and wrist follow-through
     */
    static solveVibeDance(time, targets, restHipsY = 0.75) {
        const beat = time * Math.PI * 3.2;
        const shift = Math.sin(beat * .5);
        const torsion = Math.cos(beat * .5 - .42);
        const dip = .5 + .5 * Math.cos(beat);
        const headBounce = .5 + .5 * Math.cos(beat - .35);
        const knee = .11 + .15 * dip;
        targets.Hips = { x: .03, y: .075 * torsion, z: .065 * shift, posY: restHipsY - .009 - .014 * dip, posX: .033 * shift };
        targets.Spine = { x: .06 * dip, y: -.085 * torsion, z: -.05 * shift };
        targets.Chest = { x: .02, y: -.035 * torsion, z: -.027 * shift };
        targets.UpperChest = { x: -.018 * dip, y: .025 * torsion, z: 0 };
        targets.Neck = { x: .015 * headBounce, y: .015 * torsion, z: -.015 * shift };
        targets.Head = { x: -.05 + .048 * headBounce, y: .038 * torsion, z: -.042 * shift };

        // Subtle rhythmic shoulder pop
        targets.LeftShoulder = { x: 0, y: .03 * torsion, z: -.035 * Math.max(0, shift) };
        targets.RightShoulder = { x: 0, y: -.03 * torsion, z: .035 * Math.max(0, -shift) };

        // Keep the weight over the supporting leg while the other knee relaxes.
        targets.LeftUpperLeg = { x: -knee * .55, y: .02, z: -.06 - .054 * shift };
        targets.RightUpperLeg = { x: -knee * .55, y: -.02, z: .06 - .054 * shift };
        targets.LeftLowerLeg = { x: knee + .06 * Math.max(0, -shift), y: 0, z: 0 };
        targets.RightLowerLeg = { x: knee + .06 * Math.max(0, shift), y: 0, z: 0 };
        targets.LeftFoot = { x: -.04 - knee * .35, y: 0, z: -.016 };
        targets.RightFoot = { x: -.04 - knee * .35, y: 0, z: .016 };

        const swing = Math.sin(beat * .5 - .42);
        const hands = Math.sin(beat * .5 - .78);
        targets.LeftUpperArm = { x: -.30 + .19 * swing, y: .12, z: -1.24 + .19 * swing };
        targets.RightUpperArm = { x: -.30 - .19 * swing, y: -.12, z: 1.24 + .19 * swing };
        targets.LeftLowerArm = { x: -.12, y: -.63 + .24 * swing, z: .19 + .13 * swing };
        targets.RightLowerArm = { x: -.12, y: .63 + .24 * swing, z: -.19 + .13 * swing };
        targets.LeftHand = { x: .08 + .075 * hands, y: .04 * hands, z: .13 * hands };
        targets.RightHand = { x: .08 - .075 * hands, y: -.04 * hands, z: .13 * hands };
    }

    /**
     * PHOTO POSE: Cute anime peace / V-sign with playful head tilt, organic breathing, and living wrist poise
     */
    static solvePhotoPose(time, targets, restHipsY = 0.75) {
        const breath = Math.sin(time * 1.9) * 0.014;
        const sway = Math.sin(time * 1.05) * 0.016;
        const wristBob = Math.sin(time * 2.4 - 0.4) * 0.035;

        // Hip popped gracefully to the right side with subtle poise sway
        targets.Hips = { x: 0.02, y: -0.05 + sway * 0.4, z: 0.12 + sway * 0.35, posY: restHipsY - 0.015 + breath * 0.18 };
        targets.Spine = { x: 0.02 + breath * 0.3, y: 0.04 - sway * 0.25, z: -0.08 - sway * 0.2 };
        targets.Chest = { x: breath * 0.75, y: 0, z: -0.04 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };

        // Playful head tilt looking brightly at the camera with micro-liveliness
        targets.Head = { x: -0.05 + Math.sin(time * 1.9 - 0.3) * 0.018, y: -0.10 + sway * 0.6, z: 0.22 + sway * 0.5 };
        targets.Neck = { x: 0, y: -0.02, z: 0.05 + sway * 0.2 };
        targets.LeftShoulder = { x: 0, y: 0, z: -breath * 0.4 };
        targets.RightShoulder = { x: 0, y: 0, z: 0.03 + breath * 0.4 };

        // Relaxed stylish leg posture
        targets.LeftUpperLeg = { x: -0.06, y: 0.02, z: -0.08 };
        targets.RightUpperLeg = { x: 0.08, y: -0.04, z: 0.16 };
        targets.LeftLowerLeg = { x: 0.04, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0.08, y: 0, z: 0 };

        // Right hand flashes cute V-sign near cheek with gentle secondary wrist poise
        targets.RightUpperArm = { x: -1.25 - breath * 0.4, y: 0.25, z: 1.45 + sway * 0.3 };
        targets.RightLowerArm = { x: -0.35 + wristBob * 0.3, y: 1.35, z: -0.22 + wristBob * 0.4 };
        targets.RightHand = { x: 0.15 + wristBob * 0.6, y: -0.10, z: 0.25 + wristBob };

        // Left hand rests daintily against waist / hip
        targets.LeftUpperArm = { x: -0.35, y: 0.18, z: -1.25 - breath * 0.3 };
        targets.LeftLowerArm = { x: -0.25, y: -0.95, z: 0.40 };
        targets.LeftHand = { x: 0.10, y: 0, z: -0.10 };
    }

    /* =========================================================================
       SEATED POSES (Chairs, Benches, Campfires, Coding Desks)
       ========================================================================= */

    /**
     * Base seated body geometry: Hips dropped, thighs horizontal forward, knees 90°
     */
    static applySeatedLegBase(targets, sitHipsY = 0.48, isHighStool = false) {
        targets.Hips = { x: 0.02, y: 0, z: 0, posY: sitHipsY };
        const isFloorMat = sitHipsY <= 0.32;
        const isElevatedStool = isHighStool || (sitHipsY >= 0.60);
        // The thigh is .291 model units long and nearly horizontal on the
        // valley's 44 and 46 cm benches. Raise the knee on the lower seat.
        const bend = 1.53 + Math.max(-.08, Math.min(.08, (.487 - sitHipsY) / .291));
        // Fold the shins underneath on tatami or back to the 23 cm brass
        // footrest at the café. Counter-rotate the boots to keep soles level.
        const thigh = isFloorMat ? -.90 : isElevatedStool ? -1.48 : -bend;
        const shin = isFloorMat ? 2.55 : isElevatedStool ? 2.12 : bend;
        const roll = isFloorMat ? .06 : isElevatedStool ? .03 : .04;
        const yaw = isFloorMat ? .02 : 0;
        const kneeRoll = isFloorMat ? -.02 : .02;
        targets.LeftUpperLeg = { x: thigh, y: yaw, z: -roll };
        targets.RightUpperLeg = { x: thigh, y: -yaw, z: roll };
        targets.LeftLowerLeg = { x: shin, y: 0, z: kneeRoll };
        targets.RightLowerLeg = { x: shin, y: 0, z: -kneeRoll };
        targets.LeftFoot = { x: -thigh-shin, y: 0, z: -.01 };
        targets.RightFoot = { x: -thigh-shin, y: 0, z: .01 };
    }

    /**
     * SIT IDLE / RELAXED: Natural seated posture with gentle cascaded breathing & subtle ambient glance
     */
    static solveSitIdle(time, targets, sitHipsY = 0.45, isHighStool = false) {
        this.applySeatedLegBase(targets, sitHipsY, isHighStool);
        const breath = Math.sin(time * 1.65) * 0.014;
        const upperBreath = Math.sin(time * 1.65 - 0.25) * 0.016;
        const glance = Math.sin(time * 0.42) * 0.065;

        targets.Spine = { x: -0.05 + breath * 0.25, y: 0, z: 0 }; // Gentle lean back against backrest
        targets.Chest = { x: -0.04 + breath * 0.65, y: 0, z: 0 };
        targets.UpperChest = { x: upperBreath, y: 0, z: 0 };
        targets.Neck = { x: -upperBreath * 0.15, y: glance * 0.35, z: 0 };
        targets.Head = { x: -0.02 - upperBreath * 0.18, y: glance * 0.65, z: glance * 0.12 };
        targets.LeftShoulder = { x: 0, y: 0, z: -upperBreath * 0.45 };
        targets.RightShoulder = { x: 0, y: 0, z: upperBreath * 0.45 };

        const isFloorMat = sitHipsY <= 0.32;
        if (isFloorMat) {
            // Traditional Japanese Seiza hand posture: hands folded gently flat on front thighs/lap
            targets.LeftUpperArm = { x: -0.25, y: 0.10, z: -1.25 - upperBreath * 0.3 };
            targets.LeftLowerArm = { x: -0.15, y: -0.55, z: 0.15 };
            targets.LeftHand = { x: 0.06, y: 0, z: 0 };
            targets.RightUpperArm = { x: -0.25, y: -0.10, z: 1.25 + upperBreath * 0.3 };
            targets.RightLowerArm = { x: -0.15, y: 0.55, z: -0.15 };
            targets.RightHand = { x: 0.06, y: 0, z: 0 };
        } else {
            // Hands resting gracefully on lap / thighs (arms down near sides, not flared out)
            targets.LeftUpperArm = { x: -0.22, y: 0.10, z: -1.25 - upperBreath * 0.3 };
            targets.LeftLowerArm = { x: -0.15, y: -0.55, z: 0.15 };
            targets.LeftHand = { x: 0.04, y: 0, z: 0 };
            targets.RightUpperArm = { x: -0.22, y: -0.10, z: 1.25 + upperBreath * 0.3 };
            targets.RightLowerArm = { x: -0.15, y: 0.55, z: -0.15 };
            targets.RightHand = { x: 0.04, y: 0, z: 0 };
        }
    }

    /**
     * READING: Standing reading documentation or handheld cyberdeck
     */
    static solveReading(time, targets, restHipsY = 0.75) {
        const breath = Math.sin(time * 1.7) * 0.014;
        targets.Hips = { x: 0, y: 0, z: 0, posY: restHipsY + breath * 0.15 };
        targets.Spine = { x: 0.06 + breath * 0.25, y: 0, z: 0 };
        targets.Chest = { x: 0.04 + breath * 0.6, y: 0, z: 0 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Head = { x: 0.28, y: Math.sin(time * 1.2) * 0.06, z: 0 }; // Eyes reading documentation

        targets.LeftUpperLeg = { x: 0, y: 0, z: 0 };
        targets.RightUpperLeg = { x: 0, y: 0, z: 0 };
        targets.LeftLowerLeg = { x: 0, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0, y: 0, z: 0 };
        targets.LeftFoot = { x: 0, y: 0, z: 0 };
        targets.RightFoot = { x: 0, y: 0, z: 0 };

        // Both hands up holding handheld device / book in front of chest
        targets.LeftUpperArm = { x: -0.62, y: 0.25, z: -0.75 };
        targets.RightUpperArm = { x: -0.62, y: -0.25, z: 0.75 };
        targets.LeftLowerArm = { x: -0.35, y: -0.92, z: 0.55 };
        targets.RightLowerArm = { x: -0.35, y: 0.92, z: -0.55 };
        targets.LeftHand = { x: 0.15, y: 0, z: 0 };
        targets.RightHand = { x: 0.15, y: 0, z: 0 };
    }

    /**
     * STRETCH: Standing full body stretch with organic inhale rise, gentle side ribcage sway, and sigh settle
     */
    static solveStretch(time, targets, restHipsY = 0.75) {
        const phase = (time * 0.95) % (Math.PI * 2);
        const reachRaw = 0.5 + 0.5 * Math.sin(phase - Math.PI * 0.3);
        const reach = reachRaw * reachRaw * (3 - 2 * reachRaw); // Smooth inhale-reach -> exhale-relax
        const sideSway = Math.sin(phase * 1.0 + 0.6) * 0.065 * reach;
        const wristFlex = Math.sin(phase - 0.45) * 0.12 * reach;

        targets.Hips = { x: -0.05 * reach, y: 0, z: sideSway * 0.35, posY: restHipsY + 0.022 * reach };
        targets.Spine = { x: -0.12 * reach, y: 0, z: sideSway * 0.65 };
        targets.Chest = { x: -0.10 * reach, y: 0, z: sideSway * 0.5 };
        targets.UpperChest = { x: 0.06 * reach, y: 0, z: sideSway * 0.25 };
        targets.Neck = { x: -0.05 * reach, y: 0, z: sideSway * 0.2 };
        targets.Head = { x: -0.22 * reach, y: sideSway * 0.4, z: sideSway * 0.5 }; // Looking up with relief

        targets.LeftShoulder = { x: 0, y: 0, z: -0.08 * reach };
        targets.RightShoulder = { x: 0, y: 0, z: 0.08 * reach };

        targets.LeftUpperLeg = { x: 0, y: 0, z: -0.02 };
        targets.RightUpperLeg = { x: 0, y: 0, z: 0.02 };
        targets.LeftLowerLeg = { x: 0, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0, y: 0, z: 0 };
        targets.LeftFoot = { x: 0, y: 0, z: 0 };
        targets.RightFoot = { x: 0, y: 0, z: 0 };

        targets.LeftUpperArm = { x: THREE_LERP(-0.22, -1.88, reach), y: 0.10, z: THREE_LERP(-1.32, -2.36, reach) - sideSway * 0.4 };
        targets.RightUpperArm = { x: THREE_LERP(-0.22, -1.88, reach), y: -0.10, z: THREE_LERP(1.32, 2.36, reach) - sideSway * 0.4 };
        targets.LeftLowerArm = { x: -0.14 * reach, y: THREE_LERP(-0.26, -0.34, reach), z: 0.06 * reach };
        targets.RightLowerArm = { x: -0.14 * reach, y: THREE_LERP(0.26, 0.34, reach), z: -0.06 * reach };
        targets.LeftHand = { x: wristFlex, y: 0, z: -0.12 * reach };
        targets.RightHand = { x: wristFlex, y: 0, z: 0.12 * reach };
    }

    /**
     * CHATTING: Standing conversational speaking with organic gestures and wrist follow-through
     */
    static solveChatting(time, targets, restHipsY = 0.75) {
        const gesture = Math.sin(time * 3.0) * 0.15;
        const wristLag = Math.sin(time * 3.0 - 0.45) * 0.12;
        const headNod = Math.sin(time * 2.5) * 0.08;

        targets.Hips = { x: 0, y: gesture * 0.2, z: 0, posY: restHipsY };
        targets.Spine = { x: 0.02, y: gesture * 0.3, z: 0 };
        targets.Chest = { x: 0.02, y: gesture * 0.3, z: 0 };
        targets.Head = { x: headNod - 0.04, y: gesture * 0.5, z: gesture * 0.15 };

        targets.LeftUpperLeg = { x: 0, y: 0, z: 0 };
        targets.RightUpperLeg = { x: 0, y: 0, z: 0 };
        targets.LeftLowerLeg = { x: 0, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0, y: 0, z: 0 };
        targets.LeftFoot = { x: 0, y: 0, z: 0 };
        targets.RightFoot = { x: 0, y: 0, z: 0 };

        targets.RightUpperArm = { x: -0.65, y: 0.10, z: 1.15 };
        targets.RightLowerArm = { x: -0.20, y: 0.65 + gesture, z: -0.25 };
        targets.RightHand = { x: 0.05 + wristLag, y: 0, z: wristLag * 0.5 };
        targets.LeftUpperArm = { x: -0.16, y: 0.08, z: -1.06 };
        targets.LeftLowerArm = { x: -0.12, y: -0.24, z: 0.06 };
        targets.LeftHand = { x: -0.05, y: 0, z: -0.04 };
    }

    /**
     * SIT TYPING: Seated at desk with hands on laptop keyboard and organic breathing
     */
    static solveSitTyping(time, targets, sitHipsY = 0.45, isHighStool = false) {
        this.applySeatedLegBase(targets, sitHipsY, isHighStool);
        const tapL = Math.sin(time * 12.0) * 0.05;
        const tapR = Math.cos(time * 13.0) * 0.05;
        const breath = Math.sin(time * 1.8) * 0.011;

        targets.Spine = { x: 0.12 + breath * 0.25, y: 0, z: 0 }; // Slight forward focus towards laptop
        targets.Chest = { x: 0.08 + breath * 0.6, y: 0, z: 0 };
        targets.UpperChest = { x: 0.04 + breath, y: 0, z: 0 };
        targets.Head = { x: 0.22, y: Math.sin(time * 1.3) * 0.035, z: 0 }; // Scanning code screen
        targets.LeftShoulder = { x: 0, y: 0, z: -breath * 0.35 };
        targets.RightShoulder = { x: 0, y: 0, z: breath * 0.35 };

        // Natural ergonomic typing posture:
        // Upper arms relaxed down near sides of ribcage, reaching slightly forward
        targets.LeftUpperArm = { x: -0.42, y: 0.12, z: -1.24 };
        targets.RightUpperArm = { x: -0.42, y: -0.12, z: 1.24 };
        // Forearms horizontal forward over table surface, reaching inward towards keyboard center
        targets.LeftLowerArm = { x: -0.15 + tapL, y: -0.72, z: 0.18 };
        targets.RightLowerArm = { x: -0.15 + tapR, y: 0.72, z: -0.18 };
        targets.LeftHand = { x: 0.08 - tapL * 0.35, y: 0, z: 0 };
        targets.RightHand = { x: 0.08 - tapR * 0.35, y: 0, z: 0 };
    }

    /**
     * SIT READING: Seated reading design tokens or documentation in lap
     */
    static solveSitReading(time, targets, sitHipsY = 0.45, isHighStool = false) {
        this.applySeatedLegBase(targets, sitHipsY, isHighStool);
        const pageTurn = Math.sin(time * 0.8) * 0.03;
        const breath = Math.sin(time * 1.7) * 0.013;

        targets.Spine = { x: 0.10 + breath * 0.25, y: 0, z: 0 };
        targets.Chest = { x: 0.06 + breath * 0.65, y: 0, z: 0 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Head = { x: 0.26, y: Math.sin(time * 1.2) * 0.055, z: 0 }; // Eyes reading documentation
        targets.LeftShoulder = { x: 0, y: 0, z: -breath * 0.35 };
        targets.RightShoulder = { x: 0, y: 0, z: breath * 0.35 };

        // Hands resting in lap holding documentation / design token book
        targets.LeftUpperArm = { x: -0.38, y: 0.15, z: -1.22 };
        targets.RightUpperArm = { x: -0.38, y: -0.15, z: 1.22 };
        targets.LeftLowerArm = { x: -0.22, y: -0.75, z: 0.25 };
        targets.RightLowerArm = { x: -0.22 + pageTurn, y: 0.75, z: -0.25 };
        targets.LeftHand = { x: 0.10, y: 0, z: 0 };
        targets.RightHand = { x: 0.10 + pageTurn * 0.6, y: 0, z: 0 };
    }

    /**
     * SIT VIBING: Seated relaxed music groove on bench
     */
    static solveSitVibing(time, targets, sitHipsY = 0.45, isHighStool = false) {
        this.applySeatedLegBase(targets, sitHipsY, isHighStool);
        const nod = Math.sin(time * 4.2) * 0.10;
        const sway = Math.sin(time * 2.1) * 0.04;
        const handGroove = Math.sin(time * 4.2 - 0.5) * 0.045;

        targets.Spine = { x: -0.04, y: sway, z: -sway * 0.3 };
        targets.Chest = { x: -0.02, y: sway * 0.8, z: -sway * 0.2 };
        targets.UpperChest = { x: nod * 0.3, y: 0, z: 0 };
        targets.Head = { x: nod, y: sway * 0.6, z: -sway * 0.35 };

        // Relaxed hands resting on lap with gentle groove
        targets.LeftUpperArm = { x: -0.22, y: 0.08, z: -1.25 + sway * 0.03 };
        targets.RightUpperArm = { x: -0.22, y: -0.08, z: 1.25 - sway * 0.03 };
        targets.LeftLowerArm = { x: -0.15, y: -0.50, z: 0.12 };
        targets.RightLowerArm = { x: -0.15, y: 0.50, z: -0.12 };
        targets.LeftHand = { x: 0.04 + handGroove, y: 0, z: 0 };
        targets.RightHand = { x: 0.04 + handGroove, y: 0, z: 0 };
    }

    /**
     * SIT THINKING: Seated with elbow on table, chin in hand, and organic pondering breath
     */
    static solveSitThinking(time, targets, sitHipsY = 0.45, isHighStool = false) {
        this.applySeatedLegBase(targets, sitHipsY, isHighStool);
        const breath = Math.sin(time * 1.55) * 0.013;
        const ponder = Math.sin(time * 0.65) * 0.03;

        targets.Spine = { x: 0.08 + breath * 0.25, y: 0.05, z: 0 };
        targets.Chest = { x: breath * 0.65, y: 0, z: 0 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Head = { x: -0.05 + breath * 0.3, y: -0.15 + ponder, z: 0.12 + ponder * 0.25 }; // Head tilted thoughtfully

        // Right elbow up, hand to chin
        targets.RightUpperArm = { x: -0.95 - breath * 0.3, y: 0.12, z: 1.25 };
        targets.RightLowerArm = { x: -0.25, y: -0.40, z: 1.55 + breath * 0.3 };

        // Left hand resting on desk
        targets.LeftUpperArm = { x: -0.42, y: 0.12, z: -1.15 };
        targets.LeftLowerArm = { x: 0, y: -0.70, z: 0.30 };
    }

    /**
     * SIT COFFEE: Seated enjoying a warm drink with calm breathing
     */
    static solveSitCoffee(time, targets, sitHipsY = 0.45, isHighStool = false) {
        this.applySeatedLegBase(targets, sitHipsY, isHighStool);
        const sipCycle = (time * 0.4) % (Math.PI * 2);
        const isSipping = Math.sin(sipCycle) > 0.65;
        const sipBlend = Math.max(0, (Math.sin(sipCycle) - 0.65) / 0.35);
        const breath = Math.sin(time * 1.6) * 0.012;

        targets.Spine = { x: -0.04 + breath * 0.25, y: 0, z: 0 };
        targets.Chest = { x: -0.02 + breath * 0.65, y: 0, z: 0 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Head = { x: isSipping ? -0.14 * sipBlend : -0.02, y: Math.sin(time * 0.45) * 0.04 * (1 - sipBlend), z: 0 };

        // Left arm resting comfortably on counter / lap
        targets.LeftUpperArm = { x: -0.35, y: 0.12, z: -1.25 };
        targets.LeftLowerArm = { x: -0.15, y: -0.65, z: 0.15 };
        targets.LeftHand = { x: 0.05, y: 0, z: 0 };

        // Right arm holding mug: resting in front or sipping
        const armX = THREE_LERP(-0.35, -0.92, sipBlend);
        const armZ = THREE_LERP(1.22, 1.05, sipBlend);
        targets.RightUpperArm = { x: armX, y: -0.15, z: armZ };
        targets.RightLowerArm = { x: -0.15, y: 0.65 + sipBlend * 0.35, z: -0.15 };
        targets.RightHand = { x: 0.08 - sipBlend * 0.10, y: 0, z: 0.02 };
    }

    /**
     * SIT LOOKING AT VIEW: Relaxed vista watching on panoramic bench with scenic head pan & breathing
     */
    static solveSitLookingAtView(time, targets, sitHipsY = 0.45, isHighStool = false) {
        this.applySeatedLegBase(targets, sitHipsY, isHighStool);
        const gazePan = Math.sin(time * 0.48) * 0.18;
        const breath = Math.sin(time * 1.55) * 0.014;

        targets.Spine = { x: -0.08 + breath * 0.25, y: gazePan * 0.08, z: 0 }; // Leaning back comfortably
        targets.Chest = { x: -0.06 + breath * 0.65, y: gazePan * 0.12, z: 0 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Neck = { x: -0.03, y: gazePan * 0.32, z: gazePan * 0.08 };
        targets.Head = { x: -0.12 - breath * 0.2, y: gazePan * 0.68, z: gazePan * 0.12 }; // Looking out across scenic mountains
        targets.LeftShoulder = { x: 0, y: 0, z: -breath * 0.4 };
        targets.RightShoulder = { x: 0, y: 0, z: breath * 0.4 };

        // Graceful lap hands enjoying panorama
        targets.LeftUpperArm = { x: -0.22, y: 0.08, z: -1.25 };
        targets.LeftLowerArm = { x: -0.15, y: -0.52, z: 0.12 };
        targets.LeftHand = { x: 0.04, y: 0, z: 0 };
        targets.RightUpperArm = { x: -0.22, y: -0.08, z: 1.25 };
        targets.RightLowerArm = { x: -0.15, y: 0.52, z: -0.12 };
        targets.RightHand = { x: 0.04, y: 0, z: 0 };
    }
}

function THREE_LERP(a, b, t) {
    return a + (b - a) * Math.max(0, Math.min(1, t));
}
