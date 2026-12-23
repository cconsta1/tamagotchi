import * as THREE from 'three'

const ALPHA = 118 // Of 255: inside the die cut
const LIP = 1.6 // Cells left flat along the edge, so the cut stays crisp from any angle

// Inflates a drawing: every point rises with its distance to the edge of the silhouette,
// so any flat sticker becomes a cushion you can light
export default function createPuff(canvas, [x, y, width, height], unit, thickness, cells = 48)
{
    const rows = Math.round(cells * height / width)
    const heights = thickness > 0 ? measure(canvas, cells + 1, rows + 1) : null

    const geometry = new THREE.PlaneGeometry(width * unit, height * unit, cells, rows)
    if(heights)
    {
        const { position } = geometry.attributes
        for(let i = 0; i < position.count; i++)
        {
            position.setZ(i, heights[i] * thickness)
        }
        geometry.computeVertexNormals()
    }
    geometry.translate((x + width / 2) * unit, - (y + height / 2) * unit, 0)
    return geometry
}

// 0 at the edge and outside, rounding up to 1 in the middle
function measure(canvas, columns, rows)
{
    const small = document.createElement('canvas')
    small.width = columns
    small.height = rows
    const context = small.getContext('2d', { willReadFrequently: true })
    context.imageSmoothingQuality = 'high'
    context.drawImage(canvas, 0, 0, columns, rows)
    const { data } = context.getImageData(0, 0, columns, rows)
    const isInside = (i, j) => i >= 0 && j >= 0 && i < columns && j < rows && data[(j * columns + i) * 4 + 3] > ALPHA

    const edges = []
    for(let j = 0; j < rows; j++)
    {
        for(let i = 0; i < columns; i++)
        {
            if(!isInside(i, j) && (isInside(i - 1, j) || isInside(i + 1, j) || isInside(i, j - 1) || isInside(i, j + 1)))
            {
                edges.push(i, j)
            }
        }
    }

    const distances = new Float32Array(columns * rows)
    let longest = 1
    for(let j = 0; j < rows; j++)
    {
        for(let i = 0; i < columns; i++)
        {
            if(!isInside(i, j))
            {
                continue
            }
            let nearest = Infinity
            for(let k = 0; k < edges.length; k += 2)
            {
                nearest = Math.min(nearest, (edges[k] - i) ** 2 + (edges[k + 1] - j) ** 2)
            }
            const distance = Math.max(0, Math.sqrt(nearest) - LIP)
            distances[j * columns + i] = distance
            longest = Math.max(longest, distance)
        }
    }

    const shoulder = Math.min(longest, columns * 0.24)
    return distances.map((distance) =>
    {
        const ratio = Math.min(1, distance / shoulder)
        return Math.sqrt(1 - (1 - ratio) ** 2)
    })
}
