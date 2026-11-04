// Только веб-версия демо: scheduleOnRN без потока worklets (см. reanimated-web.js).
module.exports = {
  scheduleOnRN: (fn, ...args) => fn(...args),
  runOnJS: (fn) => fn,
};
