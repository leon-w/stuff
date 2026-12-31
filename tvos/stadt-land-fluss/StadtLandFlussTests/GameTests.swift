import Foundation
import Testing

@testable import StadtLandFluss

private let start = Date(timeIntervalSinceReferenceDate: 0)

private func playing(_ duration: TimeInterval? = 120) -> Game {
    var game = Game()
    var generator = SystemRandomNumberGenerator()
    game.draw(from: ["A", "B", "C"], using: &generator)
    game.begin(duration: duration, at: start)
    return game
}

struct GameTests {
    var generator = SystemRandomNumberGenerator()

    @Test mutating func everyLetterComesOnceBeforeOneRepeats() {
        let letters: Set = ["A", "B", "C", "D"]
        var game = Game()
        var previous: String?
        for _ in 1...20 {
            var seen: Set<String> = []
            for _ in letters {
                game.draw(from: letters, using: &generator)
                #expect(game.letter != previous)
                previous = game.letter
                seen.insert(game.letter!)
                game.begin(duration: nil, at: start)
                game.stop(lastCall: false, at: start)
            }
            #expect(seen == letters)
        }
        #expect(game.round == 80)
    }

    @Test mutating func aSingleLetterCanRepeat() {
        var game = Game()
        for _ in 1...3 {
            game.draw(from: ["A"], using: &generator)
            #expect(game.letter == "A")
            game.begin(duration: nil, at: start)
            game.stop(lastCall: false, at: start)
        }
    }

    @Test mutating func replacingALetterStaysInTheRound() {
        var game = playing()
        let first = game.letter
        game.draw(from: ["A", "B", "C"], using: &generator)
        #expect(game.round == 1)
        #expect(game.letter != first)
        #expect(game.phase == .drawing)
    }

    @Test func theClockRunsOut() {
        var game = playing(60)
        #expect(game.fractionLeft(at: start + 15) == 0.75)
        game.finishIfTimeIsUp(at: start + 59)
        #expect(game.phase == .playing(until: start + 60))
        game.finishIfTimeIsUp(at: start + 60)
        #expect(game.phase == .over(stopped: false))
    }

    @Test func aPauseKeepsTheRemainingTime() {
        var game = playing(60)
        game.togglePause(at: start + 20)
        #expect(game.remaining(at: start + 500) == 40)
        game.togglePause(at: start + 500)
        #expect(game.deadline == start + 540)
    }

    @Test func aRoundWithoutTimerHasNoClock() {
        var game = playing(nil)
        #expect(game.remaining(at: start) == nil)
        #expect(!game.canExtend)
        game.togglePause(at: start)
        #expect(game.phase == .playing(until: nil))
        game.stop(lastCall: true, at: start)
        #expect(game.phase == .lastCall(until: start + 10))
    }

    @Test func extraTime() {
        var game = playing(60)
        game.extend(at: start + 30)
        #expect(game.deadline == start + 90)
        #expect(game.fractionLeft(at: start) == 1)
        game.finishIfTimeIsUp(at: start + 90)
        game.extend(at: start + 100)
        #expect(game.phase == .playing(until: start + 130))
    }

    @Test func stopEndsTheRound() {
        var game = playing()
        game.stop(lastCall: false, at: start + 5)
        #expect(game.phase == .over(stopped: true))
        #expect(!game.canExtend)
    }

    @Test func theLastCallNeverMakesTheRoundLonger() {
        var early = playing(60)
        early.stop(lastCall: true, at: start + 20)
        #expect(early.phase == .lastCall(until: start + 30))
        early.finishIfTimeIsUp(at: start + 30)
        #expect(early.phase == .over(stopped: true))

        var late = playing(60)
        late.stop(lastCall: true, at: start + 55)
        #expect(late.phase == .over(stopped: true))
    }

    @Test func theDayPassesWithTheRound() {
        var game = playing(60)
        #expect(game.daytime(at: start) == 0)
        #expect(game.daytime(at: start + 30) == 0.45)
        game.stop(lastCall: true, at: start + 30)
        #expect(game.daytime(at: start + 35) > 0.8)
        game.finishIfTimeIsUp(at: start + 40)
        #expect(game.daytime(at: start + 40) == 1)
        #expect(playing(nil).daytime(at: start + 500) == 0)
    }

    @Test func aGameSurvivesSaving() throws {
        let game = playing()
        let data = try JSONEncoder().encode(game)
        #expect(try JSONDecoder().decode(Game.self, from: data) == game)
    }

    @Test func ownTimes() {
        #expect(Settings.duration(minutes: 2, seconds: 34) == 154)
        #expect(Settings.duration(minutes: 0, seconds: 45) == 45)
        #expect(Settings.duration(minutes: 0, seconds: 0) == Settings.shortest)
    }

    @Test func theTimerRemembersItsTime() {
        var settings = Settings()
        settings.duration = 154
        settings.hasTimer = false
        #expect(settings.duration == nil)
        settings.hasTimer = true
        #expect(settings.duration == 154)
    }

    @Test func oneLetterAlwaysStaysInTheGame() {
        var settings = Settings()
        for letter in Settings.alphabet where settings.letters.contains(letter) {
            settings.toggle(letter)
        }
        #expect(settings.letters.count == 1)
    }
}

struct ReelTests {
    private let reel = Reel(from: "D", to: "B", through: ["A", "B", "C", "D"], steps: 6, start: start)

    @Test func theReelEndsWithTheDrawnLetter() {
        #expect(reel.letters.count == 7)
        #expect(reel.letters.first == "D") // what the sign showed before
        #expect(reel.letters.last == "B")
        #expect(reel.position(at: start) == 0)
        #expect(reel.position(at: reel.end) == 6)
        #expect(reel.position(at: reel.end.addingTimeInterval(5)) == 6)
    }

    @Test func theReelIsMixed() {
        let alphabet = Settings().letters
        let reels = (1...50).map { _ in Reel(from: "D", to: "B", through: alphabet, steps: 20, start: start).letters }
        #expect(Set(reels).count > 1)
        for letters in reels {
            #expect(zip(letters, letters.dropFirst()).allSatisfy { $0 != $1 })
            // the drawn letter doesn't pass by shortly before the end
            #expect(!letters.suffix(9).dropLast().contains("B"))
        }
    }

    @Test func theReelOnlySlowsDown() {
        let arrivals = (1...6).map(reel.arrival)
        let gaps = zip(arrivals.dropFirst(), arrivals).map { $0.timeIntervalSince($1) }
        #expect(gaps == gaps.sorted())
        #expect(arrivals.last! < reel.end)
        for (step, arrival) in zip(1..., arrivals) {
            #expect(abs(reel.position(at: arrival) - (Double(step) - 0.5)) < 0.001)
        }
    }

    @Test func aReelWithOneLetter() {
        #expect(Reel(from: nil, to: "A", through: ["A"], steps: 3, start: start).letters == ["A", "A", "A", "A"])
    }
}
