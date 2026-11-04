// Только веб-версия демо (metro.config.js, platform web): вместо
// react-native-reanimated (365 КБ в сборке) — то же API, что использует
// UI-кит, без анимации, как при «Уменьшить движение»: значение сразу
// конечное, колбэк конца — сразу. Телефон собирается с настоящим Reanimated.
const React = require("react");
const { View, Text } = require("react-native");

function useSharedValue(initial) {
  const [, rerender] = React.useReducer((n) => n + 1, 0);
  const ref = React.useRef(null);
  if (ref.current === null) {
    let current = initial;
    ref.current = {
      get value() {
        return current;
      },
      set value(next) {
        if (next !== current) {
          current = next;
          rerender();
        }
      },
      get: () => current,
      set: (next) => {
        ref.current.value = next;
      },
    };
  }
  return ref.current;
}

const finishLater = (callback) => {
  if (callback) setTimeout(() => callback(true), 0);
};

function withTiming(to, _config, callback) {
  finishLater(callback);
  return to;
}
const withSpring = withTiming;
const withDelay = (_ms, value) => value;
const withRepeat = (value) => value;
const cancelAnimation = () => {};
const useAnimatedStyle = (factory) => factory();
function useAnimatedReaction(prepare, react, deps) {
  const previous = React.useRef(null);
  const next = prepare();
  React.useEffect(() => {
    react(next, previous.current);
    previous.current = next;
  });
  void deps;
}
function useReducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
const Easing = {
  bezier: () => (t) => t,
  linear: (t) => t,
  out: (f) => f,
  in: (f) => f,
  inOut: (f) => f,
};

const Animated = { View, Text, createAnimatedComponent: (C) => C };

module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  useSharedValue,
  withTiming,
  withSpring,
  withDelay,
  withRepeat,
  cancelAnimation,
  useAnimatedStyle,
  useAnimatedReaction,
  useReducedMotion,
  Easing,
  ReduceMotion: { System: "system", Always: "always", Never: "never" },
};
