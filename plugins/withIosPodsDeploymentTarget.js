// Also patches fmt 11.0.2 (React Native's pinned version) so Xcode 26.4+
// can compile it; see the comment in the Podfile snippet.
//
// Xcode 26 only builds pod targets with an iOS deployment target of 15.0 or
// higher. Several pods (GoogleSignIn, AppAuth, RNSVG, AsyncStorage resources,
// react-native-maps privacy bundles, ...) still declare 9.0 - 12.4, which made
// the EAS build of 1.0.12 fail. Raise every pod target to the app's target.
const fs = require('fs');
const path = require('path');
const {withDangerousMod} = require('@expo/config-plugins');

const MARKER = '# pi: raise pod deployment targets';

function snippet(target) {
  return `
    ${MARKER}
    installer.pods_project.targets.each do |pod_target|
      pod_target.build_configurations.each do |build_config|
        current = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current.nil? || current.to_f < ${target}
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${target}'
        end
      end
    end

    # pi: Xcode 26.4+ clang rejects fmt 11.0.2's consteval format strings
    # ("call to consteval function ... is not a constant expression").
    # fmt already turns consteval off for old Apple clang; extend that to all
    # Apple clang versions (same fix as react-native-macos PR 2961, fmt 4740).
    Dir.glob(File.join(installer.sandbox.root.to_s, '**', 'fmt', 'base.h')).each do |fmt_base|
      text = File.read(fmt_base)
      patched = text.gsub(
        'defined(__apple_build_version__) && __apple_build_version__ < 14000029L',
        'defined(__apple_build_version__)'
      )
      next if patched == text
      File.chmod(0644, fmt_base) rescue nil
      File.write(fmt_base, patched)
      Pod::UI.puts "[pi] fmt consteval disabled for Apple clang: #{fmt_base}"
    end
`;
}

module.exports = function withIosPodsDeploymentTarget(config, props = {}) {
  const target = String(props.deploymentTarget || '15.1');
  return withDangerousMod(config, [
    'ios',
    async c => {
      const podfile = path.join(c.modRequest.platformProjectRoot, 'Podfile');
      let contents = fs.readFileSync(podfile, 'utf8');
      if (!contents.includes(MARKER)) {
        // After react_native_post_install, so nothing resets it afterwards.
        const afterRn = /react_native_post_install\([\s\S]*?\n\s*\)\n/;
        const start = /post_install do \|installer\|\n/;
        if (afterRn.test(contents)) {
          contents = contents.replace(afterRn, m => m + snippet(target));
        } else if (start.test(contents)) {
          contents = contents.replace(start, m => m + snippet(target));
        } else {
          throw new Error('withIosPodsDeploymentTarget: no post_install block in Podfile');
        }
        fs.writeFileSync(podfile, contents);
      }
      return c;
    },
  ]);
};
