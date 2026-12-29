import 'dart:convert';

import 'package:flutter/foundation.dart';

/// One message of the Flutter <-> Three.js protocol. See docs/BRIDGE.md.
@immutable
class GameMessage {
  const GameMessage(this.type, [this.data = const {}, this.seq = 0]);

  static const version = 1;
  final String type;
  final Map<String, dynamic> data;
  final int seq;

  Map<String, dynamic> toJson() => {'v': version, 'type': type, 'seq': seq, 'data': data};

  /// Null for anything malformed or from another protocol version.
  static GameMessage? tryParse(String raw) {
    try {
      final j = jsonDecode(raw);
      if (j is! Map || j['v'] != version || j['type'] is! String) return null;
      return GameMessage(j['type'] as String, (j['data'] as Map?)?.cast<String, dynamic>() ?? const {}, (j['seq'] as num? ?? 0).round());
    } catch (_) {
      return null;
    }
  }
}

/// Names of the messages Flutter sends.
abstract final class ToGame {
  static const start = 'startGame';
  static const pause = 'pauseGame';
  static const resume = 'resumeGame';
  static const restart = 'restartGame';
  static const revive = 'reviveGame';
  static const showcase = 'showcase';
  static const equip = 'equip';
  static const controlMode = 'setControlMode';
  static const gyro = 'updateGyroInput';
  static const touch = 'touch';
  static const jump = 'jump';
  static const drift = 'setDrift';
  static const power = 'activatePower';
  static const sensitivity = 'setSensitivity';
  static const camera = 'setCamera';
  static const audio = 'setAudio';
  static const quality = 'updateGraphicsQuality';
  static const background = 'setBackground';
  static const turntable = 'turntable';
}
