import * as THREE from 'three';

const LIMIT = 64;

// Attached skins normally transform world-space bone positions back to local
// space before the model matrix puts them in world space again. Our instances
// have identity transforms, so the world-space result can be used directly.
const skin = `
#define USE_SKINNING
attribute vec4 skinIndex;
attribute vec4 skinWeight;
uniform mat4 bindMatrix;
const mat4 bindMatrixInverse = mat4(1.0);
uniform highp sampler2D peerBones;
mat4 getBoneMatrix(float i) {
    ivec2 p = ivec2(int(i) * 4, gl_InstanceID);
    return mat4(texelFetch(peerBones, p, 0),
                texelFetch(peerBones, p + ivec2(1,0), 0),
                texelFetch(peerBones, p + ivec2(2,0), 0),
                texelFetch(peerBones, p + ivec2(3,0), 0));
}`;

function configure(material, texture, bind) {
    material.onBeforeCompile = shader => {
        shader.uniforms.peerBones = {value:texture};
        shader.uniforms.bindMatrix = {value:bind};
        shader.vertexShader = shader.vertexShader.replace('#include <skinning_pars_vertex>', skin);
    };
    material.customProgramCacheKey = () => 'peer-skin-v1';
}

function createPart(source, texture) {
    const material = source.material.clone();
    material.color.set(0xffffff);
    const mesh = new THREE.InstancedMesh(source.geometry, material, LIMIT);
    mesh.name = 'Crowd ' + source.name;
    mesh.frustumCulled = false;
    mesh.renderOrder = source.renderOrder;
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
    configure(material, texture, source.bindMatrix);
    configure(mesh.customDepthMaterial, texture, source.bindMatrix);
    mesh.userData.sourceBind = source.bindMatrix.clone();
    // Three allocates the morph texture using the current draw count.
    if (source.morphTargetInfluences) mesh.setMorphAt(0,source);
    mesh.setColorAt(0,source.material.color);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.raycast = () => {};
    return mesh;
}

function partsFor(peer) {
    if (!peer.crowdParts) {
        const parts = [];
        peer.avatarMesh.traverse(p => {
            if (p.isSkinnedMesh && p.bindMode === THREE.AttachedBindMode &&
                p.material.color && !p.children.length) parts.push(p);
        });
        peer.crowdParts = parts;
    }
    return peer.crowdParts;
}

export class CrowdRenderer {
    constructor(scene) {
        this.scene = scene;
        this.parts = [];
        this.hidden = [];
        this.count = 0;
        this.enabled = true;
        this.frustum = new THREE.Frustum();
        this.viewProjection = new THREE.Matrix4();
        this.bounds = new THREE.Sphere(new THREE.Vector3(), 1.8);
    }

    release() {
        for (const part of this.parts) {
            part.removeFromParent();
            part.dispose();
            part.material.dispose();
            part.customDepthMaterial.dispose();
        }
        this.parts.length = 0;
        this.texture?.dispose();
        this.texture = null;
    }

    restore() {
        for (const mesh of this.hidden) mesh.visible = true;
        this.hidden.length = 0;
    }

    // Called by Scene.onBeforeRender, after matrices update and before shadows.
    draw(peers, camera, renderer) {
        this.restore();
        this.count = 0;
        for (const part of this.parts) part.visible = false;
        if (!this.enabled || !peers || peers.size < 12 || renderer.capabilities.maxVertexTextures < 3) {
            if (this.texture) this.release();
            return;
        }
        this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        this.frustum.setFromProjectionMatrix(this.viewProjection);
        for (const peer of peers.values()) {
            if (!peer.reduced || !peer.group.visible || !peer.avatarMesh.visible ||
                !peer.group.parent || peer.group.position.distanceToSquared(camera.position) > 45*45) continue;
            this.bounds.center.copy(peer.group.position);
            this.bounds.center.y += .95;
            if (!this.frustum.intersectsSphere(this.bounds)) continue;
            const sources = partsFor(peer);
            if (!sources.length || !peer.detailParts?.length ||
                peer.detailParts.some(({mesh,geo}) => mesh.geometry === geo)) continue;
            const skeleton = sources[0].skeleton;
            const width = skeleton.bones.length * 4;
            if (width > renderer.capabilities.maxTextureSize || sources.some(p =>
                !p.visible || p.skeleton !== skeleton)) continue;
            if (!this.texture) {
                this.texture = new THREE.DataTexture(new Float32Array(width*4*LIMIT), width, LIMIT,
                    THREE.RGBAFormat, THREE.FloatType);
                this.parts = sources.map(source => createPart(source,this.texture));
                this.scene.add(...this.parts);
            }
            if (width !== this.texture.image.width || sources.length !== this.parts.length ||
                sources.some((p,j) => {
                    const target = this.parts[j];
                    return p.geometry !== target.geometry || p.material.map !== target.material.map ||
                        p.material.type !== target.material.type || p.castShadow !== target.castShadow ||
                        p.receiveShadow !== target.receiveShadow || !p.bindMatrix.equals(target.userData.sourceBind);
                })) continue;
            skeleton.update();
            // Bone textures previously allocated for near views may have padding.
            this.texture.image.data.set(skeleton.boneMatrices.subarray(0,width*4), this.count*width*4);
            for (let j=0;j<sources.length;j++) {
                const source = sources[j], part = this.parts[j];
                part.setColorAt(this.count,source.material.color);
                if (part.morphTexture) part.setMorphAt(this.count,source);
                source.visible = false;
                this.hidden.push(source);
            }
            if (++this.count === LIMIT) break;
        }
        if (!this.count) return;
        this.texture.needsUpdate = true;
        for (const part of this.parts) {
            part.count = this.count;
            part.visible = true;
            part.instanceColor.needsUpdate = true;
            if (part.morphTexture) part.morphTexture.needsUpdate = true;
        }
    }
}
