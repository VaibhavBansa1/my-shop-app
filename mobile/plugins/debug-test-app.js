// The debug (developer) build installs NEXT TO the real app instead of over it:
// its own app id (…myshop.test), its own name "My Shop Test", and so its own data.
// The release build is not changed.
const { withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARK = '// myshop: debug build installs next to the real app';

module.exports = function withDebugTestApp(config) {
  config = withAppBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes(MARK)) {
      c.modResults.contents = c.modResults.contents.replace(
        /(buildTypes\s*\{\s*debug\s*\{)/,
        `$1\n            ${MARK}\n            applicationIdSuffix '.test'`
      );
    }
    return c;
  });
  return withDangerousMod(config, ['android', (c) => {
    const dir = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'debug', 'res', 'values');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'strings.xml'),
      '<resources>\n    <string name="app_name">My Shop Test</string>\n</resources>\n'
    );
    return c;
  }]);
};
