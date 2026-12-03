import AVFoundation
import ExpoModulesCore

internal final class VideoShrinkFailedException: Exception {
  override var reason: String {
    "The video could not be re-encoded"
  }
}

/**
 A video shot in the app comes back from the camera as recorded — expo-image-picker
 re-encodes library picks only. This writes a 1080p HEVC copy into the app's caches
 (phase653), which is what gets uploaded. The original is untouched.
 */
public final class VideoShrinkModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VideoShrink")

    AsyncFunction("shrinkAsync") { (source: URL) async throws -> String in
      let asset = AVURLAsset(url: source)
      let preset = AVAssetExportPresetHEVC1920x1080
      let fits = await AVAssetExportSession.compatibility(ofExportPreset: preset, with: asset, outputFileType: .mp4)
      guard fits, let session = AVAssetExportSession(asset: asset, presetName: preset) else {
        throw VideoShrinkFailedException()
      }

      let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
      let folder = caches.appendingPathComponent("VideoShrink", isDirectory: true)
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      let destination = folder.appendingPathComponent(UUID().uuidString + ".mp4")

      session.outputFileType = .mp4
      session.outputURL = destination
      session.shouldOptimizeForNetworkUse = true

      await session.export()

      guard session.status == .completed else {
        throw VideoShrinkFailedException().causedBy(session.error)
      }
      return destination.absoluteString
    }
  }
}
