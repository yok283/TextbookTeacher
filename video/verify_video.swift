import AVFoundation
import Foundation
import ImageIO
import UniformTypeIdentifiers

guard CommandLine.arguments.count == 3 else {
    fputs("usage: verify_video input.mp4 output-directory\n", stderr)
    exit(2)
}
let input = URL(fileURLWithPath: CommandLine.arguments[1])
let output = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
let asset = AVURLAsset(url: input)
let duration = asset.duration.seconds
let videos = asset.tracks(withMediaType: .video)
let audios = asset.tracks(withMediaType: .audio)
guard let video = videos.first else { fatalError("no video track") }
print("duration=\(String(format: "%.3f", duration))")
print("videoTracks=\(videos.count) audioTracks=\(audios.count)")
print("size=\(Int(video.naturalSize.width))x\(Int(video.naturalSize.height)) fps=\(video.nominalFrameRate)")
let generator = AVAssetImageGenerator(asset: asset)
generator.appliesPreferredTrackTransform = true
generator.requestedTimeToleranceBefore = .zero
generator.requestedTimeToleranceAfter = .zero
for second in [1.0, 28.0, 38.0, 77.0, 118.0, 133.0, 143.0, 160.0, 171.0, 176.0] {
    let image = try generator.copyCGImage(at: CMTime(seconds: second, preferredTimescale: 600), actualTime: nil)
    let target = output.appendingPathComponent(String(format: "qa-%03d.png", Int(second)))
    guard let destination = CGImageDestinationCreateWithURL(target as CFURL, UTType.png.identifier as CFString, 1, nil) else { fatalError("image destination") }
    CGImageDestinationAddImage(destination, image, nil)
    guard CGImageDestinationFinalize(destination) else { fatalError("image write") }
}
