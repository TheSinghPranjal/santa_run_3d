import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/audio/ui_audio.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/festive_page.dart';

class PowerShopScreen extends ConsumerWidget {
  const PowerShopScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(playerProvider);
    return FestivePage(
      title: 'Power-ups',
      children: [
        for (final power in PowerInfo.all)
          PowerUpCard(
            power: power,
            level: p.powerLevel(power.id),
            coins: p.coins,
            onUpgrade: () {
              if (ref.read(playerProvider.notifier).upgradePower(power.id)) {
                ref.read(feedbackProvider)
                  ..play(UiSound.unlock)
                  ..medium();
              }
            },
          ),
      ],
    );
  }
}
