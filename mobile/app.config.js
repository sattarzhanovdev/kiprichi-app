module.exports = ({ config }) => {
  if (process.env.KIRPICHI_IOS_PERSONAL_TEAM !== '1') return config;

  return {
    ...config,
    plugins: [...(config.plugins ?? []), './plugins/with-ios-personal-team'],
  };
};
