// Нативная часть виджета приложения покупателя (D-138):
//  • write — снимок JSON в UserDefaults App Group и перерисовка виджетов;
//  • activitySync — Live Activity «Платёж сегодня», запуск самим приложением
//    на переднем плане (без push-to-start и ключей APNs).
// Ничего не выбрасывает в JS: виджет — не главное, ошибка не должна ломать экран.
import ActivityKit
import ExpoModulesCore
import Foundation
import WidgetKit

public class RasrochkaWidgetModule: Module {
  /// Ключ последней запущенной активности (UserDefaults приложения): её нет
  /// среди идущих — значит, покупатель смахнул; в тот же день снова не показываем.
  private static let startedKey = "rasrochka.paymentDay.started"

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

    // Один вызов вместо «конец» + «старт»: иначе отложенный конец мог закрыть
    // только что запущенную активность.
    AsyncFunction("activitySync") { (key: String?, contentJson: String?, timeZone: String) async in
      guard #available(iOS 17.0, *) else { return }
      let defaults = UserDefaults.standard
      let all = Activity<PaymentDayAttributes>.activities
      for activity in all where activity.attributes.key != key {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
      guard let key, let contentJson, let state = RasrochkaWidgetModule.decode(contentJson) else {
        defaults.removeObject(forKey: RasrochkaWidgetModule.startedKey)
        return
      }
      let content = ActivityContent(
        state: state,
        staleDate: RasrochkaWidgetModule.endOfDay(in: timeZone)
      )
      let running = all.first {
        $0.attributes.key == key && ($0.activityState == .active || $0.activityState == .stale)
      }
      if let running {
        await running.update(content)
        return
      }
      if defaults.string(forKey: RasrochkaWidgetModule.startedKey) == key { return }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
      if (try? Activity.request(
        attributes: PaymentDayAttributes(key: key),
        content: content,
        pushType: nil
      )) != nil {
        defaults.set(key, forKey: RasrochkaWidgetModule.startedKey)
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
