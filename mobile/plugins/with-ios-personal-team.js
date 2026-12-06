const fs = require('node:fs');
const { IOSConfig, withFinalizedMod } = require('expo/config-plugins');
const plist = require('@expo/plist').default;

module.exports = (config) =>
  withFinalizedMod(config, ['ios', async (result) => {
    const file = IOSConfig.Entitlements.getEntitlementsPath(result.modRequest.projectRoot);
    if (file) {
      const entitlements = plist.parse(fs.readFileSync(file, 'utf8'));
      delete entitlements['aps-environment'];
      fs.writeFileSync(file, plist.build(entitlements));
    }
    return result;
  }]);
