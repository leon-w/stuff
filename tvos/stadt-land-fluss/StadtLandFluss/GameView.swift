import SwiftUI

struct GameView: View {
    @Environment(GameModel.self) private var model
    @FocusState private var isPrimaryFocused: Bool

    private var phase: Game.Phase { model.game.phase }

    var body: some View {
        VStack(spacing: 0) {
            AlphabetStrip(model: model)
                .opacity(phase == .ready ? 0 : 1)
            Spacer()
            TimelineView(.periodic(from: .now, by: 1)) { context in
                TownSign(model: model, daytime: model.game.daytime(at: context.date))
            }
            Spacer()
            controls
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            // the sun only moves while the clock runs
            TimelineView(.animation(paused: !isClockRunning)) { context in
                Landscape(daytime: model.game.daytime(at: context.date))
                    .animation(.smooth(duration: 1.5), value: phase)
            }
            .ignoresSafeArea()
        }
        .animation(.smooth(duration: 0.5), value: phase)
        .defaultFocus($isPrimaryFocused, true)
        .onChange(of: phase) { old, new in
            switch (old, new) {
            case (.playing, .playing), (.playing, .paused), (.paused, .playing), (.paused, .paused): break
            default: isPrimaryFocused = true // the button that was pressed may be gone now
            }
        }
        .onChange(of: isClockRunning, initial: true) {
            UIApplication.shared.isIdleTimerDisabled = isClockRunning
        }
        .onPlayPauseCommand {
            switch phase {
            case .playing(until: .some), .paused: model.togglePause()
            default: model.primaryAction() // a round without a timer can't be paused
            }
        }
    }

    // MARK: Buttons

    private var controls: some View {
        HStack(spacing: 40) {
            // one button for all phases, so it keeps the focus
            Button(action: model.primaryAction) {
                Group {
                    if let icon = primaryLabel.icon {
                        Label(primaryLabel.title, systemImage: icon)
                    } else {
                        Text(primaryLabel.title)
                    }
                }
                .contentTransition(.opacity)
                .frame(minWidth: 400)
            }
            .buttonStyle(.glassProminent)
            .tint(isStopping ? .signRed : .signBlue)
            .focused($isPrimaryFocused)
            // almost invisible, because a hidden button would lose the focus
            .opacity(phase == .drawing ? 0.02 : 1)

            switch phase {
            case .ready, .over:
                if model.game.canExtend { extendButton }
                NavigationLink {
                    SettingsView()
                } label: {
                    Label("Einstellungen", systemImage: "gearshape.fill")
                }
            case .playing, .paused:
                if model.game.canExtend {
                    Button(action: model.togglePause) {
                        Label(isPaused ? "Weiter" : "Pause", systemImage: isPaused ? "play.fill" : "pause.fill")
                    }
                    extendButton
                }
                Button(action: model.draw) {
                    Label("Neuer Buchstabe", systemImage: "arrow.trianglehead.2.clockwise")
                }
            case .drawing, .lastCall:
                EmptyView()
            }
        }
        .buttonStyle(.glass)
        .focusSection()
    }

    private var extendButton: some View {
        Button(action: model.extend) {
            Label("30 Sekunden", systemImage: "plus")
        }
        .accessibilityLabel("30 Sekunden mehr")
    }

    private var primaryLabel: (title: String, icon: String?) {
        switch phase {
        case .ready: ("Buchstabe ziehen", nil)
        case .over: ("Nächster Buchstabe", "arrow.right")
        case .drawing, .playing, .paused: ("Stopp!", "hand.raised.fill")
        case .lastCall: ("Sofort beenden", "stop.fill")
        }
    }

    // MARK: State

    private var isStopping: Bool {
        switch phase {
        case .drawing, .playing, .paused, .lastCall: true
        case .ready, .over: false
        }
    }

    private var isPaused: Bool {
        if case .paused = phase { true } else { false }
    }

    private var isClockRunning: Bool {
        switch phase {
        case .drawing, .playing, .lastCall: true
        case .ready, .paused, .over: false
        }
    }
}
