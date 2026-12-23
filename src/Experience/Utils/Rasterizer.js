import * as THREE from 'three'
import { toSVG } from '../Art/Art.js'
import createPuff from '../Art/puff.js'

const HALO_STEPS = 40

// Turns SVG art into sticker textures: the drawing, plus the white die-cut border
export default class Rasterizer
{
    constructor(halo, unit)
    {
        this.halo = halo // Art units
        this.unit = unit // World units per art unit
    }

    // size is the longest side in pixels. puff is how far it swells, in world units.
    // screen: only the picture, for swapping onto another sticker's shape.
    // Resolves to { map, geometry }
    async rasterize(piece, size, { puff = 0.16, screen = false, border = true } = {})
    {
        const [, , boxWidth, boxHeight] = piece.box
        const scale = size / Math.max(boxWidth, boxHeight)
        const width = Math.round(boxWidth * scale)
        const height = Math.round(boxHeight * scale)

        const image = new Image()
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toSVG(piece, width, height))}`
        await image.decode()

        const drawing = this.createCanvas(width, height)
        if(border)
        {
            drawing.drawImage(this.drawBorder(image, width, height, this.halo * scale).canvas, 0, 0)
        }
        drawing.drawImage(image, 0, 0, width, height)

        return {
            map: this.createTexture(drawing.canvas),
            geometry: screen ? null : createPuff(drawing.canvas, piece.box, this.unit, puff, size > 512 ? 72 : 48)
        }
    }

    // The silhouette, stamped in a circle: a smooth outline without an SVG filter,
    // which Safari would rasterize at the wrong resolution
    drawBorder(image, width, height, radius)
    {
        const silhouette = this.createCanvas(width, height)
        silhouette.drawImage(image, 0, 0, width, height)
        silhouette.globalCompositeOperation = 'source-in'
        silhouette.fillStyle = '#ffffff'
        silhouette.fillRect(0, 0, width, height)

        const border = this.createCanvas(width, height)
        for(let i = 0; i < HALO_STEPS; i++)
        {
            const angle = i / HALO_STEPS * Math.PI * 2
            border.drawImage(silhouette.canvas, Math.cos(angle) * radius, Math.sin(angle) * radius)
        }
        border.drawImage(silhouette.canvas, 0, 0)
        return border
    }

    // The clear pixels are a whisper of white rather than black, so mipmaps never
    // bleed a dark fringe into the border
    createCanvas(width, height)
    {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        context.fillStyle = 'rgba(255, 255, 255, 0.004)'
        context.fillRect(0, 0, width, height)
        return context
    }

    createTexture(canvas)
    {
        const texture = new THREE.CanvasTexture(canvas)
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 4
        return texture
    }
}
