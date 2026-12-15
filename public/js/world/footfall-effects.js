import * as THREE from 'three';

const COUNT = 48;
const COLORS = {
    grass_meadow: new THREE.Color(0xbbab78),
    dirt_path: new THREE.Color(0xc4a97d),
    gravel_shoulder: new THREE.Color(0xb09b82),
    sand_dry: new THREE.Color(0xe0c39a),
    sand_wet: new THREE.Color(0xc4ba95),
    water_shallow: new THREE.Color(0xb7e8ef)
};

export class FootfallEffects {
    constructor(scene) {
        this.cursor = 0;
        this.active = 0;
        this.positions = new Float32Array(COUNT * 3);
        this.velocity = new Float32Array(COUNT * 3);
        this.colors = new Float32Array(COUNT * 3);
        this.size = new Float32Array(COUNT);
        this.opacity = new Float32Array(COUNT);
        this.life = new Float32Array(COUNT);
        this.duration = new Float32Array(COUNT);
        this.water = new Uint8Array(COUNT);

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('aOpacity', new THREE.BufferAttribute(this.opacity, 1).setUsage(THREE.DynamicDrawUsage));
        const material = new THREE.ShaderMaterial({
            uniforms: { uPixelScale: { value: 560 } },
            vertexShader: `
                uniform float uPixelScale;
                attribute vec3 aColor;
                attribute float aSize;
                attribute float aOpacity;
                varying vec3 vColor;
                varying float vOpacity;
                void main() {
                    vec4 view = modelViewMatrix * vec4(position, 1.0);
                    gl_Position = projectionMatrix * view;
                    gl_PointSize = clamp(aSize * uPixelScale / max(0.4, -view.z), 1.0, 32.0);
                    vColor = aColor;
                    vOpacity = aOpacity;
                }`,
            fragmentShader: `
                varying vec3 vColor;
                varying float vOpacity;
                void main() {
                    if (vOpacity <= 0.0) discard;
                    vec2 uv = (gl_PointCoord - 0.5) * 2.0;
                    float alpha = 1.0 - smoothstep(0.13, 1.0, dot(uv, uv));
                    gl_FragColor = vec4(vColor, alpha * vOpacity);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
            transparent: true,
            depthWrite: false
        });
        this.points = new THREE.Points(geometry, material);
        this.points.name = 'PlayerFootfallEffects';
        this.points.frustumCulled = false;
        this.points.visible = false;
        this.points.renderOrder = 12;
        scene.add(this.points);
    }

    spawn(x, y, z, surface, strength = 1) {
        const color = COLORS[surface];
        if (!color) return;
        const splash = surface === 'water_shallow';
        const count = Math.min(12, Math.round(3 + strength * 3));
        for (let n = 0; n < count; n++) {
            const i = this.cursor;
            this.cursor = (i + 1) % COUNT;
            if (this.life[i] <= 0) this.active++;
            const offset = i * 3;
            const angle = Math.random() * Math.PI * 2;
            const radial = 0.24 + Math.random() * 0.35;
            this.positions[offset] = x + Math.cos(angle) * 0.045;
            this.positions[offset + 1] = y + 0.036;
            this.positions[offset + 2] = z + Math.sin(angle) * 0.045;
            this.velocity[offset] = Math.cos(angle) * radial * strength;
            this.velocity[offset + 1] = (splash ? 0.72 : 0.13) + Math.random() * 0.12 * strength;
            this.velocity[offset + 2] = Math.sin(angle) * radial * strength;
            this.life[i] = this.duration[i] = 0.23 + Math.random() * 0.22;
            this.water[i] = Number(splash);
            color.toArray(this.colors, offset);
        }
        this.points.geometry.attributes.aColor.needsUpdate = true;
    }

    update(delta, pixelRatio) {
        this.points.visible = this.active > 0;
        if (!this.active) return;
        for (let i = 0; i < COUNT; i++) {
            if (this.life[i] <= 0) continue;
            this.life[i] -= delta;
            if (this.life[i] <= 0) {
                this.active--;
                this.opacity[i] = 0;
                continue;
            }
            const offset = i * 3;
            const fraction = this.life[i] / this.duration[i];
            this.positions[offset] += this.velocity[offset] * delta;
            this.positions[offset + 1] += this.velocity[offset + 1] * delta;
            this.positions[offset + 2] += this.velocity[offset + 2] * delta;
            if (this.water[i]) this.velocity[offset + 1] -= 2.8 * delta;
            this.size[i] = this.water[i] ? 0.052 * fraction : 0.047 + (1 - fraction) * 0.13;
            this.opacity[i] = fraction * fraction * (this.water[i] ? 0.66 : 0.45);
        }
        this.points.material.uniforms.uPixelScale.value = 560 * pixelRatio;
        this.points.geometry.attributes.position.needsUpdate = true;
        this.points.geometry.attributes.aSize.needsUpdate = true;
        this.points.geometry.attributes.aOpacity.needsUpdate = true;
    }
}
