import { test } from 'node:test'
import assert from 'node:assert/strict'
import config from '../src/Experience/Config.js'
import PetState from '../src/Experience/World/Pet/PetState.js'

// Step the simulation in small ticks, like the game does
const run = (state, seconds, messCount = 0, step = 0.1) =>
{
    for(let t = 0; t < seconds; t += step)
    {
        state.update(step, messCount)
    }
}

test('starts with the configured stats, alive, as a baby', () =>
{
    const state = new PetState(config)
    assert.deepEqual(state.stats, config.stats.start)
    assert.equal(state.alive, true)
    assert.equal(state.getStage().name, 'baby')
})

test('each stat decays at its own rate', () =>
{
    const state = new PetState(config)
    state.update(10)
    for(const name of config.stats.names)
    {
        const expected = config.stats.start[name] - config.stats.decay[name] * 10
        assert.ok(Math.abs(state.stats[name] - expected) < 1e-9, name)
    }
})

test('mess speeds up Clean loss', () =>
{
    const clean = new PetState(config)
    const messy = new PetState(config)
    clean.update(10, 0)
    messy.update(10, 3)
    assert.ok(messy.stats.clean < clean.stats.clean)
})

test('low Rest drains Fun faster', () =>
{
    const rested = new PetState(config)
    const tired = new PetState(config)
    tired.setStat('rest', 5)
    rested.update(10)
    tired.update(10)
    assert.ok(tired.stats.fun < rested.stats.fun)
})

test('sleeping refills Rest and slows other decay', () =>
{
    const awake = new PetState(config)
    const asleep = new PetState(config)
    asleep.setStat('rest', 20)
    asleep.setSleeping(true)
    awake.update(10)
    asleep.update(10)
    assert.ok(asleep.stats.rest > 20)
    assert.ok(asleep.stats.tummy > awake.stats.tummy)
})

test('a single empty bar does not kill instantly, sustained neglect does', () =>
{
    const state = new PetState(config)
    let died = false
    state.on('death', () => { died = true })

    state.setStat('tummy', 0)
    run(state, config.neglect.deathAfter * 0.5)
    assert.equal(state.alive, true)
    assert.equal(died, false)

    run(state, config.neglect.deathAfter * 0.6)
    assert.equal(state.alive, false)
    assert.equal(died, true)
})

test('feeding during neglect saves the pet', () =>
{
    const state = new PetState(config)
    state.setStat('tummy', 0)
    run(state, config.neglect.deathAfter * 0.8)
    state.apply({ tummy: 50 })
    run(state, config.neglect.deathAfter)
    assert.equal(state.alive, true)
})

test('a loaded save with leftover neglect does not kill a fed pet', () =>
{
    const state = new PetState(config)
    state.load({ ...state.serialize(), neglect: config.neglect.deathAfter * 2 })
    run(state, 1)
    assert.equal(state.alive, true)
})

test('low events fire once and re-arm after recovering', () =>
{
    const state = new PetState(config)
    const lows = []
    state.on('low', (name) => { lows.push(name) })

    state.setStat('tummy', 10)
    state.setStat('tummy', 9)
    assert.deepEqual(lows, ['tummy'])

    state.setStat('tummy', 90)
    state.setStat('tummy', 10)
    assert.deepEqual(lows, ['tummy', 'tummy'])
})

test('grows up only with both age and care', () =>
{
    const state = new PetState(config)
    const kid = config.stages[1]
    const stages = []
    state.on('evolve', (name) => { stages.push(name) })

    // Old enough but neglected: stays a baby
    state.care = 0
    state.age = kid.minAge
    state.updateAge(0)
    assert.deepEqual(stages, [])

    // Cared for: grows
    state.care = kid.minCare
    state.updateAge(0)
    assert.deepEqual(stages, ['kid'])
    assert.equal(state.getStage().name, 'kid')
})

test('offline time decays slowly and never kills', () =>
{
    const state = new PetState(config)
    const before = state.stats.tummy

    // An hour away: hungrier
    state.applyOffline(60 * 60)
    assert.ok(state.stats.tummy < before)
    assert.equal(state.alive, true)

    // A month away: floored, still alive
    state.applyOffline(60 * 60 * 24 * 30)
    for(const name of config.stats.names)
    {
        assert.ok(state.stats[name] >= Math.min(config.offline.floor, config.stats.start[name]), name)
    }
    assert.equal(state.alive, true)
})

test('serialize and load round-trip', () =>
{
    const state = new PetState(config)
    run(state, 30)
    state.apply({ fun: 10 })
    const data = JSON.parse(JSON.stringify(state.serialize()))

    const copy = new PetState(config)
    copy.load(data)
    assert.deepEqual(copy.serialize(), state.serialize())
})

test('mood: sad when low, surprise and anger fade', () =>
{
    const state = new PetState(config)
    assert.equal(state.getMood().sad, 0)

    state.setStat('tummy', 0)
    assert.equal(state.getMood().sad, 1)

    state.startle(1)
    state.annoy(1)
    state.update(1)
    assert.ok(state.getMood().surprised < 1)
    assert.ok(state.getMood().angry < 1)
})

test('coming unstuck is not the end: revive keeps age and stage', () =>
{
    const state = new PetState(config)
    state.evolve()
    const { age, stageIndex } = state
    assert.equal(state.revive(), false)

    state.die()
    assert.equal(state.revive(), true)
    assert.equal(state.alive, true)
    assert.equal(state.age, age)
    assert.equal(state.stageIndex, stageIndex)
    assert.deepEqual(state.stats, config.neglect.revive)

    // And it does not come straight off again
    run(state, 5)
    assert.equal(state.alive, true)
})
