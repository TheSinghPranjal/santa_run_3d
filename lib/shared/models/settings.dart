import 'package:flutter/foundation.dart';

enum ControlMode { finger, tilt }

enum GraphicsQuality { auto, low, medium, high }

/// Everything on the Settings screen.
@immutable
class GameSettings {
  const GameSettings({
    this.music = true,
    this.sfx = true,
    this.musicVolume = .55,
    this.sfxVolume = .9,
    this.haptics = true,
    this.controls = ControlMode.finger,
    this.fingerSensitivity = 1,
    this.tiltSensitivity = 1,
    this.tiltDeadZone = .06,
    this.invertTilt = false,
    this.neutralTilt = 0,
    this.quality = GraphicsQuality.auto,
    this.cameraDistance = 6.7,
  });

  final bool music;
  final bool sfx;
  final double musicVolume;
  final double sfxVolume;
  final bool haptics;
  final ControlMode controls;
  final double fingerSensitivity;
  final double tiltSensitivity;

  /// Fraction of full tilt that is ignored around the neutral position.
  final double tiltDeadZone;
  final bool invertTilt;

  /// Calibrated resting roll angle in radians.
  final double neutralTilt;
  final GraphicsQuality quality;
  final double cameraDistance;

  GameSettings copyWith({
    bool? music,
    bool? sfx,
    double? musicVolume,
    double? sfxVolume,
    bool? haptics,
    ControlMode? controls,
    double? fingerSensitivity,
    double? tiltSensitivity,
    double? tiltDeadZone,
    bool? invertTilt,
    double? neutralTilt,
    GraphicsQuality? quality,
    double? cameraDistance,
  }) => GameSettings(
    music: music ?? this.music,
    sfx: sfx ?? this.sfx,
    musicVolume: musicVolume ?? this.musicVolume,
    sfxVolume: sfxVolume ?? this.sfxVolume,
    haptics: haptics ?? this.haptics,
    controls: controls ?? this.controls,
    fingerSensitivity: fingerSensitivity ?? this.fingerSensitivity,
    tiltSensitivity: tiltSensitivity ?? this.tiltSensitivity,
    tiltDeadZone: tiltDeadZone ?? this.tiltDeadZone,
    invertTilt: invertTilt ?? this.invertTilt,
    neutralTilt: neutralTilt ?? this.neutralTilt,
    quality: quality ?? this.quality,
    cameraDistance: cameraDistance ?? this.cameraDistance,
  );

  static double _d(Object? v, double or) => v is num ? v.toDouble() : or;

  factory GameSettings.fromJson(Map<String, dynamic> j) {
    const d = GameSettings();
    return GameSettings(
      music: j['music'] as bool? ?? d.music,
      sfx: j['sfx'] as bool? ?? d.sfx,
      musicVolume: _d(j['musicVolume'], d.musicVolume),
      sfxVolume: _d(j['sfxVolume'], d.sfxVolume),
      haptics: j['haptics'] as bool? ?? d.haptics,
      controls: ControlMode.values.asNameMap()[j['controls']] ?? d.controls,
      fingerSensitivity: _d(j['fingerSensitivity'], d.fingerSensitivity),
      tiltSensitivity: _d(j['tiltSensitivity'], d.tiltSensitivity),
      tiltDeadZone: _d(j['tiltDeadZone'], d.tiltDeadZone),
      invertTilt: j['invertTilt'] as bool? ?? d.invertTilt,
      neutralTilt: _d(j['neutralTilt'], d.neutralTilt),
      quality: GraphicsQuality.values.asNameMap()[j['quality']] ?? d.quality,
      cameraDistance: _d(j['cameraDistance'], d.cameraDistance),
    );
  }

  Map<String, dynamic> toJson() => {
    'music': music,
    'sfx': sfx,
    'musicVolume': musicVolume,
    'sfxVolume': sfxVolume,
    'haptics': haptics,
    'controls': controls.name,
    'fingerSensitivity': fingerSensitivity,
    'tiltSensitivity': tiltSensitivity,
    'tiltDeadZone': tiltDeadZone,
    'invertTilt': invertTilt,
    'neutralTilt': neutralTilt,
    'quality': quality.name,
    'cameraDistance': cameraDistance,
  };
}
