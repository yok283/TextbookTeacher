import AVFoundation
import Foundation

guard CommandLine.arguments.count >= 5 else {
    fputs("usage: mux_audio silent.mp4 background.wav output.mp4 voice0.aiff ...\n", stderr)
    exit(2)
}

let silentURL = URL(fileURLWithPath: CommandLine.arguments[1])
let backgroundURL = URL(fileURLWithPath: CommandLine.arguments[2])
let outputURL = URL(fileURLWithPath: CommandLine.arguments[3])
let voiceURLs = CommandLine.arguments.dropFirst(4).map { URL(fileURLWithPath: $0) }
let starts: [Double] = [0, 12, 24, 36, 48, 61, 75, 88, 101, 114, 127, 140, 152, 161]

try? FileManager.default.removeItem(at: outputURL)
let composition = AVMutableComposition()
let videoAsset = AVURLAsset(url: silentURL)
guard let sourceVideo = videoAsset.tracks(withMediaType: .video).first,
      let videoTrack = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
else { fatalError("video track unavailable") }
try videoTrack.insertTimeRange(CMTimeRange(start: .zero, duration: videoAsset.duration), of: sourceVideo, at: .zero)
videoTrack.preferredTransform = sourceVideo.preferredTransform

guard let voiceTrack = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid),
      let musicTrack = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
else { fatalError("audio tracks unavailable") }

for (index, url) in voiceURLs.enumerated() {
    let asset = AVURLAsset(url: url)
    guard let track = asset.tracks(withMediaType: .audio).first else { continue }
    let duration = asset.duration
    try voiceTrack.insertTimeRange(CMTimeRange(start: .zero, duration: duration), of: track, at: CMTime(seconds: starts[index], preferredTimescale: 600))
}

let musicAsset = AVURLAsset(url: backgroundURL)
if let track = musicAsset.tracks(withMediaType: .audio).first {
    try musicTrack.insertTimeRange(CMTimeRange(start: .zero, duration: min(musicAsset.duration, videoAsset.duration)), of: track, at: .zero)
}

let voiceParams = AVMutableAudioMixInputParameters(track: voiceTrack)
voiceParams.setVolume(1.0, at: .zero)
let musicParams = AVMutableAudioMixInputParameters(track: musicTrack)
musicParams.setVolume(0.075, at: .zero)
let audioMix = AVMutableAudioMix()
audioMix.inputParameters = [voiceParams, musicParams]

guard let export = AVAssetExportSession(asset: composition, presetName: AVAssetExportPreset1920x1080) else {
    fatalError("export session unavailable")
}
export.outputURL = outputURL
export.outputFileType = .mp4
export.shouldOptimizeForNetworkUse = true
export.audioMix = audioMix
let group = DispatchGroup()
group.enter()
export.exportAsynchronously { group.leave() }
group.wait()
if export.status != .completed {
    fatalError(export.error?.localizedDescription ?? "export failed")
}
print("wrote \(outputURL.path)")
