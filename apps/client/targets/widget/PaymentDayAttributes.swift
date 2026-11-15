// Live Activity «Платёж сегодня» (D-138). ОДИНАКОВЫЙ файл лежит в
// apps/client/targets/widget/PaymentDayAttributes.swift: ActivityKit находит
// вид активности по имени типа. Совпадение копий проверяет test/widget.test.ts.
import ActivityKit
import Foundation

@available(iOS 16.1, *)
public struct PaymentDayAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    /// «Платёж сегодня».
    public var title: String
    /// Магазин или «2 магазина»; nil — без подписи.
    public var store: String?
    /// «7 100 ₽»; nil — «Показывать суммы» выключено (D-133).
    public var amount: String?
    /// YYYY-MM-DD.
    public var date: String
    /// Ссылка на договор или «Рассрочки».
    public var url: String
  }

  /// Договор (или «несколько») и дата: другой ключ — другая активность.
  public var key: String
}
