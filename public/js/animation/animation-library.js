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

        // Naturally hanging arms clear of the puffed skirt with cascaded breath lag and gentle sway
        targets.LeftUpperArm = { x: -0.09 + weightShift * 0.9, y: -0.04, z: -1.26 - breathShoulder * 0.45 - breathArmLag * 0.35 };
        targets.RightUpperArm = { x: -0.07 - weightShift * 0.9, y: 0.04, z: 1.24 + breathShoulder * 0.45 + breathArmLag * 0.35 };
        targets.LeftLowerArm = { x: -0.04, y: -0.22 - breathArmLag * 0.8, z: -0.04 + weightShift * 0.2 };
        targets.RightLowerArm = { x: -0.05, y: 0.19 + breathArmLag * 0.8, z: 0.04 + weightShift * 0.2 };
        targets.LeftHand = { x: 0.02 + breathArmLag * 0.3, y: 0, z: -0.04 - breathArmLag * 0.2 };
        targets.RightHand = { x: 0.02 + breathArmLag * 0.3, y: 0, z: 0.04 + breathArmLag * 0.2 };
    }

    /**
     * PRAY (Gassho): Reverent shrine prayer with palms meeting cleanly at sternum centerline,
     * elbows tucked comfortably beside ribcage, gentle ~14° head/spine bow, and serene slow breathing.
     */
    static solvePray(time, targets, restHipsY = 0.75) {
        // Gentle entry blend over first 0.32s, then serene slow ~5.5s breathing
        const settle = Math.max(0, Math.min(1, time / 0.32));
        const ease = settle * settle * (3 - 2 * settle);
        const breath = Math.sin(time * 1.14) * 0.5 + 0.5; // 0..1 calm ~5.5s cycle
        const breathLift = breath * 0.016;
        const microSway = Math.sin(time * 0.57) * 0.005;

        targets.Hips = {
            x: 0.015 * ease,
            y: 0,
            z: microSway * 0.4,
            posY: restHipsY - 0.004 * ease + breath * 0.003,
            posX: 0
        };

        // Gentle reverent ~14° bow of upper spine, neck, and head
        targets.Spine = { x: 0.045 * ease + breathLift * 0.25, y: 0, z: -microSway * 0.3 };
        targets.Chest = { x: 0.055 * ease + breathLift * 0.65, y: 0, z: 0 };
        targets.UpperChest = { x: 0.040 * ease + breathLift, y: 0, z: 0 };
        targets.Neck = { x: 0.065 * ease - breathLift * 0.15, y: 0, z: 0 };
        targets.Head = { x: 0.145 * ease - breathLift * 0.2, y: 0, z: microSway * 0.35 };

        targets.LeftShoulder = { x: 0.04 * ease, y: -0.08 * ease, z: -0.02 * ease - breathLift * 0.35 };
        targets.RightShoulder = { x: 0.04 * ease, y: 0.08 * ease, z: 0.02 * ease + breathLift * 0.35 };

        // Calm grounded stance with symmetrical soft knees keeping soles flat on ground
        targets.LeftUpperLeg = { x: -0.025, y: 0, z: -0.015 };
        targets.RightUpperLeg = { x: -0.025, y: 0, z: 0.015 };
        targets.LeftLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.LeftFoot = { x: -0.025, y: 0, z: 0 };
        targets.RightFoot = { x: -0.025, y: 0, z: 0 };

        // Gassho clasp: upper arms tucked softly forward-down beside ribcage; negative LeftLowerArm.z
        // and positive RightLowerArm.z fold forearms INWARD toward sternum (never outward T-pose)
        const handBreath = breathLift * 0.5;
        targets.LeftUpperArm = { x: -0.52 * ease - handBreath, y: -0.26 * ease, z: -1.24 + 0.06 * ease };
        targets.RightUpperArm = { x: -0.52 * ease - handBreath, y: 0.26 * ease, z: 1.24 - 0.06 * ease };
        targets.LeftLowerArm = { x: 0.12 * ease, y: -1.52 * ease, z: -0.44 * ease - handBreath * 0.3 };
        targets.RightLowerArm = { x: 0.12 * ease, y: 1.52 * ease, z: 0.44 * ease + handBreath * 0.3 };
        // Palms upright facing each other at sternum centerline
        targets.LeftHand = { x: 0.08 * ease, y: 0.18 * ease, z: -0.18 * ease };
        targets.RightHand = { x: 0.08 * ease, y: -0.18 * ease, z: 0.18 * ease };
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
     * elbow kept comfortably below eye level, wrist tilt toward lips, and subtle head tilt back.
     * Implements Sections 13, 14, 15 of Master Interaction & Inventory Spec.
     */
    static solveDrinkingPose(raiseFactor, tiltFactor, targets, restHipsY = 0.75) {
        const s = raiseFactor * raiseFactor * (3 - 2 * raiseFactor);
        const t = tiltFactor * tiltFactor * (3 - 2 * tiltFactor);

        if (targets.Hips && targets.Hips.posY === undefined) {
            targets.Hips = { x: 0, y: 0, z: 0, posY: restHipsY };
        }
        // Gentle head tilt back to sip while keeping face brightly visible
        targets.Head = { x: -0.15 * t, y: -0.04 * s, z: 0.04 * s };
        targets.Neck = { x: -0.04 * t, y: 0, z: 0 };

        // Right upper arm lifts forward & comfortably down-outward so elbow stays below face
        const armX = THREE_LERP(-0.08, -0.78, s);
        const armY = THREE_LERP(0.04, 0.54, s);
        const armZ = THREE_LERP(1.24, 1.04, s);

        // Forearm flexes cleanly upward-inward toward mouth without crossing across eyes
        const foreX = THREE_LERP(-0.05, 0.12, s);
        const foreY = THREE_LERP(0.20, 1.88, s);
        const foreZ = THREE_LERP(0.04, 0.38, s);

        // Wrist tilts rim smoothly toward lips
        const handX = THREE_LERP(0.02, -0.24 - 0.16 * t, s);
        const handY = THREE_LERP(0.0, -0.32, s);
        const handZ = THREE_LERP(0.04, 0.16, s);

        targets.RightUpperArm = { x: armX, y: armY, z: armZ };
        targets.RightLowerArm = { x: foreX, y: foreY, z: foreZ };
        targets.RightHand = { x: handX, y: handY, z: handZ };

        if (!targets.LeftUpperArm) {
            targets.LeftUpperArm = { x: -0.09, y: -0.04, z: -1.26 };
            targets.LeftLowerArm = { x: -0.04, y: -0.22, z: -0.04 };
            targets.LeftHand = { x: 0.02, y: 0, z: -0.04 };
        }
    }

    /**
     * DRINK CAN / KANPAI: Cheerful toast raise -> natural sip arc -> graceful lower
     */
    static solveDrinkCan(progress, targets, restHipsY = 0.75) {
        const p = Math.max(0, Math.min(1, progress));
        let raiseFactor = 0;
        let tiltFactor = 0;
        let toastLift = 0;

        if (p < 0.28) {
            // Phase 1: Cheerful Kanpai toast raise forward-up
            const u = p / 0.28;
            toastLift = u * u * (3 - 2 * u);
            raiseFactor = toastLift * 0.72;
            tiltFactor = 0.10 * toastLift;
        } else if (p < 0.72) {
            // Phase 2: Bring hand smoothly to mouth and take a refreshing sip
            const u = (p - 0.28) / 0.44;
            const sipCurve = Math.sin(u * Math.PI);
            toastLift = Math.max(0, 1 - u * 2.4);
            raiseFactor = THREE_LERP(0.72, 1.0, Math.min(1, u * 2.2));
            tiltFactor = 0.25 + sipCurve * 0.75;
        } else {
            // Phase 3: Graceful lower back to relaxed side
            const u = (p - 0.72) / 0.28;
            const down = 1 - u * u * (3 - 2 * u);
            raiseFactor = down;
            tiltFactor = down * 0.25;
        }

        targets.Hips = { x: -0.01 * raiseFactor, y: -0.04 * toastLift, z: 0.02 * toastLift, posY: restHipsY + 0.005 * toastLift };
        targets.Spine = { x: -0.03 * toastLift, y: -0.05 * toastLift, z: -0.015 * toastLift };
        targets.Chest = { x: -0.02 * toastLift, y: -0.04 * toastLift, z: 0 };
        targets.RightShoulder = { x: -0.03 * raiseFactor, y: 0.04 * toastLift, z: -0.03 * toastLift };
        targets.LeftShoulder = { x: 0, y: 0, z: -0.01 };

        this.solveDrinkingPose(raiseFactor, tiltFactor, targets, restHipsY);

        // During cheerful toast peak, extend slightly forward-out so face stays bright & open
        if (toastLift > 0.01 && targets.RightUpperArm && targets.RightLowerArm) {
            targets.RightUpperArm.x -= 0.16 * toastLift;
            targets.RightUpperArm.z -= 0.16 * toastLift;
            targets.RightLowerArm.y -= 0.35 * toastLift;
        }
        // Keep left arm neatly relaxed outside skirt
        targets.LeftUpperArm = { x: -0.09, y: -0.04, z: -1.26 };
        targets.LeftLowerArm = { x: -0.04, y: -0.22, z: -0.04 };
        targets.LeftHand = { x: 0.02, y: 0, z: -0.04 };
    }

    /**
     * CELEBRATE: Joyful anime cheer with both arms raised cleanly in an open overhead V,
     * energetic bounce, alternating arm pump, and wrist flourish (ZERO crossed arms!).
     */
    static solveCelebrate(time, targets, restHipsY = 0.75) {
        const beat = time * 6.2;
        const bounce = Math.sin(beat) * 0.022;
        const sway = Math.sin(beat * 0.5) * 0.045;
        const armPump = Math.sin(beat - 0.25) * 0.14;
        const wristLag = Math.sin(beat - 0.65) * 0.18;
        const kneeSpring = Math.max(0, -Math.sin(beat)) * 0.12;

        targets.Hips = { x: -0.025, y: sway * 0.5, z: sway * 0.45, posY: restHipsY - kneeSpring * 0.06 + Math.max(0, bounce) * 0.65, posX: sway * 0.22 };
        targets.Spine = { x: -0.045 + bounce * 0.6, y: -sway * 0.4, z: -sway * 0.3 };
        targets.Chest = { x: -0.04 + bounce * 0.5, y: 0, z: -sway * 0.2 };
        targets.UpperChest = { x: 0.03 + Math.sin(beat - 0.2) * 0.03, y: 0, z: 0 };
        targets.Neck = { x: -0.04, y: 0, z: sway * 0.3 };
        targets.Head = { x: -0.14 + Math.sin(beat - 0.4) * 0.05, y: sway * 0.8, z: sway * 1.0 };

        targets.LeftShoulder = { x: 0, y: 0, z: 0.08 + armPump * 0.15 };
        targets.RightShoulder = { x: 0, y: 0, z: -0.08 - armPump * 0.15 };

        targets.LeftUpperLeg = { x: -kneeSpring * 0.52, y: 0, z: -0.04 };
        targets.RightUpperLeg = { x: -kneeSpring * 0.52, y: 0, z: 0.04 };
        targets.LeftLowerLeg = { x: kneeSpring, y: 0, z: 0 };
        targets.RightLowerLeg = { x: kneeSpring, y: 0, z: 0 };
        targets.LeftFoot = { x: -kneeSpring * 0.48, y: 0, z: 0 };
        targets.RightFoot = { x: -kneeSpring * 0.48, y: 0, z: 0 };

        // Positive LeftUpperArm.z / negative RightUpperArm.z raises arms cleanly UPWARD in an open V!
        targets.LeftUpperArm = { x: 0.18 + armPump * 0.35, y: -0.22, z: 0.96 + armPump * 0.35 };
        targets.LeftLowerArm = { x: 0.06, y: -0.28 + armPump * 0.25, z: 0.22 + wristLag * 0.20 };
        targets.LeftHand = { x: 0.08 + wristLag * 0.4, y: 0, z: 0.12 + wristLag * 0.6 };

        targets.RightUpperArm = { x: 0.18 - armPump * 0.35, y: 0.22, z: -0.96 + armPump * 0.35 };
        targets.RightLowerArm = { x: 0.06, y: 0.28 - armPump * 0.25, z: -0.22 - wristLag * 0.20 };
        targets.RightHand = { x: 0.08 - wristLag * 0.4, y: 0, z: -0.12 - wristLag * 0.6 };
    }

    /**
     * WAVE: Friendly raised hand wave beside head/shoulder with natural ~95° elbow bend,
     * playful delayed wrist sway, charming head tilt, and opposite arm neatly beside skirt.
     */
    static solveWave(time, targets, restHipsY = 0.75, hand = 'Right') {
        const other = hand === 'Right' ? 'Left' : 'Right';
        const side = hand === 'Right' ? 1 : -1;
        const lift = Math.max(0, Math.min(1, time / 0.28, (2.4 - time) / 0.40));
        const raised = lift * lift * (3 - 2 * lift);
        const breath = Math.sin(time * 2.1) * 0.012;
        const sway = Math.sin(time * 3.2) * 0.014 * raised;
        const wave = Math.sin((time - 0.22) * 8.4) * 0.20 * raised;
        const wristWave = Math.sin((time - 0.34) * 8.4) * 0.26 * raised;

        targets.Hips = { x: 0.01, y: sway * 0.45, z: sway * 0.9, posY: restHipsY - 0.004 + breath * 0.12 };
        targets.Spine = { x: 0.015 + breath * 0.3, y: sway * 0.7, z: -sway * 0.4 };
        targets.Chest = { x: 0.015 + breath * 0.65, y: -0.04 * side * raised, z: -sway * 0.25 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Neck = { x: 0, y: -0.03 * side * raised, z: 0.03 * side * raised };
        targets.Head = {
            x: -0.04,
            y: -0.08 * side * raised,
            z: (0.11 + Math.sin(time * 3.2 - 0.3) * 0.04) * side * raised
        };

        // Soft stance legs grounded cleanly
        targets.LeftUpperLeg = { x: -0.025, y: 0, z: -0.02 };
        targets.RightUpperLeg = { x: -0.025, y: 0, z: 0.02 };
        targets.LeftLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.LeftFoot = { x: -0.025, y: 0, z: 0 };
        targets.RightFoot = { x: -0.025, y: 0, z: 0 };

        // Gentle shoulder lead on waving side
        targets[hand + 'Shoulder'] = { x: 0, y: 0.04 * side * raised, z: (-0.06 * raised + breath * 0.35) * side };
        targets[other + 'Shoulder'] = { x: 0, y: 0, z: (-0.01 - breath * 0.35) * side };

        // Waving arm: elbow stays near shoulder height (z ≈ +0.16*side) with cheerful ~95° upward wave beside face
        targets[hand + 'UpperArm'] = {
            x: THREE_LERP(-0.08, -0.24, raised),
            y: THREE_LERP(0.04, 0.32, raised) * side,
            z: THREE_LERP(1.24, 0.16, raised) * side
        };
        targets[hand + 'LowerArm'] = {
            x: THREE_LERP(-0.05, 0.10, raised),
            y: THREE_LERP(0.19, 0.34, raised) * side + wave * 0.32 * side,
            z: THREE_LERP(0.04, -1.56, raised) * side + wave * side
        };
        targets[hand + 'Hand'] = {
            x: 0.08 * raised,
            y: wave * 0.24 * side,
            z: (0.04 + wristWave) * side
        };

        // Opposite arm hangs cleanly just outside skirt (zero outward flare!)
        targets[other + 'UpperArm'] = { x: -0.09 + sway * 0.5, y: -0.04 * side, z: (-1.26 - breath * 0.3) * side };
        targets[other + 'LowerArm'] = { x: -0.04, y: (-0.22 + sway * 0.5) * side, z: -0.04 * side };
        targets[other + 'Hand'] = { x: 0.02, y: 0, z: -0.04 * side };
    }

    /**
     * BOW: Respectful Japanese ~35° anime bow (descend -> hold -> rise) with grounded legs
     * and both arms hanging neatly along the front of the thighs (ZERO outward flaring!).
     */
    static solveBow(time, targets, restHipsY = 0.75) {
        // Synced cleanly to 1.8s duration (descend 0..0.52s -> hold 0.52..1.18s -> rise 1.18..1.80s)
        const period = 1.85;
        const phase = ((time % period) + period) % period;
        const evalBow = (t) => {
            if (t < 0.52) {
                const u = t / 0.52;
                return u * u * (3 - 2 * u);
            }
            if (t < 1.18) return 1.0;
            const u = Math.min(1, (t - 1.18) / 0.62);
            return 1.0 - u * u * (3 - 2 * u);
        };
        const s = evalBow(phase);
        const sLag = evalBow(Math.max(0, phase - 0.10));
        const breath = Math.sin(time * 1.7) * 0.008 * (1 - s * 0.75);

        // Grounded legs with matching tiny knee flex so boots stay firmly on top of the floor
        const knee = 0.06 * s;
        targets.Hips = { x: 0.07 * s, y: 0, z: 0, posY: restHipsY - 0.005 * s + breath * 0.1 };
        targets.Spine = { x: 0.25 * s + breath * 0.25, y: 0, z: 0 };
        targets.Chest = { x: 0.18 * s + breath * 0.5, y: 0, z: 0 };
        targets.UpperChest = { x: 0.10 * s + breath, y: 0, z: 0 };
        targets.Neck = { x: 0.07 * sLag, y: 0, z: 0 };
        targets.Head = { x: 0.17 * sLag, y: 0, z: 0 }; // Respectful lowered gaze

        targets.LeftShoulder = { x: 0.05 * s, y: -0.04 * s, z: -0.02 * s };
        targets.RightShoulder = { x: 0.05 * s, y: 0.04 * s, z: 0.02 * s };

        targets.LeftUpperLeg = { x: -knee * 0.5, y: 0, z: -0.015 };
        targets.RightUpperLeg = { x: -knee * 0.5, y: 0, z: 0.015 };
        targets.LeftLowerLeg = { x: knee, y: 0, z: 0 };
        targets.RightLowerLeg = { x: knee, y: 0, z: 0 };
        targets.LeftFoot = { x: -knee * 0.5, y: 0, z: 0 };
        targets.RightFoot = { x: -knee * 0.5, y: 0, z: 0 };

        // Both arms hang neatly along the front-outer thighs (clear of puffed apron, ZERO outward flare!)
        targets.LeftUpperArm = { x: -0.32 * s - 0.09, y: -0.05 * s, z: -1.24 - 0.02 * s };
        targets.RightUpperArm = { x: -0.32 * s - 0.09, y: 0.05 * s, z: 1.24 + 0.02 * s };
        targets.LeftLowerArm = { x: -0.04 * sLag, y: -0.24 - 0.16 * sLag, z: -0.04 * sLag };
        targets.RightLowerArm = { x: -0.04 * sLag, y: 0.24 + 0.16 * sLag, z: 0.04 * sLag };
        targets.LeftHand = { x: 0.05 * sLag, y: 0, z: -0.04 * sLag };
        targets.RightHand = { x: 0.05 * sLag, y: 0, z: 0.04 * sLag };
    }

    /**
     * MEDITATE / ZEN: Serene seated seiza posture cleanly grounded on top of floor,
     * straight calm spine, deep slow breathing, and hands resting gently on lap/thighs.
     */
    static solveMeditate(time, targets, restHipsY = 0.75) {
        const deepBreath = Math.sin(time * 1.15) * 0.020;
        const upperBreath = Math.sin(time * 1.15 - 0.22) * 0.022;

        // Calibrated seiza hip height so folded calves & boots rest cleanly ON TOP of floor (bootY ≈ +0.003m!)
        targets.Hips = { x: 0.02, y: 0, z: 0, posY: 0.330 + deepBreath * 0.004 };
        targets.Spine = { x: -0.02 + deepBreath * 0.2, y: 0, z: 0 };
        targets.Chest = { x: deepBreath * 0.7, y: 0, z: 0 };
        targets.UpperChest = { x: upperBreath, y: 0, z: 0 };
        targets.Neck = { x: 0.02, y: 0, z: 0 };
        targets.Head = { x: 0.07 - upperBreath * 0.15, y: 0, z: 0 };
        targets.LeftShoulder = { x: 0, y: 0, z: -upperBreath * 0.4 };
        targets.RightShoulder = { x: 0, y: 0, z: upperBreath * 0.4 };

        // Traditional Japanese seiza folded knees & level tucked boots resting cleanly on ground
        targets.LeftUpperLeg = { x: -0.86, y: 0.03, z: -0.06 };
        targets.RightUpperLeg = { x: -0.86, y: -0.03, z: 0.06 };
        targets.LeftLowerLeg = { x: 2.38, y: 0, z: -0.02 };
        targets.RightLowerLeg = { x: 2.38, y: 0, z: 0.02 };
        targets.LeftFoot = { x: -1.52, y: 0, z: 0 };
        targets.RightFoot = { x: -1.52, y: 0, z: 0 };

        // Hands resting peacefully inward on thighs / lap (dhyana mudra; refined by lap IK in retargeter)
        targets.LeftUpperArm = { x: -0.24, y: -0.10, z: -1.26 };
        targets.RightUpperArm = { x: -0.24, y: 0.10, z: 1.26 };
        targets.LeftLowerArm = { x: -0.06, y: -1.02, z: -0.34 };
        targets.RightLowerArm = { x: -0.06, y: 1.02, z: 0.34 };
        targets.LeftHand = { x: 0.10, y: 0.12, z: -0.08 };
        targets.RightHand = { x: 0.10, y: -0.12, z: 0.08 };
    }

    /**
     * VIBE DANCE: Cute expressive anime groove with rhythmic hip sway, grounded beat bounce,
     * and natural alternating bent-elbow arm grooves in front of torso (never flared straight!).
     */
    static solveVibeDance(time, targets, restHipsY = 0.75) {
        const beat = time * Math.PI * 3.0;
        const shift = Math.sin(beat * 0.5);
        const torsion = Math.cos(beat * 0.5 - 0.40);
        const dip = 0.5 + 0.5 * Math.cos(beat);
        const headBounce = 0.5 + 0.5 * Math.cos(beat - 0.32);
        const knee = 0.07 + 0.11 * dip;

        targets.Hips = {
            x: 0.02,
            y: 0.08 * torsion,
            z: 0.06 * shift,
            posY: restHipsY - 0.004 - 0.011 * dip,
            posX: 0.032 * shift
        };
        targets.Spine = { x: 0.04 * dip, y: -0.085 * torsion, z: -0.048 * shift };
        targets.Chest = { x: 0.015, y: -0.04 * torsion, z: -0.026 * shift };
        targets.UpperChest = { x: -0.015 * dip, y: 0.025 * torsion, z: 0 };
        targets.Neck = { x: 0.015 * headBounce, y: 0.02 * torsion, z: -0.018 * shift };
        targets.Head = { x: -0.04 + 0.045 * headBounce, y: 0.045 * torsion, z: -0.055 * shift };

        // Rhythmic shoulder pop
        targets.LeftShoulder = { x: 0, y: -0.03 * torsion, z: -0.035 * Math.max(0, shift) };
        targets.RightShoulder = { x: 0, y: 0.03 * torsion, z: 0.035 * Math.max(0, -shift) };

        // Grounded bouncy knees with matching ankle counter-flex so boots stay planted on floor
        const kneeL = knee + 0.04 * Math.max(0, -shift);
        const kneeR = knee + 0.04 * Math.max(0, shift);
        targets.LeftUpperLeg = { x: -kneeL * 0.52, y: 0.02, z: -0.045 - 0.04 * shift };
        targets.RightUpperLeg = { x: -kneeR * 0.52, y: -0.02, z: 0.045 - 0.04 * shift };
        targets.LeftLowerLeg = { x: kneeL, y: 0, z: 0 };
        targets.RightLowerLeg = { x: kneeR, y: 0, z: 0 };
        targets.LeftFoot = { x: -kneeL * 0.48, y: 0, z: -0.012 };
        targets.RightFoot = { x: -kneeR * 0.48, y: 0, z: 0.012 };

        // Cute alternating idol arm groove: one arm pops cheerfully up-forward while the opposite swings relaxed near waist
        const swing = Math.sin(beat * 0.5 - 0.32);
        const grooveL = 0.5 + 0.5 * swing;
        const grooveR = 0.5 - 0.5 * swing;
        const hands = Math.sin(beat * 0.5 - 0.72);

        targets.LeftUpperArm = {
            x: -0.22 - 0.48 * grooveL,
            y: -0.08 - 0.16 * grooveL,
            z: -1.24 + 0.52 * grooveL
        };
        targets.RightUpperArm = {
            x: -0.22 - 0.48 * grooveR,
            y: 0.08 + 0.16 * grooveR,
            z: 1.24 - 0.52 * grooveR
        };
        // Expressive alternating bent elbows: lifted arm folds playfully upward-inward, lower arm relaxes naturally
        targets.LeftLowerArm = {
            x: 0.06 * grooveL,
            y: -0.58 - 0.92 * grooveL,
            z: -0.08 - 0.18 * grooveL
        };
        targets.RightLowerArm = {
            x: 0.06 * grooveR,
            y: 0.58 + 0.92 * grooveR,
            z: 0.08 + 0.18 * grooveR
        };
        targets.LeftHand = { x: 0.10 + 0.20 * hands, y: 0.12 * hands, z: -0.10 - 0.16 * hands };
        targets.RightHand = { x: 0.10 - 0.20 * hands, y: -0.12 * hands, z: 0.10 - 0.16 * hands };
    }

    /**
     * PHOTO POSE: Adorable anime V-sign portrait pose — right hand tucked beside cheek,
     * left hand poised daintily on hip/waist, playful hip pop & ~14° head tilt.
     */
    static solvePhotoPose(time, targets, restHipsY = 0.75) {
        const breath = Math.sin(time * 1.9) * 0.012;
        const sway = Math.sin(time * 1.05) * 0.014;
        const wristBob = Math.sin(time * 2.4 - 0.4) * 0.030;

        // Playful hip pop with grounded stance legs
        targets.Hips = { x: 0.015, y: -0.06 + sway * 0.35, z: 0.095 + sway * 0.3, posY: restHipsY - 0.007 + breath * 0.15, posX: -0.022 };
        targets.Spine = { x: 0.015 + breath * 0.25, y: 0.05 - sway * 0.25, z: -0.065 - sway * 0.2 };
        targets.Chest = { x: breath * 0.65, y: 0.02, z: -0.035 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };

        // Charming ~14° head tilt looking warmly toward the camera
        targets.Neck = { x: 0, y: -0.02, z: 0.055 + sway * 0.2 };
        targets.Head = { x: -0.04 + Math.sin(time * 1.9 - 0.3) * 0.015, y: -0.09 + sway * 0.5, z: 0.21 + sway * 0.4 };
        targets.LeftShoulder = { x: 0.02, y: 0.04, z: -0.02 - breath * 0.35 };
        targets.RightShoulder = { x: -0.02, y: 0.06, z: -0.04 + breath * 0.35 };

        // Stylish grounded contrapposto legs (matching ankle flex so boots stay flat on floor)
        targets.LeftUpperLeg = { x: -0.04, y: 0.02, z: -0.06 };
        targets.RightUpperLeg = { x: -0.07, y: -0.04, z: 0.11 };
        targets.LeftLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0.14, y: 0, z: 0 };
        targets.LeftFoot = { x: -0.02, y: 0, z: 0 };
        targets.RightFoot = { x: -0.07, y: 0, z: 0 };

        // Right arm: elbow comfortably down-forward, hand tucked right beside cheek (refined by IK)
        targets.RightUpperArm = { x: -0.78 - breath * 0.35, y: 0.32, z: 0.88 + sway * 0.25 };
        targets.RightLowerArm = { x: 0.16 + wristBob * 0.25, y: 1.82, z: 0.36 + wristBob * 0.3 };
        targets.RightHand = { x: 0.08 + wristBob * 0.5, y: -0.12, z: -0.10 + wristBob * 0.6 };

        // Left arm: hand tucked daintily onto left waist/hip with classic elbow triangle (refined by IK)
        targets.LeftUpperArm = { x: 0.12, y: 0.22, z: -1.04 - breath * 0.25 };
        targets.LeftLowerArm = { x: -0.08, y: -1.35, z: -0.52 };
        targets.LeftHand = { x: 0.08, y: 0.12, z: -0.18 };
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

        targets.Hips = { x: -0.04 * reach, y: 0, z: sideSway * 0.35, posY: restHipsY + 0.003 * reach };
        targets.Spine = { x: -0.12 * reach, y: 0, z: sideSway * 0.65 };
        targets.Chest = { x: -0.10 * reach, y: 0, z: sideSway * 0.5 };
        targets.UpperChest = { x: 0.06 * reach, y: 0, z: sideSway * 0.25 };
        targets.Neck = { x: -0.05 * reach, y: 0, z: sideSway * 0.2 };
        targets.Head = { x: -0.22 * reach, y: sideSway * 0.4, z: sideSway * 0.5 }; // Looking up with relief

        targets.LeftShoulder = { x: 0, y: 0, z: 0.10 * reach };
        targets.RightShoulder = { x: 0, y: 0, z: -0.10 * reach };

        targets.LeftUpperLeg = { x: 0, y: 0, z: -0.02 };
        targets.RightUpperLeg = { x: 0, y: 0, z: 0.02 };
        targets.LeftLowerLeg = { x: 0, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0, y: 0, z: 0 };
        targets.LeftFoot = { x: 0, y: 0, z: 0 };
        targets.RightFoot = { x: 0, y: 0, z: 0 };

        // Sweep both arms cleanly UPWARD overhead in an open graceful stretch (positive L.z, negative R.z!)
        targets.LeftUpperArm = { x: THREE_LERP(-0.09, 0.12, reach), y: THREE_LERP(-0.04, -0.18, reach), z: THREE_LERP(-1.26, 1.24, reach) - sideSway * 0.35 };
        targets.RightUpperArm = { x: THREE_LERP(-0.09, 0.12, reach), y: THREE_LERP(0.04, 0.18, reach), z: THREE_LERP(1.26, -1.24, reach) - sideSway * 0.35 };
        targets.LeftLowerArm = { x: 0.04 * reach, y: THREE_LERP(-0.22, -0.28, reach), z: 0.24 * reach };
        targets.RightLowerArm = { x: 0.04 * reach, y: THREE_LERP(0.22, 0.28, reach), z: -0.24 * reach };
        targets.LeftHand = { x: wristFlex, y: 0, z: 0.12 * reach };
        targets.RightHand = { x: wristFlex, y: 0, z: -0.12 * reach };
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

    /* =========================================================================
       WORLD ACTIVITY PROCEDURAL ANIMATIONS (Wave 3 Item 57)
       ========================================================================= */

    /**
     * TIE KUMIHIMO: Kneeling / gentle two-hand braiding & tying gesture for crimson cord.
     */
    static solveTieKumihimo(time, targets, restHipsY = 0.75) {
        const settle = Math.max(0, Math.min(1, time / 0.35));
        const ease = settle * settle * (3 - 2 * settle);
        const braid = Math.sin(time * 4.2) * 0.12 * ease;
        const pull = Math.sin(time * 2.1) * 0.08 * ease;
        const breath = Math.sin(time * 1.45) * 0.014;

        // Gentle half-kneel / crouched reverence (boots stay grounded)
        const kneel = 0.52 * ease;
        targets.Hips = { x: 0.10 * ease, y: 0, z: 0, posY: restHipsY - 0.18 * ease + breath * 0.004, posX: 0 };
        targets.Spine = { x: 0.14 * ease + breath * 0.25, y: 0, z: 0 };
        targets.Chest = { x: 0.10 * ease + breath * 0.6, y: 0, z: 0 };
        targets.UpperChest = { x: 0.04 * ease + breath, y: 0, z: 0 };
        targets.Neck = { x: 0.08 * ease, y: 0, z: 0 };
        targets.Head = { x: 0.18 * ease, y: braid * 0.18, z: 0.03 * ease };

        targets.LeftShoulder = { x: 0.05 * ease, y: -0.06 * ease, z: -0.02 * ease };
        targets.RightShoulder = { x: 0.05 * ease, y: 0.06 * ease, z: 0.02 * ease };

        targets.LeftUpperLeg = { x: -kneel * 0.92, y: 0.04, z: -0.05 };
        targets.RightUpperLeg = { x: -kneel * 0.92, y: -0.04, z: 0.05 };
        targets.LeftLowerLeg = { x: kneel * 1.84, y: 0, z: 0 };
        targets.RightLowerLeg = { x: kneel * 1.84, y: 0, z: 0 };
        targets.LeftFoot = { x: -kneel * 0.92, y: 0, z: 0 };
        targets.RightFoot = { x: -kneel * 0.92, y: 0, z: 0 };

        // Both hands forward delicately tying & tightening the crimson kumihimo cord
        targets.LeftUpperArm = { x: -0.68 * ease + pull * 0.3, y: -0.18 * ease, z: -1.16 + 0.12 * ease };
        targets.RightUpperArm = { x: -0.68 * ease - pull * 0.3, y: 0.18 * ease, z: 1.16 - 0.12 * ease };
        targets.LeftLowerArm = { x: -0.08 * ease + braid * 0.4, y: -1.18 * ease - pull * 0.5, z: -0.28 * ease };
        targets.RightLowerArm = { x: -0.08 * ease - braid * 0.4, y: 1.18 * ease + pull * 0.5, z: 0.28 * ease };
        targets.LeftHand = { x: 0.10 + braid * 0.9, y: 0.16, z: -0.14 - pull * 0.6 };
        targets.RightHand = { x: 0.10 - braid * 0.9, y: -0.16, z: 0.14 + pull * 0.6 };
    }

    /**
     * PET CAT: Gentle crouch + reaching right hand petting arc over a shrine cat.
     */
    static solvePetCat(time, targets, restHipsY = 0.75) {
        const settle = Math.max(0, Math.min(1, time / 0.32));
        const ease = settle * settle * (3 - 2 * settle);
        const stroke = Math.sin(time * 4.6) * ease;
        const breath = Math.sin(time * 1.8) * 0.012;

        // Balanced low crouch with boots planted firmly on ground
        const bend = 0.68 * ease;
        targets.Hips = { x: 0.14 * ease, y: -0.05 * ease, z: 0.02 * ease, posY: restHipsY - 0.23 * ease + breath * 0.003, posX: 0 };
        targets.Spine = { x: 0.22 * ease + breath * 0.25, y: 0.04 * ease, z: 0 };
        targets.Chest = { x: 0.14 * ease + breath * 0.55, y: 0.04 * ease, z: 0 };
        targets.UpperChest = { x: 0.06 * ease + breath, y: 0, z: 0 };
        targets.Neck = { x: 0.10 * ease, y: -0.04 * ease, z: 0.04 * ease };
        targets.Head = { x: 0.24 * ease, y: -0.06 * ease + stroke * 0.03, z: 0.10 * ease };

        targets.LeftShoulder = { x: 0.03 * ease, y: 0, z: -0.02 * ease };
        targets.RightShoulder = { x: 0.08 * ease, y: 0.06 * ease, z: 0.02 * ease };

        targets.LeftUpperLeg = { x: -bend * 0.95, y: 0.05, z: -0.06 };
        targets.RightUpperLeg = { x: -bend * 0.95, y: -0.05, z: 0.06 };
        targets.LeftLowerLeg = { x: bend * 1.90, y: 0, z: 0 };
        targets.RightLowerLeg = { x: bend * 1.90, y: 0, z: 0 };
        targets.LeftFoot = { x: -bend * 0.95, y: 0, z: 0 };
        targets.RightFoot = { x: -bend * 0.95, y: 0, z: 0 };

        // Right arm reaches forward-downward in a soothing petting arc
        targets.RightUpperArm = { x: -0.96 * ease + stroke * 0.14, y: 0.14 * ease, z: 1.18 - 0.08 * ease };
        targets.RightLowerArm = { x: -0.18 * ease + stroke * 0.10, y: 0.52 * ease - stroke * 0.16, z: -0.06 * ease };
        targets.RightHand = { x: 0.26 * ease + stroke * 0.18, y: -0.08 * ease, z: 0.06 * ease };

        // Left hand rests steadily near left knee for balance
        targets.LeftUpperArm = { x: -0.44 * ease, y: 0.08 * ease, z: -1.24 };
        targets.LeftLowerArm = { x: -0.10 * ease, y: -0.58 * ease, z: 0.08 * ease };
        targets.LeftHand = { x: 0.12 * ease, y: 0, z: -0.04 * ease };
    }

    /**
     * POUR BUCKET: Lifting & tipping a hinoki wooden bath bucket in a warm onsen rinse cycle.
     */
    static solvePourBucket(time, targets, restHipsY = 0.75) {
        const period = 2.6;
        const p = (((time % period) + period) % period) / period;
        let lift = 0;
        let tip = 0;
        if (p < 0.35) {
            const u = p / 0.35;
            lift = u * u * (3 - 2 * u);
        } else if (p < 0.72) {
            lift = 1.0;
            const u = (p - 0.35) / 0.37;
            tip = Math.sin(u * Math.PI);
        } else {
            const u = (p - 0.72) / 0.28;
            lift = 1.0 - u * u * (3 - 2 * u);
        }
        const breath = Math.sin(time * 1.6) * 0.012;

        targets.Hips = { x: 0.02 + 0.03 * tip, y: 0, z: 0, posY: restHipsY - 0.015 * lift + breath * 0.003, posX: 0 };
        targets.Spine = { x: -0.05 * lift + 0.08 * tip, y: 0, z: 0 };
        targets.Chest = { x: -0.04 * lift + 0.06 * tip, y: 0, z: 0 };
        targets.UpperChest = { x: breath, y: 0, z: 0 };
        targets.Neck = { x: -0.04 * lift + 0.08 * tip, y: 0, z: 0 };
        targets.Head = { x: -0.10 * lift + 0.16 * tip, y: 0, z: 0.03 * tip };

        targets.LeftUpperLeg = { x: -0.04, y: 0.02, z: -0.04 };
        targets.RightUpperLeg = { x: -0.04, y: -0.02, z: 0.04 };
        targets.LeftLowerLeg = { x: 0.08, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0.08, y: 0, z: 0 };
        targets.LeftFoot = { x: -0.04, y: 0, z: 0 };
        targets.RightFoot = { x: -0.04, y: 0, z: 0 };

        // Both hands grip sides of hinoki bucket, lift to shoulder level, then tip forward cleanly
        targets.LeftUpperArm = { x: THREE_LERP(-0.34, -1.12, lift) - 0.12 * tip, y: -0.16, z: THREE_LERP(-1.22, -0.96, lift) };
        targets.RightUpperArm = { x: THREE_LERP(-0.34, -1.12, lift) - 0.12 * tip, y: 0.16, z: THREE_LERP(1.22, 0.96, lift) };
        targets.LeftLowerArm = { x: -0.10, y: THREE_LERP(-0.78, -1.28, lift) + 0.22 * tip, z: -0.16 };
        targets.RightLowerArm = { x: -0.10, y: THREE_LERP(0.78, 1.28, lift) - 0.22 * tip, z: 0.16 };
        targets.LeftHand = { x: 0.06 + 0.58 * tip, y: 0.10, z: -0.10 };
        targets.RightHand = { x: 0.06 + 0.58 * tip, y: -0.10, z: 0.10 };
    }

    /**
     * ROAST MARSHMALLOW: Seated or standing holding skewer steadily over campfire with slow wrist turn.
     */
    static solveRoastMarshmallow(time, targets, restHipsY = 0.75, isSeated = false, isHighStool = false) {
        if (isSeated) {
            this.applySeatedLegBase(targets, restHipsY, isHighStool);
        } else {
            const breath = Math.sin(time * 1.7) * 0.012;
            targets.Hips = { x: 0.03, y: -0.04, z: 0, posY: restHipsY - 0.008 + breath * 0.003, posX: 0 };
            targets.LeftUpperLeg = { x: -0.035, y: 0.02, z: -0.03 };
            targets.RightUpperLeg = { x: -0.035, y: -0.02, z: 0.03 };
            targets.LeftLowerLeg = { x: 0.07, y: 0, z: 0 };
            targets.RightLowerLeg = { x: 0.07, y: 0, z: 0 };
            targets.LeftFoot = { x: -0.035, y: 0, z: 0 };
            targets.RightFoot = { x: -0.035, y: 0, z: 0 };
        }

        const breath = Math.sin(time * 1.75) * 0.012;
        const slowTurn = Math.sin(time * 1.45) * 0.24;
        const steadyBob = Math.sin(time * 2.1) * 0.022;

        targets.Spine = { x: 0.10 + breath * 0.25, y: -0.04, z: 0 };
        targets.Chest = { x: 0.07 + breath * 0.55, y: -0.03, z: 0 };
        targets.UpperChest = { x: 0.03 + breath, y: 0, z: 0 };
        targets.Neck = { x: 0.04, y: 0.02, z: 0 };
        targets.Head = { x: 0.12 + steadyBob * 0.4, y: 0.03, z: 0.05 };

        // Right arm extends skewer carefully over fire with gentle wrist rotation
        targets.RightUpperArm = { x: -0.66 + steadyBob, y: 0.14, z: 1.18 };
        targets.RightLowerArm = { x: -0.14, y: 0.84 + steadyBob * 0.5, z: -0.14 };
        targets.RightHand = { x: 0.08 + slowTurn * 0.25, y: -0.10, z: 0.12 + slowTurn };

        // Left arm rests warmly near knee / campfire glow
        targets.LeftUpperArm = { x: -0.34, y: 0.10, z: -1.24 };
        targets.LeftLowerArm = { x: -0.12, y: -0.68, z: 0.14 };
        targets.LeftHand = { x: 0.08, y: 0.06, z: -0.04 };
    }

    /**
     * BINOCULARS: Both hands raised cradling eyepieces in front of eyes with slow horizon scan.
     */
    static solveBinoculars(time, targets, restHipsY = 0.75) {
        const settle = Math.max(0, Math.min(1, time / 0.30));
        const ease = settle * settle * (3 - 2 * settle);
        const scanYaw = Math.sin(time * 0.55) * 0.22 * ease;
        const scanPitch = Math.sin(time * 0.38 + 0.8) * 0.055 * ease;
        const breath = Math.sin(time * 1.55) * 0.011;

        targets.Hips = { x: 0.01, y: scanYaw * 0.18, z: 0, posY: restHipsY - 0.004 + breath * 0.003, posX: 0 };
        targets.Spine = { x: 0.02 + breath * 0.25, y: scanYaw * 0.28, z: 0 };
        targets.Chest = { x: 0.02 + breath * 0.6, y: scanYaw * 0.34, z: 0 };
        targets.UpperChest = { x: breath, y: scanYaw * 0.14, z: 0 };
        targets.Neck = { x: scanPitch * 0.35, y: scanYaw * 0.18, z: 0 };
        targets.Head = { x: -0.04 + scanPitch * 0.65, y: scanYaw * 0.22, z: 0 };

        targets.LeftShoulder = { x: -0.03 * ease, y: -0.06 * ease, z: -0.02 * ease };
        targets.RightShoulder = { x: -0.03 * ease, y: 0.06 * ease, z: 0.02 * ease };

        targets.LeftUpperLeg = { x: -0.025, y: 0.02, z: -0.025 };
        targets.RightUpperLeg = { x: -0.025, y: -0.02, z: 0.025 };
        targets.LeftLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.LeftFoot = { x: -0.025, y: 0, z: 0 };
        targets.RightFoot = { x: -0.025, y: 0, z: 0 };

        // Both arms lifted cleanly so hands cradle binocular eyepieces right in front of eyes
        targets.LeftUpperArm = { x: -0.96 * ease + scanPitch * 0.5, y: -0.22 * ease, z: -0.96 + 0.08 * ease };
        targets.RightUpperArm = { x: -0.96 * ease + scanPitch * 0.5, y: 0.22 * ease, z: 0.96 - 0.08 * ease };
        targets.LeftLowerArm = { x: 0.14 * ease, y: -1.86 * ease, z: -0.34 * ease };
        targets.RightLowerArm = { x: 0.14 * ease, y: 1.86 * ease, z: 0.34 * ease };
        targets.LeftHand = { x: -0.14 * ease, y: 0.18 * ease, z: -0.12 * ease };
        targets.RightHand = { x: -0.14 * ease, y: -0.18 * ease, z: 0.12 * ease };
    }

    /**
     * RELEASE LANTERN: Gentle crouched two-hand push forward onto the river surface (Tōrō Nagashi).
     */
    static solveReleaseLantern(time, targets, restHipsY = 0.75) {
        const period = 3.0;
        const p = Math.min(1, time / period);
        let crouch = 0;
        let push = 0;
        if (p < 0.32) {
            const u = p / 0.32;
            crouch = u * u * (3 - 2 * u);
        } else if (p < 0.72) {
            crouch = 1.0;
            const u = (p - 0.32) / 0.40;
            push = u * u * (3 - 2 * u);
        } else {
            const u = (p - 0.72) / 0.28;
            const easeOut = 1.0 - u * u * (3 - 2 * u);
            crouch = 0.35 + 0.65 * easeOut;
            push = easeOut;
        }
        const breath = Math.sin(time * 1.4) * 0.012;

        const bend = 0.64 * crouch;
        targets.Hips = { x: 0.12 * crouch, y: 0, z: 0, posY: restHipsY - 0.22 * crouch + breath * 0.003, posX: 0 };
        targets.Spine = { x: 0.20 * crouch + 0.08 * push, y: 0, z: 0 };
        targets.Chest = { x: 0.12 * crouch + 0.05 * push, y: 0, z: 0 };
        targets.UpperChest = { x: 0.04 * crouch + breath, y: 0, z: 0 };
        targets.Neck = { x: 0.06 * crouch, y: 0, z: 0 };
        targets.Head = { x: 0.20 * crouch - 0.08 * push, y: 0, z: 0 };

        targets.LeftUpperLeg = { x: -bend * 0.94, y: 0.04, z: -0.05 };
        targets.RightUpperLeg = { x: -bend * 0.94, y: -0.04, z: 0.05 };
        targets.LeftLowerLeg = { x: bend * 1.88, y: 0, z: 0 };
        targets.RightLowerLeg = { x: bend * 1.88, y: 0, z: 0 };
        targets.LeftFoot = { x: -bend * 0.94, y: 0, z: 0 };
        targets.RightFoot = { x: -bend * 0.94, y: 0, z: 0 };

        // Both palms cradle the lantern low and push smoothly forward onto the river current
        targets.LeftUpperArm = { x: -0.78 * crouch - 0.26 * push, y: -0.14 * crouch, z: -1.16 + 0.08 * crouch };
        targets.RightUpperArm = { x: -0.78 * crouch - 0.26 * push, y: 0.14 * crouch, z: 1.16 - 0.08 * crouch };
        targets.LeftLowerArm = { x: -0.10 * crouch, y: -0.96 * crouch + 0.56 * push, z: -0.14 * crouch };
        targets.RightLowerArm = { x: -0.10 * crouch, y: 0.96 * crouch - 0.56 * push, z: 0.14 * crouch };
        targets.LeftHand = { x: 0.14 * crouch - 0.12 * push, y: 0.14 * crouch, z: -0.08 };
        targets.RightHand = { x: 0.14 * crouch - 0.12 * push, y: -0.14 * crouch, z: 0.08 };
    }

    /**
     * EAT RAMEN: Left hand holding warm ramen bowl, right hand lifting chopsticks smoothly to mouth.
     */
    static solveEatRamen(time, targets, restHipsY = 0.75) {
        const cycle = (time * 0.95) % (Math.PI * 2);
        const liftRaw = 0.5 + 0.5 * Math.sin(cycle - Math.PI * 0.45);
        const lift = liftRaw * liftRaw * (3 - 2 * liftRaw);
        const savorNod = Math.sin(cycle * 2.0) * 0.035;
        const breath = Math.sin(time * 1.7) * 0.012;

        targets.Hips = { x: 0.02, y: 0.02 * lift, z: 0, posY: restHipsY - 0.005 + breath * 0.003, posX: 0 };
        targets.Spine = { x: 0.06 + 0.03 * (1 - lift) + breath * 0.25, y: 0, z: 0 };
        targets.Chest = { x: 0.05 + breath * 0.6, y: 0, z: 0 };
        targets.UpperChest = { x: 0.02 + breath, y: 0, z: 0 };
        targets.Neck = { x: 0.05 - 0.04 * lift, y: 0, z: 0 };
        targets.Head = { x: 0.14 - 0.16 * lift + savorNod, y: 0.03 * lift, z: 0.04 * lift };

        targets.LeftUpperLeg = { x: -0.025, y: 0.02, z: -0.02 };
        targets.RightUpperLeg = { x: -0.025, y: -0.02, z: 0.02 };
        targets.LeftLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.RightLowerLeg = { x: 0.05, y: 0, z: 0 };
        targets.LeftFoot = { x: -0.025, y: 0, z: 0 };
        targets.RightFoot = { x: -0.025, y: 0, z: 0 };

        // Left hand cradles warm ramen bowl comfortably at chest/waist level
        targets.LeftUpperArm = { x: -0.58, y: -0.22, z: -1.16 };
        targets.LeftLowerArm = { x: -0.04, y: -1.32, z: -0.22 };
        targets.LeftHand = { x: 0.16, y: 0.20, z: -0.10 };

        // Right hand dips chopsticks into bowl then lifts noodles cleanly to mouth
        targets.RightUpperArm = { x: THREE_LERP(-0.56, -0.84, lift), y: THREE_LERP(0.24, 0.44, lift), z: THREE_LERP(1.18, 1.02, lift) };
        targets.RightLowerArm = { x: THREE_LERP(-0.08, 0.14, lift), y: THREE_LERP(1.18, 1.82, lift), z: THREE_LERP(0.08, 0.34, lift) };
        targets.RightHand = { x: THREE_LERP(0.14, -0.16, lift), y: -0.24, z: 0.10 };
    }
}

function THREE_LERP(a, b, t) {
    return a + (b - a) * Math.max(0, Math.min(1, t));
}
