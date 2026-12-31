import SwiftUI

struct SettingsView: View {
    private enum Row { case timer, duration, lastCall, sound, letters, reset }

    @Environment(GameModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @FocusState private var focus: Row?
    @State private var isAskingForReset = false

    var body: some View {
        @Bindable var model = model
        SettingsPage(title: "Einstellungen", icon: icon) {
            Form {
                Section {
                    Toggle("Zeit begrenzen", isOn: $model.settings.hasTimer)
                        .focused($focus, equals: .timer)
                    if let duration = model.settings.duration {
                        NavigationLink {
                            DurationView(duration: duration)
                        } label: {
                            LabeledContent("Zeit pro Runde", value: label(for: duration))
                        }
                        .focused($focus, equals: .duration)
                    }
                    Toggle("10 Sekunden nach „Stopp!“", isOn: $model.settings.lastCall)
                        .focused($focus, equals: .lastCall)
                    Toggle("Ton", isOn: $model.settings.sound)
                        .focused($focus, equals: .sound)
                    NavigationLink {
                        LettersView()
                    } label: {
                        LabeledContent("Buchstaben", value: "\(model.settings.letters.count) von 26")
                    }
                    .focused($focus, equals: .letters)
                }
                if model.game.round > 0 {
                    Section {
                        // the red of the system is too pale on the white of a focused row
                        Button { isAskingForReset = true } label: {
                            Text("Neues Spiel").foregroundStyle(focus == .reset ? Color.signRed : .red)
                        }
                        .focused($focus, equals: .reset)
                    }
                }
            }
        }
        .defaultFocus($focus, .timer)
        .confirmationDialog("Neues Spiel beginnen?", isPresented: $isAskingForReset, titleVisibility: .visible) {
            Button("Neues Spiel", role: .destructive) {
                model.reset()
                dismiss()
            }
            Button("Abbrechen", role: .cancel) {}
        }
    }

    private var icon: String {
        switch focus {
        case .timer, .duration, nil: "timer"
        case .lastCall: "hand.raised.fill"
        case .sound: "speaker.wave.2.fill"
        case .letters: "textformat"
        case .reset: "arrow.counterclockwise"
        }
    }

    private func label(for duration: TimeInterval) -> String {
        if duration < 60 { return "\(Int(duration)) Sekunden" }
        if duration == 60 { return "1 Minute" }
        if duration.truncatingRemainder(dividingBy: 60) == 0 { return "\(Int(duration) / 60) Minuten" }
        return Duration.seconds(duration).formatted(.time(pattern: .minuteSecond)) + " Minuten"
    }
}

/// Any time, set with one wheel for the minutes and one for each digit of the seconds.
///
/// All wheels together are one button that moves the numbers itself. If every number
/// could take the focus, quick presses would get lost while the wheels turn.
private struct DurationView: View {
    @Environment(GameModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var wheels: [Wheel]
    @State private var active = 0

    init(duration: TimeInterval) {
        let (minutes, seconds) = Int(duration).quotientAndRemainder(dividingBy: 60)
        _wheels = State(initialValue: [
            Wheel(value: minutes, last: 59), Wheel(value: seconds / 10, last: 5), Wheel(value: seconds % 10, last: 9),
        ])
    }

    var body: some View {
        SettingsPage(title: "Zeit pro Runde", icon: "timer") {
            Button(action: dismiss.callAsFunction) {
                HStack(spacing: 14) {
                    WheelView(wheel: wheels[0], isActive: active == 0, width: 220)
                    Text(":")
                        .font(.sign(size: 110))
                        .offset(y: -8)
                    WheelView(wheel: wheels[1], isActive: active == 1, width: 150)
                    WheelView(wheel: wheels[2], isActive: active == 2, width: 150)
                }
            }
            .buttonStyle(WheelButtonStyle())
            .onMoveCommand(perform: move)
            .accessibilityLabel("Zeit pro Runde")
            .accessibilityValue("\(wheels[0].value) Minuten, \(wheels[1].value * 10 + wheels[2].value) Sekunden")
        }
    }

    private func move(_ direction: MoveCommandDirection) {
        switch direction {
        case .left: active = max(0, active - 1)
        case .right: active = min(wheels.count - 1, active + 1)
        case .up: wheels[active].turn(by: -1)
        case .down: wheels[active].turn(by: 1)
        @unknown default: break
        }
        model.settings.duration = Settings.duration(minutes: wheels[0].value, seconds: wheels[1].value * 10 + wheels[2].value)
    }
}

private struct Wheel {
    var value: Int
    var last: Int

    mutating func turn(by step: Int) {
        value = min(last, max(0, value + step))
    }
}

/// A column of numbers with the chosen one in the middle.
private struct WheelView: View {
    private static let rowHeight: CGFloat = 140
    private static let height: CGFloat = 660

    var wheel: Wheel
    var isActive: Bool
    var width: CGFloat

    var body: some View {
        VStack(spacing: 0) {
            ForEach(0...wheel.last, id: \.self) { value in
                Text(String(value))
                    .font(.sign(size: 110))
                    .foregroundStyle(value != wheel.value ? .white.opacity(0.3) : isActive ? .black : .white)
                    .frame(width: width, height: Self.rowHeight)
            }
        }
        .offset(y: (Self.height - Self.rowHeight) / 2 - CGFloat(wheel.value) * Self.rowHeight)
        .frame(width: width, height: Self.height, alignment: .top)
        .mask {
            LinearGradient(
                stops: [
                    .init(color: .clear, location: 0), .init(color: .black, location: 0.38),
                    .init(color: .black, location: 0.62), .init(color: .clear, location: 1),
                ],
                startPoint: .top, endPoint: .bottom
            )
        }
        .background {
            RoundedRectangle(cornerRadius: 34, style: .continuous)
                .fill(.white.opacity(isActive ? 1 : 0))
                .frame(height: Self.rowHeight)
        }
        .animation(.smooth(duration: 0.2), value: wheel.value)
        .animation(.smooth(duration: 0.15), value: isActive)
    }
}

/// The white field in the active wheel already shows the focus.
private struct WheelButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.scaleEffect(configuration.isPressed ? 0.97 : 1)
    }
}

/// Like in the system settings: a symbol on the left, the rows on the right.
private struct SettingsPage<Content: View>: View {
    var title: String
    var icon: String
    @ViewBuilder var content: Content

    @Environment(GameModel.self) private var model

    var body: some View {
        HStack(spacing: 100) {
            Image(systemName: icon)
                .font(.system(size: 220, weight: .medium))
                .contentTransition(.symbolEffect(.replace))
                .animation(.smooth(duration: 0.3), value: icon)
                .accessibilityHidden(true)
                .frame(maxWidth: .infinity)
            content
                .scrollClipDisabled()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .navigationTitle(title)
        .background { SettingsBackground(model: model) }
    }
}

struct LettersView: View {
    @Environment(GameModel.self) private var model

    private let columns = Array(repeating: GridItem(.fixed(150), spacing: 40), count: 7)

    var body: some View {
        LazyVGrid(columns: columns, spacing: 40) {
            ForEach(Settings.alphabet, id: \.self) { letter in
                let isOn = model.settings.letters.contains(letter)
                Button {
                    model.settings.toggle(letter)
                } label: {
                    Text(letter)
                        .font(.sign(size: 80))
                        .foregroundStyle(isOn ? Color.signBlack : .white.opacity(0.6))
                        .frame(width: 150, height: 150)
                        .background {
                            if isOn {
                                SignPlate(cornerRadius: 20, inset: 6, lineWidth: 6, depth: 0)
                            } else {
                                Color.white.opacity(0.12)
                            }
                        }
                }
                .buttonStyle(.card)
                .accessibilityAddTraits(isOn ? .isSelected : [])
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .navigationTitle("Buchstaben")
        .background { SettingsBackground(model: model) }
    }
}

/// The landscape, blurred so the settings stay readable.
private struct SettingsBackground: View {
    var model: GameModel

    var body: some View {
        Landscape(daytime: model.game.daytime(at: .now))
            .overlay(.ultraThinMaterial)
            .overlay(.black.opacity(0.35))
            .ignoresSafeArea()
    }
}
