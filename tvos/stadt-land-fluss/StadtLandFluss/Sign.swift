import SwiftUI

/// The town sign with the title or the letter. When the round is over it is
/// crossed out, like at the end of a town.
struct TownSign: View {
    static let size = CGSize(width: 780, height: 560)

    var model: GameModel
    var daytime: Double

    private var game: Game { model.game }
    private var hasLanded: Bool { game.phase != .ready && game.phase != .drawing }

    var body: some View {
        VStack(spacing: 22) {
            plate
            if game.phase != .ready {
                Text("Runde \(game.round)")
                    .font(.sign(size: 38))
                    .contentTransition(.numericText())
                    .frame(width: 240, height: 68)
                    .background { SignPlate(color: .white, shade: .gray, cornerRadius: 16, inset: 5, lineWidth: 4, depth: 4) }
                    .compositingGroup()
                    .shadow(color: .black.opacity(0.35), radius: 12, y: 8)
                    .transition(.opacity)
            }
        }
        .foregroundStyle(Color.signBlack)
        // in the evening less light falls on the sign, but it stays easy to read
        .overlay { Color(hex: 0x1A2050).opacity(0.07 * max(0, (daytime - 0.6) / 0.4)).blendMode(.sourceAtop) }
        .compositingGroup()
        .frame(height: Self.size.height + 190, alignment: .top)
        .background(alignment: .bottom) { posts }
        // the metal shakes when the letter lands
        .keyframeAnimator(initialValue: 0.0, trigger: hasLanded) { content, angle in
            content.rotation3DEffect(.degrees(angle), axis: (x: 1, y: 0.25, z: 0), anchor: .bottom, perspective: 0.5)
        } keyframes: { _ in
            CubicKeyframe(hasLanded ? -7 : 0, duration: 0.08)
            SpringKeyframe(0, duration: 0.9, spring: Spring(duration: 0.22, bounce: 0.72))
        }
        .accessibilityElement(children: .combine)
    }

    private var plate: some View {
        ZStack {
            SignPlate()
            bolts
            if game.phase == .ready {
                title.transition(.blurReplace)
            } else {
                letter
                    .padding(.bottom, 128)
                    .transition(.blurReplace)
            }
            Strike()
                .trim(from: 0, to: isOver ? 1 : 0)
                .stroke(Color.signRed, lineWidth: 32)
                .padding(26)
                .clipShape(.rect(cornerRadius: 18).inset(by: 26))
                .animation(isOver ? .easeOut(duration: 0.4) : nil, value: isOver)
            if game.phase != .ready {
                // in front of the red stripe, so it stays readable
                status
                    .frame(height: 130)
                    .frame(maxHeight: .infinity, alignment: .bottom)
                    .padding(.bottom, 44)
            }
            Shine(trigger: hasLanded)
                .clipShape(.rect(cornerRadius: 44, style: .continuous))
        }
        .frame(width: Self.size.width, height: Self.size.height)
        .compositingGroup()
        .shadow(color: .black.opacity(0.4), radius: 36, y: 22)
    }

    private var bolts: some View {
        VStack {
            HStack { bolt; Spacer(); bolt }
            Spacer()
            HStack { bolt; Spacer(); bolt }
        }
        .padding(.horizontal, 112)
        .padding(.vertical, 42)
    }

    private var bolt: some View {
        Circle()
            .fill(RadialGradient(colors: [.white, Color(hex: 0x8C949A)], center: UnitPoint(x: 0.4, y: 0.3), startRadius: 0, endRadius: 9))
            .frame(width: 13, height: 13)
            .shadow(color: .black.opacity(0.5), radius: 2, y: 2)
    }

    private var posts: some View {
        HStack {
            post
            Spacer()
            post
        }
        .frame(width: Self.size.width - 210, height: Self.size.height + 100)
        .offset(y: 24)
    }

    private var post: some View {
        Rectangle()
            .fill(
                LinearGradient(
                    stops: [
                        .init(color: Color(hex: 0x5C666D), location: 0),
                        .init(color: Color(hex: 0x9FA9AF), location: 0.3),
                        .init(color: Color(hex: 0xEEF2F4), location: 0.68),
                        .init(color: Color(hex: 0x8A959C), location: 1),
                    ],
                    startPoint: .leading, endPoint: .trailing
                )
            )
            .overlay {
                // the shadow of the sign and the dark of the night
                LinearGradient(colors: [.black.opacity(0.55), .clear], startPoint: UnitPoint(x: 0.5, y: 0.8), endPoint: .bottom)
                Color(hex: 0x0A1030).opacity(0.7 * max(0, (daytime - 0.4) / 0.6))
            }
            .frame(width: 26)
    }

    private var title: some View {
        VStack(spacing: -22) {
            Text("Stadt")
            Text("Land")
            Text("Fluss")
        }
        .font(.sign(size: 158))
        .accessibilityAddTraits(.isHeader)
    }

    private var letter: some View {
        ReelView(reel: model.reel, letter: model.shownLetter)
            .scaleEffect(game.phase == .drawing ? 0.9 : 1)
            .animation(.bouncy(duration: 0.5, extraBounce: 0.2), value: game.phase == .drawing)
    }

    @ViewBuilder
    private var status: some View {
        TimelineView(.animation(minimumInterval: 0.1, paused: game.deadline == nil)) { context in
            let remaining = game.remaining(at: context.date)
            switch game.phase {
            case .over(let stopped):
                Text(stopped ? "Stopp!" : "Zeit um!")
            default:
                if let remaining = remaining ?? (game.phase == .drawing ? model.settings.duration : nil) {
                    let seconds = Int(remaining.rounded(.up))
                    Text(Duration.seconds(seconds), format: .time(pattern: .minuteSecond))
                        .monospacedDigit()
                        .foregroundStyle(seconds <= Sound.tickSeconds ? Color.signRed : .signBlack)
                        .contentTransition(.numericText(countsDown: true))
                        .animation(.snappy, value: seconds)
                        .opacity(isClockStopped ? 0.35 : 1)
                } else if game.phase != .drawing {
                    Text("Los!")
                }
            }
        }
        .font(.sign(size: 118))
    }

    private var isClockStopped: Bool {
        switch game.phase {
        case .drawing, .paused: true
        case .ready, .playing, .lastCall, .over: false
        }
    }

    private var isOver: Bool {
        if case .over = game.phase { true } else { false }
    }
}

/// A reflection runs over the sign when the letter lands.
private struct Shine: View {
    var trigger: Bool

    var body: some View {
        GeometryReader { proxy in
            let width = proxy.size.width
            LinearGradient(colors: [.clear, .white.opacity(0.55), .clear], startPoint: .leading, endPoint: .trailing)
                .frame(width: 240, height: proxy.size.height * 1.6)
                .rotationEffect(.degrees(20))
                .position(x: 0, y: proxy.size.height / 2)
                .keyframeAnimator(initialValue: 0.0, trigger: trigger) { content, progress in
                    content
                        .offset(x: -300 + progress * (width + 600))
                        .opacity(progress > 0 && progress < 1 ? 1 : 0)
                } keyframes: { _ in
                    MoveKeyframe(0)
                    LinearKeyframe(0, duration: 0.05)
                    CubicKeyframe(trigger ? 1 : 0, duration: 0.8)
                }
        }
        .accessibilityHidden(true)
    }
}

private struct Strike: Shape {
    func path(in rect: CGRect) -> Path {
        Path { path in
            path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
            path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        }
    }
}

/// All letters in the game. The ones that were played fade.
struct AlphabetStrip: View {
    var model: GameModel

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Settings.alphabet.filter(model.settings.letters.contains), id: \.self) { letter in
                let isShown = letter == model.shownLetter
                Text(letter)
                    .font(.sign(size: 36))
                    .foregroundStyle(isShown ? Color.signBlack : .white.opacity(isPlayed(letter) ? 0.35 : 1))
                    .frame(width: 54, height: 54)
                    .background {
                        if isShown { SignPlate(cornerRadius: 13, inset: 3, lineWidth: 3, depth: 3) }
                    }
            }
        }
        .accessibilityHidden(true)
    }

    /// Does not give away the letter while it is still being drawn.
    private func isPlayed(_ letter: String) -> Bool {
        model.game.played.contains(letter) && !(model.game.phase == .drawing && letter == model.game.letter)
    }
}
