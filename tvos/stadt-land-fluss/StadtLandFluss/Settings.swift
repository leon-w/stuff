import Foundation

struct Settings: Codable, Equatable {
    static let alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".map(String.init)
    static let shortest: TimeInterval = 5

    /// Without a timer, this is nil.
    var duration: TimeInterval? = 120 {
        didSet { previousDuration = oldValue ?? previousDuration }
    }
    private var previousDuration: TimeInterval?
    /// Switching the timer on again brings back the last time.
    var hasTimer: Bool {
        get { duration != nil }
        set { if newValue != hasTimer { duration = newValue ? previousDuration ?? 120 : nil } }
    }
    /// After "Stopp!" the others get a few more seconds.
    var lastCall = false
    var sound = true
    var letters = Set(alphabet).subtracting(["Q", "X", "Y"])

    static func duration(minutes: Int, seconds: Int) -> TimeInterval {
        max(shortest, TimeInterval(minutes * 60 + seconds))
    }

    /// At least one letter always stays in the game.
    mutating func toggle(_ letter: String) {
        if letters.symmetricDifference([letter]).isEmpty { return }
        letters.formSymmetricDifference([letter])
    }
}
