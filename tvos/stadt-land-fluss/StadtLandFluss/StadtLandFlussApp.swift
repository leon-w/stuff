import SwiftUI

@main
struct StadtLandFlussApp: App {
    @State private var model = GameModel()

    var body: some Scene {
        WindowGroup {
            NavigationStack {
                GameView()
            }
            .environment(model)
        }
    }
}
