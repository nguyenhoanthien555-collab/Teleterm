import * as THREE from 'three';

/**
 * TELETERM 3D — SECONDARY MOTION & SPRING-DAMPER DYNAMICS SOLVER
 * Eliminates robotic stiffness across hair, ribbons, skirts, accessories, and spine.
 *
 * Semi-Implicit Euler Damped Harmonic Oscillator:
 * F_spring = -k * (theta - theta_rest)
 * F_damping = -c * velocity
 * a = (F_spring + F_damping + F_inertia + F_wind) / mass
 * v = clamp(v + a * dt, -maxVel, maxVel)
 * theta = clamp(theta + v * dt, -maxAngle, maxAngle)
 *
 * Deterministic across 30/60/120/144 Hz via fixed-timestep substepping with steps < 3 clamp.
 */
export const FIXED_SECONDARY_DT = 1 / 60; // 16.666ms per sub-step
export const MAX_SECONDARY_STEPS = 3;     // Step clamp (steps < 3) to prevent spring explosion

export class SecondaryMotionSolver {
    constructor(model, options = {}) {
        this.model = model;
        this.stiffness = options.stiffness || 140.0; // Spring restorative strength
        this.damping = options.damping || 14.0;      // Energy dissipation factor
        this.maxDisplacement = options.maxDisplacement || 0.42; // Radian limit to prevent unnatural deformation
        this.skipHairAndSkirt = !!options.skipHairAndSkirt;

        // Node state tracking: bone.uuid -> node (and depth-ordered array for hierarchical waves)
        this.nodes = new Map();
        this.orderedNodes = [];

        // Character inertia tracking
        this.prevPos = new THREE.Vector3();
        this.velocity = new THREE.Vector3();
        this.acceleration = new THREE.Vector3();
        this.prevRotY = 0;
        this.angularVelocityY = 0;
        this.hasRootSample = false;

        // Fixed-timestep physics accumulator (steps < 3) and deterministic internal clock
        this.physicsAccumulator = 0;
        this.simTime = 0;

        // Spine follow-through state
        this.spineLagX = 0;
        this.spineLagZ = 0;
        this.spineLagVelX = 0;
        this.spineLagVelZ = 0;

        // Zero-allocation reusable return object
        this._spineFollowResult = { pitch: 0, roll: 0, turnLag: 0 };

        this.initialized = false;
        this.initBones();
    }

    initBones() {
        if (!this.model) return;
        this.nodes.clear();
        this.orderedNodes.length = 0;

        const candidates = [];
        const candidateSet = new Set();
        this.model.traverse((child) => {
            if (!child.isBone) return;
            const name = child.name;
            const isHair = name.includes('Hair');
            const isRibbon = name.includes('Ribbon');
            const isSkirt = name.includes('Skirt');
            const isAccessory = name.includes('Sleeve') || name.includes('Coat') || name.includes('Tie');

            if (this.skipHairAndSkirt && (isHair || isRibbon || isSkirt)) {
                return;
            }

            if (isHair || isRibbon || isSkirt || isAccessory) {
                candidates.push({ child, isHair, isRibbon, isSkirt });
                candidateSet.add(child);
            }
        });

        for (let i = 0; i < candidates.length; i++) {
            const { child, isHair, isRibbon, isSkirt } = candidates[i];
            let depth = 0;
            let cursor = child.parent;
            while (cursor && candidateSet.has(cursor)) {
                depth++;
                cursor = cursor.parent;
            }
            const depthSoften = Math.pow(0.82, Math.min(depth, 4));
            const baseStiffness = isHair ? 180.0 : (isRibbon ? 115.0 : (isSkirt ? 160.0 : 150.0));
            const baseDamping = isHair ? 18.0 : (isRibbon ? 10.0 : (isSkirt ? 16.0 : 14.0));
            const nodeType = isHair ? 'hair' : (isRibbon ? 'ribbon' : (isSkirt ? 'skirt' : 'accessory'));

            const node = {
                bone: child,
                type: nodeType,
                depth,
                parentUuid: candidateSet.has(child.parent) ? child.parent.uuid : null,
                parentNode: null,
                phase: (i * 0.43) % (Math.PI * 2),
                angleX: 0,
                velX: 0,
                angleZ: 0,
                velZ: 0,
                restRot: { x: child.rotation.x, y: child.rotation.y, z: child.rotation.z },
                stiffness: baseStiffness * depthSoften,
                damping: baseDamping * (0.86 + 0.14 * depthSoften),
                mass: (isHair ? 0.35 : (isRibbon ? 0.20 : (isSkirt ? 0.65 : 0.50))) * (1.0 - Math.min(depth, 3) * 0.08),
                parentFollow: depth > 0 ? Math.min(0.45, 0.24 + depth * 0.07) : 0
            };
            this.nodes.set(child.uuid, node);
            this.orderedNodes.push(node);
        }

        for (let i = 0; i < this.orderedNodes.length; i++) {
            const node = this.orderedNodes[i];
            if (node.parentUuid) {
                node.parentNode = this.nodes.get(node.parentUuid) || null;
            }
        }
        // Sort ascending by hierarchy depth so parents always integrate before children
        this.orderedNodes.sort((a, b) => a.depth - b.depth);
        this.initialized = true;
    }

    /**
     * Updates physics simulation step with analytical timestep clamping and fixed accumulator (steps < 3)
     * @param {number} delta - Frame delta in seconds
     * @param {THREE.Vector3} currentPos - Current world position of avatar root
     * @param {number} currentRotY - Current avatar facing angle in radians
     * @param {number} windIntensity - World wind strength
     */
    update(delta, currentPos, currentRotY = 0, windIntensity = 0.5) {
        if (!this.initialized || !Number.isFinite(delta) || delta <= 0.0001) return;

        // 1. Calculate linear avatar velocity and acceleration for inertia
        const dtEst = Math.min(delta, 0.10);
        if (currentPos) {
            const reset = !this.hasRootSample || this.prevPos.distanceToSquared(currentPos) > (0.26 + dtEst * 7) ** 2;
            if (reset) {
                this.velocity.set(0, 0, 0);
                this.acceleration.set(0, 0, 0);
                this.prevRotY = currentRotY;
                this.angularVelocityY = 0;
                this.hasRootSample = true;
            } else {
                const ease = 1 - Math.exp(-18 * dtEst);
                this.acceleration.subVectors(currentPos, this.prevPos).multiplyScalar(1 / dtEst);
                this.acceleration.sub(this.velocity).multiplyScalar(ease / dtEst);
                this.velocity.addScaledVector(this.acceleration, dtEst);
            }
            this.prevPos.copy(currentPos);
        }

        // 2. Calculate angular turning velocity
        let dRot = currentRotY - this.prevRotY;
        while (dRot > Math.PI) dRot -= Math.PI * 2;
        while (dRot < -Math.PI) dRot += Math.PI * 2;
        this.angularVelocityY = THREE.MathUtils.lerp(this.angularVelocityY, dRot / dtEst, Math.min(1.0, dtEst * 10.0));
        this.prevRotY = currentRotY;

        // 3. Fixed-Timestep Accumulator with strict anti-explosion step clamp (steps < MAX_SECONDARY_STEPS)
        const clampedDelta = Math.min(delta, FIXED_SECONDARY_DT * MAX_SECONDARY_STEPS);
        this.physicsAccumulator = (this.physicsAccumulator || 0) + clampedDelta;

        const safeWind = Number.isFinite(windIntensity) ? THREE.MathUtils.clamp(windIntensity, 0, 3.0) : 0.5;
        let steps = 0;
        while (this.physicsAccumulator >= FIXED_SECONDARY_DT && steps < MAX_SECONDARY_STEPS) {
            this.simTime += FIXED_SECONDARY_DT;
            this._substepPhysics(FIXED_SECONDARY_DT, safeWind);
            this.physicsAccumulator -= FIXED_SECONDARY_DT;
            steps++;
        }
        if (this.physicsAccumulator > FIXED_SECONDARY_DT) {
            this.physicsAccumulator = 0;
        }
    }

    _substepPhysics(dt, windIntensity) {
        // 1. Update Spine Follow-Through (local forward & lateral frame)
        const sinY = Math.sin(this.prevRotY);
        const cosY = Math.cos(this.prevRotY);
        const forwardVel = this.velocity.x * sinY + this.velocity.z * cosY;
        const forwardAccel = THREE.MathUtils.clamp(this.acceleration.x * sinY + this.acceleration.z * cosY, -18, 18);
        const sideAccel = THREE.MathUtils.clamp(this.acceleration.x * cosY - this.acceleration.z * sinY, -18, 18);

        const targetSpineLagX = THREE.MathUtils.clamp(-forwardVel * 0.014 - forwardAccel * 0.004, -0.08, 0.08);
        const targetSpineLagZ = THREE.MathUtils.clamp(-this.angularVelocityY * 0.024 - sideAccel * 0.003, -0.12, 0.12);

        const fSpineX = -120.0 * (this.spineLagX - targetSpineLagX) - 15.0 * this.spineLagVelX;
        this.spineLagVelX = THREE.MathUtils.clamp(this.spineLagVelX + fSpineX * dt, -3.5, 3.5);
        this.spineLagX = THREE.MathUtils.clamp(this.spineLagX + this.spineLagVelX * dt, -0.12, 0.12);

        const fSpineZ = -100.0 * (this.spineLagZ - targetSpineLagZ) - 14.0 * this.spineLagVelZ;
        this.spineLagVelZ = THREE.MathUtils.clamp(this.spineLagVelZ + fSpineZ * dt, -3.5, 3.5);
        this.spineLagZ = THREE.MathUtils.clamp(this.spineLagZ + this.spineLagVelZ * dt, -0.16, 0.16);

        // 2. Update each registered secondary bone in depth-first parent->child order
        const t = this.simTime;
        const count = this.orderedNodes.length;
        for (let i = 0; i < count; i++) {
            const node = this.orderedNodes[i];
            const b = node.bone;
            if (!b) continue;

            const wavePhase = t * 2.2 - node.depth * 0.55 + node.phase;
            const windSwayX = (Math.sin(wavePhase) * 0.045 + Math.sin(wavePhase * 2.5) * 0.02) * windIntensity;
            const windSwayZ = Math.cos(wavePhase * 0.85) * 0.032 * windIntensity;

            const parentLagX = node.parentNode ? node.parentNode.angleX * node.parentFollow : 0;
            const parentLagZ = node.parentNode ? node.parentNode.angleZ * node.parentFollow : 0;

            const inertiaForceX = (-forwardAccel * 0.018 - this.velocity.y * 0.025) * node.mass;
            const inertiaForceZ = (this.angularVelocityY * 0.042 * node.mass) - (sideAccel * 0.018 * node.mass);

            const forceX = -node.stiffness * (node.angleX - parentLagX) - node.damping * node.velX + inertiaForceX + windSwayX;
            const forceZ = -node.stiffness * (node.angleZ - parentLagZ) - node.damping * node.velZ + inertiaForceZ + windSwayZ;

            node.velX = THREE.MathUtils.clamp(node.velX + (forceX / node.mass) * dt, -2.8, 2.8);
            node.velZ = THREE.MathUtils.clamp(node.velZ + (forceZ / node.mass) * dt, -2.8, 2.8);

            node.angleX = THREE.MathUtils.clamp(node.angleX + node.velX * dt, -this.maxDisplacement, this.maxDisplacement);
            node.angleZ = THREE.MathUtils.clamp(node.angleZ + node.velZ * dt, -this.maxDisplacement, this.maxDisplacement);

            b.rotation.x = node.restRot.x + node.angleX;
            b.rotation.z = node.restRot.z + node.angleZ;
        }
    }

    /**
     * Returns subtle spine follow-through rotation offsets to blend with retargeter
     */
    getSpineFollowThrough() {
        this._spineFollowResult.pitch = this.spineLagX;
        this._spineFollowResult.roll = this.spineLagZ;
        this._spineFollowResult.turnLag = this.angularVelocityY * 0.012;
        return this._spineFollowResult;
    }
}
