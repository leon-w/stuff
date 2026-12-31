import Foundation
import Observation

/// Runs the game: draws letters, watches the clock, plays the sounds and saves everything.
@MainActor @Observable
final class GameModel {
    private(set) var game: Game {
        didSet {
            save(game, as: "game")
            if game.phase != oldValue.phase { phaseChange = .now }
        }
    }
    var settings: Settings {
        didSet { save(settings, as: "settings") }
    }
    /// While a letter is drawn, this is the one that passes by on the reel.
    private(set) var shownLetter: String?
    /// Only there while a letter is drawn.
    private(set) var reel: Reel?

    @ObservationIgnored private var phaseChange = Date.distantPast
    @ObservationIgnored private var task: Task<Void, Never>?
    @ObservationIgnored private let sounds = Sounds()

    init() {
        game = Self.load("game") ?? Game()
        settings = Self.load("settings") ?? Settings()
        shownLetter = game.letter
        game.begin(duration: settings.duration, at: .now) // the app was closed while drawing
        game.finishIfTimeIsUp(at: .now)
        watchClock()
    }

    // MARK: Actions

    /// The big button. It changes its meaning when the time runs out, so a press
    /// that was still meant for the old one is ignored.
    func primaryAction() {
        guard phaseChange.timeIntervalSinceNow < -0.7 else { return }
        switch game.phase {
        case .ready, .over: draw()
        case .playing, .paused, .lastCall: stop()
        case .drawing: break
        }
    }

    func draw() {
        var generator = SystemRandomNumberGenerator()
        game.draw(from: settings.letters, using: &generator)
        guard game.phase == .drawing else { return }
        task?.cancel()
        task = Task {
            await rollLetters()
            guard !Task.isCancelled else { return }
            reel = nil
            shownLetter = game.letter
            play(.land)
            game.begin(duration: settings.duration, at: .now)
            watchClock()
        }
    }

    func togglePause() {
        game.togglePause(at: .now)
        watchClock()
    }

    func extend() {
        game.extend(at: .now)
        watchClock()
    }

    func reset() {
        task?.cancel()
        game = Game()
        reel = nil
        shownLetter = nil
    }

    private func stop() {
        game.stop(lastCall: settings.lastCall, at: .now)
        play(.stop)
        watchClock()
    }

    // MARK: Time

    private func rollLetters() async {
        guard let drawn = game.letter else { return }
        let reel = Reel(from: shownLetter, to: drawn, through: settings.letters, steps: Sound.rollSteps, start: .now)
        self.reel = reel
        for step in 1...Sound.rollSteps {
            let isOnTime = await wait(until: reel.arrival(of: step))
            if Task.isCancelled { return }
            shownLetter = reel.letters[step]
            if isOnTime { play(.roll(step: step - 1)) }
        }
        _ = await wait(until: reel.end)
    }

    private func watchClock() {
        task?.cancel()
        guard let deadline = game.deadline else { return }
        task = Task {
            for second in stride(from: Sound.tickSeconds, through: 1, by: -1) {
                if await wait(until: deadline.addingTimeInterval(-Double(second))) { play(.tick(second: second)) }
            }
            let onTime = await wait(until: deadline)
            guard !Task.isCancelled else { return }
            game.finishIfTimeIsUp(at: max(.now, deadline))
            if onTime { play(.timeUp) }
        }
    }

    /// False if the moment has passed, for example while the app was in the background.
    private func wait(until moment: Date) async -> Bool {
        guard moment.timeIntervalSinceNow > 0 else { return false }
        try? await Task.sleep(for: .seconds(moment.timeIntervalSinceNow))
        return !Task.isCancelled && moment.timeIntervalSinceNow > -0.5
    }

    private func play(_ sound: Sound) {
        if settings.sound { sounds.play(sound) }
    }

    // MARK: Storage

    private func save(_ value: some Encodable, as key: String) {
        UserDefaults.standard.set(try? JSONEncoder().encode(value), forKey: key)
    }

    private static func load<Value: Decodable>(_ key: String) -> Value? {
        UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(Value.self, from: $0) }
    }
}
