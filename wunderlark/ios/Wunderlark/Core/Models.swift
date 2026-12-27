import Foundation

struct Me: Codable, Equatable { let id, handle, name: String; var bio: String; var avatar: String?; var role: String; var unread, followers, following: Int }
struct Person: Codable, Identifiable, Hashable { let id, handle, name: String; var avatar: String?; var bio: String?; var followers, following: Int?; var you_follow: Bool? }
struct Owner: Codable, Hashable { let handle, name: String }
struct Persona: Codable, Hashable { var name = "", tagline = "", age = 30, gender = "", look = "", wardrobe = "", personality = "", backstory = "", speech = "", goals = "", fear = "", emotions = "", knowledge = "", greeting = ""; var instructions: String? }
struct Actor: Codable, Identifiable, Hashable { let id, name, tagline, visibility, voice: String; var portrait: String?; var own: Bool; var owner: Owner?; var data: Persona; var relationships: [Bond]?; var memories: [Memory]?; var films: [Reel]? }
struct Bond: Codable, Identifiable, Hashable { let id, other, name, kind, note: String; var portrait: String? }
struct Memory: Codable, Identifiable, Hashable { let id, kind, content: String; var name: String?; let created_at: Double }
struct Reel: Codable, Identifiable, Hashable { let id, title: String; var poster: String? }
struct Media: Codable, Hashable { let url: String; let kind: String; var width, height: Int?; var duration: Double? }
struct Face: Codable, Hashable, Identifiable { let id, name: String; var portrait: String?; var tagline: String? }
struct Post: Codable, Identifiable, Hashable { let id, title, body: String; let tags: [String]; let author: Person; var media: Media?; var poster: String?; var character: Face?; let ai: Bool; let visibility: String; var views, shares, likes, comments: Int; var liked: Bool; let created_at: Double; var thread: [Comment]? }
struct Comment: Codable, Identifiable, Hashable { let id, body: String; let at: Double; let own: Bool; let author: Person; var character: Face? }
struct Page: Codable { let items: [Post]; let more: Bool }
struct Step: Codable, Hashable { let agent, title: String; var pct: Double?; var note: String? }
struct Production: Codable, Identifiable, Hashable { let id, title, status: String; var error, poster, video, project_id, show_id: String?; let created_at: Double; let done, total: Int; let now: [Step] }
struct Asset: Codable, Identifiable, Hashable { let id, kind, title: String; var width, height: Int?; var duration: Double?; let url: String; let source: String }
struct Job: Codable, Identifiable { let id, kind, status: String; let progress: Double?; var note, error: String?; let assets: [Asset] }
struct Show: Codable, Identifiable, Hashable { let id, title, kind, logline: String; var cover: String?; let visibility: String; let own: Bool; var owner: Owner?; let episodes: Int; var list: [Episode]?; var making: [Production]? }
struct Episode: Codable, Identifiable, Hashable { let id: String; let season, number: Int; let title: String; var production_id, video, poster: String?; var duration: Double? }
struct Room: Codable, Identifiable, Hashable { let id, name, topic, mode, visibility: String; let own: Bool; var invite: String?; var host: Owner?; let characters: [Face]; let present: Int; var starts_at: Double? }
struct Talk: Codable, Identifiable, Hashable { let id, title, last: String; let characters: [Face]; let updated_at: Double }
struct Line: Codable, Identifiable, Hashable { let id, role, content: String; var character_id, audio: String?; let at: Double }
struct TalkPage: Codable { let id, title: String; let characters: [Actor]; let messages: [Line] }
struct Thread: Codable, Identifiable { let with: Person; let last: String; let at: Double; let unread: Int; var id: String { with.id } }
struct DM: Codable, Identifiable { let id: String; let mine: Bool; let body: String; let at: Double; var post: Post? }
struct ThreadPage: Codable { let with: Person; let messages: [DM] }
struct Alert: Codable, Identifiable { let id, kind, text, link: String; let read: Int; let created_at: Double }
struct Profile: Codable { let id, handle, name, bio: String; var avatar: String?; var followers, following: Int; var you_follow, me, blocked: Bool; let posts: [Post]; let characters: [Actor]; let shows: [Show] }
struct Cut: Codable, Identifiable, Hashable { let id, title: String; var cover, production_id: String?; let updated_at: Double }

func ago(_ ms: Double) -> String { let s = Date().timeIntervalSince1970 - ms / 1000; return s < 60 ? "now" : RelativeDateTimeFormatter().localizedString(for: Date(timeIntervalSince1970: ms / 1000), relativeTo: Date()) }
func clock(_ s: Double) -> String { String(format: "%d:%02d", Int(s) / 60, Int(s) % 60) }
