import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The toy box: every shape that is not a sticker, a word or the robot

// Glossy moulded plastic
export const createVinyl = (color, options = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25, ...options })

const createStar = () =>
{
    const points = []
    for(let i = 0; i < 10; i++)
    {
        const radius = i % 2 ? 0.46 : 1
        const angle = Math.PI / 2 + i * Math.PI / 5
        points.push(new THREE.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius))
    }
    return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 0.2, bevelSize: 0.17, bevelThickness: 0.17, bevelSegments: 5 }).center()
}

const createHeart = () =>
{
    const shape = new THREE.Shape()
    shape.moveTo(0, - 0.9)
    shape.bezierCurveTo(- 1.25, - 0.1, - 1, 0.85, - 0.45, 0.8)
    shape.quadraticCurveTo(- 0.1, 0.75, 0, 0.42)
    shape.quadraticCurveTo(0.1, 0.75, 0.45, 0.8)
    shape.bezierCurveTo(1, 0.85, 1.25, - 0.1, 0, - 0.9)
    return new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelSize: 0.16, bevelThickness: 0.2, bevelSegments: 5, curveSegments: 12 }).center()
}

const createDrop = () =>
{
    const points = []
    for(let i = 0; i <= 24; i++)
    {
        const angle = i / 24 * Math.PI
        points.push(new THREE.Vector2(Math.sin(angle) * 0.66 * (1 - Math.max(0, - Math.cos(angle)) * 0.45), - Math.cos(angle) * - 0.66 * (angle < Math.PI / 2 ? 1.6 : 1)))
    }
    return new THREE.LatheGeometry(points.reverse(), 24)
}

// Each builder is a function, so nothing is made until somebody needs it
export const shapes = {
    star: createStar,
    heart: createHeart,
    drop: createDrop,
    bubble: () => new THREE.SphereGeometry(0.7, 24, 18)
}

// A handful of overlapping balls. Each is [x, y, z, radius]
export const createPile = (balls, segments = 28) =>
{
    const parts = balls.map(([x, y, z, radius]) => new THREE.SphereGeometry(radius, segments, Math.round(segments * 0.7)).translate(x, y, z))
    const pile = mergeGeometries(parts)
    parts.forEach((part) => part.dispose())
    return pile
}
