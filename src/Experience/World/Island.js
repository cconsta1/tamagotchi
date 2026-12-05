import * as THREE from 'three'
import Experience from '../Experience.js'

export default class Island
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene

        this.setGround()
        this.setPlinth()
    }

    setGround()
    {
        this.groundTexture = this.createTatamiTexture()

        this.ground = new THREE.Mesh(
            new THREE.CircleGeometry(120, 48),
            new THREE.MeshStandardMaterial({
                color: '#fbead8',
                map: this.groundTexture,
                metalness: 0.025,
                roughness: 0.9,
                flatShading: true
            })
        )
        this.ground.rotation.x = - Math.PI * 0.5
        this.ground.receiveShadow = true
        this.scene.add(this.ground)

        // Faint stitching ring
        this.stitching = new THREE.Mesh(
            new THREE.RingGeometry(18, 19, 36),
            new THREE.MeshBasicMaterial({ color: '#e6c1ab', transparent: true, opacity: 0.42 })
        )
        this.stitching.rotation.x = - Math.PI * 0.5
        this.stitching.position.y = 0.01
        this.scene.add(this.stitching)
    }

    setPlinth()
    {
        this.plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(9.6, 11, 0.4, 36),
            new THREE.MeshStandardMaterial({ color: '#f3d9c2', roughness: 0.48, metalness: 0.02, flatShading: true })
        )
        this.plinth.position.y = - 0.18
        this.plinth.receiveShadow = true
        this.scene.add(this.plinth)

        this.inset = new THREE.Mesh(
            new THREE.CylinderGeometry(8.1, 8.3, 0.12, 32),
            new THREE.MeshStandardMaterial({ color: '#e9c6b6', roughness: 0.42, metalness: 0.06, flatShading: true })
        )
        this.inset.position.y = - 0.05
        this.inset.receiveShadow = true
        this.scene.add(this.inset)

        this.accentRing = new THREE.Mesh(
            new THREE.RingGeometry(8.6, 9.2, 40),
            new THREE.MeshBasicMaterial({ color: '#d29cb5', transparent: true, opacity: 0.32 })
        )
        this.accentRing.rotation.x = - Math.PI * 0.5
        this.accentRing.position.y = 0.002
        this.scene.add(this.accentRing)
    }

    // Soft woven pattern drawn on a canvas
    createTatamiTexture()
    {
        const size = 1024
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const context = canvas.getContext('2d')

        context.fillStyle = '#fff3e8'
        context.fillRect(0, 0, size, size)

        context.strokeStyle = 'rgba(204, 165, 131, 0.12)'
        context.lineWidth = 10
        for(let i = 0; i <= size; i += size / 8)
        {
            context.beginPath()
            context.moveTo(0, i)
            context.lineTo(size, i)
            context.stroke()
        }

        context.fillStyle = 'rgba(228, 192, 157, 0.1)'
        const cell = size / 16
        for(let x = 0; x < size; x += cell)
        {
            for(let y = 0; y < size; y += cell)
            {
                if(((x / cell) + (y / cell)) % 2 === 0)
                {
                    context.fillRect(x, y, cell, cell)
                }
            }
        }

        const texture = new THREE.CanvasTexture(canvas)
        texture.anisotropy = 4
        texture.colorSpace = THREE.SRGBColorSpace
        return texture
    }
}
