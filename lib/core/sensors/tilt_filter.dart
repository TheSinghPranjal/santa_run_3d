import 'dart:math';

/// Turns raw gravity readings into a steady steering value from -1 to +1.
/// Pure maths, so it can be unit-tested without a phone.
class TiltFilter {
  TiltFilter({this.neutral = 0, this.deadZone = .06, this.invert = false, this.fullTilt = .42, this.smoothing = .085});

  /// Resting roll angle (radians) set by calibration.
  double neutral;

  /// Share of the range around neutral that counts as "straight".
  double deadZone;
  bool invert;

  /// Roll angle that means full steering: about 24 degrees.
  final double fullTilt;

  /// Low-pass time constant in seconds. Hides hand shake and sensor noise.
  final double smoothing;

  double _gx = 0, _gy = 0, _gz = 0;
  bool _primed = false;

  /// Current roll in radians: + when the right edge dips.
  double get roll => atan2(-_gx, sqrt(_gy * _gy + _gz * _gz));

  /// Feed one accelerometer sample (m/s²) and the seconds since the last one.
  double add(double x, double y, double z, double dt) {
    // Knocks and jolts are not gravity, so they are ignored.
    final g = sqrt(x * x + y * y + z * z);
    if (_primed && (g < 6 || g > 14)) return value;
    if (!_primed) {
      _gx = x;
      _gy = y;
      _gz = z;
      _primed = true;
      return value;
    }
    final k = 1 - exp(-dt.clamp(0, .2) / smoothing);
    _gx += (x - _gx) * k;
    _gy += (y - _gy) * k;
    _gz += (z - _gz) * k;
    return value;
  }

  double get value {
    if (!_primed) return 0;
    final t = ((roll - neutral) / fullTilt).clamp(-1.0, 1.0) * (invert ? -1 : 1);
    final a = t.abs();
    // Rescaled past the dead zone, so steering starts from zero with no step.
    return a <= deadZone ? 0 : t.sign * (a - deadZone) / (1 - deadZone);
  }

  void calibrate() => neutral = roll;
}
