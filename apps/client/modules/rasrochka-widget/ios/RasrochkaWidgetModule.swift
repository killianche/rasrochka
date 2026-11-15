// Нативная часть виджета приложения покупателя (D-138):
//  • write — снимок JSON в UserDefaults App Group и перерисовка виджетов;
//  • activity* — Live Activity «Платёж сегодня», запуск самим приложением на
//    переднем плане (без push-to-start и ключей APNs).
// Ничего не выбрасывает в JS: виджет — не главное, ошибка не должна ломать экран.
import ActivityKit
import ExpoModulesCore
import Foundation
import WidgetKit

public class RasrochkaWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RasrochkaWidget")

    Function("write") { (group: String, key: String, json: String?) in
      guard let defaults = UserDefaults(suiteName: group) else { return }
      if let json = json {
        defaults.set(json, forKey: key)
      } else {
        defaults.removeObject(forKey: key)
      }
      WidgetCenter.shared.reloadAllTimelines()
    }

    Function("activityCurrent") { () -> String? in
      guard #available(iOS 17.0, *) else { return nil }
      return Activity<PaymentDayAttributes>.activities
        .first { $0.activityState == .active || $0.activityState == .stale }?
        .attributes.key
    }

    Function("activityStart") { (key: String, contentJson: String, timeZone: String) in
      guard #available(iOS 17.0, *) else { return }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
      guard let state = Self.decode(contentJson) else { return }
      let content = ActivityContent(state: state, staleDate: Self.endOfDay(in: timeZone))
      _ = try? Activity.request(
        attributes: PaymentDayAttributes(key: key),
        content: content,
        pushType: nil
      )
    }

    Function("activityUpdate") { (contentJson: String, timeZone: String) in
      guard #available(iOS 17.0, *) else { return }
      guard let state = Self.decode(contentJson) else { return }
      let content = ActivityContent(state: state, staleDate: Self.endOfDay(in: timeZone))
      for activity in Activity<PaymentDayAttributes>.activities {
        Task { await activity.update(content) }
      }
    }

    // Список берём сразу: активность, запущенная следом (новый ключ), не попадёт под конец.
    AsyncFunction("activityEnd") { () async in
      guard #available(iOS 17.0, *) else { return }
      let current = Activity<PaymentDayAttributes>.activities
      for activity in current {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
    }
  }

  @available(iOS 16.1, *)
  private static func decode(_ json: String) -> PaymentDayAttributes.ContentState? {
    guard let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(PaymentDayAttributes.ContentState.self, from: data)
  }

  /// Конец бизнес-дня (полночь по поясу магазинов, BUSINESS_TIME из JS): дальше активность устарела.
  private static func endOfDay(in timeZone: String) -> Date {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: timeZone) ?? .current
    let start = calendar.startOfDay(for: Date())
    return calendar.date(byAdding: .day, value: 1, to: start) ?? Date().addingTimeInterval(86_400)
  }
}
