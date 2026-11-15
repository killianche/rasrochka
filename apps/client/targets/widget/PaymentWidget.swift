// Виджет «Ближайший платёж» (D-138): «Домой» — малый и средний; экран
// блокировки — прямоугольник, кружок, строка. Вид «Строгий» (D-127): белый
// холст, волосок, подпись капителью, крупная сумма; цвета и строки —
// Generated.swift. Сумма — только если она есть в снимке («Показывать суммы»,
// D-133) и скрыта, пока телефон заблокирован (.privacySensitive).
import SwiftUI
import WidgetKit

@main
struct RasrochkaWidgets: WidgetBundle {
  var body: some Widget {
    PaymentWidget()
    PaymentDayLiveActivity()
  }
}

struct PaymentEntry: TimelineEntry {
  let date: Date
  let snapshot: WidgetSnapshot?
}

struct PaymentProvider: TimelineProvider {
  func placeholder(in context: Context) -> PaymentEntry {
    PaymentEntry(date: Date(), snapshot: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (PaymentEntry) -> Void) {
    completion(PaymentEntry(date: Date(), snapshot: SnapshotStore.load()))
  }

  /// Записи на «сейчас», ближайшую полночь и полночь дня срока: «Сегодня»
  /// появляется и уходит без приложения. Новый снимок — reloadAllTimelines из приложения.
  func getTimeline(in context: Context, completion: @escaping (Timeline<PaymentEntry>) -> Void) {
    let now = Date()
    let snapshot = SnapshotStore.load()
    var dates = [now, BusinessDay.nextMidnight(after: now)]
    if let due = snapshot?.date, let start = BusinessDay.start(of: due), start > now {
      dates.append(start)
      dates.append(BusinessDay.nextMidnight(after: start))
    }
    // Снимок устаревает (isOld) — перерисовать без суммы в этот момент.
    if let snapshot, let written = writtenAt.date(from: snapshot.updatedAt) {
      let staleAt = written.addingTimeInterval(WidgetIds.staleAfterHours * 3600 + 1)
      if staleAt > now { dates.append(staleAt) }
    }
    let entries = Array(Set(dates)).sorted().map { PaymentEntry(date: $0, snapshot: snapshot) }
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

struct PaymentWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: WidgetIds.kind, provider: PaymentProvider()) { entry in
      PaymentWidgetView(entry: entry)
    }
    .configurationDisplayName(L10n.name)
    .description(L10n.about)
    .supportedFamilies([
      .systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline,
    ])
  }
}

// MARK: - Что показать

/// Подписи и тон для состояния — одно место для всех размеров.
struct Face {
  let label: String
  let amount: String?
  let showsAmountSlot: Bool
  let line: String?
  let store: String?
  let footnote: String?
  let inline: String
  let danger: Bool
  let url: URL

  init(_ state: WidgetState) {
    switch state {
    case .signedOut:
      label = L10n.signedOutTitle
      amount = nil
      showsAmountSlot = false
      line = L10n.signedOutText
      store = nil
      footnote = nil
      inline = L10n.signedOutText
      danger = false
      url = safeURL(nil)
    case let .empty(s):
      label = L10n.noneTitle
      amount = nil
      showsAmountSlot = false
      line = L10n.noneText
      store = nil
      footnote = s.installments > 0 ? s.text.installments : nil
      inline = L10n.noneTitle
      danger = false
      url = safeURL(s.url)
    case let .overdue(s):
      label = L10n.dueNow
      amount = s.text.amount
      showsAmountSlot = true
      line = s.text.date
      store = s.text.store
      footnote = s.text.installments
      inline = s.text.inline
      danger = true
      url = safeURL(s.url)
    case let .next(moment, s):
      switch moment {
      case .today: label = L10n.today
      case .future, .late: label = L10n.next
      case .stale: label = L10n.stale
      }
      // Устаревший снимок: суммы не показываем — платёж, возможно, уже внесён.
      amount = moment == .stale ? nil : s.text.amount
      showsAmountSlot = moment != .stale
      line = s.text.date
      store = s.text.store
      footnote = s.text.installments
      inline = s.text.inline
      danger = false
      url = safeURL(s.url)
    }
  }
}

struct PaymentWidgetView: View {
  let entry: PaymentEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    let face = Face(widgetState(entry.snapshot, at: entry.date))
    content(face)
      .widgetURL(face.url)
  }

  @ViewBuilder
  private func content(_ face: Face) -> some View {
    switch family {
    case .systemMedium:
      MediumView(face: face).containerBackground(Tok.canvas, for: .widget)
    case .accessoryRectangular:
      RectangularView(face: face).containerBackground(.clear, for: .widget)
    case .accessoryCircular:
      CircularView(face: face, date: entry.snapshot?.date)
        .containerBackground(for: .widget) { AccessoryWidgetBackground() }
    case .accessoryInline:
      Text(face.inline).containerBackground(.clear, for: .widget)
    default:
      SmallView(face: face).containerBackground(Tok.canvas, for: .widget)
    }
  }
}

// MARK: - Части

/// Подпись капителью (`label` токенов: 13, 600, разрядка).
struct Caption: View {
  let text: String
  let danger: Bool
  var body: some View {
    Text(text)
      .font(.system(size: 13, weight: .semibold))
      .tracking(1.04)
      .textCase(.uppercase)
      .foregroundStyle(danger ? Tok.dangerInk : Tok.mute)
      .lineLimit(1)
  }
}

/// Главная сумма или «Сумма скрыта».
struct AmountText: View {
  let face: Face
  let size: CGFloat
  var body: some View {
    if let amount = face.amount {
      Text(amount)
        .font(.system(size: size, weight: .bold))
        .foregroundStyle(face.danger ? Tok.dangerInk : Tok.ink)
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .privacySensitive()
    } else if face.showsAmountSlot {
      Text(L10n.amountHidden)
        .font(.system(size: 15, weight: .semibold))
        .foregroundStyle(Tok.mute)
        .lineLimit(1)
    }
  }
}

struct SmallView: View {
  let face: Face
  var body: some View {
    VStack(alignment: .leading, spacing: Metrics.gap) {
      Caption(text: face.label, danger: face.danger)
      Spacer(minLength: 0)
      AmountText(face: face, size: 26)
      if let line = face.line {
        Text(line)
          .font(.system(size: 14, weight: .semibold))
          .foregroundStyle(Tok.ink)
          .lineLimit(2)
      }
      if let store = face.store {
        Text(store).font(.system(size: 13)).foregroundStyle(Tok.mute).lineLimit(1)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

struct MediumView: View {
  let face: Face
  var body: some View {
    HStack(alignment: .top, spacing: Metrics.pad) {
      VStack(alignment: .leading, spacing: Metrics.gap) {
        Caption(text: face.label, danger: face.danger)
        Spacer(minLength: 0)
        AmountText(face: face, size: 32)
        if let line = face.line {
          Text(line)
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(Tok.ink)
            .lineLimit(1)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      // Волосок вместо тени («Строгий»).
      Rectangle().fill(Tok.line).frame(width: 1)
      VStack(alignment: .leading, spacing: Metrics.gap) {
        if let store = face.store {
          Text(store)
            .font(.system(size: 14, weight: .semibold))
            .foregroundStyle(Tok.ink)
            .lineLimit(2)
        }
        Spacer(minLength: 0)
        if let footnote = face.footnote {
          Text(footnote).font(.system(size: 13)).foregroundStyle(Tok.mute).lineLimit(1)
        }
      }
      .frame(maxWidth: 120, maxHeight: .infinity, alignment: .leading)
    }
  }
}

/// Экран блокировки: монохром системы; сумма — только из снимка и под privacySensitive.
struct RectangularView: View {
  let face: Face
  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(face.label).font(.system(size: 13, weight: .semibold)).textCase(.uppercase).lineLimit(1)
      if let amount = face.amount {
        Text(amount).font(.system(size: 17, weight: .bold)).lineLimit(1).privacySensitive()
      }
      if let line = face.line {
        Text(line).font(.system(size: 13)).lineLimit(1)
      }
      if let store = face.store {
        Text(store).font(.system(size: 13)).foregroundStyle(.secondary).lineLimit(1)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Кружок: число и месяц срока; просрочка — знак, всё оплачено — галочка. Без суммы.
struct CircularView: View {
  let face: Face
  let date: String?

  var body: some View {
    if face.danger {
      Image(systemName: "exclamationmark")
        .font(.system(size: 22, weight: .bold))
    } else if let date, let start = BusinessDay.start(of: date) {
      VStack(spacing: 0) {
        Text(Self.format("d", start)).font(.system(size: 20, weight: .bold))
        Text(Self.format("LLL", start)).font(.system(size: 11, weight: .semibold))
      }
    } else {
      Image(systemName: "checkmark").font(.system(size: 20, weight: .semibold))
    }
  }

  private static func format(_ pattern: String, _ date: Date) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "ru_RU")
    formatter.timeZone = BusinessDay.calendar.timeZone
    formatter.dateFormat = pattern
    return formatter.string(from: date)
  }
}
