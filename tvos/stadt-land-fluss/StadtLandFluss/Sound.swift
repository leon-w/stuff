import Foundation

/// The sounds are calculated like real instruments: a strike makes several
/// partials ring, and each of them fades at its own speed.
enum Sound: Hashable, Sendable {
    /// A letter flies past.
    case roll(step: Int)
    /// The letter is there.
    case land
    /// The last seconds tick like a clock.
    case tick(second: Int)
    /// Somebody said stop.
    case stop
    /// The time is up and the church of the town rings.
    case timeUp

    static let sampleRate = 44_100.0
    static let rollSteps = 20
    /// The clock ticks as long as the time on the sign is red.
    static let tickSeconds = 10
    static let all: [Sound] = (0..<rollSteps).map(roll) + [.land] + (1...tickSeconds).map(tick) + [.stop, .timeUp]

    private var strikes: [Strike] {
        switch self {
        case .roll(let step):
            // always the same block of wood, hit a little differently each time
            return [Strike(.block, pitch: 310 * [1, 0.97, 1.02, 0.985][step % 4])]
        case .land:
            return [
                Strike(.block, pitch: 232, volume: 0.8),
                Strike(.wood, pitch: 196),
                Strike(.wood, pitch: 293.66, at: 0.11, volume: 0.75),
            ]
        case .tick(let second):
            return [Strike(.clock, pitch: second.isMultiple(of: 2) ? 220 : 233)]
        case .stop:
            return [
                Strike(.wood, pitch: 392, volume: 0.9), Strike(.chime, pitch: 783.99, volume: 0.45),
                Strike(.wood, pitch: 261.63, at: 0.13), Strike(.chime, pitch: 523.25, at: 0.13, volume: 0.6),
            ]
        case .timeUp:
            return [
                Strike(.bell, pitch: 392),
                Strike(.bell, pitch: 329.63, at: 0.62, volume: 0.9),
                Strike(.bell, pitch: 392, at: 1.24, volume: 0.95),
                Strike(.bell, pitch: 261.63, at: 1.86),
            ]
        }
    }

    /// Wood sounds closer and calmer without any reverb.
    var rings: Bool {
        switch self {
        case .stop, .timeUp: true
        case .roll, .land, .tick: false
        }
    }

    private var length: Double {
        switch self {
        case .roll: 0.5
        case .tick: 0.25
        case .land: 1.2
        case .stop: 1.6
        case .timeUp: 6.5
        }
    }

    /// How loud the loudest moment is, from 0 to 1.
    private var peak: Double {
        switch self {
        case .roll: 0.2
        case .tick: 0.07
        case .land: 0.42
        case .stop: 0.5
        case .timeUp: 0.7
        }
    }

    @concurrent
    func render() async -> [Float] {
        let count = Int(length * Self.sampleRate)
        var sum = [Double](repeating: 0, count: count)
        for strike in strikes {
            for partial in strike.instrument.partials {
                partial.add(to: &sum, strike: strike)
            }
        }
        let loudest = sum.reduce(0) { max($0, abs($1)) }
        guard loudest > 0 else { return [] }
        // the last part fades, or the sound would end with a click
        let fade = Double(count) * 0.2
        return sum.enumerated().map { index, value in
            Float(value / loudest * peak * min(1, Double(count - 1 - index) / fade))
        }
    }
}

private struct Strike {
    var instrument: Instrument
    var pitch: Double
    var start: Double
    var volume: Double

    init(_ instrument: Instrument, pitch: Double, at start: Double = 0, volume: Double = 1) {
        self.instrument = instrument
        self.pitch = pitch
        self.start = start
        self.volume = volume
    }
}

private struct Partial {
    /// Compared with the pitch of the strike.
    var ratio: Double
    var level: Double
    /// Seconds until it is down to about a third.
    var decay: Double

    func add(to samples: inout [Double], strike: Strike) {
        let frequency = strike.pitch * ratio
        guard frequency < Sound.sampleRate * 0.4 else { return }
        let step = 2 * Double.pi * frequency / Sound.sampleRate
        let damping = exp(-1 / (decay * Sound.sampleRate))
        let (turnX, turnY) = (cos(step) * damping, sin(step) * damping)
        // turning a pointer is much faster than a sine for every sample
        var (x, y) = (level * strike.volume, 0.0)
        let attack = 0.0025 * Sound.sampleRate
        for (time, index) in (Int(strike.start * Sound.sampleRate)..<samples.count).enumerated() {
            samples[index] += y * min(1, Double(time) / attack)
            (x, y) = (x * turnX - y * turnY, x * turnY + y * turnX)
        }
    }
}

private enum Instrument {
    case wood, block, chime, clock, bell

    var partials: [Partial] {
        switch self {
        case .wood: // the bars of a marimba
            [
                Partial(ratio: 1, level: 1, decay: 0.16), Partial(ratio: 3.93, level: 0.3, decay: 0.05),
                Partial(ratio: 9.2, level: 0.12, decay: 0.018),
            ]
        case .block: // short and dry, without a clear tone
            [
                Partial(ratio: 1, level: 1, decay: 0.032), Partial(ratio: 1.47, level: 0.6, decay: 0.022),
                Partial(ratio: 2.32, level: 0.4, decay: 0.013), Partial(ratio: 3.41, level: 0.22, decay: 0.008),
                Partial(ratio: 5.13, level: 0.1, decay: 0.004),
            ]
        case .chime: // two slightly different tones make it shimmer
            [
                Partial(ratio: 1, level: 0.7, decay: 0.7), Partial(ratio: 1.003, level: 0.4, decay: 0.6),
                Partial(ratio: 2.01, level: 0.28, decay: 0.4), Partial(ratio: 2.76, level: 0.16, decay: 0.22),
                Partial(ratio: 5.4, level: 0.08, decay: 0.09),
            ]
        case .clock: // a wooden clock behind a door: hardly any high tones
            [
                Partial(ratio: 1, level: 1, decay: 0.026), Partial(ratio: 1.6, level: 0.35, decay: 0.016),
                Partial(ratio: 2.4, level: 0.12, decay: 0.008),
            ]
        case .bell: // the minor third above the main tone is typical for church bells
            [
                Partial(ratio: 0.5, level: 0.45, decay: 2.6), Partial(ratio: 1, level: 0.75, decay: 1.7),
                Partial(ratio: 1.004, level: 0.35, decay: 1.6), Partial(ratio: 1.19, level: 0.42, decay: 1.2),
                Partial(ratio: 1.5, level: 0.2, decay: 0.8), Partial(ratio: 2, level: 0.6, decay: 0.9),
                Partial(ratio: 2.006, level: 0.3, decay: 0.8), Partial(ratio: 2.52, level: 0.18, decay: 0.45),
                Partial(ratio: 3.01, level: 0.22, decay: 0.4), Partial(ratio: 4.17, level: 0.16, decay: 0.25),
                Partial(ratio: 5.43, level: 0.1, decay: 0.14), Partial(ratio: 6.8, level: 0.07, decay: 0.08),
            ]
        }
    }
}
