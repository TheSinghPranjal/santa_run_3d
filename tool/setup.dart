// One-time project setup. Run from the project folder:
//
//   dart tool/setup.dart
//
// It asks your own Flutter to create the android/ and ios/ folders (so they
// always match your version), then applies this game's settings to them:
// portrait only, app name, icons, Android 7+, iOS 15+. Safe to run again.
import 'dart:io';

const appName = 'Santa Skate 3D';
const org = String.fromEnvironment('ORG', defaultValue: 'com.the_lazy_bear_club');

Future<void> main(List<String> args) async {
  final skipCreate = args.contains('--patch-only');
  if (!File('pubspec.yaml').existsSync()) {
    stderr.writeln('Run this from the santa_run_3d folder.');
    exit(1);
  }
  if (!skipCreate) {
    await _run('flutter', ['create', '--platforms=android,ios', '--org', org, '--project-name', 'santa_run_3d', '.']);
    // `flutter create` adds a sample test that does not belong to this app.
    final sample = File('test/widget_test.dart');
    if (sample.existsSync() && sample.readAsStringSync().contains('MyApp')) sample.deleteSync();
  }
  patchAndroid();
  patchIos();
  if (!skipCreate) await _run('flutter', ['pub', 'get']);
  stdout.writeln('\nReady. Plug in a phone and run:  flutter run --release');
}

Future<void> _run(String exe, List<String> args) async {
  stdout.writeln('> $exe ${args.join(' ')}');
  final p = await Process.start(exe, args, mode: ProcessStartMode.inheritStdio, runInShell: true);
  final code = await p.exitCode;
  if (code != 0) exit(code);
}

void _edit(String path, String Function(String) change) {
  final f = File(path);
  if (!f.existsSync()) {
    stdout.writeln('  skipped $path (not found)');
    return;
  }
  final before = f.readAsStringSync(), after = change(before);
  if (after != before) f.writeAsStringSync(after);
  stdout.writeln('  ${after == before ? 'already set' : 'updated'}: $path');
}

void patchAndroid() {
  _edit('android/app/src/main/AndroidManifest.xml', (s) {
    s = s.replaceFirst(RegExp('android:label="[^"]*"'), 'android:label="$appName"');
    if (!s.contains('android:screenOrientation')) {
      s = s.replaceFirst('android:launchMode="singleTop"', 'android:launchMode="singleTop"\n            android:screenOrientation="portrait"');
    }
    if (!s.contains('android:appCategory')) s = s.replaceFirst('<application', '<application\n        android:appCategory="game"');
    // WebGL 2 is what the 3D engine draws with.
    if (!s.contains('android:glEsVersion')) s = s.replaceFirst('<application', '<uses-feature android:glEsVersion="0x00030000" android:required="true"/>\n    <application');
    return s;
  });
  _edit('android/app/build.gradle.kts', (s) => s.replaceFirst('minSdk = flutter.minSdkVersion', 'minSdk = maxOf(24, flutter.minSdkVersion)'));
  _edit('android/app/build.gradle', (s) => s.replaceFirst(RegExp(r'minSdk(Version)? *=? *flutter\.minSdkVersion'), 'minSdk = Math.max(24, flutter.minSdkVersion)'));
  _copyIcons('tool/icons/android', 'android/app/src/main/res');
}

void patchIos() {
  _edit('ios/Runner/Info.plist', (s) {
    s = s.replaceFirst(RegExp(r'<key>CFBundleDisplayName</key>\s*<string>[^<]*</string>'), '<key>CFBundleDisplayName</key>\n\t<string>$appName</string>');
    s = s.replaceFirst(
      RegExp(r'<key>UISupportedInterfaceOrientations</key>\s*<array>.*?</array>', dotAll: true),
      '<key>UISupportedInterfaceOrientations</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>',
    );
    if (!s.contains('NSMotionUsageDescription')) {
      s = s.replaceFirst(RegExp(r'</dict>\s*</plist>'), '\t<key>NSMotionUsageDescription</key>\n\t<string>Tilt steering uses the motion sensor.</string>\n\t<key>UIRequiresFullScreen</key>\n\t<true/>\n</dict>\n</plist>');
    }
    return s;
  });
  _edit('ios/Runner.xcodeproj/project.pbxproj', (s) => s.replaceAllMapped(RegExp(r'IPHONEOS_DEPLOYMENT_TARGET = (\d+)\.(\d+);'), (m) => int.parse(m[1]!) < 15 ? 'IPHONEOS_DEPLOYMENT_TARGET = 15.0;' : m[0]!));
  _edit('ios/Podfile', (s) => s.replaceFirst(RegExp(r"#? *platform :ios, '1[0-4]\.0'"), "platform :ios, '15.0'"));
  _copyIcons('tool/icons/ios', 'ios/Runner/Assets.xcassets/AppIcon.appiconset');
}

void _copyIcons(String from, String to) {
  final src = Directory(from);
  if (!src.existsSync() || !Directory(to).existsSync()) return;
  var n = 0;
  for (final f in src.listSync(recursive: true).whereType<File>()) {
    final rel = f.path.substring(src.path.length + 1), out = File('$to/$rel');
    out.parent.createSync(recursive: true);
    f.copySync(out.path);
    n++;
  }
  stdout.writeln('  icons: $n files');
}
