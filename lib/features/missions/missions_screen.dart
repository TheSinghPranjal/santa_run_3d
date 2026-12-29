import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/router.dart';
import '../../app/theme.dart';
import '../../core/audio/ui_audio.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';

class MissionsScreen extends ConsumerWidget {
  const MissionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(playerProvider), store = ref.read(playerProvider.notifier), now = ref.read(clockProvider)();
    final left = DateTime(now.year, now.month, now.day + 1).difference(now);
    return FestivePage(
      title: 'Daily missions',
      children: [
        SectionTitle('Today', trailing: Text('New ones in ${left.inHours} h ${left.inMinutes % 60} min', style: Type.text(14, color: Palette.cream))),
        for (final m in store.missions)
          MissionCard.mission(
            m,
            progress: p.missionProgress[m.metric] ?? 0,
            claimed: p.missionsClaimed.contains(m.id),
            onClaim: () {
              if (store.claimMission(m)) ref.read(feedbackProvider).play(UiSound.reward);
            },
          ),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: GameButton(label: 'Daily reward', tone: ButtonTone.gold, size: 17, expand: true, onPressed: () => Navigator.of(context).pushNamed(Routes.rewards)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: GameButton(label: 'Achievements', tone: ButtonTone.cream, size: 17, expand: true, onPressed: () => Navigator.of(context).pushNamed(Routes.achievements)),
            ),
          ],
        ),
      ],
    );
  }
}
