import * as THREE from 'three'
import { createPile, createVinyl } from '../shapes.js'

// One hat per snack, all real geometry. The origin is the top of the robot's head,
// which is a dome about 1.25 wide

const add = (group, geometry, material, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] } = {}) =>
{
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.fromArray(at)
    mesh.rotation.set(...turn)
    mesh.scale.fromArray(size)
    group.add(mesh)
    return mesh
}

// A leaf that curls outward as it grows
const createLeaf = (width, curl) =>
{
    const shape = new THREE.Shape()
    shape.moveTo(0, 0)
    shape.bezierCurveTo(width, 0.25, width * 0.8, 0.75, 0, 1)
    shape.bezierCurveTo(- width * 0.8, 0.75, - width, 0.25, 0, 0)
    const leaf = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 14 })
    const { position } = leaf.attributes
    for(let i = 0; i < position.count; i++)
    {
        const y = position.getY(i)
        position.setZ(i, position.getZ(i) + y * y * curl)
    }
    leaf.computeVertexNormals()
    return leaf
}

const addLeaves = (group, geometry, material, count, { lean, y = 0, size = 1, spread = 0 }) =>
{
    for(let i = 0; i < count; i++)
    {
        const pivot = new THREE.Group()
        pivot.rotation.y = i / count * Math.PI * 2 + 0.3
        pivot.position.y = y
        add(pivot, geometry, material, { at: [0, 0, spread], turn: [lean, 0, 0], size: [size, size, size] })
        group.add(pivot)
    }
}

const createStem = (points, radius) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))), 20, radius, 12)

const builders = {
    // No snack yet: the antenna it came with
    none: (group, vinyl) =>
    {
        add(group, new THREE.CylinderGeometry(0.06, 0.09, 0.6, 14), vinyl('#fff3dc'), { at: [0, 0.25, 0] })
        add(group, new THREE.SphereGeometry(0.2, 24, 18), vinyl('#ffd90f'), { at: [0, 0.66, 0] })
    },
    berry: (group, vinyl) =>
    {
        const green = vinyl('#27a94f')
        addLeaves(group, createLeaf(0.36, 0.5), green, 7, { lean: 1.15, y: 0.02, size: 1.25 })
        add(group, createStem([[0, 0, 0], [0.02, 0.32, 0], [0.2, 0.55, 0.05]], 0.085), green)
    },
    rice: (group, vinyl) =>
    {
        add(group, createPile([[0, 0.2, 0, 0.44], [0.16, 0.26, 0.08, 0.3], [- 0.18, 0.18, 0.1, 0.32]]), vinyl('#e8334d'))
        addLeaves(group, createLeaf(0.3, 0.2), vinyl('#27a94f'), 2, { lean: 0.75, y: 0.5, size: 0.62 })
    },
    corn: (group, vinyl) =>
    {
        const silk = vinyl('#ffe88a')
        const strand = new THREE.CapsuleGeometry(0.045, 0.7, 6, 10)
        for(let i = 0; i < 9; i++)
        {
            const angle = i * 2.4
            const lean = 0.12 + (i % 3) * 0.2
            add(group, strand, silk, { at: [Math.cos(angle) * lean * 0.8, 0.45, Math.sin(angle) * lean * 0.8], turn: [Math.sin(angle) * lean, 0, - Math.cos(angle) * lean] })
        }
        addLeaves(group, createLeaf(0.42, 0.35), vinyl('#2fae5b'), 4, { lean: 0.5, y: - 0.12, size: 0.95, spread: 0.2 })
    },
    egg: (group, vinyl) =>
    {
        // The white droops over the edge of the head
        const white = new THREE.SphereGeometry(1, 48, 24)
        const { position } = white.attributes
        for(let i = 0; i < position.count; i++)
        {
            const x = position.getX(i)
            const z = position.getZ(i)
            const angle = Math.atan2(z, x)
            const reach = Math.hypot(x, z)
            const wave = 1.12 + Math.sin(angle * 5) * 0.12 + Math.sin(angle * 3 + 1) * 0.07
            position.setXYZ(i, x * wave, position.getY(i) * 0.13 - reach * reach * 0.36, z * wave)
        }
        white.computeVertexNormals()
        add(group, white, vinyl('#ffffff'), { at: [0, 0.1, 0] })
        add(group, new THREE.SphereGeometry(0.46, 32, 20), vinyl('#ffb400'), { at: [0.05, 0.16, 0.1], size: [1, 0.72, 1] })
    },
    soda: (group, vinyl) =>
    {
        add(group, createPile([[0, 0, 0, 0.7], [0.5, - 0.12, 0.15, 0.42], [- 0.5, - 0.12, 0.15, 0.42], [0, - 0.1, 0.5, 0.42], [0, - 0.1, - 0.5, 0.42]]), vinyl('#fff3d6'))
        add(group, new THREE.SphereGeometry(0.23, 24, 18), vinyl('#ff3f58'), { at: [- 0.1, 0.8, 0.1] })
        const straw = vinyl('#ffffff')
        add(group, new THREE.CylinderGeometry(0.075, 0.075, 1.1, 16), straw, { at: [0.5, 0.75, 0], turn: [0, 0, - 0.3] })
        add(group, new THREE.TorusGeometry(0.078, 0.025, 8, 20), vinyl('#ff4a5e'), { at: [0.5, 0.75, 0], turn: [Math.PI / 2, 0.3, 0] })
        add(group, new THREE.TorusGeometry(0.078, 0.025, 8, 20), vinyl('#ff4a5e'), { at: [0.61, 1.1, 0], turn: [Math.PI / 2, 0.3, 0] })
    },
    cactus: (group, vinyl) =>
    {
        const petal = new THREE.SphereGeometry(0.3, 20, 14)
        const pink = vinyl('#ff7fae')
        for(let i = 0; i < 6; i++)
        {
            const angle = i / 6 * Math.PI * 2
            add(group, petal, pink, { at: [Math.cos(angle) * 0.38, 0.3, Math.sin(angle) * 0.38], turn: [0, - angle, 0.45], size: [1.15, 0.42, 0.8] })
        }
        add(group, new THREE.CylinderGeometry(0.2, 0.3, 0.3, 20), vinyl('#2fb45c'), { at: [0, 0.08, 0] })
        add(group, new THREE.SphereGeometry(0.22, 24, 18), vinyl('#ffd90f'), { at: [0, 0.38, 0] })
    },
    ramen: (group, vinyl) =>
    {
        const noodle = vinyl('#ffe08a')
        const loop = new THREE.TorusGeometry(0.62, 0.12, 12, 36)
        for(let i = 0; i < 6; i++)
        {
            const angle = i * 2.1
            const size = 1.05 - i * 0.1
            add(group, loop, noodle, { at: [Math.cos(angle) * 0.14, - 0.12 + i * 0.09, Math.sin(angle) * 0.14], turn: [Math.PI / 2 + Math.sin(angle) * 0.18, Math.cos(angle) * 0.18, 0], size: [size, size, size] })
        }
        // Fish cake and chopsticks
        add(group, new THREE.CylinderGeometry(0.34, 0.34, 0.1, 28), vinyl('#ffffff'), { at: [- 0.3, 0.45, 0.42], turn: [0.9, 0, 0.2] })
        add(group, new THREE.TorusGeometry(0.15, 0.045, 10, 24, 5), vinyl('#ff5f97'), { at: [- 0.31, 0.49, 0.47], turn: [0.9 - Math.PI / 2, 0.2, 0] })
        const stick = new THREE.CylinderGeometry(0.05, 0.035, 1.9, 12)
        add(group, stick, vinyl('#b9713f'), { at: [0.55, 0.8, - 0.1], turn: [0, 0, - 0.75] })
        add(group, stick, vinyl('#b9713f'), { at: [0.6, 0.7, 0.18], turn: [- 0.15, 0, - 0.95] })
    },
    floss: (group, vinyl) =>
    {
        add(group, createPile([[0, 0.35, 0, 0.72], [0.62, 0.05, 0.1, 0.5], [- 0.62, 0.05, 0.1, 0.5], [0.1, 0.1, 0.6, 0.5], [- 0.05, 0.1, - 0.6, 0.52], [0.34, 0.72, 0.1, 0.42], [- 0.3, 0.8, 0.05, 0.36]]), vinyl('#ffb0d4', { roughness: 0.7, clearcoat: 0.1 }))
    }
}

// Templates to clone. Geometry is shared, materials too, one per colour
export default function createHats()
{
    const materials = new Map()
    const vinyl = (colour, options) =>
    {
        if(!materials.has(colour))
        {
            materials.set(colour, createVinyl(colour, options))
        }
        return materials.get(colour)
    }

    const hats = {}
    for(const name in builders)
    {
        hats[name] = new THREE.Group()
        builders[name](hats[name], vinyl)
    }
    return {
        hats,
        dispose: () =>
        {
            for(const name in hats)
            {
                hats[name].traverse((child) => child.geometry?.dispose())
            }
            materials.forEach((material) => material.dispose())
        }
    }
}
