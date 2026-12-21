import * as THREE from 'three'
import Experience from '../Experience.js'

// Outlines never take part in picking
const noRaycast = () => {}

// Inverted hull: a back-face copy of each mesh, pushed out along smoothed normals
// One shared material, skinned and morphed meshes follow their source
export default class Outline
{
    constructor()
    {
        this.experience = new Experience()
        this.debug = this.experience.debug
        this.config = this.experience.config

        this.setMaterial()
        this.setDebug()
    }

    // The push happens in view space, so the width is in world units whatever a mesh's scale
    setMaterial()
    {
        this.uniforms = {
            uOutlineWidth: { value: this.config.render.outlineWidth }
        }

        this.material = new THREE.MeshBasicMaterial({
            color: this.config.palette.outline,
            side: THREE.BackSide
        })
        this.material.onBeforeCompile = (shader) =>
        {
            shader.uniforms.uOutlineWidth = this.uniforms.uOutlineWidth

            // The skinned path builds normals already; every other mesh needs them built here
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `
                    #include <common>
                    attribute vec3 outlineNormal;
                    uniform float uOutlineWidth;
                `)
                .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = outlineNormal;')
                .replace('#include <begin_vertex>', `
                    #if ! defined( USE_ENVMAP ) && ! defined( USE_SKINNING )
                        vec3 objectNormal = outlineNormal;
                        #include <morphnormal_vertex>
                        #include <defaultnormal_vertex>
                    #endif
                    #include <begin_vertex>
                `)
                .replace('#include <project_vertex>', `
                    #include <project_vertex>
                    vec3 outlineDirection = normalize( transformedNormal );
                    #ifdef FLIP_SIDED
                        outlineDirection = - outlineDirection;
                    #endif
                    mvPosition.xyz += outlineDirection * uOutlineWidth;
                    gl_Position = projectionMatrix * mvPosition;
                `)
        }
    }

    setDebug()
    {
        if(this.debug.active)
        {
            const folder = this.debug.ui.addFolder('Outline')
            folder.add(this.uniforms.uOutlineWidth, 'value').min(0).max(0.12).step(0.001).name('width')
            folder.addColor(this.material, 'color')
        }
    }

    // Vertices that share a position get one averaged normal, so hard edges do not split the hull
    setOutlineNormals(geometry)
    {
        if(geometry.attributes.outlineNormal)
        {
            return true
        }

        const position = geometry.attributes.position
        const normal = geometry.attributes.normal
        if(!position || !normal)
        {
            return false
        }

        const sums = new Map()
        const keys = new Array(position.count)
        for(let i = 0; i < position.count; i++)
        {
            const key = `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`
            keys[i] = key

            let sum = sums.get(key)
            if(!sum)
            {
                sum = new THREE.Vector3()
                sums.set(key, sum)
            }
            sum.x += normal.getX(i)
            sum.y += normal.getY(i)
            sum.z += normal.getZ(i)
        }

        // Opposite faces can cancel out: keep the face normal there
        const array = new Float32Array(position.count * 3)
        const vector = new THREE.Vector3()
        for(let i = 0; i < position.count; i++)
        {
            vector.copy(sums.get(keys[i]))
            if(vector.lengthSq() < 1e-8)
            {
                vector.fromBufferAttribute(normal, i)
            }
            vector.normalize().toArray(array, i * 3)
        }
        geometry.setAttribute('outlineNormal', new THREE.BufferAttribute(array, 3))
        return true
    }

    // Every visible mesh under the object gets an outline child that moves with it
    add(object)
    {
        const meshes = []
        object.traverse((child) =>
        {
            if(child.isMesh && !child.isInstancedMesh && child.material.visible && child.name !== 'outline')
            {
                meshes.push(child)
            }
        })

        for(const mesh of meshes)
        {
            if(!this.setOutlineNormals(mesh.geometry))
            {
                continue
            }

            let outline = null
            if(mesh.isSkinnedMesh)
            {
                outline = new THREE.SkinnedMesh(mesh.geometry, this.material)
                outline.bindMode = mesh.bindMode
                outline.bind(mesh.skeleton, mesh.bindMatrix)
            }
            else
            {
                outline = new THREE.Mesh(mesh.geometry, this.material)
            }

            // Share the face morphs, so expressions change the outline too
            if(mesh.morphTargetInfluences)
            {
                outline.morphTargetInfluences = mesh.morphTargetInfluences
                outline.morphTargetDictionary = mesh.morphTargetDictionary
            }

            outline.name = 'outline'
            outline.frustumCulled = mesh.frustumCulled
            outline.raycast = noRaycast
            mesh.add(outline)
        }
    }
}
