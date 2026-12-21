import * as THREE from 'three'
import Experience from '../Experience.js'

export default class Island
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.environment = this.experience.world.environment
        this.outline = this.experience.world.outline
        this.palette = this.experience.config.palette.island

        // Setup
        this.radius = 8.5
        this.walkRadius = 6.2
        this.group = new THREE.Group()
        this.scene.add(this.group)

        this.setPlatform()
        this.setRocks()
        this.setTufts()
        this.setChargingPad()
    }

    // Grass cap with a rounded lip, sitting on an earthy floating base
    setPlatform()
    {
        const r = this.radius

        // Grass cap, lathe profiles run bottom to top so faces point outward
        const capProfile = [
            new THREE.Vector2(0, 0),
            new THREE.Vector2(r - 0.35, 0),
            new THREE.Vector2(r - 0.12, - 0.04),
            new THREE.Vector2(r - 0.02, - 0.14),
            new THREE.Vector2(r, - 0.28),
            new THREE.Vector2(r - 0.06, - 0.42)
        ]
        this.cap = new THREE.Mesh(
            new THREE.LatheGeometry(capProfile.reverse(), 72),
            this.environment.createToonMaterial({ color: this.palette.top })
        )
        this.cap.receiveShadow = true
        this.group.add(this.cap)

        // Earth base, tapering down
        const baseProfile = [
            new THREE.Vector2(r - 0.06, - 0.42),
            new THREE.Vector2(r - 0.2, - 0.9),
            new THREE.Vector2(r - 0.9, - 1.5),
            new THREE.Vector2(r * 0.62, - 2.2),
            new THREE.Vector2(r * 0.3, - 2.8),
            new THREE.Vector2(0, - 3.05)
        ]
        this.base = new THREE.Mesh(
            new THREE.LatheGeometry(baseProfile.reverse(), 72),
            this.environment.createToonMaterial({ color: this.palette.side })
        )
        this.group.add(this.base)

        // Darker band where grass meets earth
        this.rim = new THREE.Mesh(
            new THREE.TorusGeometry(r - 0.08, 0.1, 8, 72),
            this.environment.createToonMaterial({ color: this.palette.rim })
        )
        this.rim.rotation.x = Math.PI * 0.5
        this.rim.position.y = - 0.44
        this.group.add(this.rim)
    }

    // A few chunky low-poly rocks near the edge
    setRocks()
    {
        this.rocks = {}
        this.rocks.geometry = new THREE.DodecahedronGeometry(0.5, 0)
        this.rocks.material = this.environment.createToonMaterial({ color: this.palette.rock })

        const placements = [
            { angle: 2.3, distance: 7.1, scale: [1.3, 0.8, 1.1] },
            { angle: 2.55, distance: 7.6, scale: [0.6, 0.5, 0.7] },
            { angle: 4.1, distance: 7.2, scale: [1, 1.1, 0.9] },
            { angle: 5.6, distance: 7.4, scale: [0.8, 0.6, 1] },
            { angle: 0.9, distance: 7.5, scale: [0.7, 0.9, 0.6] }
        ]
        for(const placement of placements)
        {
            const rock = new THREE.Mesh(this.rocks.geometry, this.rocks.material)
            rock.position.set(Math.cos(placement.angle) * placement.distance, 0.12, Math.sin(placement.angle) * placement.distance)
            rock.scale.fromArray(placement.scale)
            rock.rotation.set(placement.angle, placement.angle * 2, 0)
            rock.castShadow = true
            rock.receiveShadow = true
            this.outline.add(rock)
            this.group.add(rock)
        }
    }

    // Grass tufts as one instanced mesh of little cones
    setTufts()
    {
        const tuftCount = 14
        const bladesPerTuft = 3
        const geometry = new THREE.ConeGeometry(0.09, 0.55, 5)
        geometry.translate(0, 0.27, 0)

        this.tufts = new THREE.InstancedMesh(
            geometry,
            this.environment.createToonMaterial({ color: this.palette.tuft }),
            tuftCount * bladesPerTuft
        )
        this.tufts.castShadow = true

        const dummy = new THREE.Object3D()
        let index = 0
        for(let i = 0; i < tuftCount; i++)
        {
            // Golden angle spiral keeps them spread out, away from the middle
            const angle = i * 2.399
            const distance = 3.2 + (i % 5) * 0.8
            const x = Math.cos(angle) * distance
            const z = Math.sin(angle) * distance

            for(let j = 0; j < bladesPerTuft; j++)
            {
                dummy.position.set(x + (j - 1) * 0.1, 0, z + ((j * 7) % 3 - 1) * 0.06)
                dummy.rotation.set(0, 0, (j - 1) * 0.35)
                dummy.scale.setScalar(0.8 + ((i + j) % 3) * 0.2)
                dummy.updateMatrix()
                this.tufts.setMatrixAt(index++, dummy.matrix)
            }
        }
        this.group.add(this.tufts)
    }

    // Where the robot goes to sleep and recharge
    setChargingPad()
    {
        this.chargingPad = new THREE.Group()
        this.chargingPad.position.set(4.4, 0, - 3.2)
        this.group.add(this.chargingPad)

        // Pad, its top kept so the pet can stand on it
        this.padTop = 0.16
        this.padRadius = 1.1
        const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(this.padRadius, 1.25, this.padTop, 40),
            this.environment.createToonMaterial({ color: this.palette.pad })
        )
        pad.position.y = this.padTop * 0.5
        pad.castShadow = true
        pad.receiveShadow = true
        this.outline.add(pad)
        this.chargingPad.add(pad)

        // Glowing ring, bright enough to bloom
        this.padGlowMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.palette.padGlow).multiplyScalar(this.experience.config.render.glow) })
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.045, 8, 48), this.padGlowMaterial)
        ring.rotation.x = Math.PI * 0.5
        ring.position.y = 0.17
        this.chargingPad.add(ring)

        // Lightning bolt
        const shape = new THREE.Shape()
        shape.moveTo(0.06, 0.32)
        shape.lineTo(- 0.16, - 0.02)
        shape.lineTo(- 0.01, - 0.02)
        shape.lineTo(- 0.08, - 0.32)
        shape.lineTo(0.17, 0.06)
        shape.lineTo(0.02, 0.06)
        shape.closePath()
        const bolt = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false }), this.padGlowMaterial)
        bolt.rotation.x = - Math.PI * 0.5
        bolt.position.y = 0.17
        bolt.scale.setScalar(1.4)
        this.chargingPad.add(bolt)
    }

    // Ground height under a point: the grass is at 0, the charging pad stands proud of it
    getFloorHeight(x, z)
    {
        const pad = this.chargingPad.position
        const inside = Math.hypot(x - pad.x, z - pad.z) < this.padRadius
        return inside ? this.padTop : 0
    }
}
