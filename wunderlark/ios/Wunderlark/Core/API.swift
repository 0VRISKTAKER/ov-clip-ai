import Foundation
import Security

/// Loosely shaped data: timelines, scripts and other documents that must survive a round trip untouched.
@dynamicMemberLookup
enum JSON: Codable, Equatable, ExpressibleByStringLiteral, ExpressibleByBooleanLiteral, ExpressibleByIntegerLiteral, ExpressibleByFloatLiteral, ExpressibleByArrayLiteral, ExpressibleByDictionaryLiteral {
    case null, bool(Bool), number(Double), string(String), array([JSON]), object([String: JSON])
    init(stringLiteral v: String) { self = .string(v) }
    init(booleanLiteral v: Bool) { self = .bool(v) }
    init(integerLiteral v: Int) { self = .number(Double(v)) }
    init(floatLiteral v: Double) { self = .number(v) }
    init(arrayLiteral e: JSON...) { self = .array(e) }
    init(dictionaryLiteral e: (String, JSON)...) { self = .object(Dictionary(e, uniquingKeysWith: { $1 })) }
    init(_ s: String?) { self = s.map(JSON.string) ?? .null }
    init(_ l: [String]) { self = .array(l.map(JSON.string)) }
    init(from d: Decoder) throws {
        let c = try d.singleValueContainer()
        if c.decodeNil() { self = .null } else if let v = try? c.decode(Bool.self) { self = .bool(v) } else if let v = try? c.decode(Double.self) { self = .number(v) } else if let v = try? c.decode(String.self) { self = .string(v) } else if let v = try? c.decode([JSON].self) { self = .array(v) } else { self = .object(try c.decode([String: JSON].self)) }
    }
    func encode(to e: Encoder) throws {
        var c = e.singleValueContainer()
        switch self {
        case .null: try c.encodeNil()
        case .bool(let v): try c.encode(v)
        case .number(let v): if v == v.rounded(), abs(v) < 1e15 { try c.encode(Int64(v)) } else { try c.encode(v) }
        case .string(let v): try c.encode(v)
        case .array(let v): try c.encode(v)
        case .object(let v): try c.encode(v)
        }
    }
    subscript(dynamicMember k: String) -> JSON { get { self[k] } set { self[k] = newValue } }
    subscript(k: String) -> JSON {
        get { if case .object(let o) = self { return o[k] ?? .null }; return .null }
        set { if case .object(var o) = self { o[k] = newValue; self = .object(o) } }
    }
    subscript(i: Int) -> JSON {
        get { if case .array(let a) = self, a.indices.contains(i) { return a[i] }; return .null }
        set { if case .array(var a) = self, a.indices.contains(i) { a[i] = newValue; self = .array(a) } }
    }
    var str: String { if case .string(let s) = self { return s }; return "" }
    var text: String? { if case .string(let s) = self, !s.isEmpty { return s }; return nil }
    var num: Double { if case .number(let n) = self { return n }; return 0 }
    var flag: Bool { if case .bool(let b) = self { return b }; return false }
    var list: [JSON] { if case .array(let a) = self { return a }; return [] }
    var url: URL? { text.flatMap(API.shared.media) }
}

struct APIError: LocalizedError { let message: String; var status = 0; var code = ""; var errorDescription: String? { message } }

final class API: @unchecked Sendable {
    static let shared = API()
    private let session: URLSession = { let c = URLSessionConfiguration.default; c.timeoutIntervalForRequest = 60; c.waitsForConnectivity = false; c.httpCookieStorage = nil; c.httpShouldSetCookies = false; return URLSession(configuration: c) }()
    var base: URL? { didSet { UserDefaults.standard.set(base?.absoluteString, forKey: "server") } }
    var token: String? { didSet { Keychain.save(token) } }
    var onSignedOut: (() -> Void)?
    private init() { base = UserDefaults.standard.string(forKey: "server").flatMap(URL.init); token = Keychain.load() }

    func media(_ path: String) -> URL? { path.hasPrefix("http") ? URL(string: path) : URL(string: path, relativeTo: base)?.absoluteURL }
    func request(_ method: String, _ path: String, _ body: JSON? = nil) throws -> URLRequest {
        guard let base, let u = URL(string: "/api" + path, relativeTo: base) else { throw APIError(message: "Connect to a studio first.") }
        var r = URLRequest(url: u); r.httpMethod = method
        if let token { r.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        if let body { r.setValue("application/json", forHTTPHeaderField: "Content-Type"); r.httpBody = try JSONEncoder().encode(body) } else if method != "GET" { r.setValue("application/json", forHTTPHeaderField: "Content-Type"); r.httpBody = Data("{}".utf8) }
        return r
    }
    private func finish<T: Decodable>(_ r: URLRequest, upload: URL? = nil) async throws -> T {
        let d: Data, res: URLResponse
        do { (d, res) = upload == nil ? try await session.data(for: r) : try await session.upload(for: r, fromFile: upload!) }
        catch let e as URLError where e.code == .cancelled { throw CancellationError() }
        catch { throw APIError(message: "Can’t reach your studio. Check that it’s open and on the same network.", code: "offline") }
        let s = (res as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(s) else {
            let j = try? JSONDecoder().decode(JSON.self, from: d); if s == 401, token != nil { DispatchQueue.main.async { self.onSignedOut?() } }
            throw APIError(message: j?.error.text ?? "Something went wrong. Try again.", status: s, code: j?.code.str ?? "")
        }
        do { return try JSONDecoder().decode(T.self, from: d) } catch { throw APIError(message: "The studio sent something this version doesn’t understand. Update both and try again.", status: s, code: "shape: \(error)") }
    }
    func get<T: Decodable>(_ path: String) async throws -> T { try await finish(request("GET", path)) }
    @discardableResult func send(_ method: String, _ path: String, _ body: JSON? = nil) async throws -> JSON { try await finish(request(method, path, body)) }
    func call<T: Decodable>(_ method: String, _ path: String, _ body: JSON? = nil) async throws -> T { try await finish(request(method, path, body)) }

    /// Streams the upload from disk, so a long video never has to fit in memory.
    func upload<T: Decodable>(_ file: URL, to path: String = "/assets", fields: [String: String] = [:]) async throws -> T {
        let b = "wl-" + UUID().uuidString, tmp = FileManager.default.temporaryDirectory.appendingPathComponent(b); FileManager.default.createFile(atPath: tmp.path, contents: nil); defer { try? FileManager.default.removeItem(at: tmp) }
        let o = try FileHandle(forWritingTo: tmp), i = try FileHandle(forReadingFrom: file); defer { try? i.close() }
        for (k, v) in fields { try o.write(contentsOf: Data("--\(b)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n".utf8)) }
        let name = file.lastPathComponent.replacingOccurrences(of: "\"", with: "")
        try o.write(contentsOf: Data("--\(b)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(name)\"\r\nContent-Type: application/octet-stream\r\n\r\n".utf8))
        while let c = try i.read(upToCount: 1 << 20), !c.isEmpty { try o.write(contentsOf: c) }
        try o.write(contentsOf: Data("\r\n--\(b)--\r\n".utf8)); try o.close()
        var r = try request("POST", path); r.httpBody = nil; r.setValue("multipart/form-data; boundary=\(b)", forHTTPHeaderField: "Content-Type"); r.timeoutInterval = 600
        return try await finish(r, upload: tmp)
    }
    func stream(_ path: String, _ body: JSON) -> AsyncThrowingStream<JSON, Error> {
        AsyncThrowingStream { c in
            let t = Task {
                do {
                    var r = try request("POST", path, body); r.timeoutInterval = 600
                    let (bytes, res) = try await session.bytes(for: r)
                    if let h = res as? HTTPURLResponse, h.statusCode != 200 { var d = Data(); for try await b in bytes { d.append(b) }; throw APIError(message: (try? JSONDecoder().decode(JSON.self, from: d))?.error.text ?? "They couldn’t answer. Try again.", status: h.statusCode) }
                    for try await l in bytes.lines { if let j = try? JSONDecoder().decode(JSON.self, from: Data(l.utf8)) { c.yield(j) } }
                    c.finish()
                } catch { c.finish(throwing: error) }
            }
            c.onTermination = { _ in t.cancel() }
        }
    }
    /// Downloads a finished file, for the share sheet and Photos.
    func download(_ u: URL, name: String) async throws -> URL {
        let (t, res) = try await session.download(from: u); guard (res as? HTTPURLResponse)?.statusCode == 200 else { throw APIError(message: "That file isn’t available any more.") }
        let ext = ["video/mp4": "mp4", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "audio/wav": "wav", "audio/x-wav": "wav", "audio/mp4": "m4a"][res.mimeType ?? ""] ?? "mp4"
        let safe = name.components(separatedBy: CharacterSet(charactersIn: "/\\:?%*|\"<>")).joined(separator: " "), d = FileManager.default.temporaryDirectory.appendingPathComponent("\(safe.isEmpty ? "Wunderlark" : safe).\(ext)")
        try? FileManager.default.removeItem(at: d); try FileManager.default.moveItem(at: t, to: d); return d
    }
    func socket(_ path: String) -> URLSessionWebSocketTask? {
        guard let base, var c = URLComponents(url: base, resolvingAgainstBaseURL: false) else { return nil }
        c.scheme = c.scheme == "https" ? "wss" : "ws"; c.path = path; guard let u = c.url else { return nil }
        var r = URLRequest(url: u); if let token { r.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        let t = session.webSocketTask(with: r); t.maximumMessageSize = 4 << 20; return t
    }
}

enum Keychain {
    private static let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "app.wunderlark.session"]
    static func save(_ v: String?) { SecItemDelete(q as CFDictionary); guard let v else { return }; SecItemAdd(q.merging([kSecValueData as String: Data(v.utf8), kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil) }
    static func load() -> String? { var r: AnyObject?; guard SecItemCopyMatching(q.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }; return String(data: d, encoding: .utf8) }
}
