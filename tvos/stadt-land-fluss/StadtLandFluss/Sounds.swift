import AVFoundation

/// Plays the sounds of the game. Only the ones that ring get some reverb.
@MainActor
final class Sounds {
    private let engine = AVAudioEngine()
    /// Several players, so a sound can fade out while the next one begins.
    private let dryPlayers = (0..<4).map { _ in AVAudioPlayerNode() }
    private let hallPlayers = (0..<2).map { _ in AVAudioPlayerNode() }
    private var count = 0
    private var buffers: [Sound: AVAudioPCMBuffer] = [:]

    init() {
        guard let format = AVAudioFormat(standardFormatWithSampleRate: Sound.sampleRate, channels: 1) else { return }
        // music from other apps keeps playing
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        let reverb = AVAudioUnitReverb()
        reverb.loadFactoryPreset(.mediumHall)
        reverb.wetDryMix = 24
        let mixer = AVAudioMixerNode()
        engine.attach(reverb)
        engine.attach(mixer)
        for player in dryPlayers + hallPlayers {
            engine.attach(player)
        }
        for player in dryPlayers {
            engine.connect(player, to: engine.mainMixerNode, format: format)
        }
        for player in hallPlayers {
            engine.connect(player, to: mixer, format: format)
        }
        engine.connect(mixer, to: reverb, format: nil)
        engine.connect(reverb, to: engine.mainMixerNode, format: nil)

        Task {
            for sound in Sound.all {
                buffers[sound] = Self.buffer(with: await sound.render(), format: format)
            }
        }
    }

    func play(_ sound: Sound) {
        guard let buffer = buffers[sound] else { return }
        // the engine stops when the audio output changes
        if !engine.isRunning {
            do { try engine.start() } catch { return }
        }
        let players = sound.rings ? hallPlayers : dryPlayers
        let player = players[count % players.count]
        count += 1
        player.scheduleBuffer(buffer, at: nil, options: .interrupts)
        player.play()
    }

    private static func buffer(with samples: [Float], format: AVAudioFormat) -> AVAudioPCMBuffer? {
        let count = AVAudioFrameCount(samples.count)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: count) else { return nil }
        buffer.frameLength = count
        buffer.floatChannelData?[0].update(from: samples, count: samples.count)
        return buffer
    }
}
