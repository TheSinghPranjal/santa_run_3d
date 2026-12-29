import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:sensors_plus/sensors_plus.dart';

import '../../shared/models/settings.dart';
import '../services/player_store.dart';
import 'tilt_filter.dart';

enum TiltStatus { unknown, available, unavailable }

final tiltProvider = Provider<TiltService>((ref) {
  final service = TiltService();
  ref.listen(settingsProvider, (_, s) => service.configure(s), fireImmediately: true);
  ref.onDispose(service.dispose);
  return service;
});

/// Reads the motion sensor while something is listening, and reports whether
/// the phone has one at all.
class TiltService {
  final filter = TiltFilter();
  final value = ValueNotifier<double>(0);
  final status = ValueNotifier<TiltStatus>(TiltStatus.unknown);

  StreamSubscription<AccelerometerEvent>? _sub;
  Timer? _timeout;
  DateTime? _last;

  void configure(GameSettings s) {
    filter
      ..neutral = s.neutralTilt
      ..deadZone = s.tiltDeadZone
      ..invert = s.invertTilt;
  }

  void start() {
    if (_sub != null) return;
    // No reading within a second and a half means there is no usable sensor.
    _timeout = Timer(const Duration(milliseconds: 1500), () {
      if (_last == null) _fail();
    });
    try {
      _sub = accelerometerEventStream(samplingPeriod: SensorInterval.gameInterval).listen(_onSample, onError: (Object _) => _fail(), cancelOnError: true);
    } catch (_) {
      _fail();
    }
  }

  void _onSample(AccelerometerEvent e) {
    final now = DateTime.now(), dt = _last == null ? .02 : now.difference(_last!).inMicroseconds / 1e6;
    _last = now;
    if (status.value != TiltStatus.available) status.value = TiltStatus.available;
    value.value = filter.add(e.x, e.y, e.z, dt);
  }

  void _fail() {
    stop();
    status.value = TiltStatus.unavailable;
  }

  void stop() {
    _timeout?.cancel();
    _sub?.cancel();
    _sub = null;
    _last = null;
    value.value = 0;
  }

  void dispose() {
    stop();
    value.dispose();
    status.dispose();
  }
}
