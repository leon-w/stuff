import SwiftUI

/// The plate of a German town sign: yellow metal with a black border.
struct SignPlate: View {
    var color = Color.signYellow
    /// The color where less light falls on the plate.
    var shade = Color(hex: 0xE08A00)
    var cornerRadius: CGFloat = 44
    var inset: CGFloat = 13
    var lineWidth: CGFloat = 13
    /// How far the edge of the metal can be seen from below.
    var depth: CGFloat = 7

    var body: some View {
        let outline = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        ZStack {
            outline
                .fill(color.mix(with: .black, by: 0.5))
                .offset(y: depth)
            outline
                .fill(
                    LinearGradient(
                        colors: [color.mix(with: .white, by: 0.22), color, color.mix(with: shade, by: 0.22)],
                        startPoint: UnitPoint(x: 0.75, y: 0), endPoint: UnitPoint(x: 0.25, y: 1)
                    )
                )
            RoundedRectangle(cornerRadius: cornerRadius - inset, style: .continuous)
                .strokeBorder(Color.signBlack, lineWidth: lineWidth)
                .padding(inset)
            // the light catches the upper edge
            outline.strokeBorder(
                LinearGradient(colors: [.white.opacity(0.85), .white.opacity(0.1), .clear], startPoint: .top, endPoint: .bottom),
                lineWidth: max(1, depth / 3)
            )
        }
    }
}

extension Font {
    /// A slightly narrow system font comes close to the DIN letters on road signs.
    static func sign(size: CGFloat) -> Font {
        .system(size: size, weight: .bold).width(Width(-0.1))
    }
}
