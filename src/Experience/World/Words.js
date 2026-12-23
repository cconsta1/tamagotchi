import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import { createVinyl } from './shapes.js'
import glyphs from '../Art/glyphs.js'

const WORDS = { slap: 'SLAP!', peel: 'PEEL', grr: 'GRRR', nom: 'NOM', boing: 'BOING', scrub: 'SCRUB', zzz: 'ZZZ', wow: 'WOW!', boom: 'BOOM', toot: 'TOOT', rawr: 'RAWR' }

// Sounds you can pick up: chunky letters that fall, bounce, get grabbed and thrown.
// The ball rolls through the same physics
export default class Words extends EventEmitter
{
    constructor()
    {
        super()

        this.inFront = false // Behind the pet, except in a storm
        this.crowd = 0 // How many at once, 0 to go by the room there is

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.front = this.experience.front
        this.stage = this.experience.world.stage
        this.config = this.experience.config.words

        // Setup
        this.bodies = []
        this.gravity = this.config.gravity
        this.models = {}
        this.target = null // A circle bodies bounce off: the pet, or the storm

        this.setMaterials()
        this.setModels()
    }

    /**
     * Letters
     */
    setMaterials()
    {
        const { palette } = this.experience.config
        const { front, side, outline } = palette.word
        this.materials = { front: createVinyl(front), side: createVinyl(side), outline: createVinyl(outline), rubber: createVinyl(palette.swatch.pink), line: createVinyl(palette.swatch.ink), cap: createVinyl(palette.swatch.yellow) }
        this.faces = [this.materials.front, this.materials.side]
    }

    // Shapes for a run of letters, centred on x, baseline on y
    createShapes(text, height, y)
    {
        const scale = height / 1000
        const tight = 1.02
        let width = 0
        for(const letter of text)
        {
            width += glyphs[letter].advance * scale * tight
        }

        const toPoints = (points, x) =>
        {
            const list = []
            for(let i = 0; i < points.length; i += 2)
            {
                list.push(new THREE.Vector2(x + points[i] * scale, y + points[i + 1] * scale))
            }
            return list
        }

        const shapes = []
        let x = - width / 2
        for(const letter of text)
        {
            const { advance, shapes: outlines } = glyphs[letter]
            for(const [outline, ...holes] of outlines)
            {
                const shape = new THREE.Shape(toPoints(outline, x))
                shape.holes = holes.map((hole) => new THREE.Path(toPoints(hole, x)))
                shapes.push(shape)
            }
            x += advance * scale * tight
        }
        return { shapes, width }
    }

    // Built once per word: ink behind, then the letters with their coloured sides
    setModels()
    {
        const { size, depth } = this.config
        const extrude = (shapes, length, grow, z) => new THREE.ExtrudeGeometry(shapes, { depth: length, curveSegments: 1, bevelThickness: 0.035, bevelSize: grow, bevelSegments: 3 }).translate(0, 0, z)
        for(const name in WORDS)
        {
            const { shapes, width } = this.createShapes(WORDS[name], size, - size * 0.36)
            this.models[name] = { width, height: size, outline: extrude(shapes, depth * 0.45, 0.07, - depth * 0.35), letters: extrude(shapes, depth, 0.008, 0) }
        }

        // A real ball: seams and two caps
        const { ballRadius } = this.config
        this.ball = {
            body: new THREE.SphereGeometry(ballRadius, 40, 28),
            seam: new THREE.TorusGeometry(ballRadius, 0.025, 10, 56),
            cap: new THREE.SphereGeometry(ballRadius * 1.012, 28, 10, 0, Math.PI * 2, 0, 0.42)
        }
    }

    createGroup(name)
    {
        const { outline, letters } = this.models[name]
        const group = new THREE.Group()
        group.add(new THREE.Mesh(outline, this.materials.outline), new THREE.Mesh(letters, this.faces))
        group.children[1].castShadow = true
        group.rotation.order = 'ZXY'
        this.scene.add(group)
        return group
    }

    createBall()
    {
        const { body, seam, cap } = this.ball
        const { rubber, line, cap: yellow } = this.materials
        const group = new THREE.Group()
        const ball = new THREE.Group()
        ball.add(new THREE.Mesh(body, rubber), new THREE.Mesh(seam, line), new THREE.Mesh(seam, line), new THREE.Mesh(cap, yellow), new THREE.Mesh(cap, yellow))
        ball.children[0].castShadow = true
        ball.children[2].rotation.y = Math.PI / 2
        ball.children[4].rotation.x = Math.PI
        ball.rotation.set(0.7, 0.5, 0)
        group.add(ball)
        this.scene.add(group)
        return group
    }

    /**
     * Spawning
     */
    // A sound happened: its word pops out here with a push
    shout(name, x, y, { velocityX = 0, velocityY = 4, scale = 1, life = this.config.life, float = false } = {})
    {
        const model = this.models[name]
        this.makeRoom()
        scale *= this.isNarrow() ? 0.8 : 1

        const body = {
            kind: 'word',
            name,
            group: this.createGroup(name),
            x,
            y,
            velocityX,
            velocityY,
            angle: (Math.random() - 0.5) * 0.5,
            spin: (Math.random() - 0.5) * 2,
            flip: 0,
            scale,
            grow: 0, // 0 to 1, pops in and shrinks away
            squash: 0,
            halfWidth: model.width * 0.46 * scale,
            halfHeight: model.height * 0.46 * scale,
            life,
            float,
            held: false,
            thrown: 0, // Seconds left in which a hit counts as a throw
            quiet: 0.25 // Do not echo right after being born
        }
        this.bodies.push(body)
        this.pose(body)
        return body
    }

    isNarrow()
    {
        return this.stage.play.right - this.stage.play.left < this.config.narrow
    }

    // The oldest loose word goes first
    makeRoom()
    {
        let count = 0
        let oldest = null
        for(const body of this.bodies)
        {
            if(body.kind === 'word' && !body.held && body.life > 0)
            {
                count++
                oldest = oldest ?? body
            }
        }
        const [few, many] = this.config.max
        if(count >= (this.crowd || (this.isNarrow() ? few : many)))
        {
            oldest.life = 0
        }
    }

    // Off the sheet it is a sticker, in the world it is a ball
    addBall(x, y, velocityX, velocityY)
    {
        const radius = this.config.ballRadius
        const body = {
            kind: 'ball',
            name: 'ball',
            group: this.createBall(),
            x,
            y,
            velocityX,
            velocityY,
            angle: 0,
            spin: - velocityX * 1.4,
            flip: 0,
            scale: 1,
            grow: 1,
            squash: 0,
            halfWidth: radius,
            halfHeight: radius,
            life: this.config.ballLife,
            float: false,
            held: false,
            thrown: 1.5,
            quiet: 0
        }
        this.limit(body)
        this.bodies.push(body)
        return body
    }

    /**
     * Hand
     */
    pick(x, y)
    {
        for(let i = this.bodies.length - 1; i >= 0; i--)
        {
            const body = this.bodies[i]
            if(body.life > 0
                && !body.float // Snores drift past, they never get in the way of the moon
                && Math.abs(x - body.x) < Math.max(body.halfWidth, 0.5) + 0.12
                && Math.abs(y - body.y) < Math.max(body.halfHeight, 0.5) + 0.12)
            {
                return body
            }
        }
        return null
    }

    grab(body)
    {
        body.held = true
        body.float = false
        body.velocityX = body.velocityY = 0
        body.squash = 0.6
        this.front.add(body.group) // Over the sheet, like everything you hold
        this.trigger('grab', [body])
    }

    drag(body, x, y, isTouch, delta)
    {
        const blend = 1 - Math.exp(- delta * 24)
        const lift = isTouch ? 0.45 : 0
        const moveX = (x - body.x) * blend
        body.x += moveX
        body.y += (y + lift - body.y) * blend
        body.flip += (THREE.MathUtils.clamp(moveX / Math.max(delta, 0.001) * 0.05, - 0.8, 0.8) - body.flip) * blend
        body.angle += (- body.flip * 0.4 - body.angle) * blend
    }

    release(body, x, y, velocityX, velocityY, isTap)
    {
        body.held = false
        this.scene.add(body.group)
        body.life = Math.max(body.life, this.config.life * 0.6)
        if(isTap)
        {
            return
        }

        body.velocityX = velocityX
        body.velocityY = velocityY
        body.spin = - velocityX * 0.5
        body.thrown = 1.6
        this.limit(body)
        this.trigger('throw', [body])
    }

    // A tap makes it say itself and hop
    tap(body)
    {
        body.velocityY = this.config.tapHop
        body.velocityX = (Math.random() - 0.5) * 2
        body.spin = (Math.random() - 0.5) * 6
        this.trigger('tap', [body])
    }

    limit(body)
    {
        const speed = Math.hypot(body.velocityX, body.velocityY)
        if(speed > this.config.maxSpeed)
        {
            body.velocityX *= this.config.maxSpeed / speed
            body.velocityY *= this.config.maxSpeed / speed
        }
    }

    /**
     * Physics
     */
    update(delta)
    {
        for(let i = this.bodies.length - 1; i >= 0; i--)
        {
            const body = this.bodies[i]
            body.grow = body.life > 0 ? Math.min(1, body.grow + delta * 7) : body.grow - delta * 6
            if(body.life <= 0 && body.grow <= 0)
            {
                this.remove(i)
                continue
            }

            body.squash = Math.max(0, body.squash - delta * 5)
            body.quiet = Math.max(0, body.quiet - delta)
            body.thrown = Math.max(0, body.thrown - delta)
            if(!body.held)
            {
                body.life -= delta
                this.move(body, delta)
                this.hitTarget(body)
                for(let j = 0; j < i; j++)
                {
                    this.separate(body, this.bodies[j])
                }
            }
            this.pose(body)
        }
    }

    move(body, delta)
    {
        // Snores drift up like bubbles
        if(body.float)
        {
            body.velocityY += (0.7 - body.velocityY) * delta * 2
            body.velocityX += Math.sin(body.life * 3) * delta * 0.8
            body.angle += (Math.sin(body.life * 2) * 0.15 - body.angle) * delta * 3
            body.x += body.velocityX * delta
            body.y += body.velocityY * delta
            return
        }

        body.velocityY -= this.gravity * delta
        body.x += body.velocityX * delta
        body.y += body.velocityY * delta
        body.angle += body.spin * delta
        body.flip *= Math.exp(- delta * 3)

        // Words want to be read: they turn upright unless somebody just threw them
        if(body.kind === 'word' && body.thrown === 0)
        {
            this.upright(body, delta * 4)
        }

        // Walls and ceiling
        const inset = this.inFront ? 0.4 : 0 // Closer things reach the edge sooner
        const left = this.stage.play.left + inset
        const right = this.stage.play.right - inset
        const top = this.stage.screen.top
        const side = Math.min(body.halfWidth, (right - left) / 2)
        if(body.x < left + side || body.x > right - side)
        {
            body.x = THREE.MathUtils.clamp(body.x, left + side, right - side)
            this.bump(body, Math.abs(body.velocityX))
            body.velocityX *= - this.config.bounce
        }
        if(body.y > top - body.halfHeight && body.velocityY > 0)
        {
            body.y = top - body.halfHeight
            this.bump(body, body.velocityY)
            body.velocityY *= - this.config.bounce
        }

        // Ground
        const ground = this.stage.groundAt(body.x) + body.halfHeight
        if(body.y < ground)
        {
            const speed = - body.velocityY
            body.y = ground
            if(speed > 0.9)
            {
                this.bump(body, speed)
                body.velocityY = speed * this.config.bounce
                body.spin = body.kind === 'ball' ? - body.velocityX / body.halfWidth : body.spin * 0.5
            }
            else
            {
                body.velocityY = 0
            }

            // Letters come to rest upright, the ball just rolls
            const friction = Math.exp(- delta * this.config.friction * (body.kind === 'ball' ? 0.35 : 2.6))
            body.velocityX *= friction
            const slope = (this.stage.groundAt(body.x + 0.05) - this.stage.groundAt(body.x - 0.05)) / 0.1
            if(Math.abs(slope) < 2)
            {
                body.velocityX -= slope * delta * (body.kind === 'ball' ? 2.4 : 0.8)
            }
            if(body.kind === 'ball')
            {
                body.spin = - body.velocityX / body.halfWidth
            }
            else
            {
                this.upright(body, delta * 9)
            }
        }
    }

    upright(body, amount)
    {
        const target = Math.round(body.angle / (Math.PI * 2)) * Math.PI * 2
        body.angle += (target - body.angle) * (1 - Math.exp(- amount))
        body.spin *= Math.exp(- amount)
    }

    // Two boxes push apart along the shallower side
    separate(a, b)
    {
        if(b.held || a.float || b.float || b.life <= 0)
        {
            return
        }

        const dx = a.x - b.x
        const dy = a.y - b.y
        const overlapX = a.halfWidth + b.halfWidth - Math.abs(dx)
        const overlapY = a.halfHeight + b.halfHeight - Math.abs(dy)
        if(overlapX <= 0 || overlapY <= 0)
        {
            return
        }

        if(overlapX < overlapY)
        {
            const push = (dx < 0 ? - 1 : 1) * overlapX * 0.25
            a.x += push
            b.x -= push
            const speed = a.velocityX - b.velocityX
            if(speed * push < 0)
            {
                this.bump(a, Math.abs(speed) * 0.6)
                a.velocityX -= speed * 0.75
                b.velocityX += speed * 0.75
            }
        }
        else
        {
            const upper = dy > 0 ? a : b
            upper.y += overlapY * 0.5
            if(upper.velocityY < 0)
            {
                this.bump(upper, - upper.velocityY)
                upper.velocityY *= - 0.35
                upper.velocityX += (dx * (upper === a ? 1 : - 1)) * 0.6
            }
        }
    }

    hitTarget(body)
    {
        const target = this.target
        if(!target || target.radius <= 0 || body.float)
        {
            return
        }

        const dx = body.x - target.x
        const dy = body.y - target.y
        const distance = Math.hypot(dx, dy) || 0.001
        const reach = target.radius + Math.min(body.halfWidth, body.halfHeight) * 0.8
        if(distance > reach)
        {
            return
        }

        const normalX = dx / distance
        const normalY = dy / distance
        const speed = - (body.velocityX * normalX + body.velocityY * normalY)
        if(speed <= 0)
        {
            return
        }

        // Only a throw counts, letters that just spill out of the pet do not
        if(body.thrown > 0 && speed > 1.5)
        {
            body.thrown = 0
            this.trigger('hit', [body, speed])
        }
        else if(body.quiet > 0)
        {
            return
        }
        body.velocityX += normalX * speed * 1.55
        body.velocityY += normalY * speed * 1.55
    }

    bump(body, speed)
    {
        if(speed < this.config.loud || body.quiet > 0)
        {
            return
        }
        body.squash = Math.min(1, speed * 0.09)
        body.quiet = 0.12
        this.trigger('bump', [body, speed])
    }

    pose(body)
    {
        const { group } = body
        const grow = Math.max(0.0001, body.grow * (1 + Math.sin(Math.min(body.grow, 1) * Math.PI) * 0.35)) * body.scale
        const wobble = body.squash * Math.cos(body.squash * 12) * 0.35
        group.scale.set(grow * (1 + wobble), grow * (1 - wobble), Math.max(grow, 0.0001))
        group.position.set(body.x, body.y, body.held ? 0.8 : this.inFront ? 0.9 : body.kind === 'ball' ? 0.9 : - 0.9)
        if(body.kind === 'ball')
        {
            group.rotation.z = body.angle
            return
        }
        const [tiltX, tiltY] = this.config.tilt
        group.rotation.set(tiltX, tiltY + body.flip, body.angle)
    }

    // The word nearest a point, for the keyboard
    nearest(x, y)
    {
        let best = null
        let bestDistance = Infinity
        for(const body of this.bodies)
        {
            const distance = Math.hypot(body.x - x, body.y - y)
            if(body.kind === 'word' && body.life > 0 && !body.held && !body.float && distance < bestDistance)
            {
                best = body
                bestDistance = distance
            }
        }
        return best
    }

    count()
    {
        let total = 0
        for(let i = 0; i < this.bodies.length; i++)
        {
            total += this.bodies[i].kind === 'word' && this.bodies[i].life > 0 ? 1 : 0
        }
        return total
    }

    dissolve(body)
    {
        body.life = 0
        body.held = false
    }

    clear(kind = null)
    {
        for(const body of this.bodies)
        {
            if(!kind || body.kind === kind)
            {
                this.dissolve(body)
            }
        }
    }

    remove(index)
    {
        const [body] = this.bodies.splice(index, 1)
        body.group.removeFromParent() // Geometry is shared, freed in destroy()
        if(body.kind === 'ball')
        {
            this.trigger('ballGone')
        }
    }

    destroy()
    {
        for(const body of this.bodies)
        {
            body.group.removeFromParent()
        }
        this.bodies.length = 0
        for(const name in this.models)
        {
            this.models[name].outline.dispose()
            this.models[name].letters.dispose()
        }
        for(const name in this.ball)
        {
            this.ball[name].dispose()
        }
        for(const name in this.materials)
        {
            this.materials[name].dispose()
        }
    }
}
