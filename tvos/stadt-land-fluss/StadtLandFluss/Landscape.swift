import SwiftUI

/// A town, the land and a river. The day passes with the round: 0 is noon, 1 is night.
///
/// Everything still is drawn only three times, for the day, for dusk and for the
/// night. These pictures fade into each other while the sun and the clouds glide
/// between them, so a frame costs almost nothing and the motion stays smooth.
struct Landscape: View, Animatable {
    var daytime: Double

    nonisolated var animatableData: Double {
        get { daytime }
        set { daytime = newValue }
    }

    /// How much of dusk lies over the day.
    private var dusk: Double { pow(min(1, max(0, daytime) / 0.65), 1.6) }
    /// How much of the night lies over dusk.
    private var night: Double { min(1, max(0, (daytime - 0.65) / 0.35)) }
    private var sunHeight: Double { 0.17 + 0.58 * daytime }

    var body: some View {
        ZStack {
            fading { Sky(time: $0) }
            Stars().opacity(night)
            Moon().opacity(night).offset(y: 60 * (1 - night))
            SunDisc(dusk: dusk, height: sunHeight).opacity(1 - night)
            Clouds(dusk: dusk, night: night)

            fading { Land(time: $0) }
            Glints(dusk: dusk, night: night)
            SunLight(height: sunHeight).opacity(1 - night)
            fading { Foreground(time: $0) }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func fading(_ picture: (TimeOfDay) -> some View) -> some View {
        // a covered picture is hidden, or its color shines through at the edges
        picture(.day).opacity(dusk < 1 ? 1 : 0)
        picture(.dusk).opacity(night < 1 ? dusk : 0)
        picture(.night).opacity(night)
    }
}

private extension View {
    /// Like `position`, but not rounded to whole pixels, which would make slow movements tick.
    func glide(to point: CGPoint) -> some View {
        position(.zero).transformEffect(CGAffineTransform(translationX: point.x, y: point.y))
    }
}

// MARK: - Pictures

/// The sky without anything in it.
private struct Sky: View {
    var time: TimeOfDay

    var body: some View {
        let colors = time.palette
        LinearGradient(
            stops: [
                .init(color: colors.skyTop, location: 0),
                .init(color: colors.skyMiddle, location: 0.36),
                .init(color: colors.skyBottom, location: 0.6),
            ],
            startPoint: .top, endPoint: .bottom
        )
    }
}

/// From the mountains to the river. The layers get paler with the distance, like in real haze.
private struct Land: View {
    var time: TimeOfDay

    var body: some View {
        let colors = time.palette
        ZStack {
            Ridge(base: 0.50, height: 0.075, seed: 1.3, detail: 1).fill(haze(colors.farRange, colors.skyBottom, from: 0.42, to: 0.62))
            Ridge(base: 0.555, height: 0.05, seed: 4.1, detail: 0.7).fill(haze(colors.nearRange, colors.skyBottom, from: 0.48, to: 0.68))
            Ridge(base: 0.605, height: 0.018, seed: 2.2, detail: 0.2, trees: 26).fill(haze(colors.forest, colors.skyBottom, from: 0.56, to: 0.72))

            Ridge(base: 0.638, height: 0.006, seed: 0.4, detail: 0)
                .fill(LinearGradient(colors: [colors.meadowFar, colors.meadowNear], startPoint: UnitPoint(x: 0.5, y: 0.63), endPoint: UnitPoint(x: 0.5, y: 0.9)))
            Town(colors: colors, isLit: time == .night)
            River().fill(
                LinearGradient(
                    colors: [colors.waterFar, colors.waterNear.mix(with: colors.waterFar, by: 0.35), colors.waterNear],
                    startPoint: UnitPoint(x: 0.5, y: 0.65), endPoint: UnitPoint(x: 0.5, y: 0.93)
                )
            )
            River().stroke(colors.waterFar.opacity(0.5), lineWidth: 2)
        }
        .drawingGroup()
    }

    private func haze(_ color: Color, _ haze: Color, from top: Double, to bottom: Double) -> LinearGradient {
        LinearGradient(colors: [color, color.mix(with: haze, by: 0.6)], startPoint: UnitPoint(x: 0.5, y: top), endPoint: UnitPoint(x: 0.5, y: bottom))
    }
}

/// The dark hills in front of the river.
private struct Foreground: View {
    var time: TimeOfDay

    var body: some View {
        let colors = time.palette
        ZStack {
            Slope(isLeft: true).fill(ground(colors.slope))
            Slope(isLeft: false).fill(ground(colors.slope))
            Mound().fill(
                LinearGradient(
                    colors: [colors.mound.mix(with: colors.meadowFar, by: 0.28), colors.mound],
                    startPoint: UnitPoint(x: 0.5, y: 0.83), endPoint: UnitPoint(x: 0.5, y: 0.95)
                )
            )
        }
        .drawingGroup()
    }

    private func ground(_ color: Color) -> LinearGradient {
        LinearGradient(colors: [color, color.mix(with: .black, by: 0.25)], startPoint: UnitPoint(x: 0.5, y: 0.7), endPoint: .bottom)
    }
}

// MARK: - Colors

private enum TimeOfDay {
    case day, dusk, night

    var palette: Palette { Palette(time: self) }
}

private struct Palette {
    var skyTop, skyMiddle, skyBottom, sun, cloud: Color
    var farRange, nearRange, forest, meadowFar, meadowNear: Color
    var wall, roof, waterFar, waterNear, slope, mound: Color

    init(time: TimeOfDay) {
        func color(_ day: UInt32, _ dusk: UInt32, _ night: UInt32) -> Color {
            switch time {
            case .day: Color(hex: day)
            case .dusk: Color(hex: dusk)
            case .night: Color(hex: night)
            }
        }
        skyTop = color(0x1F6FBF, 0x2C2F6E, 0x050817)
        skyMiddle = color(0x62AEE2, 0xB65C83, 0x0E1740)
        skyBottom = color(0xD9EEF4, 0xFFB56B, 0x2B3C7C)
        sun = color(0xFFFBE6, 0xFFE0A0, 0xFF9A5A)
        cloud = color(0xFFFFFF, 0xFF9E8A, 0x26346A)
        farRange = color(0x86B3D3, 0xC47A8E, 0x25336B)
        nearRange = color(0x5B93AE, 0x8F557E, 0x1A2553)
        forest = color(0x3B7772, 0x5C3966, 0x111A3D)
        meadowFar = color(0xB9D184, 0xE59A62, 0x2A3D70)
        meadowNear = color(0x5E9A5A, 0x7C4A5E, 0x131E42)
        wall = color(0xF3EBDD, 0xEBA98A, 0x222E5E)
        roof = color(0xBD6B52, 0x84405A, 0x151D44)
        waterFar = color(0xE4F4F7, 0xFFCB8C, 0x4660A6)
        waterNear = color(0x3B8CC4, 0x8D5590, 0x101A42)
        slope = color(0x2F7056, 0x44294F, 0x0B1230)
        mound = color(0x1E5642, 0x2B1C3E, 0x070B1D)
    }
}

// MARK: - Sky

private struct SunDisc: View {
    var dusk: Double
    var height: Double

    var body: some View {
        GeometryReader { proxy in
            ZStack {
                disc(.day).opacity(1 - dusk)
                disc(.dusk).opacity(dusk)
            }
            .frame(width: 1240, height: 1240)
            .glide(to: CGPoint(x: proxy.size.width * 0.835, y: proxy.size.height * height))
        }
    }

    private func disc(_ time: TimeOfDay) -> some View {
        let color = time.palette.sun
        return ZStack {
            RadialGradient(colors: [color.opacity(0.75), color.opacity(0.22), color.opacity(0)], center: .center, startRadius: 30, endRadius: 620)
            RadialGradient(
                stops: [.init(color: color, location: 0), .init(color: color, location: 0.86), .init(color: color.opacity(0), location: 1)],
                center: .center, startRadius: 0, endRadius: 58
            )
        }
    }
}

/// The low light of the sun lies over everything behind the hills in front.
private struct SunLight: View {
    var height: Double

    var body: some View {
        GeometryReader { proxy in
            let color = TimeOfDay.dusk.palette.sun
            RadialGradient(colors: [color.opacity(0.42), color.opacity(0)], center: .center, startRadius: 0, endRadius: 900)
                .frame(width: 1800, height: 1800)
                .glide(to: CGPoint(x: proxy.size.width * 0.835, y: proxy.size.height * height))
        }
        .clipped()
        .blendMode(.softLight)
    }
}

private struct Moon: View {
    private let color = Color(hex: 0xF7F1DC)

    var body: some View {
        GeometryReader { proxy in
            Circle()
                .fill(RadialGradient(colors: [color, color.mix(with: Color(hex: 0xA9B2D0), by: 0.6)], center: UnitPoint(x: 0.35, y: 0.35), startRadius: 10, endRadius: 80))
                .frame(width: 92, height: 92)
                .background {
                    Circle()
                        .fill(RadialGradient(colors: [color.opacity(0.32), color.opacity(0.09), color.opacity(0)], center: .center, startRadius: 40, endRadius: 300))
                        .frame(width: 600, height: 600)
                }
                .position(x: proxy.size.width * 0.835, y: proxy.size.height * 0.22)
        }
    }
}

private struct Stars: View {
    var body: some View {
        Canvas { context, size in
            for index in 1...170 {
                // spreads evenly without looking like a grid
                let x = (Double(index) * 0.7548776662).truncatingRemainder(dividingBy: 1)
                let y = (Double(index) * 0.5698402910).truncatingRemainder(dividingBy: 1)
                let radius = [0.9, 1.2, 1.0, 1.7, 1.1, 2.2][index % 6]
                let box = CGRect(x: x * size.width - radius, y: y * size.height * 0.5 - radius, width: radius * 2, height: radius * 2)
                context.fill(Path(ellipseIn: box), with: .color(.white.opacity(0.95 - y * 0.75)))
            }
        }
    }
}

/// Long, soft clouds that drift by slowly.
private struct Clouds: View {
    private static let clouds: [(start: Double, y: Double, scale: Double, period: Double)] = [
        (0.02, 0.30, 1.0, 1500), (0.30, 0.13, 0.75, 1900), (0.56, 0.36, 1.25, 1300), (0.80, 0.27, 0.8, 1700),
    ]

    var dusk: Double
    var night: Double

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { proxy in
            TimelineView(.animation(paused: reduceMotion)) { timeline in
                let time = timeline.date.timeIntervalSinceReferenceDate
                ForEach(Self.clouds.indices, id: \.self) { index in
                    let cloud = Self.clouds[index]
                    let position = (cloud.start + time / cloud.period).truncatingRemainder(dividingBy: 1)
                    ZStack {
                        Cloud(time: .day, scale: cloud.scale, seed: cloud.start).opacity((1 - dusk) * (1 - night))
                        Cloud(time: .dusk, scale: cloud.scale, seed: cloud.start).opacity(dusk * (1 - night))
                        Cloud(time: .night, scale: cloud.scale, seed: cloud.start).opacity(0.5 * night)
                    }
                    .glide(to: CGPoint(x: position * (proxy.size.width + 900) - 450, y: cloud.y * proxy.size.height))
                }
            }
        }
    }
}

private struct Cloud: View {
    var time: TimeOfDay
    var scale: Double
    var seed: Double

    var body: some View {
        Canvas { context, size in
            context.addFilter(.blur(radius: 14))
            for puff in 0..<9 {
                let offset = Double(puff) - 4
                let width = (190 - abs(offset) * 14) * scale
                let height = (46 - abs(offset) * 7 + 14 * sin(offset * 2.3 + seed * 20)) * scale
                let box = CGRect(
                    x: size.width / 2 + offset * 72 * scale - width / 2,
                    y: size.height / 2 - height * 0.7 + 7 * sin(offset * 1.7),
                    width: width, height: max(12, height)
                )
                context.fill(Path(ellipseIn: box), with: .color(time.palette.cloud.opacity(0.5)))
            }
        }
        .frame(width: 720 * scale + 120, height: 90 * scale + 120)
    }
}

// MARK: - Land

/// Hills from one side to the other, optionally with a forest on top.
private struct Ridge: Shape {
    var base, height, seed, detail: Double
    var trees: CGFloat = 0

    func path(in rect: CGRect) -> Path {
        Path { path in
            path.move(to: rect.point(0, 1))
            path.addLine(to: rect.point(0, top(at: 0)))
            for x in stride(from: 0, through: 1, by: 0.004) {
                path.addLine(to: rect.point(x, top(at: x)))
            }
            path.addLine(to: rect.point(1, top(at: 1)))
            path.addLine(to: rect.point(1, 1))
            path.closeSubpath()
            guard trees > 0 else { return }
            for index in 0...Int(rect.width / (trees * 0.3)) {
                let x = Double(index) * trees * 0.3
                let size = trees * (0.75 + 0.5 * abs(sin(Double(index) * 12.9898 + seed)))
                path.addConifer(at: CGPoint(x: x, y: top(at: x / rect.width) * rect.height + 2), height: size)
            }
        }
    }

    private func top(at x: Double) -> Double {
        let large = sin(x * 5.1 + seed) * 0.55 + sin(x * 11.3 + seed * 2.7) * 0.3
        // pointed summits instead of waves
        let small = (abs(sin(x * 19 + seed * 5)) - 0.6) * 0.35 + (abs(sin(x * 47 + seed * 3)) - 0.6) * 0.12
        return base - height * (large + small * detail)
    }
}

/// The dark hills with trees at both sides.
private struct Slope: Shape {
    var isLeft: Bool

    func path(in rect: CGRect) -> Path {
        var path = Path()
        let end = isLeft ? 0.36 : 0.33
        func x(_ distance: Double) -> Double { isLeft ? distance : 1 - distance }
        func top(_ distance: Double) -> Double {
            (isLeft ? 0.845 : 0.80) + 0.17 * pow(distance / end, 1.7) - 0.012 * sin(distance * 22)
        }
        // always from left to right like the trees, or they cut holes into each other
        let distances = Array(stride(from: 0, through: end, by: 0.01))
        path.move(to: rect.point(isLeft ? 0 : x(end), 1))
        for distance in isLeft ? distances : distances.reversed() {
            path.addLine(to: rect.point(x(distance), top(distance)))
        }
        path.addLine(to: rect.point(isLeft ? x(end) : 1, 1))
        path.closeSubpath()
        for index in 0..<15 {
            let distance = Double(index) * 0.0135 + 0.006 * sin(Double(index) * 7.3)
            let size = (118 - Double(index) * 5.5) * (0.72 + 0.4 * abs(sin(Double(index) * 4.7 + (isLeft ? 0 : 1))))
            let foot = rect.point(x(distance), top(max(0, distance)) + 0.008)
            path.addConifer(at: foot, height: size)
        }
        return path
    }
}

/// Where the sign stands.
private struct Mound: Shape {
    func path(in rect: CGRect) -> Path {
        func top(_ x: Double) -> Double { 0.853 + 0.55 * pow(abs(x - 0.5), 2.2) + 0.003 * sin(x * 30) }
        return Path { path in
            path.move(to: rect.point(0, 1.01))
            var index = 0.0
            for x in stride(from: 0, through: 1, by: 0.0022) {
                // blades of grass
                let blade = 0.004 + 0.007 * abs(sin(index * 7.13) * sin(index * 1.37))
                path.addLine(to: rect.point(x, top(x)))
                path.addLine(to: rect.point(x + 0.0011 + 0.0007 * sin(index * 3.1), top(x) - blade))
                index += 1
            }
            path.addLine(to: rect.point(1, 1.01))
        }
    }
}

// MARK: - Town

private struct Town: View {
    private enum Kind { case house, church, tower }

    /// Position in parts of the screen, sizes in points. The ones in the back come first.
    private static let buildings: [(kind: Kind, x: Double, width: Double, height: Double)] = [
        (.house, 0.060, 40, 62), (.house, 0.086, 44, 74), (.tower, 0.108, 24, 108), (.house, 0.130, 46, 80),
        (.church, 0.158, 34, 128), (.house, 0.184, 48, 82), (.house, 0.210, 40, 70), (.tower, 0.232, 22, 92),
        (.house, 0.252, 42, 60), (.house, 0.274, 40, 50),
        (.house, 0.046, 46, 38), (.house, 0.072, 50, 48), (.house, 0.100, 46, 42), (.house, 0.122, 52, 54),
        (.house, 0.147, 44, 46), (.house, 0.172, 54, 50), (.house, 0.198, 46, 42), (.house, 0.221, 52, 52),
        (.house, 0.244, 44, 38), (.house, 0.265, 48, 36), (.house, 0.288, 44, 32),
    ]

    var colors: Palette
    /// Whether light is on behind the windows.
    var isLit: Bool

    var body: some View {
        Canvas { context, size in
            let ground = size.height * 0.655
            for (index, building) in Self.buildings.enumerated() {
                let isBehind = index < 10
                let left = building.x * size.width - building.width / 2
                let box = CGRect(x: left, y: ground - building.height, width: building.width, height: building.height)
                // houses further away are paler
                let haze = isBehind ? 0.35 : 0.1
                let wall = colors.wall.mix(with: colors.roof, by: [0, 0.18, 0.08, 0.26][index % 4]).mix(with: colors.skyBottom, by: haze)
                let roof = colors.roof.mix(with: colors.skyBottom, by: haze)

                context.fill(Path(box), with: .color(wall))
                // the side away from the sun
                let shadow = CGRect(x: box.minX, y: box.minY, width: box.width * 0.4, height: box.height)
                context.fill(Path(shadow), with: .color(roof.opacity(0.35)))

                let peak = switch building.kind {
                case .house: building.width * 0.55
                case .church: building.width * 2.3
                case .tower: building.width * 1.1
                }
                context.fill(roofPath(on: box, peak: peak, split: 1), with: .color(roof))
                context.fill(roofPath(on: box, peak: peak, split: 0.4), with: .color(.black.opacity(0.14)))
                drawWindows(in: box, columns: building.kind == .house ? 3 : 1, index: index, context: context)
            }
            // gardens in front of the houses
            for index in 0..<44 {
                let number = Double(index)
                let width = 26 + 16 * abs(sin(number * 5.3))
                let height = 12 + 12 * abs(sin(number * 3.7))
                let bush = CGRect(x: (0.026 + number * 0.0064) * size.width - width / 2, y: ground - height * 0.62, width: width, height: height)
                let color = colors.forest.mix(with: colors.meadowFar, by: 0.25 + 0.2 * abs(sin(number * 2.1)))
                context.fill(Path(ellipseIn: bush), with: .color(color))
            }
        }
        .overlay {
            // the glow of the town in the evening mist
            RadialGradient(colors: [Color(hex: 0xFFC46B).opacity(isLit ? 0.3 : 0), .clear], center: UnitPoint(x: 0.165, y: 0.64), startRadius: 0, endRadius: 380)
                .blendMode(.plusLighter)
        }
    }

    private func roofPath(on box: CGRect, peak: Double, split: Double) -> Path {
        Path { path in
            path.move(to: CGPoint(x: box.minX - 3, y: box.minY))
            path.addLine(to: CGPoint(x: box.midX, y: box.minY - peak))
            path.addLine(to: CGPoint(x: box.minX + (box.width + 3) * split, y: box.minY))
        }
    }

    private func drawWindows(in box: CGRect, columns: Int, index: Int, context: GraphicsContext) {
        let gap = (box.width - Double(columns) * 5) / Double(columns + 1)
        for row in 0..<max(1, Int((box.height - 8) / 15)) {
            for column in 0..<columns {
                let window = CGRect(x: box.minX + gap + Double(column) * (5 + gap), y: box.minY + 7 + Double(row) * 15, width: 5, height: 7)
                context.fill(Path(window), with: .color(.black.opacity(0.22)))
                if (index * 7 + row * 5 + column * 3) % 5 > 1 {
                    context.fill(Path(window), with: .color(Color(hex: 0xFFD48A).opacity(isLit ? 1 : 0)))
                }
            }
        }
    }
}

// MARK: - River

private struct River: Shape {
    func path(in rect: CGRect) -> Path {
        Path { path in
            path.move(to: rect.point(0.90, 0.648))
            path.addCurve(to: rect.point(0.72, 0.688), control1: rect.point(0.83, 0.655), control2: rect.point(0.66, 0.660))
            path.addCurve(to: rect.point(0.50, 0.745), control1: rect.point(0.78, 0.715), control2: rect.point(0.62, 0.735))
            path.addCurve(to: rect.point(0, 0.775), control1: rect.point(0.32, 0.760), control2: rect.point(0.20, 0.735))
            path.addLine(to: rect.point(0, 0.95))
            path.addCurve(to: rect.point(0.62, 0.86), control1: rect.point(0.24, 0.93), control2: rect.point(0.42, 0.90))
            path.addCurve(to: rect.point(0.80, 0.700), control1: rect.point(0.86, 0.81), control2: rect.point(0.92, 0.735))
            path.addCurve(to: rect.point(0.90, 0.648), control1: rect.point(0.72, 0.672), control2: rect.point(0.84, 0.657))
        }
    }
}

/// Reflections on the river, under the sun or the moon and in front of the town.
private struct Glints: View {
    /// The part of the screen with the river.
    private static let top = 0.64, bottom = 0.96

    var dusk: Double
    var night: Double

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { proxy in
            let screen = proxy.size
            let color = TimeOfDay.day.palette.waterFar
                .mix(with: TimeOfDay.dusk.palette.waterFar, by: dusk)
                .mix(with: TimeOfDay.night.palette.waterFar, by: night)
            let bright = color.mix(with: .white, by: 0.5)
            TimelineView(.animation(minimumInterval: 1 / 30, paused: reduceMotion)) { timeline in
                let time = timeline.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 10_000)
                Canvas { context, _ in
                    context.translateBy(x: 0, y: -Self.top * screen.height)
                    context.clip(to: River().path(in: CGRect(origin: .zero, size: screen)))
                    drawLight(in: context, screen: screen, time: time, color: color, bright: bright)
                    if night > 0 { drawTownLights(in: context, screen: screen, time: time) }
                }
            }
            .frame(height: (Self.bottom - Self.top) * screen.height)
            .offset(y: Self.top * screen.height)
        }
    }

    private func drawLight(in context: GraphicsContext, screen: CGSize, time: Double, color: Color, bright: Color) {
        for index in 0..<260 {
            let number = Double(index)
            let y = 0.65 + 0.30 * (number * 0.5698402910).truncatingRemainder(dividingBy: 1)
            let x = (number * 0.7548776662).truncatingRemainder(dividingBy: 1)
            let depth = (y - 0.65) / 0.3
            let isInLight = exp(-pow((x - 0.835) / 0.13, 2))
            let twinkle = 0.5 + 0.5 * sin(time * (0.7 + 0.5 * sin(number)) + number * 2.4)
            let width = (14 + 70 * depth) * (0.6 + 0.4 * twinkle)
            let glint = CGRect(x: x * screen.width - width / 2, y: y * screen.height, width: width, height: 1.2 + 2.2 * depth)
            context.fill(Path(ellipseIn: glint), with: .color((isInLight > 0.4 ? bright : color).opacity(twinkle * (0.28 + 0.6 * isInLight))))
        }
    }

    private func drawTownLights(in context: GraphicsContext, screen: CGSize, time: Double) {
        for index in 0..<16 {
            let number = Double(index)
            let x = (0.03 + 0.26 * (number * 0.618).truncatingRemainder(dividingBy: 1)) * screen.width
            let length = 7 + index % 5
            for step in 0..<length {
                let part = Double(step)
                let wobble = 6 * sin(time * 1.3 + number * 1.7 + part * 1.9)
                let width = 11 + 9 * abs(sin(number * 3.1 + part * 2.3))
                let y = 0.772 + 0.004 * sin(number * 4.3) + 0.0085 * part
                let glint = CGRect(x: x + wobble - width / 2, y: y * screen.height, width: width, height: 4)
                let fade = 0.55 * (1 - part / Double(length)) * (0.7 + 0.3 * sin(time * 1.1 + number * 5 + part))
                context.fill(Path(ellipseIn: glint), with: .color(Color(hex: 0xFFC976).opacity(night * fade)))
            }
        }
    }
}

// MARK: - Helpers

private extension CGRect {
    func point(_ x: Double, _ y: Double) -> CGPoint {
        CGPoint(x: minX + x * width, y: minY + y * height)
    }
}

private extension Path {
    /// Adds a tree, from its left foot to the right one.
    mutating func addConifer(at foot: CGPoint, height: CGFloat) {
        let tiers = 5
        move(to: CGPoint(x: foot.x - height * 0.20, y: foot.y))
        for tier in 1..<tiers {
            let level = CGFloat(tier) / CGFloat(tiers)
            addLine(to: CGPoint(x: foot.x - height * 0.20 * (1 - level) * 0.62, y: foot.y - height * (level + 0.02)))
            addLine(to: CGPoint(x: foot.x - height * 0.20 * (1 - level), y: foot.y - height * (level - 0.03)))
        }
        addLine(to: CGPoint(x: foot.x, y: foot.y - height))
        for tier in (1..<tiers).reversed() {
            let level = CGFloat(tier) / CGFloat(tiers)
            addLine(to: CGPoint(x: foot.x + height * 0.20 * (1 - level), y: foot.y - height * (level - 0.03)))
            addLine(to: CGPoint(x: foot.x + height * 0.20 * (1 - level) * 0.62, y: foot.y - height * (level + 0.02)))
        }
        addLine(to: CGPoint(x: foot.x + height * 0.20, y: foot.y))
        closeSubpath()
    }
}

extension Color {
    /// The colors of German road signs.
    static let signYellow = Color(hex: 0xFFCC00)
    static let signBlack = Color(hex: 0x16181A)
    static let signRed = Color(hex: 0xC1121C)
    static let signBlue = Color(hex: 0x0A4F9E)

    init(hex: UInt32) {
        self.init(
            red: Double(hex >> 16 & 0xFF) / 255,
            green: Double(hex >> 8 & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}
