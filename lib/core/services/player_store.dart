import 'dart:async';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/models/goals.dart';
import '../../shared/models/player_data.dart';
import '../../shared/models/run_result.dart';
import '../../shared/models/settings.dart';
import '../constants/catalog.dart';
import '../storage/game_storage.dart';

/// Overridden in main() once the save file is open.
final storageProvider = Provider<GameStorage?>((ref) => null);

/// The clock, so tests can move time.
final clockProvider = Provider<DateTime Function()>((ref) => DateTime.now);

final playerProvider = NotifierProvider<PlayerStore, PlayerData>(PlayerStore.new);

/// What a finished run changed, for the results screen.
class RunSummary {
  const RunSummary({required this.result, required this.bestDistance, required this.levelsGained, required this.missionsDone});
  final RunResult result;
  final bool bestDistance;
  final int levelsGained;
  final List<Mission> missionsDone;
}

/// All progression rules. Screens call these methods and never touch the data.
class PlayerStore extends Notifier<PlayerData> {
  Future<void> _writing = Future.value();

  @override
  PlayerData build() {
    final saved = ref.read(storageProvider)?.load() ?? const PlayerData();
    return _rollDay(saved);
  }

  DateTime get _now => ref.read(clockProvider)();

  void _set(PlayerData next) {
    state = next;
    final storage = ref.read(storageProvider);
    if (storage != null) _writing = _writing.then((_) => storage.save(next)).catchError((_) {});
  }

  /// Completes when everything so far is on disk.
  Future<void> flush() => _writing;

  PlayerData _rollDay(PlayerData d) {
    final today = PlayerData.dayKey(_now);
    return d.missionDay == today ? d : d.copyWith(missionDay: today, missionProgress: const {}, missionsClaimed: const {});
  }

  /// New day while the app was open: refresh missions.
  void refreshDay() {
    final next = _rollDay(state);
    if (!identical(next, state)) _set(next);
  }

  // ---- runs ----

  /// Called every few seconds during a run, so a killed app still pays out.
  void checkpoint(RunResult r) => _set(state.copyWith(unfinished: r));

  /// Pays out a run that never reached the results screen. Null if there is none.
  RunSummary? recoverUnfinished() {
    final r = state.unfinished;
    return r == null || r.distance == 0 ? null : finishRun(r);
  }

  RunSummary finishRun(RunResult raw) {
    final d = _rollDay(state), r = raw.stamped(_now);
    Map<Metric, int> add(Map<Metric, int> from) => {
      for (final m in Metric.values) m: m.isBest ? max(from[m] ?? 0, m.from(r)) : (from[m] ?? 0) + m.from(r),
    };
    final progress = add(d.missionProgress);
    final done = [
      for (final m in Mission.forDay(d.missionDay))
        if ((d.missionProgress[m.metric] ?? 0) < m.target && progress[m.metric]! >= m.target) m,
    ];
    final top = [...d.topRuns, r]..sort((a, b) => b.distance.compareTo(a.distance));
    final before = d.level;
    _set(
      d.copyWith(
        coins: d.coins + r.coinsEarned,
        gifts: d.gifts + r.gifts,
        xp: d.xp + r.xp,
        totals: add(d.totals),
        missionProgress: progress,
        topRuns: top.take(25).toList(),
        bestScore: max(d.bestScore, r.score),
        topSpeed: max(d.topSpeed, r.topSpeed),
        playSeconds: d.playSeconds + r.time.round(),
        clearUnfinished: true,
      ),
    );
    return RunSummary(result: r, bestDistance: r.distance > d.bestDistance, levelsGained: state.level - before, missionsDone: done);
  }

  // ---- shop ----

  /// Why an item cannot be bought right now, or null if it can.
  String? blockReason(CatalogItem item) {
    if (state.level < item.level) return 'Reach level ${item.level}';
    if (state.coins < item.price) return '${item.price - state.coins} more coins';
    return null;
  }

  bool buy(ItemKind kind, CatalogItem item) {
    if (state.owns(kind, item.id) || blockReason(item) != null) return false;
    _set(
      state.copyWith(
        coins: state.coins - item.price,
        owned: {...state.owned, kind: {...?state.owned[kind], item.id}},
        equipped: {...state.equipped, kind: item.id},
      ),
    );
    return true;
  }

  void equip(ItemKind kind, String id) {
    if (state.owns(kind, id)) _set(state.copyWith(equipped: {...state.equipped, kind: id}));
  }

  bool upgradePower(String id) {
    final level = state.powerLevel(id);
    if (level >= PowerInfo.maxLevel) return false;
    final cost = PowerInfo.upgradeCost(level);
    if (state.coins < cost) return false;
    _set(state.copyWith(coins: state.coins - cost, powerLevels: {...state.powerLevels, id: level + 1}));
    return true;
  }

  bool tradeGifts(int gifts, int coins) {
    if (state.gifts < gifts) return false;
    _set(state.copyWith(gifts: state.gifts - gifts, coins: state.coins + coins));
    return true;
  }

  bool buyReviveToken(int cost) {
    if (state.coins < cost) return false;
    _set(state.copyWith(coins: state.coins - cost, reviveTokens: state.reviveTokens + 1));
    return true;
  }

  static const chestWait = Duration(hours: 4);
  static const chestCoins = 75;

  Duration get chestIn {
    final at = state.chestAt;
    if (at == null) return Duration.zero;
    final left = at.add(chestWait).difference(_now);
    // A clock moved backwards must not lock the chest for days.
    return left.isNegative || left > chestWait ? Duration.zero : left;
  }

  bool openChest() {
    if (chestIn > Duration.zero) return false;
    _set(state.copyWith(coins: state.coins + chestCoins, chestAt: _now));
    return true;
  }

  /// One revive per run costs a token, or coins when there is none.
  static const reviveCoins = 150;
  bool payRevive() {
    if (state.reviveTokens > 0) {
      _set(state.copyWith(reviveTokens: state.reviveTokens - 1));
      return true;
    }
    if (state.coins < reviveCoins) return false;
    _set(state.copyWith(coins: state.coins - reviveCoins));
    return true;
  }

  // ---- goals ----
  List<Mission> get missions => Mission.forDay(state.missionDay);

  bool claimMission(Mission m) {
    if (state.missionsClaimed.contains(m.id) || (state.missionProgress[m.metric] ?? 0) < m.target) return false;
    _set(state.copyWith(coins: state.coins + m.reward, missionsClaimed: {...state.missionsClaimed, m.id}));
    return true;
  }

  bool claimAchievement(Achievement a) {
    if (state.achievementsClaimed.contains(a.id) || state.total(a.metric) < a.target) return false;
    _set(state.copyWith(coins: state.coins + a.reward, achievementsClaimed: {...state.achievementsClaimed, a.id}));
    return true;
  }

  bool get rewardReady => state.rewardDay != PlayerData.dayKey(_now);

  /// Index (0–6) of the reward waiting today.
  int get rewardIndex {
    final yesterday = PlayerData.dayKey(_now.subtract(const Duration(days: 1)));
    final today = PlayerData.dayKey(_now);
    if (state.rewardDay == today) return (state.rewardStreak - 1) % 7;
    return state.rewardDay == yesterday ? state.rewardStreak % 7 : 0;
  }

  bool claimReward() {
    if (!rewardReady) return false;
    final i = rewardIndex;
    _set(
      state.copyWith(
        coins: state.coins + DailyRewards.coins[i],
        gifts: state.gifts + DailyRewards.gifts[i],
        rewardDay: PlayerData.dayKey(_now),
        rewardStreak: i + 1,
      ),
    );
    return true;
  }

  // ---- the rest ----
  void rename(String name) {
    final n = name.trim();
    if (n.isNotEmpty) _set(state.copyWith(name: n.length > 16 ? n.substring(0, 16) : n));
  }

  void updateSettings(GameSettings s) => _set(state.copyWith(settings: s));
  void markHelpSeen() => _set(state.copyWith(seenHelp: true));

  /// Wipes progress but keeps the settings.
  void resetProgress() => _set(_rollDay(PlayerData(settings: state.settings)));
}

final settingsProvider = Provider<GameSettings>((ref) => ref.watch(playerProvider.select((p) => p.settings)));
