// Draws the app icon and the top shelf images into the asset catalog:
// swiftc -parse-as-library render-icons.swift StadtLandFluss/{Landscape,SignPlate}.swift -o /tmp/render-icons && /tmp/render-icons

import SwiftUI

/// The landscape of the app in the evening, filling any size.
struct Scenery: View {
    var body: some View {
        GeometryReader { proxy in
            let scale = max(proxy.size.width / 1920, proxy.size.height / 1080)
            Landscape(daytime: 0.52)
                .frame(width: 1920, height: 1080)
                .scaleEffect(scale)
                .position(x: proxy.size.width / 2, y: proxy.size.height - 540 * scale)
        }
        .clipped()
    }
}

struct Posts: View {
    var body: some View {
        GeometryReader { proxy in
            let unit = proxy.size.height / 100
            HStack(spacing: 48 * unit) {
                ForEach(0..<2, id: \.self) { _ in
                    LinearGradient(colors: [Color(hex: 0x4A4F63), Color(hex: 0xD9CFD6), Color(hex: 0x5C5F74)], startPoint: .leading, endPoint: .trailing)
                        .frame(width: 3 * unit)
                }
            }
            .frame(height: 50 * unit)
            .position(x: proxy.size.width / 2, y: 63 * unit)
        }
    }
}

struct Plate: View {
    var body: some View {
        GeometryReader { proxy in
            let unit = proxy.size.height / 100
            VStack(spacing: -2.5 * unit) {
                Text("Stadt")
                Text("Land")
                Text("Fluss")
            }
            .font(.sign(size: 18 * unit))
            .foregroundStyle(Color.signBlack)
            .frame(width: 84 * unit, height: 62 * unit)
            .background { SignPlate(cornerRadius: 6 * unit, inset: 1.6 * unit, lineWidth: 1.8 * unit, depth: unit) }
            .compositingGroup()
            .shadow(color: .black.opacity(0.4), radius: 4 * unit, y: 2 * unit)
            .position(x: proxy.size.width / 2, y: 46 * unit)
        }
    }
}

/// The icon is the sign itself, up to its edges. The system rounds the corners.
struct IconMetal: View {
    var body: some View {
        LinearGradient(
            colors: [.signYellow.mix(with: .white, by: 0.22), .signYellow, .signYellow.mix(with: Color(hex: 0xE08A00), by: 0.22)],
            startPoint: UnitPoint(x: 0.75, y: 0), endPoint: UnitPoint(x: 0.25, y: 1)
        )
    }
}

struct IconBorder: View {
    var body: some View {
        GeometryReader { proxy in
            let unit = proxy.size.height / 100
            RoundedRectangle(cornerRadius: 14 * unit, style: .continuous)
                .strokeBorder(Color.signBlack, lineWidth: 3.6 * unit)
                .padding(6 * unit)
        }
    }
}

struct IconText: View {
    var body: some View {
        GeometryReader { proxy in
            let unit = proxy.size.height / 100
            VStack(spacing: -5 * unit) {
                Text("Stadt")
                Text("Land")
                Text("Fluss")
            }
            .font(.sign(size: 26 * unit))
            .foregroundStyle(Color.signBlack)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

struct TopShelf: View {
    var body: some View {
        ZStack { Scenery(); Posts(); Plate() }
    }
}

@main @MainActor
struct RenderIcons {
    static let catalog = URL(filePath: "StadtLandFluss/Assets.xcassets")
    static let info: [String: Any] = ["author": "xcode", "version": 1]

    static func main() throws {
        try write(["info": info], to: catalog)
        let brand = catalog.appending(path: "AppIcon.brandassets")
        try write([
            "info": info,
            "assets": [
                ["filename": "App Store.imagestack", "idiom": "tv", "role": "primary-app-icon", "size": "1280x768"],
                ["filename": "Home Screen.imagestack", "idiom": "tv", "role": "primary-app-icon", "size": "400x240"],
                ["filename": "Top Shelf Wide.imageset", "idiom": "tv", "role": "top-shelf-image-wide", "size": "2320x720"],
                ["filename": "Top Shelf.imageset", "idiom": "tv", "role": "top-shelf-image", "size": "1920x720"],
            ],
        ], to: brand)
        try stack(brand.appending(path: "App Store.imagestack"), size: CGSize(width: 1280, height: 768), scales: [1])
        try stack(brand.appending(path: "Home Screen.imagestack"), size: CGSize(width: 400, height: 240), scales: [1, 2])
        // these are large, so they are saved as JPEG
        try image(TopShelf(), brand.appending(path: "Top Shelf Wide.imageset"), size: CGSize(width: 2320, height: 720), type: .jpeg)
        try image(TopShelf(), brand.appending(path: "Top Shelf.imageset"), size: CGSize(width: 1920, height: 720), type: .jpeg)
    }

    static func stack(_ folder: URL, size: CGSize, scales: [Int]) throws {
        let layers: [(String, AnyView)] = [("Front", AnyView(IconText())), ("Middle", AnyView(IconBorder())), ("Back", AnyView(IconMetal()))]
        try write(["info": info, "layers": layers.map { ["filename": "\($0.0).imagestacklayer"] }], to: folder)
        for (name, view) in layers {
            let layer = folder.appending(path: "\(name).imagestacklayer")
            try write(["info": info], to: layer)
            try image(view, layer.appending(path: "Content.imageset"), size: size, scales: scales, isOpaque: name == "Back", type: .png)
        }
    }

    static func image(_ view: some View, _ folder: URL, size: CGSize, scales: [Int] = [1], isOpaque: Bool = true, type: NSBitmapImageRep.FileType) throws {
        let suffix = type == .jpeg ? "jpg" : "png"
        try write([
            "info": info,
            "images": scales.map { ["idiom": "tv", "scale": "\($0)x", "filename": "\($0)x.\(suffix)"] },
        ], to: folder)
        for scale in scales {
            let renderer = ImageRenderer(content: view.frame(width: size.width, height: size.height))
            renderer.scale = CGFloat(scale)
            renderer.isOpaque = isOpaque
            let data = NSBitmapImageRep(cgImage: renderer.cgImage!).representation(using: type, properties: [.compressionFactor: 0.9])!
            try data.write(to: folder.appending(path: "\(scale)x.\(suffix)"))
        }
    }

    static func write(_ contents: [String: Any], to folder: URL) throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try JSONSerialization.data(withJSONObject: contents, options: [.prettyPrinted, .sortedKeys])
            .write(to: folder.appending(path: "Contents.json"))
    }
}
