import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/audio/ui_audio.dart';
import '../../core/services/player_store.dart';
import '../../shared/models/goals.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/festive_page.dart';

class AchievementsScreen extends ConsumerWidget {
  const AchievementsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(playerProvider), store = ref.read(playerProvider.notifier);
    int rank(Achievement a) => p.achievementsClaimed.contains(a.id)
        ? 2
        : p.total(a.metric) >= a.target
        ? 0
        : 1;
    final list = [...Achievement.all]..sort((a, b) => rank(a).compareTo(rank(b)));
    return FestivePage(
      title: 'Achievements',
      children: [
        for (final a in list)
          MissionCard(
            title: a.name,
            detail: a.detail,
            progress: p.total(a.metric),
            target: a.target,
            reward: a.reward,
            claimed: p.achievementsClaimed.contains(a.id),
            onClaim: () {
              if (store.claimAchievement(a)) ref.read(feedbackProvider).play(UiSound.reward);
            },
          ),
      ],
    );
  }
}
