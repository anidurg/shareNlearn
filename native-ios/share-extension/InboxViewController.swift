import UIKit
import AVFoundation
import PDFKit
import Darwin

// Local-only prototype: never exposes the App Group to a remote web page.
final class InboxViewController: UIViewController {
    private let group = "group.com.sharenlearn.app"
    private let limit = 50 * 1024 * 1024

    static func inbox() -> URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.sharenlearn.app")?.appendingPathComponent("ProductionInbox", isDirectory: true)
    }

    static func pendingVideos() throws -> [URL] {
        guard let directory = inbox() else { throw CocoaError(.fileReadNoPermission) }
        return try pendingVideos(in: directory)
    }

    static func pendingVideos(in directory: URL) throws -> [URL] {
        let fm = FileManager.default
        guard fm.fileExists(atPath: directory.path) else { return [] }
        return try fm.contentsOfDirectory(at: directory, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey], options: [.skipsHiddenFiles]).filter { url in
            guard ["mp4", "mp3", "m4a", "pdf"].contains(url.pathExtension), UUID(uuidString: url.deletingPathExtension().lastPathComponent) != nil,
                  let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey]),
                  values.isRegularFile == true, values.isSymbolicLink != true,
                  let size = values.fileSize, size > 0, size <= 50 * 1024 * 1024 else { return false }
            return true
        }.sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    static func isPlayableVideo(_ asset: AVURLAsset) -> Bool {
        asset.statusOfValue(forKey: "playable", error: nil) == .loaded &&
        asset.statusOfValue(forKey: "tracks", error: nil) == .loaded &&
        asset.isPlayable && !asset.tracks(withMediaType: .video).isEmpty
    }

    // Native-only reader. No path or bytes are returned through Capacitor.
    static let chunkBytes = 4 * 1024 * 1024
    static func readVideoChunks(id: String, in directory: URL,
                                consume: (Int, Data) throws -> Void) throws {
        guard let url = try video(id: id, in: directory) else { throw CocoaError(.fileReadNoSuchFile) }
        let fd = Darwin.open(url.path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
        guard fd >= 0 else { throw CocoaError(.fileReadNoPermission) }
        let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        defer { handle.closeFile() }
        var info = stat()
        guard fstat(fd, &info) == 0, (info.st_mode & S_IFMT) == S_IFREG,
              info.st_size > 0, info.st_size <= 50 * 1024 * 1024 else {
            throw CocoaError(.fileReadCorruptFile)
        }
        if url.pathExtension == "pdf" {
            guard let document = PDFDocument(url: url), !document.isLocked, document.pageCount > 0 else { throw CocoaError(.fileReadCorruptFile) }
        } else {
            let asset = AVURLAsset(url: url)
            let ready = DispatchSemaphore(value: 0)
            asset.loadValuesAsynchronously(forKeys: ["playable", "tracks"]) { ready.signal() }
            guard ready.wait(timeout: .now() + 15) == .success, (["mp3", "m4a"].contains(url.pathExtension) ? (asset.statusOfValue(forKey: "playable", error: nil) == .loaded && asset.statusOfValue(forKey: "tracks", error: nil) == .loaded && asset.isPlayable && !asset.tracks(withMediaType: .audio).isEmpty) : isPlayableVideo(asset)) else {
                throw CocoaError(.fileReadCorruptFile)
            }
        }
        var remaining = Int(info.st_size)
        var index = 0
        while remaining > 0 {
            let count = min(chunkBytes, remaining)
            guard let bytes = try handle.read(upToCount: count), bytes.count == count else {
                throw CocoaError(.fileReadCorruptFile)
            }
            try consume(index, bytes)
            remaining -= count
            index += 1
        }
        guard (try handle.read(upToCount: 1) ?? Data()).isEmpty else {
            throw CocoaError(.fileReadCorruptFile)
        }
    }

    static func video(id: String, in directory: URL) throws -> URL? {
        guard UUID(uuidString: id) != nil else { return nil }
        return try pendingVideos(in: directory).first { $0.deletingPathExtension().lastPathComponent == id }
    }
}
