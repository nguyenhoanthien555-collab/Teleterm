import * as THREE from 'three';

/**
 * PLANAR REFLECTION LITE (256x256 Half-Res Cadence-Gated Water Reflection)
 * Wave 1 — Item 20
 *
 * Lightweight planar reflection renderer built specifically for iconic calm water mirrors
 * such as Itomori Caldera Lake and Aburaya Bathhouse water:
 * - 256x256 low-bandwidth WebGLRenderTarget (zero MSAA overhead)
 * - Updates only every 2nd frame (configurable updateInterval)
 * - Strict 70m camera proximity gate (zero GPU cost when player is elsewhere)
 * - Oblique near-plane projection clipping (Lengyel 2005) so underwater geometry never leaks
 * - Temporarily suspends shadowMap autoUpdate & hides the water mesh during capture (zero feedback loops)
 * - 100% Node-safe (graceful no-op without WebGLRenderer)
 */

export const PLANAR_WATER_PRESETS = Object.freeze({
    itomori: Object.freeze({
        name: 'ItomoriCalderaLake',
        waterHeight: 17.45,
        center: [125, 17.45, -130],
        maxDistance: 70,
        size: 256,
        updateInterval: 2
    }),
    aburaya: Object.freeze({
        name: 'AburayaBathWater',
        waterHeight: 0.12,
        center: [-4.2, 0.12, -2.5],
        maxDistance: 70,
        size: 256,
        updateInterval: 2
    })
});

const _biasMatrix = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0
);

export class PlanarReflectionLite {
    /**
     * @param {object} [options]
     * @param {number} [options.size=256] Render target resolution (width & height)
     * @param {number} [options.waterHeight=0] World Y height of horizontal water plane
     * @param {THREE.Vector3|number[]} [options.planeCenter] Center of water body for 70m proximity gate
     * @param {number} [options.maxDistance=70] Max camera distance in meters before pausing updates
     * @param {number} [options.updateInterval=2] Render cadence (2 = every 2nd frame)
     * @param {number} [options.clipBias=0.03] Oblique near-plane clip offset
     * @param {string} [options.preset] Optional 'itomori' | 'aburaya' preset name
     */
    constructor(options = {}) {
        const preset = options.preset ? PLANAR_WATER_PRESETS[options.preset] : null;
        this.size = Math.max(64, Math.floor(options.size ?? preset?.size ?? 256));
        this.waterHeight = options.waterHeight ?? preset?.waterHeight ?? 0.0;
        this.maxDistance = options.maxDistance ?? preset?.maxDistance ?? 70.0;
        this.updateInterval = Math.max(1, Math.floor(options.updateInterval ?? preset?.updateInterval ?? 2));
        this.clipBias = options.clipBias ?? 0.03;
        this.enabled = options.enabled !== false;

        this.planeCenter = new THREE.Vector3();
        const rawCenter = options.planeCenter ?? preset?.center ?? null;
        this.hasCenter = Boolean(rawCenter);
        if (Array.isArray(rawCenter)) {
            this.planeCenter.set(rawCenter[0] || 0, rawCenter[1] ?? this.waterHeight, rawCenter[2] || 0);
        } else if (rawCenter && typeof rawCenter.x === 'number') {
            this.planeCenter.copy(rawCenter);
        } else {
            this.planeCenter.set(0, this.waterHeight, 0);
        }

        this.planeNormal = new THREE.Vector3(0, 1, 0);
        this.renderTarget = new THREE.WebGLRenderTarget(this.size, this.size, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            type: THREE.UnsignedByteType,
            depthBuffer: true,
            stencilBuffer: false,
            generateMipmaps: false
        });
        this.renderTarget.texture.name = `PlanarReflectionLite_${preset?.name || 'Water'}`;

        this.virtualCamera = new THREE.PerspectiveCamera();
        this.textureMatrix = new THREE.Matrix4();
        this.isActive = false;
        this._frameCounter = 0;
        this._forceNextRender = true;
        this._attachedMaterials = new Set();

        // Reusable scratch math objects (zero per-frame GC allocations)
        this._reflectorWorldPosition = new THREE.Vector3();
        this._cameraWorldPosition = new THREE.Vector3();
        this._rotationMatrix = new THREE.Matrix4();
        this._lookAtPosition = new THREE.Vector3(0, 0, -1);
        this._clipPlane = new THREE.Vector4();
        this._view = new THREE.Vector3();
        this._target = new THREE.Vector3();
        this._q = new THREE.Vector4();
    }

    /**
     * Retarget water plane height and center (e.g., when entering Itomori or Aburaya).
     */
    setWaterPlane(waterHeight, center = null) {
        if (typeof waterHeight === 'number') {
            this.waterHeight = waterHeight;
        }
        if (Array.isArray(center)) {
            this.planeCenter.set(center[0] || 0, center[1] ?? this.waterHeight, center[2] || 0);
            this.hasCenter = true;
        } else if (center && typeof center.x === 'number') {
            this.planeCenter.copy(center);
            this.hasCenter = true;
        }
        this._forceNextRender = true;
    }

    /**
     * Wire reflection map, projective texture matrix, and blend strength onto a water ShaderMaterial.
     */
    attachToMaterial(material, strength = 0.65) {
        if (!material || !material.uniforms) return;
        const u = material.uniforms;
        if (!u.uPlanarReflectionMap) u.uPlanarReflectionMap = { value: null };
        if (!u.uPlanarReflectionMatrix) u.uPlanarReflectionMatrix = { value: new THREE.Matrix4() };
        if (!u.uPlanarReflectionStrength) u.uPlanarReflectionStrength = { value: 0.0 };

        u.uPlanarReflectionMap.value = this.renderTarget.texture;
        u.uPlanarReflectionMatrix.value.copy(this.textureMatrix);
        u.uPlanarReflectionStrength.value = this.isActive ? strength : 0.0;
        material.userData = {
            ...(material.userData || {}),
            planarReflectionTargetStrength: strength
        };
        this._attachedMaterials.add(material);
    }

    detachMaterial(material) {
        if (!material) return;
        this._attachedMaterials.delete(material);
        if (material.uniforms?.uPlanarReflectionStrength) {
            material.uniforms.uPlanarReflectionStrength.value = 0.0;
        }
    }

    _syncAttachedMaterials() {
        for (const mat of this._attachedMaterials) {
            const u = mat?.uniforms;
            if (!u) continue;
            if (u.uPlanarReflectionMap) u.uPlanarReflectionMap.value = this.renderTarget.texture;
            if (u.uPlanarReflectionMatrix) u.uPlanarReflectionMatrix.value.copy(this.textureMatrix);
            if (u.uPlanarReflectionStrength) {
                const targetStr = mat.userData?.planarReflectionTargetStrength ?? 0.65;
                u.uPlanarReflectionStrength.value = this.isActive ? targetStr : 0.0;
            }
        }
    }

    /**
     * Distance check against the 70m proximity budget.
     */
    isWithinRange(camera) {
        if (!camera || !camera.position) return false;
        camera.getWorldPosition(this._cameraWorldPosition);
        if (this._cameraWorldPosition.y <= this.waterHeight + 0.04) {
            return false;
        }
        if (this.hasCenter) {
            return this._cameraWorldPosition.distanceTo(this.planeCenter) <= this.maxDistance;
        }
        return Math.abs(this._cameraWorldPosition.y - this.waterHeight) <= this.maxDistance;
    }

    /**
     * Render planar reflection into the 256x256 target (cadence-gated every 2nd frame within 70m).
     * @param {THREE.WebGLRenderer} renderer
     * @param {THREE.Scene} scene
     * @param {THREE.Camera} camera
     * @param {THREE.Object3D|THREE.Object3D[]|null} [waterMesh=null] Mesh(es) to hide during reflection capture
     * @returns {boolean} True if a reflection frame was rendered
     */
    update(renderer, scene, camera, waterMesh = null) {
        if (!this.enabled || !renderer || !scene || !camera) {
            if (this.isActive) {
                this.isActive = false;
                this._syncAttachedMaterials();
            }
            return false;
        }

        if (!this.isWithinRange(camera)) {
            if (this.isActive) {
                this.isActive = false;
                this._syncAttachedMaterials();
            }
            return false;
        }

        this._frameCounter = (this._frameCounter + 1) % 1000000;
        const shouldRender = this._forceNextRender || (this._frameCounter % this.updateInterval === 0);

        // Update projective texture matrix & virtual mirrored camera
        this._updateVirtualCamera(camera);
        this.isActive = true;
        this._syncAttachedMaterials();

        if (!shouldRender) {
            return false;
        }
        this._forceNextRender = false;

        // Hide the water plane(s) so the reflection never self-samples (zero feedback loop)
        const hiddenList = [];
        const hideObj = (obj) => {
            if (obj && obj.visible) {
                obj.visible = false;
                hiddenList.push(obj);
            }
        };
        if (Array.isArray(waterMesh)) {
            for (const m of waterMesh) hideObj(m);
        } else if (waterMesh) {
            hideObj(waterMesh);
        }

        const prevTarget = renderer.getRenderTarget();
        const prevXrEnabled = renderer.xr ? renderer.xr.enabled : false;
        const prevShadowAutoUpdate = renderer.shadowMap ? renderer.shadowMap.autoUpdate : false;
        const prevAutoClear = renderer.autoClear;

        try {
            if (renderer.xr) renderer.xr.enabled = false;
            if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
            renderer.autoClear = true;
            renderer.setRenderTarget(this.renderTarget);
            renderer.clear(true, true, false);
            renderer.render(scene, this.virtualCamera);
        } finally {
            for (let i = 0; i < hiddenList.length; i++) {
                hiddenList[i].visible = true;
            }
            renderer.setRenderTarget(prevTarget);
            renderer.autoClear = prevAutoClear;
            if (renderer.xr) renderer.xr.enabled = prevXrEnabled;
            if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;
        }

        return true;
    }

    _updateVirtualCamera(camera) {
        this._reflectorWorldPosition.set(
            this.hasCenter ? this.planeCenter.x : this._cameraWorldPosition.x,
            this.waterHeight,
            this.hasCenter ? this.planeCenter.z : this._cameraWorldPosition.z
        );

        const normal = this.planeNormal;
        const view = this._view.subVectors(this._reflectorWorldPosition, this._cameraWorldPosition);

        // Mirror camera position across horizontal water plane
        view.reflect(normal).negate();
        view.add(this._reflectorWorldPosition);

        this._rotationMatrix.extractRotation(camera.matrixWorld);
        this._lookAtPosition.set(0, 0, -1).applyMatrix4(this._rotationMatrix).add(this._cameraWorldPosition);

        const target = this._target.subVectors(this._reflectorWorldPosition, this._lookAtPosition);
        target.reflect(normal).negate();
        target.add(this._reflectorWorldPosition);

        this.virtualCamera.position.copy(view);
        this.virtualCamera.up.set(0, 1, 0).applyMatrix4(this._rotationMatrix).reflect(normal);
        this.virtualCamera.lookAt(target);

        this.virtualCamera.fov = camera.fov || 60;
        this.virtualCamera.aspect = camera.aspect || 1;
        this.virtualCamera.near = camera.near || 0.1;
        this.virtualCamera.far = Math.min(camera.far || 800, 650);
        this.virtualCamera.updateMatrixWorld();
        this.virtualCamera.projectionMatrix.copy(camera.projectionMatrix);

        // Compute projective texture matrix BEFORE applying oblique clip plane modification
        this.textureMatrix.copy(_biasMatrix);
        this.textureMatrix.multiply(this.virtualCamera.projectionMatrix);
        this.textureMatrix.multiply(this.virtualCamera.matrixWorldInverse);

        // Lengyel oblique near-plane clipping (eliminates underwater leakage without shader recompile)
        const clipPlane = new THREE.Plane(normal.clone(), -this.waterHeight + this.clipBias);
        clipPlane.applyMatrix4(this.virtualCamera.matrixWorldInverse);

        this._clipPlane.set(clipPlane.normal.x, clipPlane.normal.y, clipPlane.normal.z, clipPlane.constant);
        const projectionMatrix = this.virtualCamera.projectionMatrix;
        const q = this._q;
        q.x = (Math.sign(this._clipPlane.x) + projectionMatrix.elements[8]) / projectionMatrix.elements[0];
        q.y = (Math.sign(this._clipPlane.y) + projectionMatrix.elements[9]) / projectionMatrix.elements[5];
        q.z = -1.0;
        q.w = (1.0 + projectionMatrix.elements[10]) / projectionMatrix.elements[14];

        const dotCQ = this._clipPlane.dot(q);
        if (Math.abs(dotCQ) > 1e-4) {
            this._clipPlane.multiplyScalar(2.0 / dotCQ);
            projectionMatrix.elements[2] = this._clipPlane.x;
            projectionMatrix.elements[6] = this._clipPlane.y;
            projectionMatrix.elements[10] = this._clipPlane.z + 1.0 - this.clipBias;
            projectionMatrix.elements[14] = this._clipPlane.w;
        }
    }

    getTexture() {
        return this.renderTarget.texture;
    }

    getTextureMatrix() {
        return this.textureMatrix;
    }

    dispose() {
        for (const mat of this._attachedMaterials) {
            if (mat?.uniforms?.uPlanarReflectionStrength) {
                mat.uniforms.uPlanarReflectionStrength.value = 0.0;
            }
        }
        this._attachedMaterials.clear();
        if (this.renderTarget) {
            this.renderTarget.dispose();
        }
    }
}
