import SwiftUI
import AVKit
import Photos
import CoreText

extension Color { static let yolk = Color("Yolk"), paper = Color("Paper"), card = Color("Card"), ink = Color("Ink"), night = Color(red: 17 / 255, green: 19 / 255, blue: 21 / 255) }
extension Font {
    /// Bricolage Grotesque at a real weight, scaled with the person's text size.
    static func title(_ size: CGFloat, _ weight: CGFloat = 750) -> Font {
        let d = UIFontDescriptor(fontAttributes: [.family: "Bricolage Grotesque", UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): [2003265652: weight, 1869640570: min(96, max(12, size))]])
        return Font(UIFontMetrics(forTextStyle: size > 24 ? .largeTitle : .headline).scaledFont(for: UIFont(descriptor: d, size: size)))
    }
}
struct Mark: View { var size: CGFloat = 28; var body: some View { Image("Mark").resizable().scaledToFit().frame(width: size * 1.5, height: size).accessibilityHidden(true) } }
/// The lark hops while something loads. It stays still when Reduce Motion is on.
struct Hop: View { @Environment(\.accessibilityReduceMotion) private var still; @State private var up = false
    var body: some View { Mark(size: 26).foregroundStyle(.secondary).rotationEffect(.degrees(up ? -6 : 0)).offset(y: up ? -7 : 0).animation(still ? nil : .easeInOut(duration: 0.42).repeatForever(autoreverses: true), value: up).onAppear { up = true }.frame(maxWidth: .infinity, minHeight: 160).accessibilityLabel("Loading") } }
struct Big: ButtonStyle { var dark = false; @Environment(\.isEnabled) private var on
    func makeBody(configuration c: Configuration) -> some View { c.label.font(.body.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 50).foregroundStyle(dark ? Color.yolk : Color.night).background(dark ? Color.night : Color.yolk, in: .rect(cornerRadius: 15)).opacity(on ? 1 : 0.45).scaleEffect(c.isPressed ? 0.975 : 1).animation(.snappy(duration: 0.18), value: c.isPressed).sensoryFeedback(.impact(weight: .light), trigger: c.isPressed) { $1 } } }
struct Pic: View { let url: String?; var icon = "photo"
    var body: some View { AsyncImage(url: url.flatMap(API.shared.media), transaction: Transaction(animation: .easeOut(duration: 0.2))) { p in if let i = p.image { i.resizable().scaledToFill() } else { ZStack { Color.secondary.opacity(0.13); if url == nil || p.error != nil { Image(systemName: icon).foregroundStyle(.tertiary) } } } } } }
struct Avatar: View { let url: String?; let name: String; var size: CGFloat = 40
    var body: some View { Group { if url != nil { Pic(url: url, icon: "person.fill") } else { ZStack { Color.secondary.opacity(0.18); Text(name.prefix(1)).font(.system(size: size * 0.42, weight: .semibold)).foregroundStyle(.secondary) } } }.frame(width: size, height: size).clipShape(.circle).accessibilityHidden(true) } }
struct Tile: View { let title: String; let sub: String; let image: String?; var ratio: CGFloat = 1
    var body: some View { VStack(alignment: .leading, spacing: 7) { Color.clear.aspectRatio(ratio, contentMode: .fit).overlay { Pic(url: image, icon: "person.fill") }.clipShape(.rect(cornerRadius: 16)); VStack(alignment: .leading, spacing: 1) { Text(title).font(.subheadline.weight(.semibold)).lineLimit(1); if !sub.isEmpty { Text(sub).font(.caption).foregroundStyle(.secondary).lineLimit(2) } } }.multilineTextAlignment(.leading).foregroundStyle(.primary).accessibilityElement(children: .combine) } }
let twoUp = [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)]

/// Loads once, shows what it has while refreshing, and offers a way out when it can't.
struct Load<T: Decodable, V: View>: View {
    let path: String; @ViewBuilder var content: (T, @escaping () async -> Void) -> V; @State private var data: T?; @State private var error: String?
    init(_ path: String, @ViewBuilder content: @escaping (T, @escaping () async -> Void) -> V) { self.path = path; self.content = content }
    var body: some View { Group { if let data { content(data, load) } else if let error { ContentUnavailableView { Label("Not available", systemImage: "wifi.slash") } description: { Text(error) } actions: { Button("Try again") { Task { await load() } }.buttonStyle(.borderedProminent) } } else { Hop() } }.task(id: path) { await load() } }
    private func load() async { do { let d: T = try await API.shared.get(path); data = d; error = nil } catch is CancellationError {} catch { if data == nil { self.error = error.localizedDescription } } }
}

struct Player: View { let url: URL; var loop = false; var auto = true; var poster: String?; @State private var begun = false; @State private var p: AVPlayer?; @State private var ob: NSObjectProtocol?
    var body: some View { VideoPlayer(player: p).overlay { if let poster, !begun { Button { begun = true; p?.play() } label: { Color.black.overlay { Pic(url: poster) }.clipped().overlay { Image(systemName: "play.fill").font(.system(size: 30)).foregroundStyle(Color.night).frame(width: 72, height: 72).background(Color.yolk, in: .circle) } }.buttonStyle(.plain).accessibilityLabel("Play") } }.onAppear { let q = AVPlayer(url: url); if loop { ob = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: q.currentItem, queue: .main) { _ in q.seek(to: .zero); q.play() } }; p = q; try? AVAudioSession.sharedInstance().setCategory(.playback); if auto { q.play() } }.onDisappear { p?.pause(); p = nil; ob.map(NotificationCenter.default.removeObserver); ob = nil } } }

@MainActor @Observable final class Voice: NSObject, AVAudioPlayerDelegate {
    static let shared = Voice()
    var recording = false
    var level = 0.0
    var playing: String?
    @ObservationIgnored private var rec: AVAudioRecorder?; @ObservationIgnored private var play: AVAudioPlayer?; @ObservationIgnored private var queue: [String] = []; @ObservationIgnored private var tick: Timer?
    func start() async -> Bool {
        guard await AVAudioApplication.requestRecordPermission() else { return false }
        stop(); let s = AVAudioSession.sharedInstance(); try? s.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetooth]); try? s.setActive(true)
        let u = FileManager.default.temporaryDirectory.appendingPathComponent("say.m4a"); guard let r = try? AVAudioRecorder(url: u, settings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 24000, AVNumberOfChannelsKey: 1]) else { return false }
        r.isMeteringEnabled = true; guard r.record() else { return false }; rec = r; recording = true
        tick = Timer.scheduledTimer(withTimeInterval: 0.06, repeats: true) { _ in Task { @MainActor in guard let r = self.rec else { return }; r.updateMeters(); self.level = max(0, min(1, (Double(r.averagePower(forChannel: 0)) + 50) / 45)) } }
        return true
    }
    func finish() -> URL? { tick?.invalidate(); guard let r = rec else { return nil }; let d = r.currentTime; r.stop(); rec = nil; recording = false; level = 0; return d > 0.4 ? r.url : nil }
    func say(_ path: String) { queue.append(path); if playing == nil { next() } }
    func stop() { queue = []; play?.stop(); play = nil; playing = nil }
    private func next() {
        guard !queue.isEmpty else { playing = nil; return }; let p = queue.removeFirst(); playing = p
        Task { guard let u = API.shared.media(p), let (d, _) = try? await URLSession.shared.data(from: u), playing == p else { return next() }; if !recording { try? AVAudioSession.sharedInstance().setCategory(.playback) }; guard let a = try? AVAudioPlayer(data: d) else { return next() }; a.delegate = self; play = a; a.play() }
    }
    nonisolated func audioPlayerDidFinishPlaying(_ p: AVAudioPlayer, successfully f: Bool) { Task { @MainActor in self.next() } }
}

/// Save to Photos and the share sheet, for anything the studio made.
struct Out: View { let url: URL?; let title: String; var video = true; @Environment(Session.self) private var s; @State private var file: URL?; @State private var busy = false
    var body: some View { Menu { Button("Save to Photos", systemImage: "square.and.arrow.down") { work { try await Self.save($0, video: video); s.say("Saved to Photos.") } }; Button("Share", systemImage: "square.and.arrow.up") { work { file = $0 } } } label: { if busy { ProgressView() } else { Label("Share", systemImage: "square.and.arrow.up") } }.disabled(url == nil || busy).sheet(item: $file) { Sheet(items: [$0]).presentationDetents([.medium, .large]) } }
    private func work(_ f: @escaping (URL) async throws -> Void) { guard let url else { return }; busy = true; s.run { defer { busy = false }; try await f(API.shared.download(url, name: title)) } }
    static func save(_ f: URL, video: Bool) async throws { guard await PHPhotoLibrary.requestAuthorization(for: .addOnly) == .authorized else { throw APIError(message: "Allow Wunderlark to add to Photos in Settings.") }; try await PHPhotoLibrary.shared().performChanges { let r = PHAssetCreationRequest.forAsset(); r.addResource(with: video ? .video : .photo, fileURL: f, options: nil) } }
}
extension URL: @retroactive Identifiable { public var id: String { absoluteString } }
struct Sheet: UIViewControllerRepresentable { let items: [Any]; func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: items, applicationActivities: nil) }; func updateUIViewController(_ v: UIActivityViewController, context: Context) {} }

struct Report: ViewModifier { let kind, ref: String; @Binding var on: Bool; @Environment(Session.self) private var s
    func body(content: Content) -> some View { content.confirmationDialog("What’s wrong with this?", isPresented: $on, titleVisibility: .visible) { ForEach(["Someone under 18", "Pretends to be a real person", "Harassment or hate", "Sexual or graphic content", "Stolen work", "Spam", "Something else"], id: \.self) { r in Button(r) { s.run { try await API.shared.send("POST", "/report", ["kind": .string(kind), "ref": .string(ref), "reason": .string(r)]); s.say("Thanks. We’ll look at it.") } } } } } }
extension View { func report(_ kind: String, _ ref: String, _ on: Binding<Bool>) -> some View { modifier(Report(kind: kind, ref: ref, on: on)) } }
