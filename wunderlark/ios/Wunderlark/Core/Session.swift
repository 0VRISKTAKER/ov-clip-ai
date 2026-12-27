import SwiftUI
import UserNotifications
import BackgroundTasks

@MainActor @Observable final class Session {
    enum Stage { case opening, connect, sign, ready }
    var stage: Stage = .opening
    var me: Me?
    var toast: String?
    var unread = 0
    var fresh = false
    var serverName = ""
    var tab = Tab.watch
    var path: [Tab: NavigationPath] = [:]
    enum Tab: Hashable { case watch, cast, lark, rooms, you }
    @ObservationIgnored private var sock: URLSessionWebSocketTask?
    @ObservationIgnored private var alive = false
    /// Something changed on the studio: a production moved, a job finished, a notification arrived.
    @ObservationIgnored var listeners: [UUID: (JSON) -> Void] = [:]

    func open() async {
        let a = ProcessInfo.processInfo.arguments
        if let i = a.firstIndex(of: "-studio"), a.indices.contains(i + 1) { if a.contains("-fresh") { API.shared.token = nil }; API.shared.base = URL(string: a[i + 1]) }
        API.shared.onSignedOut = { [weak self] in Task { @MainActor in self?.dropped() } }
        guard API.shared.base != nil else { stage = .connect; return }
        await check()
    }
    func check() async {
        do {
            let h: JSON = try await API.shared.get("/health"); guard h.name.str == "Wunderlark" else { throw APIError(message: "That address isn’t a Wunderlark studio.") }
            guard stage == .opening else { return }        // they’ve already gone to type a different address
            fresh = h.fresh.flag; serverName = API.shared.base?.host ?? ""
            if API.shared.token != nil, let m: Me = try? await API.shared.get("/me") { enter(m) } else { stage = .sign }
        } catch { guard stage == .opening else { return }; toast = error.localizedDescription; stage = .connect }
    }
    func connect(_ raw: String) async -> String? {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines); if s.isEmpty { return "Type the address shown in the studio." }
        if !s.contains("://") { s = (s.contains(":") || s.first?.isNumber == true ? "http://" : "https://") + s }
        guard let u = URL(string: s), let h = u.host else { return "That doesn’t look like an address." }
        var c = URLComponents(); c.scheme = u.scheme; c.host = h; c.port = u.port; API.shared.base = c.url
        do { let j: JSON = try await API.shared.get("/health"); guard j.name.str == "Wunderlark" else { return "Something answered there, but it isn’t Wunderlark." }; fresh = j.fresh.flag; serverName = h; stage = .sign; return nil } catch { return error.localizedDescription }
    }
    func enter(_ m: Me) { me = m; unread = m.unread; stage = .ready; alive = true; listen(); Task { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) } }
    func dropped() { guard stage == .ready else { return }; alive = false; sock?.cancel(); API.shared.token = nil; me = nil; path = [:]; stage = .sign }
    func signOut() async { _ = try? await API.shared.send("POST", "/logout"); dropped() }
    func say(_ t: String) { toast = t }
    func run(_ f: @escaping () async throws -> Void) { Task { do { try await f() } catch is CancellationError {} catch { toast = error.localizedDescription } } }

    private func listen() {
        guard alive, let s = API.shared.socket("/ws/live") else { return }; sock?.cancel(); sock = s; s.resume()
        Task { [weak self] in
            var wait = 1.0
            while true {
                do {
                    let m = try await s.receive(); wait = 1; guard case .string(let t) = m, let j = try? JSONDecoder().decode(JSON.self, from: Data(t.utf8)) else { continue }
                    guard let self else { return }
                    if j.t.str == "notification" { self.unread += 1; Self.post(j.n["text"].str, link: j.n.link.str) }
                    if j.t.str != "ping" { for l in self.listeners.values { l(j) } }
                } catch { break }
            }
            try? await Task.sleep(for: .seconds(wait * 2)); guard let self, self.alive, self.sock === s else { return }; self.listen()
        }
    }
    func resumeIfNeeded() { if alive, sock?.state != .running { listen() } }

    static func post(_ text: String, link: String) { let c = UNMutableNotificationContent(); c.title = "Wunderlark"; c.body = text; c.sound = .default; c.userInfo = ["link": link]; UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: c, trigger: nil)) }

    /// Follow a link from a notification or a universal route.
    func go(_ link: String) {
        let p = link.split(separator: "/").map(String.init); guard let f = p.first else { return }; let id = p.count > 1 ? p[1] : ""
        switch f {
        case "lark": tab = .lark; push(.lark, Route.lark(id))
        case "post": tab = .watch; push(.watch, Route.post(id))
        case "rooms": tab = .rooms; push(.rooms, Route.room(id))
        case "messages": tab = .you; push(.you, Route.dm(id))
        default: if f.hasPrefix("@") { tab = .watch; push(.watch, Route.person(String(f.dropFirst()))) }
        }
    }
    private func push(_ t: Tab, _ r: Route) { path[t, default: NavigationPath()].append(r) }
    func bind(_ t: Tab) -> Binding<NavigationPath> { Binding(get: { self.path[t] ?? NavigationPath() }, set: { self.path[t] = $0 }) }

    /// iOS wakes the app now and then. Say so if a film finished or someone wrote.
    static let refreshId = "app.wunderlark.refresh"
    static func schedule() { let r = BGAppRefreshTaskRequest(identifier: refreshId); r.earliestBeginDate = Date(timeIntervalSinceNow: 900); try? BGTaskScheduler.shared.submit(r) }
    static func refresh() async {
        schedule(); guard API.shared.token != nil, let l: [Alert] = try? await API.shared.get("/notifications") else { return }
        let seen = UserDefaults.standard.double(forKey: "seen"); for a in l.prefix(5) where a.read == 0 && a.created_at > seen { post(a.text, link: a.link) }
        UserDefaults.standard.set(l.map(\.created_at).max() ?? seen, forKey: "seen")
    }
}

enum Route: Hashable { case lark(String), post(String), actor(String), talk(String), person(String), show(String), room(String), dm(String), cut(String), talks, inbox, alerts, settings, memory, assets, cuts, search, pictures }

/// Runs a closure whenever the studio reports a change, for as long as the view is on screen.
struct OnStudio: ViewModifier { @Environment(Session.self) private var s; let f: (JSON) -> Void; @State private var id = UUID(); func body(content: Content) -> some View { content.onAppear { s.listeners[id] = f }.onDisappear { s.listeners[id] = nil } } }
extension View { func onStudio(_ f: @escaping (JSON) -> Void) -> some View { modifier(OnStudio(f: f)) } }
/// Progress arrives many times a second. This fetches about once a second, never two at a time, and always once more after the last change.
@MainActor final class Calm { private var busy = false, stale = false
    func run(_ f: @escaping @MainActor () async -> Void) { stale = true; guard !busy else { return }; busy = true; Task { while stale { stale = false; await f(); try? await Task.sleep(for: .milliseconds(800)) }; busy = false } } }
