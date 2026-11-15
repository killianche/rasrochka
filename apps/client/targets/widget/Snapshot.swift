// Снимок, который приложение пишет в App Group (D-138,
// apps/client/src/widget/snapshot.ts), и что из него рисовать в данный момент.
// Виджет в сеть не ходит: всё, что он знает, — этот снимок. Суммы в снимке нет,
// если покупатель выключил «Показывать суммы» (D-133).
import Foundation

struct WidgetSnapshot: Codable {
  struct Texts: Codable {
    let date: String?
    let amount: String?
    let store: String?
    let installments: String
    let inline: String
  }

  let v: Int
  let kind: String
  let date: String?
  let amountKop: Int?
  let store: String?
  let stores: Int
  let installments: Int
  let late: Bool
  let url: String
  let text: Texts
  let updatedAt: String
}

enum SnapshotStore {
  /// nil — не вошёл, вышел, снимок сломан или другой версии.
  static func load() -> WidgetSnapshot? {
    guard
      let json = UserDefaults(suiteName: WidgetIds.appGroup)?.string(forKey: WidgetIds.storageKey),
      let data = json.data(using: .utf8),
      let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data),
      snapshot.v == 1
    else { return nil }
    return snapshot
  }
}

/// Когда ближайший срок относительно «сейчас».
enum Moment {
  case future
  case today
  /// Срок прошёл, льготные дни (так было при записи снимка).
  case late
  /// Срок прошёл, свежего снимка нет: могли уже заплатить — просим обновить.
  case stale
}

enum WidgetState {
  case signedOut
  case empty(WidgetSnapshot)
  case next(Moment, WidgetSnapshot)
  case overdue(WidgetSnapshot)
}

/// Бизнес-день (BUSINESS_TIME.timeZone): «сегодня» — как у магазинов и сервера.
enum BusinessDay {
  static var calendar: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: WidgetIds.timeZone) ?? .current
    return calendar
  }

  /// «YYYY-MM-DD» момента.
  static func key(_ date: Date) -> String {
    let c = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
  }

  /// Начало дня «YYYY-MM-DD» в бизнес-поясе.
  static func start(of day: String) -> Date? {
    let parts = day.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
  }

  static func nextMidnight(after date: Date) -> Date {
    let start = calendar.startOfDay(for: date)
    return calendar.date(byAdding: .day, value: 1, to: start) ?? date.addingTimeInterval(86_400)
  }
}

let writtenAt: ISO8601DateFormatter = {
  let formatter = ISO8601DateFormatter()
  formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
  return formatter
}()

/// Снимок старше WidgetIds.staleAfterHours (или без времени записи).
func isOld(_ snapshot: WidgetSnapshot, at date: Date) -> Bool {
  guard let written = writtenAt.date(from: snapshot.updatedAt) else { return true }
  return date.timeIntervalSince(written) > WidgetIds.staleAfterHours * 3600
}

func widgetState(_ snapshot: WidgetSnapshot?, at date: Date) -> WidgetState {
  guard let snapshot else { return .signedOut }
  switch snapshot.kind {
  case "overdue":
    // Давно не открывали: долг могли погасить в магазине — без суммы.
    return isOld(snapshot, at: date) ? .next(.stale, snapshot) : .overdue(snapshot)
  case "next":
    guard let due = snapshot.date else { return .empty(snapshot) }
    let today = BusinessDay.key(date)
    // Даты «YYYY-MM-DD» сравниваются строкой.
    if due == today { return .next(.today, snapshot) }
    if due > today { return .next(.future, snapshot) }
    return .next(snapshot.late && !isOld(snapshot, at: date) ? .late : .stale, snapshot)
  default:
    return .empty(snapshot)
  }
}

/// Только ссылки своей схемы; иначе — «Рассрочки».
func safeURL(_ raw: String?) -> URL {
  let fallback = URL(string: "\(WidgetIds.scheme)://installments")!
  guard let raw, raw.hasPrefix("\(WidgetIds.scheme)://"), let url = URL(string: raw) else {
    return fallback
  }
  return url
}
