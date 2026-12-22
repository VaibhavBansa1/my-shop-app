// Use the text-recognition model that ships INSIDE the app (works with no internet, ever).
// The default expo-text-extractor build uses the Google Play services version, which
// downloads its model on first use and fails offline ("Waiting for the text optional module").
// Both versions expose the same public classes, so only the Play services wrapper is excluded;
// the shared '-common' helper stays because the bundled model depends on it.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// myshop: bundled ML Kit text model';

module.exports = function withBundledTextModel(config) {
  return withAppBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes(MARK)) {
      c.modResults.contents += `
${MARK}
dependencies {
    implementation 'com.google.mlkit:text-recognition:16.0.1'
}
`;
    }
    return c;
  });
};