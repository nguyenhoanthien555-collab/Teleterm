import * as THREE from 'three';

// Three unrolls every point light into every lit material, even kilometres
// from the camera. Keep the shader variant constant while travelling.
export class ValleyLightPool {
    constructor(scene, budget = 4) {
        this.sources = [];
        scene.traverse(light => {
            if (!light.isPointLight || light.castShadow || !light.layers.isEnabled(0)) return;
            this.sources.push({ light, at: new THREE.Vector3(), score: 0 });
            light.layers.disable(0);
        });
        this.slots = Array.from({ length: Math.min(budget, this.sources.length) }, () => {
            const lamp = new THREE.PointLight(0xffffff, 0);
            lamp.userData.isDynamic = true;
            scene.add(lamp);
            return lamp;
        });
    }

    update(position) {
        for (const source of this.sources) {
            const { light, at } = source;
            source.score = 0;
            if (light.intensity <= 0) continue;
            let parent = light;
            while (parent && parent.visible) parent = parent.parent;
            if (parent) continue;
            light.getWorldPosition(at);
            const distance = at.distanceTo(position);
            source.fade = 1 - THREE.MathUtils.smoothstep(distance, 10, 19);
            source.score = source.fade * Math.min(light.intensity, 1) / (1 + distance);
        }
        this.sources.sort((a, b) => b.score - a.score);
        for (let i = 0; i < this.slots.length; i++) {
            const lamp = this.slots[i];
            const { light, at, score, fade } = this.sources[i];
            lamp.intensity = score > 0 ? light.intensity * fade : 0;
            if (!lamp.intensity) continue;
            lamp.position.copy(at);
            lamp.color.copy(light.color);
            lamp.distance = light.distance;
            lamp.decay = light.decay;
        }
    }
}
