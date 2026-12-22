// Use the text-recognition model that ships INSIDE the app (works with no internet, ever).
// The default expo-text-extractor build uses the Google Play services version, which
// downloads its model on first use and fails offline ("Waiting for the text optional module").
// Both versions expose the same public classes, so the Play services wrapper stays (it holds the API
// classes the bundled model needs); only the model itself is added.
//
// Release builds shrink the code (R8). ML Kit finds its own parts by name at start-up, so without the
// keep rules below a release build cannot read any photo ("NoSuchMethodException ...Registrar.<init>").
const { withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARK = '// myshop: bundled ML Kit text model';
const RULES_MARK = '# myshop: keep ML Kit (found by name at start-up)';
const RULES = `
${RULES_MARK}
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_** { *; }
-keep class * implements com.google.firebase.components.ComponentRegistrar { *; }
-dontwarn com.google.mlkit.**
`;

module.exports = function withBundledTextModel(config) {
  config = withAppBuildGradle(config, (c) => {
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
  return withDangerousMod(config, ['android', (c) => {
    const file = path.join(c.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!cur.includes(RULES_MARK)) fs.writeFileSync(file, cur + RULES);
    return c;
  }]);
};
