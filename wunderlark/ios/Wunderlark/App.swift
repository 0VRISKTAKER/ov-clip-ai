import SwiftUI
import UserNotifications

final class Delegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    weak var session: Session?
    func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool { UNUserNotificationCenter.current().delegate = self; return true }
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions { [.banner] }
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse) async { let l = r.notification.request.content.userInfo["link"] as? String ?? ""; await MainActor.run { session?.go(l) } }
}
@main struct WunderlarkApp: App {
    @UIApplicationDelegateAdaptor private var delegate: Delegate; @State private var s = Session(); @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup { Root().environment(s).task { delegate.session = s; await s.open() }.onChange(of: phase) { if phase == .active { s.resumeIfNeeded() } else if phase == .background { Session.schedule() } } }
            .backgroundTask(.appRefresh(Session.refreshId)) { await Session.refresh() }
    }
}
struct Root: View { @Environment(Session.self) private var s
    var body: some View {
        Group { switch s.stage { case .opening: Opening(); case .connect: Connect(); case .sign: Sign(); case .ready: Tabs() } }.animation(.easeOut(duration: 0.25), value: s.stage)
            .overlay(alignment: .top) { if let t = s.toast { Text(t).font(.subheadline.weight(.medium)).foregroundStyle(Color.paper).padding(.horizontal, 18).padding(.vertical, 12).background(Color.ink, in: .rect(cornerRadius: 18)).padding(.horizontal, 20).padding(.top, 6).transition(.move(edge: .top).combined(with: .opacity)).onTapGesture { s.toast = nil }.task(id: t) { try? await Task.sleep(for: .seconds(3.4)); if s.toast == t { s.toast = nil } }.accessibilityIdentifier("toast") } }.animation(.snappy, value: s.toast).tint(Color("AccentColor"))
    } }
/// The first thing on screen. If the studio is slow or switched off, it says so and offers a way out.
struct Opening: View { @Environment(Session.self) private var s; @State private var slow = false
    var body: some View { ZStack { Color.yolk.ignoresSafeArea(); VStack(spacing: 14) { Hop(); if slow { Text("Looking for your studio").font(.headline); Text("Make sure Wunderlark is open on your computer.").font(.subheadline).multilineTextAlignment(.center); Button("Use a different address") { s.stage = .connect }.buttonStyle(Big(dark: true)).frame(maxWidth: 280).padding(.top, 6) } }.foregroundStyle(Color.night).padding(24).fixedSize(horizontal: false, vertical: true) }.colorScheme(.light)
        .task { try? await Task.sleep(for: .seconds(5)); if !Task.isCancelled { withAnimation { slow = true } } } }
}
struct Tabs: View { @Environment(Session.self) private var s
    var body: some View { @Bindable var s = s
        TabView(selection: $s.tab) {
            stack(.watch) { Watch() }.tabItem { Label("Watch", systemImage: "play.rectangle.fill") }.tag(Session.Tab.watch)
            stack(.cast) { CastList() }.tabItem { Label("Cast", systemImage: "person.2.fill") }.tag(Session.Tab.cast)
            stack(.lark) { Create() }.tabItem { Label("Create", systemImage: "wand.and.stars") }.tag(Session.Tab.lark)
            stack(.rooms) { Rooms() }.tabItem { Label("Rooms", systemImage: "waveform") }.tag(Session.Tab.rooms)
            stack(.you) { You() }.tabItem { Label("You", systemImage: "person.crop.circle") }.tag(Session.Tab.you).badge(s.unread)
        }
    }
    private func stack<V: View>(_ t: Session.Tab, @ViewBuilder _ v: () -> V) -> some View { NavigationStack(path: s.bind(t)) { v().navigationDestination(for: Route.self) { r in Dest(r: r) } } }
}
struct Dest: View { let r: Route
    var body: some View { switch r {
        case .lark(let i): Lark(id: i); case .post(let i): PostPage(id: i); case .actor(let i): ActorPage(id: i); case .talk(let i): Chat(id: i); case .person(let h): PersonPage(handle: h); case .show(let i): ShowPage(id: i); case .room(let i): RoomPage(id: i); case .dm(let h): DMPage(handle: h); case .cut(let i): Editor(id: i)
        case .talks: Talks(); case .inbox: Inbox(); case .alerts: Alerts(); case .settings: SettingsPage(); case .memory: MemoryPage(); case .assets: Assets(); case .cuts: Cuts(); case .search: Search(); case .pictures: Pictures()
    } } }
