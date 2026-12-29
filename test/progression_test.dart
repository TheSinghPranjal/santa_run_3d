import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:santa_run_3d/core/constants/catalog.dart';
import 'package:santa_run_3d/core/services/player_store.dart';
import 'package:santa_run_3d/core/storage/game_storage.dart';
import 'package:santa_run_3d/shared/models/goals.dart';
import 'package:santa_run_3d/shared/models/player_data.dart';
import 'package:santa_run_3d/shared/models/run_result.dart';
import 'package:santa_run_3d/shared/models/settings.dart';

void main() {
  var now = DateTime(2026, 12, 24, 10);
  late ProviderContainer c;
  PlayerStore store() => c.read(playerProvider.notifier);
  PlayerData data() => c.read(playerProvider);
  const run = RunResult(distance: 1300, score: 9000, coins: 140, gifts: 9, coinsEarned: 260, jumps: 12, driftTime: 21.5, nearMisses: 7, powersUsed: 4, topSpeed: 17);

  setUp(() {
    now = DateTime(2026, 12, 24, 10);
    c = ProviderContainer(overrides: [clockProvider.overrideWithValue(() => now)]);
  });
  tearDown(() => c.dispose());

  test('a run pays out exactly what was earned', () {
    final s = store().finishRun(run);
    expect(data().coins, 260);
    expect(data().gifts, 9);
    expect(data().bestDistance, 1300);
    expect(data().total(Metric.runs), 1);
    expect(s.bestDistance, true);
    store().finishRun(const RunResult(distance: 900));
    expect(data().bestDistance, 1300, reason: 'a shorter run must not lower the best');
    expect(data().total(Metric.distance), 2200);
    expect(data().topRuns.map((r) => r.distance).toList(), [1300, 900]);
  });

  test('items need both coins and level, and stay owned', () {
    final cool = Catalog.find(ItemKind.outfit, 'cool');
    expect(store().buy(ItemKind.outfit, cool), false);
    expect(store().blockReason(cool), 'Reach level 2');
    for (var i = 0; i < 4; i++) {
      store().finishRun(run);
    }
    final before = data().coins;
    expect(store().buy(ItemKind.outfit, cool), true);
    expect(data().coins, before - cool.price);
    expect(data().using(ItemKind.outfit), 'cool');
    expect(store().buy(ItemKind.outfit, cool), false, reason: 'never charged twice');
    store().equip(ItemKind.outfit, 'golden');
    expect(data().using(ItemKind.outfit), 'cool', reason: 'locked items cannot be equipped');
  });

  test('missions claim once and reset at midnight', () {
    store().finishRun(run);
    store().finishRun(run);
    final m = store().missions.firstWhere((m) => (data().missionProgress[m.metric] ?? 0) >= m.target);
    final before = data().coins;
    expect(store().claimMission(m), true);
    expect(store().claimMission(m), false);
    expect(data().coins, before + m.reward);
    now = DateTime(2026, 12, 25, 0, 5);
    store().refreshDay();
    expect(data().missionProgress.isEmpty, true);
    expect(data().missionsClaimed.isEmpty, true);
  });

  test('daily rewards climb, wrap after seven days and restart after a gap', () {
    for (var d = 0; d < 7; d++) {
      expect(store().rewardIndex, d);
      expect(store().claimReward(), true);
      expect(store().claimReward(), false);
      now = DateTime(now.year, now.month, now.day + 1, 9);
    }
    expect(store().rewardIndex, 0);
    store().claimReward();
    now = DateTime(now.year, now.month, now.day + 3, 9);
    expect(store().rewardIndex, 0);
  });

  test('free chest waits four hours and survives clock changes', () {
    expect(store().openChest(), true);
    expect(store().openChest(), false);
    now = now.add(const Duration(hours: 4));
    expect(store().openChest(), true);
    now = now.subtract(const Duration(days: 30));
    expect(store().chestIn, Duration.zero);
  });

  test('revive uses a token first, then coins', () {
    expect(store().payRevive(), true);
    expect(data().reviveTokens, 0);
    expect(store().payRevive(), false);
    store().finishRun(run);
    expect(store().payRevive(), true);
    expect(data().coins, 260 - PlayerStore.reviveCoins);
  });

  test('an interrupted run is paid out once', () {
    store().checkpoint(run);
    expect(store().recoverUnfinished()?.result.distance, 1300);
    expect(data().coins, 260);
    expect(store().recoverUnfinished(), null);
  });

  test('the save file round-trips and rejects damage', () {
    store().finishRun(run);
    store().updateSettings(const GameSettings(controls: ControlMode.tilt, neutralTilt: .12, quality: GraphicsQuality.low));
    final raw = GameStorage.encode(data(), 7), back = GameStorage.decode(raw)!;
    expect(back.$1, 7);
    expect(back.$2.toJson().toString(), data().toJson().toString());
    expect(GameStorage.decode(raw.replaceFirst('260', '999')), null);
    expect(GameStorage.decode('{"half a fi'), null);
    expect(GameStorage.decode(null), null);
  });

  test('levels only go up and progress stays in range', () {
    for (var xp = 0; xp < 20000; xp += 37) {
      final p = PlayerData(xp: xp);
      expect(p.levelProgress >= 0 && p.levelProgress <= 1, true);
      expect(PlayerData.levelFor(xp + 37) >= p.level, true);
    }
  });
}
