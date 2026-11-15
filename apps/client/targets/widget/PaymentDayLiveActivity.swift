// Live Activity «Платёж сегодня» (D-138): запускает и заканчивает приложение
// (modules/rasrochka-widget), push-to-start нет. Экран блокировки и Dynamic
// Island. Сумма — только если приложение её передало («Показывать суммы»,
// D-133), и скрыта, пока телефон заблокирован (.privacySensitive).
import ActivityKit
import SwiftUI
import WidgetKit

struct PaymentDayLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PaymentDayAttributes.self) { context in
      PaymentDayLockView(state: context.state)
        .padding(Metrics.pad)
        .activityBackgroundTint(Tok.canvas)
        .activitySystemActionForegroundColor(Tok.ink)
        .widgetURL(safeURL(context.state.url))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text(context.state.title)
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(Tok.materialInk)
            .lineLimit(1)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let amount = context.state.amount {
            Text(amount)
              .font(.system(size: 17, weight: .bold))
              .foregroundStyle(Tok.materialInk)
              .lineLimit(1)
              .privacySensitive()
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          if let store = context.state.store {
            Text(store)
              .font(.system(size: 13))
              .foregroundStyle(Tok.materialInkSecondary)
              .lineLimit(1)
          }
        }
      } compactLeading: {
        Image(systemName: "calendar").foregroundStyle(Tok.materialInk)
      } compactTrailing: {
        if let amount = context.state.amount {
          Text(amount)
            .font(.system(size: 13, weight: .semibold))
            .foregroundStyle(Tok.materialInk)
            .lineLimit(1)
            .privacySensitive()
        } else {
          Image(systemName: "rublesign").foregroundStyle(Tok.materialInk)
        }
      } minimal: {
        Image(systemName: "calendar").foregroundStyle(Tok.materialInk)
      }
      .widgetURL(safeURL(context.state.url))
    }
  }
}

struct PaymentDayLockView: View {
  let state: PaymentDayAttributes.ContentState

  var body: some View {
    HStack(alignment: .center, spacing: Metrics.pad) {
      VStack(alignment: .leading, spacing: Metrics.gap) {
        Caption(text: state.title, danger: false)
        if let store = state.store {
          Text(store)
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(Tok.ink)
            .lineLimit(1)
        }
      }
      Spacer(minLength: 0)
      if let amount = state.amount {
        Text(amount)
          .font(.system(size: 26, weight: .bold))
          .foregroundStyle(Tok.ink)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .privacySensitive()
      } else {
        Text(L10n.amountHidden)
          .font(.system(size: 15, weight: .semibold))
          .foregroundStyle(Tok.mute)
      }
    }
  }
}
