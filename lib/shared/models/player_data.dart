import 'dart:math';

import 'package:flutter/foundation.dart';

import '../../core/constants/catalog.dart';
import 'goals.dart';
import 'run_result.dart';
import 'settings.dart';

/// The whole save file. Immutable: every change makes a new copy, which is then
/// written to disk in one piece.
@immutable
class PlayerData {
  const PlayerData({
    this.name = 'Santa',
    this.coins = 0,
    this.gifts = 0,
    this.xp = 0,
    this.owned = const {
      ItemKind.outfit: {'classic'},
      ItemKind.board: {'classic'},
      ItemKind.trail: {'snow'},
      ItemKind.world: {'tropical', 'snow'},
    },
    this.equipped = const {
      ItemKind.outfit: 'classic',
      ItemKind.board: 'classic',
      ItemKind.trail: 'snow',
      ItemKind.world: 'tropical',
    },
    this.powerLevels = const {},
    this.totals = const {},
    this.missionDay = '',
    this.missionProgress = const {},
    this.missionsClaimed = const {},
    this.achievementsClaimed = const {},
    this.rewardDay = '',
    this.rewardStreak = 0,
    this.chestAt,
    this.reviveTokens = 1,
    this.topRuns = const [],
    this.bestScore = 0,
    this.topSpeed = 0,
    this.playSeconds = 0,
    this.seenHelp = false,
    this.settings = const GameSettings(),
    this.unfinished,
  });

  final String name;
  final int coins;
  final int gifts;
  final int xp;
  final Map<ItemKind, Set<String>> owned;
  final Map<ItemKind, String> equipped;
  final Map<String, int> powerLevels;

  /// Lifetime value of each [Metric].
  final Map<Metric, int> totals;
  final String missionDay;
  final Map<Metric, int> missionProgress;
  final Set<String> missionsClaimed;
  final Set<String> achievementsClaimed;
  final String rewardDay;
  final int rewardStreak;
  final DateTime? chestAt;
  final int reviveTokens;

  /// Best runs by distance, longest first.
  final List<RunResult> topRuns;
  final int bestScore;
  final double topSpeed;
  final int playSeconds;
  final bool seenHelp;
  final GameSettings settings;

  /// Checkpoint of a run that was cut off (app closed, phone died).
  final RunResult? unfinished;

  // ---- derived ----
  int total(Metric m) => totals[m] ?? 0;
  int get bestDistance => total(Metric.singleRun);
  int get level => levelFor(xp);
  double get levelProgress {
    final a = xpFor(level), b = xpFor(level + 1);
    return ((xp - a) / (b - a)).clamp(0, 1).toDouble();
  }

  /// XP needed to reach a level: 0, 100, 264, 466 …
  static int xpFor(int level) => level <= 1 ? 0 : (100 * pow(level - 1, 1.4)).round();
  static int levelFor(int xp) {
    var l = 1;
    while (xp >= xpFor(l + 1)) {
      l++;
    }
    return l;
  }

  bool owns(ItemKind kind, String id) => owned[kind]?.contains(id) ?? false;
  String using(ItemKind kind) => equipped[kind] ?? Catalog.of(kind).first.id;
  int powerLevel(String id) => powerLevels[id] ?? 0;

  /// "2026-12-25" in local time.
  static String dayKey(DateTime t) => '${t.year}-${'${t.month}'.padLeft(2, '0')}-${'${t.day}'.padLeft(2, '0')}';

  PlayerData copyWith({
    String? name,
    int? coins,
    int? gifts,
    int? xp,
    Map<ItemKind, Set<String>>? owned,
    Map<ItemKind, String>? equipped,
    Map<String, int>? powerLevels,
    Map<Metric, int>? totals,
    String? missionDay,
    Map<Metric, int>? missionProgress,
    Set<String>? missionsClaimed,
    Set<String>? achievementsClaimed,
    String? rewardDay,
    int? rewardStreak,
    DateTime? chestAt,
    int? reviveTokens,
    List<RunResult>? topRuns,
    int? bestScore,
    double? topSpeed,
    int? playSeconds,
    bool? seenHelp,
    GameSettings? settings,
    RunResult? unfinished,
    bool clearUnfinished = false,
  }) => PlayerData(
    name: name ?? this.name,
    coins: coins ?? this.coins,
    gifts: gifts ?? this.gifts,
    xp: xp ?? this.xp,
    owned: owned ?? this.owned,
    equipped: equipped ?? this.equipped,
    powerLevels: powerLevels ?? this.powerLevels,
    totals: totals ?? this.totals,
    missionDay: missionDay ?? this.missionDay,
    missionProgress: missionProgress ?? this.missionProgress,
    missionsClaimed: missionsClaimed ?? this.missionsClaimed,
    achievementsClaimed: achievementsClaimed ?? this.achievementsClaimed,
    rewardDay: rewardDay ?? this.rewardDay,
    rewardStreak: rewardStreak ?? this.rewardStreak,
    chestAt: chestAt ?? this.chestAt,
    reviveTokens: reviveTokens ?? this.reviveTokens,
    topRuns: topRuns ?? this.topRuns,
    bestScore: bestScore ?? this.bestScore,
    topSpeed: topSpeed ?? this.topSpeed,
    playSeconds: playSeconds ?? this.playSeconds,
    seenHelp: seenHelp ?? this.seenHelp,
    settings: settings ?? this.settings,
    unfinished: clearUnfinished ? null : unfinished ?? this.unfinished,
  );

  Map<String, dynamic> toJson() => {
    'v': 1,
    'name': name,
    'coins': coins,
    'gifts': gifts,
    'xp': xp,
    'owned': {for (final e in owned.entries) e.key.name: e.value.toList()},
    'equipped': {for (final e in equipped.entries) e.key.name: e.value},
    'powerLevels': powerLevels,
    'totals': {for (final e in totals.entries) e.key.name: e.value},
    'missionDay': missionDay,
    'missionProgress': {for (final e in missionProgress.entries) e.key.name: e.value},
    'missionsClaimed': missionsClaimed.toList(),
    'achievementsClaimed': achievementsClaimed.toList(),
    'rewardDay': rewardDay,
    'rewardStreak': rewardStreak,
    'chestAt': chestAt?.toIso8601String(),
    'reviveTokens': reviveTokens,
    'topRuns': [for (final r in topRuns) r.toJson()],
    'bestScore': bestScore,
    'topSpeed': topSpeed,
    'playSeconds': playSeconds,
    'seenHelp': seenHelp,
    'settings': settings.toJson(),
    'unfinished': unfinished?.toJson(),
  };

  factory PlayerData.fromJson(Map<String, dynamic> j) {
    const d = PlayerData();
    Map<String, dynamic> map(String k) => (j[k] as Map?)?.cast<String, dynamic>() ?? const {};
    Set<String> set(String k) => {...?(j[k] as List?)?.cast<String>()};
    Map<Metric, int> metrics(String k) => {
      for (final e in map(k).entries)
        ?Metric.values.asNameMap()[e.key]: (e.value as num).round(),
    };
    final owned = map('owned'), equipped = map('equipped');
    return PlayerData(
      name: j['name'] as String? ?? d.name,
      coins: (j['coins'] as num? ?? 0).round(),
      gifts: (j['gifts'] as num? ?? 0).round(),
      xp: (j['xp'] as num? ?? 0).round(),
      // Defaults are merged in, so new free items appear for old saves.
      owned: {
        for (final k in ItemKind.values) k: {...d.owned[k]!, ...?(owned[k.name] as List?)?.cast<String>()},
      },
      equipped: {for (final k in ItemKind.values) k: equipped[k.name] as String? ?? d.equipped[k]!},
      powerLevels: map('powerLevels').map((k, v) => MapEntry(k, (v as num).round())),
      totals: metrics('totals'),
      missionDay: j['missionDay'] as String? ?? '',
      missionProgress: metrics('missionProgress'),
      missionsClaimed: set('missionsClaimed'),
      achievementsClaimed: set('achievementsClaimed'),
      rewardDay: j['rewardDay'] as String? ?? '',
      rewardStreak: (j['rewardStreak'] as num? ?? 0).round(),
      chestAt: DateTime.tryParse(j['chestAt'] as String? ?? ''),
      reviveTokens: (j['reviveTokens'] as num? ?? d.reviveTokens).round(),
      topRuns: [for (final r in (j['topRuns'] as List? ?? const [])) RunResult.fromJson((r as Map).cast<String, dynamic>())],
      bestScore: (j['bestScore'] as num? ?? 0).round(),
      topSpeed: (j['topSpeed'] as num? ?? 0).toDouble(),
      playSeconds: (j['playSeconds'] as num? ?? 0).round(),
      seenHelp: j['seenHelp'] as bool? ?? false,
      settings: GameSettings.fromJson(map('settings')),
      unfinished: j['unfinished'] is Map ? RunResult.fromJson((j['unfinished'] as Map).cast<String, dynamic>()) : null,
    );
  }
}
