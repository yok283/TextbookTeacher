import AVFoundation
import CoreVideo
import Foundation

guard CommandLine.arguments.count == 5 else {
    fputs("usage: encode_bgra output.mp4 width height fps\n", stderr)
    exit(2)
}

let output = URL(fileURLWithPath: CommandLine.arguments[1])
let width = Int(CommandLine.arguments[2])!
let height = Int(CommandLine.arguments[3])!
let fps = Int32(CommandLine.arguments[4])!
try? FileManager.default.removeItem(at: output)

let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
let settings: [String: Any] = [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: width,
    AVVideoHeightKey: height,
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 5_500_000,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    ],
]
let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(
    assetWriterInput: input,
    sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: width,
        kCVPixelBufferHeightKey as String: height,
    ]
)
guard writer.canAdd(input) else { fatalError("cannot add video input") }
writer.add(input)
guard writer.startWriting() else { fatalError(writer.error?.localizedDescription ?? "start failed") }
writer.startSession(atSourceTime: .zero)

let frameBytes = width * height * 4
let stdin = FileHandle.standardInput
var frameIndex: Int64 = 0

while true {
    var data = Data()
    while data.count < frameBytes {
        let chunk = stdin.readData(ofLength: frameBytes - data.count)
        if chunk.isEmpty { break }
        data.append(chunk)
    }
    if data.count != frameBytes { break }
    while !input.isReadyForMoreMediaData { Thread.sleep(forTimeInterval: 0.001) }

    var pixelBuffer: CVPixelBuffer?
    CVPixelBufferCreate(
        kCFAllocatorDefault, width, height, kCVPixelFormatType_32BGRA,
        [kCVPixelBufferIOSurfacePropertiesKey as String: [:]] as CFDictionary,
        &pixelBuffer
    )
    guard let buffer = pixelBuffer else { fatalError("pixel buffer allocation failed") }
    CVPixelBufferLockBaseAddress(buffer, [])
    let destination = CVPixelBufferGetBaseAddress(buffer)!
    let destinationStride = CVPixelBufferGetBytesPerRow(buffer)
    data.withUnsafeBytes { source in
        for row in 0..<height {
            memcpy(destination.advanced(by: row * destinationStride), source.baseAddress!.advanced(by: row * width * 4), width * 4)
        }
    }
    CVPixelBufferUnlockBaseAddress(buffer, [])
    let time = CMTime(value: frameIndex, timescale: fps)
    guard adaptor.append(buffer, withPresentationTime: time) else {
        fatalError(writer.error?.localizedDescription ?? "append failed")
    }
    frameIndex += 1
}

input.markAsFinished()
let group = DispatchGroup()
group.enter()
writer.finishWriting { group.leave() }
group.wait()
if writer.status != .completed {
    fatalError(writer.error?.localizedDescription ?? "finish failed")
}
print("encoded \(frameIndex) frames")
