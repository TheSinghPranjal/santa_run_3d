import 'package:flutter/foundation.dart';

/// Real numbers from one finished run, exactly as the game reported them.
@immutable
class RunResult {
  const RunResult({
    this.distance = 0,
    this.score = 0,
    this.coins = 0,
    this.gifts = 0,
    this.coinsEarned = 0,
    this.jumps = 0,
    this.nearMisses = 0,
    this.powersUsed = 0,
    this.smashed = 0,
    this.driftTime = 0,
    this.bestDrift = 0,
    this.topSpeed = 0,
    this.time = 0,
    this.bestCombo = 1,
    this.world = 'tropical',
    this.at,
  });

  final int distance;
  final int score;

  /// Coins picked up on the track.
  final int coins;
  final int gifts;

  /// Coins plus the value of the gifts: what the run pays out.
  final int coinsEarned;
  final int jumps;
  final int nearMisses;
  final int powersUsed;
  final int smashed;
  final double driftTime;
  final double bestDrift;
  final double topSpeed;
  final double time;
  final int bestCombo;
  final String world;
  final DateTime? at;

  int get xp => distance ~/ 10 + gifts * 5 + (driftTime * 2).round();

  static int _i(Object? v) => v is num ? v.round() : 0;
  static double _d(Object? v) => v is num ? v.toDouble() : 0;

  factory RunResult.fromJson(Map<String, dynamic> j) => RunResult(
    distance: _i(j['distance']),
    score: _i(j['score']),
    coins: _i(j['coins']),
    gifts: _i(j['gifts']),
    coinsEarned: _i(j['coinsEarned']),
    jumps: _i(j['jumps']),
    nearMisses: _i(j['nearMisses']),
    powersUsed: _i(j['powersUsed']),
    smashed: _i(j['smashed']),
    driftTime: _d(j['driftTime']),
    bestDrift: _d(j['bestDrift']),
    topSpeed: _d(j['topSpeed']),
    time: _d(j['time']),
    bestCombo: j['bestCombo'] is num ? _i(j['bestCombo']) : 1,
    world: j['world'] as String? ?? 'tropical',
    at: DateTime.tryParse(j['at'] as String? ?? ''),
  );

  Map<String, dynamic> toJson() => {
    'distance': distance,
    'score': score,
    'coins': coins,
    'gifts': gifts,
    'coinsEarned': coinsEarned,
    'jumps': jumps,
    'nearMisses': nearMisses,
    'powersUsed': powersUsed,
    'smashed': smashed,
    'driftTime': driftTime,
    'bestDrift': bestDrift,
    'topSpeed': topSpeed,
    'time': time,
    'bestCombo': bestCombo,
    'world': world,
    if (at != null) 'at': at!.toIso8601String(),
  };

  RunResult stamped(DateTime when) => RunResult.fromJson({...toJson(), 'at': when.toIso8601String()});
}
