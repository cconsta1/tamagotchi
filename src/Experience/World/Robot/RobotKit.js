import Experience from '../../Experience.js'
import Robot from './Robot.js'
import createHats from './hats.js'

// What every robot shares: the hats and the shape of the face. The hero, its friends
// and the album portraits are all built from here
export default class RobotKit
{
    constructor()
    {
        this.experience = new Experience()
        this.config = this.experience.config.robot

        this.hatBox = createHats()
        this.hats = this.hatBox.hats
        this.setFace()
    }

    // The face is one more puffy sticker, wrapped around the head
    setFace()
    {
        const { radius, scale } = this.config.face
        this.faceGeometry = this.experience.resources.items['face-happy'].geometry.clone()
        const { position } = this.faceGeometry.attributes
        for(let i = 0; i < position.count; i++)
        {
            const x = position.getX(i) * scale
            const y = position.getY(i) * scale
            const reach = radius + position.getZ(i) - Math.max(0, y) ** 2 * 0.3
            position.setXYZ(i, Math.sin(x / radius) * reach, y, Math.cos(x / radius) * reach)
        }
        this.faceGeometry.computeVertexNormals()
    }

    createRobot()
    {
        return new Robot(this)
    }

    destroy()
    {
        this.faceGeometry.dispose()
        this.hatBox.dispose()
    }
}
