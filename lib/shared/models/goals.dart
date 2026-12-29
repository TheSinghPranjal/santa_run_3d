import 'dart:math';

import 'package:flutter/foundation.dart';

import 'run_result.dart';

/// Something a run adds to. Missions and achievements both count these.
enum Metric {
  distance('Ride', 'm'),
  singleRun('Ride in one run', 'm'),
  coins('Collect', 'coins'),
  gifts('Pick up', 'gifts'),
  jumps('Jump', 'times'),
  drift('Drift for', 'seconds'),
  nearMisses('Pull off', 'near misses'),
  powers('Use', 'power-ups'),
  runs('Finish', 'runs'),
  smashed('Smash', 'obstacles');

  const Metric(this.verb, this.unit);
  final String verb;
  final String unit;

  /// `singleRun` keeps the best value; everything else adds up.
  bool get isBest => this == Metric.singleRun;

  int from(RunResult r) => switch (this) {
    Metric.distance || Metric.singleRun => r.distance,
    Metric.coins => r.coins,
    Metric.gifts => r.gifts,
    Metric.jumps => r.jumps,
    Metric.drift => r.driftTime.floor(),
    Metric.nearMisses => r.nearMisses,
    Metric.powers => r.powersUsed,
    Metric.runs => 1,
    Metric.smashed => r.smashed,
  };
}

@immutable
class Mission {
  const Mission(this.metric, this.target, this.reward);
  final Metric metric;
  final int target;
  final int reward;

  String get id => '${metric.name}_$target';
  String get title => switch (metric) {
    Metric.singleRun => 'Ride $target m in one run',
    Metric.distance => 'Ride $target m in total',
    _ => '${metric.verb} $target ${metric.unit}',
  };

  static const _pool = [
    [Mission(Metric.singleRun, 600, 120), Mission(Metric.singleRun, 1200, 220), Mission(Metric.distance, 2500, 180), Mission(Metric.runs, 5, 120)],
    [Mission(Metric.coins, 120, 120), Mission(Metric.coins, 300, 240), Mission(Metric.gifts, 8, 160), Mission(Metric.gifts, 15, 260)],
    [Mission(Metric.drift, 20, 140), Mission(Metric.jumps, 25, 120), Mission(Metric.nearMisses, 6, 180), Mission(Metric.powers, 4, 160)],
  ];

  /// Three missions for a day: one distance, one collecting, one skill.
  static List<Mission> forDay(String dayKey) {
    final r = Random(dayKey.codeUnits.fold<int>(17, (h, c) => (h * 31 + c) & 0x7fffffff));
    return [for (final group in _pool) group[r.nextInt(group.length)]];
  }
}

@immutable
class Achievement {
  const Achievement(this.id, this.name, this.metric, this.target, this.reward);
  final String id;
  final String name;
  final Metric metric;
  final int target;
  final int reward;

  String get detail => switch (metric) {
    Metric.singleRun => 'Ride $target m in one run',
    Metric.runs when target == 1 => 'Finish your first run',
    _ => '${metric.verb} $target ${metric.unit}',
  };

  static const all = [
    Achievement('first', 'First Tracks', Metric.runs, 1, 50),
    Achievement('regular', 'Sleigh Substitute', Metric.runs, 50, 500),
    Achievement('km1', 'Kilometre Club', Metric.singleRun, 1000, 150),
    Achievement('km3', 'Mountain Goat', Metric.singleRun, 3000, 500),
    Achievement('km5', 'Black Diamond', Metric.singleRun, 5000, 1000),
    Achievement('far', 'Round the Pole', Metric.distance, 42000, 1200),
    Achievement('coins', 'Stocking Stuffer', Metric.coins, 2000, 400),
    Achievement('gifts', 'Special Delivery', Metric.gifts, 100, 500),
    Achievement('air', 'Frequent Flyer', Metric.jumps, 300, 350),
    Achievement('drift', 'Sideways Santa', Metric.drift, 300, 450),
    Achievement('near', 'By a Whisker', Metric.nearMisses, 100, 500),
    Achievement('smash', 'Coming Through', Metric.smashed, 60, 600),
  ];
}

/// Seven-day login ladder. Missing a day starts it again.
abstract final class DailyRewards {
  static const coins = [50, 80, 120, 160, 220, 300, 500];
  static const gifts = [0, 1, 0, 2, 0, 3, 5];
}
