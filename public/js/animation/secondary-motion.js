import * as THREE from 'three';

/**
 * TELETERM 3D — SECONDARY MOTION & SPRING-DAMPER DYNAMICS SOLVER
 * Eliminates robotic stiffness across hair, ribbons, skirts, and spine.
 * 
 * Semi-Implicit Euler Damped Harmonic Oscillator:
 * F_spring = -k * (theta - theta_rest)
 * F_damping = -c * velocity
 * a = (F_spring + F_damping + F_inertia + F_wind) / mass
 * v = clamp(v + a * dt, -maxVel, maxVel)
 * theta = clamp(theta + v * dt, -maxAngle, maxAngle)
 */
export const FIXED_SECONDARY_DT = 1 / 60; // 16.666ms per sub-step
export const MAX_SECONDARY_STEPS = 3;     // Step clamp (steps < 3) to prevent spring explosion

export class SecondaryMotionSolver {
    constructor(model, options = {}) {
        this.model = model;
        this.stiffness = options.stiffness || 140.0; // Spring restorative strength
        this.damping = options.damping || 14.0;     // Energy dissipation factor
        this.maxDisplacement = options.maxDisplacement || 0.42; // Radian limit to prevent unnatural deformation
        this.skipHairAndSkirt = !!options.skipHairAndSkirt;
        
        // Node state tracking: bone.uuid -> { angleX, velX, angleZ, velZ, restRot }
        this.nodes = new Map();
        
        // Character inertia tracking
        this.prevPos = new THREE.Vector3();
        this.velocity = new THREE.Vector3();
        this.acceleration = new THREE.Vector3();
        this.prevRotY = 0;
        this.angularVelocityY = 0;
        this.hasRootSample = false;
        
        // Fixed-timestep physics accumulator (steps < 3)
        this.physicsAccumulator = 0;

        // Spine follow-through state
        this.spineLagX = 0;
        this.spineLagZ = 0;
        this.spineLagVelX = 0;
        this.spineLagVelZ = 0;

        this.initialized = false;
        this.initBones();
    }

    initBones() {
        if (!this.model) return;
        this.model.traverse((child) => {
            if (child.isBone) {
                const name = child.name;
                const isHair = name.includes('Hair');
                const isRibbon = name.includes('Ribbon');
                const isSkirt = name.includes('Skirt');
                const isAccessory = name.includes('Sleeve') || name.includes('Coat') || name.includes('Tie');

                if (this.skipHairAndSkirt && (isHair || isSkirt)) {
                    return;
                }

                if (isHair || isRibbon || isSkirt || isAccessory) {
                    const nodeType = isHair ? 'hair' : (isRibbon ? 'ribbon' : (isSkirt ? 'skirt' : 'accessory'));
                    this.nodes.set(child.uuid, {
                        bone: child,
                        type: nodeType,
                        angleX: 0,
                        velX: 0,
                        angleZ: 0,
                        velZ: 0,
                        restRot: { x: child.rotation.x, y: child.rotation.y, z: child.rotation.z },
                        stiffness: isHair ? 180.0 : (isRibbon ? 120.0 : (isSkirt ? 160.0 : 150.0)),
                        damping: isHair ? 18.0 : (isRibbon ? 10.0 : (isSkirt ? 16.0 : 14.0)),
                        mass: isHair ? 0.35 : (isRibbon ? 0.2 : (isSkirt ? 0.65 : 0.5))
                    });
                }
            }
        });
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
        if (!this.initialized || delta <= 0.0001) return;
        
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

        // 3. Environmental wind oscillation (soft natural breath and gusts)
        const time = performance.now() * 0.001;
        const windSwayX = Math.sin(time * 2.2) * 0.04 * windIntensity + Math.sin(time * 5.7) * 0.02 * windIntensity;
        const windSwayZ = Math.cos(time * 1.8) * 0.03 * windIntensity;

        // 4. Fixed-Timestep Accumulator with anti-explosion step clamp (steps < 3)
        const clampedDelta = Math.min(delta, FIXED_SECONDARY_DT * MAX_SECONDARY_STEPS);
        this.physicsAccumulator = (this.physicsAccumulator || 0) + clampedDelta;

        let steps = 0;
        while (this.physicsAccumulator >= FIXED_SECONDARY_DT && steps < MAX_SECONDARY_STEPS) {
            this._substepPhysics(FIXED_SECONDARY_DT, windSwayX, windSwayZ);
            this.physicsAccumulator -= FIXED_SECONDARY_DT;
            steps++;
        }
        if (this.physicsAccumulator > FIXED_SECONDARY_DT) {
            this.physicsAccumulator = 0;
        }
    }

    _substepPhysics(dt, windSwayX, windSwayZ) {
        // 1. Update Spine Follow-Through
        const targetSpineLagX = THREE.MathUtils.clamp(-this.velocity.z * 0.015, -0.08, 0.08);
        const targetSpineLagZ = THREE.MathUtils.clamp(-this.angularVelocityY * 0.025, -0.12, 0.12);
        
        const fSpineX = -120.0 * (this.spineLagX - targetSpineLagX) - 15.0 * this.spineLagVelX;
        this.spineLagVelX += fSpineX * dt;
        this.spineLagX += this.spineLagVelX * dt;

        const fSpineZ = -100.0 * (this.spineLagZ - targetSpineLagZ) - 14.0 * this.spineLagVelZ;
        this.spineLagVelZ += fSpineZ * dt;
        this.spineLagZ += this.spineLagVelZ * dt;

        // 2. Update each registered secondary bone
        for (const [uuid, node] of this.nodes) {
            const b = node.bone;
            if (!b) continue;

            const inertiaForceX = -this.acceleration.z * 0.02 * node.mass;
            const inertiaForceZ = (this.angularVelocityY * 0.035 * node.mass) - (this.acceleration.x * 0.02 * node.mass);

            const forceX = -node.stiffness * node.angleX - node.damping * node.velX + inertiaForceX + windSwayX;
            const forceZ = -node.stiffness * node.angleZ - node.damping * node.velZ + inertiaForceZ + windSwayZ;

            node.velX += (forceX / node.mass) * dt;
            node.velZ += (forceZ / node.mass) * dt;

            node.velX = THREE.MathUtils.clamp(node.velX, -2.5, 2.5);
            node.velZ = THREE.MathUtils.clamp(node.velZ, -2.5, 2.5);

            node.angleX += node.velX * dt;
            node.angleZ += node.velZ * dt;

            node.angleX = THREE.MathUtils.clamp(node.angleX, -this.maxDisplacement, this.maxDisplacement);
            node.angleZ = THREE.MathUtils.clamp(node.angleZ, -this.maxDisplacement, this.maxDisplacement);

            b.rotation.x = node.restRot.x + node.angleX;
            b.rotation.z = node.restRot.z + node.angleZ;
        }
    }

    /**
     * Returns subtle spine follow-through rotation offsets to blend with retargeter
     */
    getSpineFollowThrough() {
        return {
            pitch: this.spineLagX,
            roll: this.spineLagZ,
            turnLag: this.angularVelocityY * 0.012
        };
    }
}
