import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/audio/ui_audio.dart';
import '../../core/services/player_store.dart';
import '../../shared/models/goals.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';

class DailyRewardsScreen extends ConsumerWidget {
  const DailyRewardsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(playerProvider);
    final store = ref.read(playerProvider.notifier), ready = store.rewardReady, today = store.rewardIndex;
    RewardState stateOf(int i) => i < today || (i == today && !ready)
        ? RewardState.claimed
        : i == today
        ? RewardState.today
        : RewardState.locked;
    Widget card(int i) => RewardCard(day: i + 1, coins: DailyRewards.coins[i], gifts: DailyRewards.gifts[i], state: stateOf(i), wide: i == 6);
    return FestivePage(
      title: 'Daily reward',
      showGifts: true,
      children: [
        Panel(
          child: Column(
            children: [
              Text('Come back every day', style: Type.title(23)),
              const SizedBox(height: 3),
              Text('Seven days in a row fills the sleigh. Miss one and it starts again.', textAlign: TextAlign.center, style: Type.text(14, color: Palette.inkSoft)),
              const SizedBox(height: 14),
              for (final row in [
                [0, 1, 2],
                [3, 4, 5],
              ])
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Row(
                    children: [
                      for (final i in row) ...[if (i % 3 != 0) const SizedBox(width: 10), Expanded(child: card(i))],
                    ],
                  ),
                ),
              card(6),
              const SizedBox(height: 16),
              GameButton(
                label: ready ? 'Collect day ${today + 1}' : 'Next one tomorrow',
                tone: ButtonTone.green,
                size: 22,
                expand: true,
                onPressed: ready
                    ? () {
                        if (store.claimReward()) {
                          ref.read(feedbackProvider)
                            ..play(UiSound.reward)
                            ..heavy();
                        }
                      }
                    : null,
              ),
            ],
          ),
        ),
      ],
    );
  }
}
