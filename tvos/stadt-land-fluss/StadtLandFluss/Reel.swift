import SwiftUI

/// The letters that roll through the sign while one is drawn. They are mixed, so nobody can
/// guess the end, and slow down evenly, so it is easy to see where the reel comes to rest.
struct Reel {
    static let duration: TimeInterval = 2.2

    /// The first one is on the sign already, the last one is the drawn letter.
    let letters: [String]
    let start: Date

    var end: Date { start.addingTimeInterval(Self.duration) }
    private var steps: Double { Double(letters.count - 1) }

    init(from first: String?, to drawn: String, through alphabet: Set<String>, steps: Int, start: Date) {
        // filled from the end, and a letter only comes again after some others
        var letters = [drawn]
        while letters.count < steps {
            var hidden = Set(letters.suffix(min(8, alphabet.count - 1)))
            if letters.count == steps - 1, let first { hidden.insert(first) }
            letters.append(alphabet.subtracting(hidden).randomElement() ?? drawn)
        }
        letters.append(first ?? alphabet.subtracting(letters.suffix(1)).randomElement() ?? drawn)
        self.letters = letters.reversed()
        self.start = start
    }

    /// Whole numbers are letters in the middle of the sign.
    func position(at date: Date) -> Double {
        let left = 1 - progress(at: date)
        return steps * (1 - left * left)
    }

    /// In letters per second.
    func speed(at date: Date) -> Double {
        2 * steps * (1 - progress(at: date)) / Self.duration
    }

    /// When a letter takes the place of the one before.
    func arrival(of step: Int) -> Date {
        start.addingTimeInterval(Self.duration * (1 - ((steps - Double(step) + 0.5) / steps).squareRoot()))
    }

    private func progress(at date: Date) -> Double {
        min(1, max(0, date.timeIntervalSince(start) / Self.duration))
    }
}

/// The letter on the sign, or the reel while one is drawn.
struct ReelView: View {
    private static let size = CGSize(width: 700, height: 340)

    var reel: Reel?
    var letter: String?

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(paused: reel == nil)) { timeline in
            Canvas { context, size in
                guard let reel else {
                    draw(letter ?? "", at: 0, in: context, size: size)
                    return
                }
                let position = reel.position(at: timeline.date)
                if reduceMotion {
                    draw(reel.letters[Int(position.rounded())], at: 0, in: context, size: size)
                    return
                }
                // fast letters are smeared like in a film, or they would flicker
                let blur = reel.speed(at: timeline.date) / 60
                let copies = max(1, min(8, Int((blur * size.height / 12).rounded(.up))))
                var context = context
                context.blendMode = .plusLighter
                context.opacity = 1 / Double(copies)
                for copy in 0..<copies {
                    let position = max(0, position - blur * Double(copy) / Double(copies))
                    let step = Int(position)
                    for index in step...min(step + 1, reel.letters.count - 1) {
                        draw(reel.letters[index], at: Double(index) - position, in: context, size: size)
                    }
                }
            }
        }
        .frame(width: Self.size.width, height: Self.size.height)
        .mask {
            LinearGradient(
                stops: [
                    .init(color: .clear, location: 0), .init(color: .black, location: 0.07),
                    .init(color: .black, location: 0.93), .init(color: .clear, location: 1),
                ],
                startPoint: .top, endPoint: .bottom
            )
        }
        .accessibilityElement()
        .accessibilityLabel(reel == nil ? letter ?? "" : "")
    }

    private func draw(_ letter: String, at row: Double, in context: GraphicsContext, size: CGSize) {
        let text = Text(letter).font(.sign(size: 400)).foregroundStyle(Color.signBlack)
        context.draw(text, at: CGPoint(x: size.width / 2, y: size.height * (0.5 + row)))
    }
}
