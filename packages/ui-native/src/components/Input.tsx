// Input — поле ввода 52 pt (09 §4.1, токены packages/tokens/src/field.ts): радиус 12, край 1 px field-edge (≥ 3:1 к
// фону), при фокусе — 2 px brand, при ошибке — danger. Подпись сверху, подсказка
// или ошибка снизу.
//
// Правила из xtrud (контракт проверяет тест):
//  1. У однострочного TextInput на iOS нет lineHeight — он уходит в
//     maximumLineHeight UITextField, и текст съезжает вниз
//     (facebook/react-native#39145). По центру ставит контейнер. На вебе
//     lineHeight безвреден и нужен.
//  2. Клавиатура в тёмной теме тёмная (`keyboardAppearance`).
//  3. Высота — minHeight: при крупном шрифте поле растёт, а не режет текст;
//     ширина — minWidth 0: в узком ряду поле сжимается, а не вылезает за экран.
//  4. Заливка — fieldColors.fill (surface, редизайн 10.11.2026): белое поле и на
//     холсте, и в белой карточке; край field-edge читается ≥ 3:1.
//  5. Подсказка и ошибка связаны с полем: это его accessibilityHint (суммы
//     словами), а появившуюся ошибку читалка объявляет сразу.

import { field, fieldColors, fontFamily, size, space, typography } from "@rasrochka/tokens";
import { type Ref, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  type StyleProp,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  type TextStyle,
  View,
  type ViewStyle,
} from "react-native";
import { speakable } from "../rasrochka/speech";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { TriangleAlert } from "./icons";

export interface InputProps extends Omit<TextInputProps, "style"> {
  label: string;
  hint?: string;
  error?: string;
  /** Суммы, телефоны, коды: табличные цифры. */
  numeric?: boolean;
  style?: StyleProp<ViewStyle>;
  ref?: Ref<TextInputInstance>;
}

export function Input({
  label,
  hint,
  error,
  numeric = false,
  editable = true,
  onFocus,
  onBlur,
  style,
  ref,
  ...props
}: InputProps) {
  const { colors, scheme, textScale } = useTheme();
  const [focused, setFocused] = useState(false);
  const edge = focused || error ? size.selectedEdge : size.hairline;
  const fontSize = typography.body.fontSize * textScale;
  const readerHint = error ?? hint;

  // Новая ошибка объявляется сразу: человек с читалкой не узнает о ней, пока
  // не вернётся к полю.
  const shownError = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (error && error !== shownError.current) {
      AccessibilityInfo.announceForAccessibility(speakable(error));
    }
    shownError.current = error;
  }, [error]);

  const fieldText: TextStyle = {
    flex: 1,
    minWidth: 0,
    alignSelf: "stretch",
    paddingVertical: 0,
    fontFamily: fontFamily[typography.body.fontWeight],
    fontSize,
    color: colors.ink,
    ...(Platform.OS === "web" ? { lineHeight: fontSize * 1.5 } : {}),
    ...(props.multiline ? { textAlignVertical: "top" as const } : {}),
    ...(numeric ? { fontVariant: ["tabular-nums"] } : {}),
  };

  return (
    <View style={style}>
      <AppText variant="smallStrong" style={{ marginBottom: field.labelGap }}>
        {label}
      </AppText>
      <View
        testID="input-field"
        style={{
          minHeight: props.multiline ? field.textareaMinHeight : size.input,
          borderRadius: field.radius,
          borderCurve: "continuous",
          borderWidth: edge,
          borderColor: error ? colors.danger : focused ? colors.brand : colors.fieldEdge,
          backgroundColor: colors[fieldColors.fill],
          paddingHorizontal: field.paddingX - edge,
          ...(props.multiline ? { paddingVertical: space.md - edge } : {}),
          flexDirection: "row",
          alignItems: props.multiline ? "flex-start" : "center",
          opacity: editable ? 1 : 0.4,
        }}
      >
        <TextInput
          ref={ref}
          editable={editable}
          aria-label={label}
          accessibilityHint={readerHint ? speakable(readerHint) : undefined}
          placeholderTextColor={colors.mute}
          selectionColor={colors.brand}
          cursorColor={colors.brand}
          keyboardAppearance={scheme}
          clearButtonMode={props.secureTextEntry ? "never" : "while-editing"}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={fieldText}
        />
      </View>
      {error ? (
        // Читалка слышит ошибку в подсказке поля и в объявлении — здесь не дублируем.
        <View
          aria-hidden
          style={{ flexDirection: "row", alignItems: "center", gap: space.xs, marginTop: space.sm }}
        >
          <Icon icon={TriangleAlert} tone="danger" size={size.iconSmall} />
          <AppText variant="small" tone="dangerInk" style={{ flexShrink: 1 }}>
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText
          aria-hidden
          variant="small"
          tone="mute"
          numeric={numeric}
          style={{ marginTop: space.sm }}
        >
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

/** Многострочное поле: та же рамка, от трёх строк (field.textareaMinHeight). */
export function TextArea(props: Omit<InputProps, "multiline">) {
  return <Input {...props} multiline />;
}
