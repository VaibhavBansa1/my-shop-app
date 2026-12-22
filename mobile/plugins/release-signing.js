// Sign RELEASE builds with the owner's own key instead of the shared debug key.
//
// Why: Android only installs an update over an app when both are signed with the SAME key. A release build
// signed with the debug key would force an uninstall (which deletes the books on the phone) the day the key
// changes. The key and its password are never in this repository: the build reads a small properties file
// whose path is given in the environment variable MYSHOP_KEYSTORE_PROPERTIES
// (storeFile, storePassword, keyAlias, keyPassword). Without it the build falls back to the debug key
// (fine for a developer build, NOT for an app given to someone else; check with `apksigner verify --print-certs`).
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// myshop: release signing from MYSHOP_KEYSTORE_PROPERTIES';

function transform(src) {
  if (src.includes(MARK)) return src;
  // 1. a release signing config, filled in only when the properties file is given
  src = src.replace(/(signingConfigs\s*\{)/, `$1
        ${MARK}
        release {
            def propsPath = System.getenv('MYSHOP_KEYSTORE_PROPERTIES')
            if (propsPath && new File(propsPath).exists()) {
                def p = new Properties()
                new File(propsPath).withInputStream { p.load(it) }
                storeFile file(p.getProperty('storeFile'))
                storePassword p.getProperty('storePassword')
                keyAlias p.getProperty('keyAlias')
                keyPassword p.getProperty('keyPassword')
            }
        }`);
  // 2. the release build type uses it when present
  src = src.replace(/(release\s*\{[^}]*?)signingConfig signingConfigs\.debug/, (m, head) =>
    `${head}signingConfig (System.getenv('MYSHOP_KEYSTORE_PROPERTIES') ? signingConfigs.release : signingConfigs.debug)`);
  return src;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => { c.modResults.contents = transform(c.modResults.contents); return c; });
};
module.exports.transform = transform;
