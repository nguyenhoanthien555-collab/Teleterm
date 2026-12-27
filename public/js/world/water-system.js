import * as THREE from 'three';
import { WaterTextureGenerator } from './water-texture-generator.js?v=37';
import {
    createStylizedRiverMaterial,
    createStylizedPaddyMaterial,
    createStylizedPondMaterial
} from './ocean-shader.js?v=40';

/**
 * WATER SYSTEM
 * Stylized Anime & Realism Water with Beer-Lambert Depth Absorption, Animated Voronoi Caustics,
 * HDRI/Sky Fresnel Reflection, Shoreline Foam & PlanarReflectionLite Hook.
 */
export class WaterSystem {
    constructor(scene) {
        this.scene = scene;
        this.waterMeshes = [];
        this.time = 0;
        this.waterMat = null;
        this.streamMat = null;
        this.pondMat = null;
        this.bumpTex = null;
        this.normalTex = null;
    }

    initMaterials() {
        const textures = WaterTextureGenerator.getSharedTextures(THREE);
        this.bumpTex = textures.normalMap;
        this.normalTex = textures.normalMap;

        // Rice Paddy Water: Shallow Beer-Lambert clarity + Voronoi shimmer + sky mirror Fresnel
        this.waterMat = createStylizedPaddyMaterial(textures.normalMap);

        // Flowing River & Canal Water: Beer-Lambert depth + Voronoi caustics + dual-layer UV flow & bank foam
        this.streamMat = createStylizedRiverMaterial(textures.normalMap, textures.foamMap);

        // Calm Pond & Lake Water: Radial Beer-Lambert depth + Voronoi caustics + PlanarReflectionLite hook
        this.pondMat = createStylizedPondMaterial(textures.normalMap, textures.foamMap, textures.causticMap);
    }

    createPaddyWater(width, depth, x, y, z) {
        if (!this.waterMat) this.initMaterials();

        const geo = new THREE.PlaneGeometry(width, depth);
        geo.rotateX(-Math.PI / 2);

        const mesh = new THREE.Mesh(geo, this.waterMat);
        mesh.position.set(x, y, z);
        mesh.renderOrder = 2; // Renders cleanly after terrain & mud bed
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.waterMeshes.push(mesh);
        return mesh;
    }

    createStreamWater(width, length, x, y, z, rotationY = 0) {
        if (!this.streamMat) this.initMaterials();

        const geo = new THREE.PlaneGeometry(width, length);
        geo.rotateX(-Math.PI / 2);

        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * length / 3, uv.getX(i));
        const mesh = new THREE.Mesh(geo, this.streamMat);
        mesh.position.set(x, y, z);
        mesh.rotation.y = rotationY;
        mesh.renderOrder = 2; // Renders cleanly after terrain & canal bed
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.waterMeshes.push(mesh);
        return mesh;
    }

    createPondWater(width, depth, x, y, z, options = {}) {
        if (!this.pondMat) this.initMaterials();

        const geo = options.circular
            ? new THREE.CircleGeometry(width * 0.5, options.segments || 32)
            : new THREE.PlaneGeometry(width, depth);
        geo.rotateX(-Math.PI / 2);

        const mat = options.material || this.pondMat;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        mesh.renderOrder = 2;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.waterMeshes.push(mesh);
        return mesh;
    }

    setPlanarReflection(planarReflection, strength = 0.65) {
        if (!planarReflection || typeof planarReflection.attachToMaterial !== 'function') return;
        if (!this.pondMat) this.initMaterials();
        planarReflection.attachToMaterial(this.pondMat, strength);
    }

    updateLighting(sunDirection, sky, sunColor = null) {
        const daylight = THREE.MathUtils.smoothstep(sunDirection.y, -0.1, 0.28);
        for (const material of [this.waterMat, this.streamMat, this.pondMat]) {
            if (!material || !material.uniforms) continue;
            const uniforms = material.uniforms;
            if (uniforms.uSkyColor) uniforms.uSkyColor.value.copy(sky);
            if (uniforms.uDaylight) uniforms.uDaylight.value = daylight;
            if (uniforms.uSunPosition) uniforms.uSunPosition.value.copy(sunDirection).multiplyScalar(600);
            if (sunColor && uniforms.uSunColor) uniforms.uSunColor.value.copy(sunColor);
        }
    }

    update(delta, wind = null) {
        this.time += delta;
        const safeTime = this.time % 3600.0;

        // Update GPU Shaders
        for (const mat of [this.streamMat, this.waterMat, this.pondMat]) {
            if (mat && mat.uniforms && mat.uniforms.uTime) {
                mat.uniforms.uTime.value = safeTime;
            }
        }

        // Texture offset for fallback Standard materials
        if (this.bumpTex) {
            let speedX = 0.035;
            let speedY = 0.022;
            if (wind) {
                const windFactor = (wind.speed || 1.0) + (wind.gust || 0.0);
                if (wind.direction) {
                    speedX = wind.direction.x * 0.040 * windFactor;
                    speedY = wind.direction.y * 0.028 * windFactor;
                }
            }
            this.bumpTex.offset.x = (this.bumpTex.offset.x + delta * speedX) % 1.0;
            this.bumpTex.offset.y = (this.bumpTex.offset.y + delta * speedY) % 1.0;
        }
    }
}
