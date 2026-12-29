import 'dart:async';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../services/player_store.dart';

enum UiSound { tap, coin, unlock, deny, reward }

final feedbackProvider = Provider<Feedback>((ref) {
  final f = Feedback(ref);
  ref.onDispose(f.dispose);
  return f;
});

/// Menu sounds and vibration. In-game sound lives in the 3D engine, where it
/// can follow the action without a trip across the bridge.
class Feedback {
  Feedback(this._ref);
  final Ref _ref;
  final Map<UiSound, AudioPlayer> _players = {};
  bool _broken = false;

  void play(UiSound s) => unawaited(_play(s));

  Future<void> _play(UiSound s) async {
    final settings = _ref.read(settingsProvider);
    if (!settings.sfx || _broken) return;
    try {
      var p = _players[s];
      if (p == null) {
        p = _players[s] = AudioPlayer(playerId: 'ui_${s.name}');
        await p.setAudioContext(AudioContextConfig(focus: AudioContextConfigFocus.mixWithOthers).build());
        await p.setReleaseMode(ReleaseMode.stop);
        await p.setSource(AssetSource('audio/${s.name}.wav'));
      }
      await p.stop();
      await p.setVolume(settings.sfxVolume * .8);
      await p.resume();
    } catch (_) {
      // Sound is never worth interrupting play for.
      _broken = true;
    }
  }

  void light() => _buzz(HapticFeedback.lightImpact);
  void medium() => _buzz(HapticFeedback.mediumImpact);
  void heavy() => _buzz(HapticFeedback.heavyImpact);
  void _buzz(Future<void> Function() f) {
    if (_ref.read(settingsProvider).haptics) unawaited(f());
  }

  void dispose() {
    for (final p in _players.values) {
      unawaited(p.dispose());
    }
  }
}
