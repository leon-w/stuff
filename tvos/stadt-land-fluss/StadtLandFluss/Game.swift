import Foundation

/// The rules of the game, without any UI.
struct Game: Codable, Equatable {
    enum Phase: Codable, Equatable {
        case ready
        case drawing
        /// Without a timer, `until` is nil.
        case playing(until: Date?)
        case paused(remaining: TimeInterval)
        /// Somebody said stop and the others get a few more seconds.
        case lastCall(until: Date)
        case over(stopped: Bool)
    }

    static let lastCallDuration: TimeInterval = 10
    static let extraTime: TimeInterval = 30

    private(set) var phase = Phase.ready
    private(set) var letter: String?
    /// The letters since the last time all of them were used up.
    private(set) var played: Set<String> = []
    private(set) var round = 0
    /// Length of the current round, including extra time.
    private(set) var duration: TimeInterval = 0

    // MARK: Actions

    mutating func draw(from letters: Set<String>, using generator: inout some RandomNumberGenerator) {
        switch phase {
        case .drawing, .lastCall: return
        case .ready, .over: round += 1
        case .playing, .paused: break // a letter nobody wants is replaced within the round
        }
        var pool = letters.subtracting(played)
        if pool.isEmpty {
            played = []
            pool = letters.count > 1 ? letters.filter { $0 != letter } : letters
        }
        guard let next = pool.sorted().randomElement(using: &generator) else { return }
        letter = next
        played.insert(next)
        phase = .drawing
    }

    /// The letter is on the screen, so the clock starts.
    mutating func begin(duration: TimeInterval?, at now: Date) {
        guard phase == .drawing else { return }
        self.duration = duration ?? 0
        phase = .playing(until: duration.map(now.addingTimeInterval))
    }

    mutating func togglePause(at now: Date) {
        switch phase {
        case .playing(let until?): phase = .paused(remaining: max(0, until.timeIntervalSince(now)))
        case .paused(let remaining): phase = .playing(until: now.addingTimeInterval(remaining))
        default: break
        }
    }

    mutating func extend(at now: Date) {
        guard canExtend else { return }
        switch phase {
        case .playing(let until?): phase = .playing(until: until.addingTimeInterval(Self.extraTime))
        case .paused(let remaining): phase = .paused(remaining: remaining + Self.extraTime)
        default: phase = .playing(until: now.addingTimeInterval(Self.extraTime))
        }
        duration += Self.extraTime
    }

    mutating func stop(lastCall: Bool, at now: Date) {
        switch phase {
        case .playing(let until):
            // The last call never makes the round longer.
            let end = now.addingTimeInterval(Self.lastCallDuration)
            phase = lastCall && end < until ?? .distantFuture ? .lastCall(until: end) : .over(stopped: true)
        case .paused, .lastCall:
            phase = .over(stopped: true)
        default:
            break
        }
    }

    mutating func finishIfTimeIsUp(at now: Date) {
        guard let deadline, now >= deadline else { return }
        if case .lastCall = phase {
            phase = .over(stopped: true)
        } else {
            phase = .over(stopped: false)
        }
    }

    // MARK: State

    /// When the running clock reaches zero.
    var deadline: Date? {
        switch phase {
        case .playing(let until): until
        case .lastCall(let until): until
        default: nil
        }
    }

    /// Only for rounds with a timer, and not once somebody said stop.
    var canExtend: Bool {
        switch phase {
        case .playing(let until): until != nil
        case .paused: true
        case .over(let stopped): !stopped
        case .ready, .drawing, .lastCall: false
        }
    }

    func remaining(at now: Date) -> TimeInterval? {
        if case .paused(let remaining) = phase { return remaining }
        return deadline.map { max(0, $0.timeIntervalSince(now)) }
    }

    /// How much of the clock is left, from 1 to 0.
    func fractionLeft(at now: Date) -> Double? {
        guard let remaining = remaining(at: now) else { return nil }
        let total = if case .lastCall = phase { Self.lastCallDuration } else { duration }
        return total > 0 ? min(1, remaining / total) : 0
    }

    /// How much of the day is over: 0 is noon, 1 is night. It passes with the
    /// clock, and at night the round is over.
    func daytime(at now: Date) -> Double {
        switch phase {
        case .ready, .drawing, .playing(until: nil): 0
        case .playing, .paused: 0.9 * (1 - (fractionLeft(at: now) ?? 1))
        case .lastCall: 0.9 - 0.1 * (fractionLeft(at: now) ?? 0)
        case .over: 1
        }
    }
}
