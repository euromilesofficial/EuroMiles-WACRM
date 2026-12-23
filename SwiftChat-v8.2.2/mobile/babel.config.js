// babel-preset-expo wires up the Reanimated/worklets plugin automatically.
module.exports = function (api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'] };
};
