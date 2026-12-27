import SwiftUI
import VisionKit

struct Connect: View { @Environment(Session.self) private var s; @State private var address = ""; @State private var error: String?; @State private var busy = false; @State private var scan = false
    var body: some View {
        ZStack { Color.yolk.ignoresSafeArea()
            ScrollView { VStack(alignment: .leading, spacing: 18) {
                Mark(size: 40).padding(.top, 60); Text("Your studio,\nin your pocket.").font(.title(40)).fixedSize(horizontal: false, vertical: true)
                Text("Open Wunderlark on your computer, go to Settings, then Phone, and scan the code there.").font(.body)
                Button { scan = true } label: { Label("Scan the code", systemImage: "qrcode.viewfinder") }.buttonStyle(Big(dark: true)).padding(.top, 8)
                HStack { TextField("Or type its address", text: $address).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL).submitLabel(.go).onSubmit(go).accessibilityIdentifier("address"); if busy { ProgressView() } else { Button("Connect", action: go).fontWeight(.semibold).disabled(address.isEmpty) } }.padding(16).background(.white, in: .rect(cornerRadius: 15))
                if let error { Label(error, systemImage: "exclamationmark.circle").font(.subheadline.weight(.medium)) }
            }.padding(26) }.scrollDismissesKeyboard(.interactively)
        }.foregroundStyle(Color.night).environment(\.colorScheme, .light).fullScreenCover(isPresented: $scan) { Scanner { address = $0; scan = false; go() } }
    }
    private func go() { guard !busy else { return }; busy = true; Task { error = await s.connect(address); busy = false } }
}
struct Scanner: View { let found: (String) -> Void; @Environment(\.dismiss) private var close
    var body: some View { ZStack(alignment: .topTrailing) { if DataScannerViewController.isSupported { Camera(found: found).ignoresSafeArea() } else { ContentUnavailableView("No camera here", systemImage: "camera", description: Text("Type the address instead.")) }; Button("Close", systemImage: "xmark") { close() }.labelStyle(.iconOnly).font(.title3.weight(.semibold)).padding(14).background(.regularMaterial, in: .circle).padding() } }
    struct Camera: UIViewControllerRepresentable { let found: (String) -> Void
        func makeUIViewController(context: Context) -> DataScannerViewController { let v = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: [.qr])], isHighlightingEnabled: true); v.delegate = context.coordinator; try? v.startScanning(); return v }
        func updateUIViewController(_ v: DataScannerViewController, context: Context) { if !v.isScanning { try? v.startScanning() } }
        func makeCoordinator() -> C { C(found) }
        final class C: NSObject, DataScannerViewControllerDelegate { let f: (String) -> Void; var done = false; init(_ f: @escaping (String) -> Void) { self.f = f }; func dataScanner(_ d: DataScannerViewController, didAdd a: [RecognizedItem], allItems: [RecognizedItem]) { for case .barcode(let b) in a { if !done, let s = b.payloadStringValue, s.hasPrefix("http") { done = true; f(s) } } } }
    }
}
struct Sign: View { @Environment(Session.self) private var s; @State private var new = false; @State private var handle = ""; @State private var name = ""; @State private var pw = ""; @State private var adult = false; @State private var error: String?; @State private var busy = false
    var body: some View {
        ScrollView { VStack(alignment: .leading, spacing: 14) {
            Mark(size: 34).padding(.top, 48); Text(new ? "Create an account" : "Welcome back").font(.title(34)).padding(.bottom, 6)
            field { TextField("Handle", text: $handle).textInputAutocapitalization(.never).autocorrectionDisabled().textContentType(.username) }
            if new { field { TextField("Name", text: $name).textContentType(.name) } }
            field { SecureField("Password", text: $pw).textContentType(new ? .newPassword : .password).submitLabel(.go).onSubmit(go) }
            if new { Text("At least 10 characters.").font(.caption).foregroundStyle(.secondary); Toggle("I’m 18 or older. Characters here are AI, not people.", isOn: $adult).font(.subheadline) }
            if let error { Label(error, systemImage: "exclamationmark.circle").font(.subheadline.weight(.medium)).foregroundStyle(.red) }
            Button(new ? "Create account" : "Sign in", action: go).buttonStyle(Big()).disabled(busy || handle.isEmpty || pw.isEmpty || (new && !adult)).padding(.top, 6)
            Button(new ? "I already have an account" : "Create an account") { new.toggle(); error = nil }.frame(maxWidth: .infinity, minHeight: 44)
            Button("Use a different studio") { s.stage = .connect }.font(.footnote).foregroundStyle(.secondary).frame(maxWidth: .infinity, minHeight: 44)
        }.padding(26) }.background(Color.paper).scrollDismissesKeyboard(.interactively).onAppear { new = s.fresh }
    }
    private func field<V: View>(@ViewBuilder _ v: () -> V) -> some View { v().padding(16).background(Color.card, in: .rect(cornerRadius: 14)) }
    private func go() { busy = true; error = nil; Task { defer { busy = false }; do { let r: JSON = try await API.shared.send("POST", new ? "/register" : "/login", new ? ["handle": .string(handle), "name": .string(name), "password": .string(pw), "adult": .bool(adult)] : ["handle": .string(handle), "password": .string(pw)]); API.shared.token = r.token.str; s.enter(try await API.shared.get("/me")) } catch { self.error = error.localizedDescription } } }
}
