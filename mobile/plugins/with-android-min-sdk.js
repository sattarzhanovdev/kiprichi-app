const { withProjectBuildGradle } = require('expo/config-plugins');

module.exports = (config) =>
  withProjectBuildGradle(config, (result) => {
    // Yandex MapKit 4.45 requires Android API 26.
    const minimum = 'ext.minSdkVersion = 26';
    const rootPlugin = 'apply plugin: "expo-root-project"';
    const { contents } = result.modResults;
    if (!contents.includes(rootPlugin)) {
      throw new Error('Expo root Gradle plugin was not found');
    }
    if (!contents.includes(minimum)) {
      result.modResults.contents = contents.replace(rootPlugin, minimum + '\n' + rootPlugin);
    }
    return result;
  });
