import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/audio/ui_audio.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';

class WorldScreen extends ConsumerWidget {
  const WorldScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(playerProvider), store = ref.read(playerProvider.notifier);
    return FestivePage(
      title: 'Worlds',
      children: [
        for (final w in Catalog.worlds)
          WorldCard(
            item: w,
            selected: p.using(ItemKind.world) == w.id,
            action: p.using(ItemKind.world) == w.id
                ? Text('Here now', style: Type.title(17, color: Palette.green))
                : p.owns(ItemKind.world, w.id)
                ? GameButton(label: 'Go', tone: ButtonTone.green, size: 19, onPressed: () => store.equip(ItemKind.world, w.id))
                : Column(
                    children: [
                      GameButton(
                        label: '',
                        semanticLabel: 'Unlock ${w.name} for ${w.price} coins',
                        tone: ButtonTone.gold,
                        size: 14,
                        trailing: Price(w.price, size: 17),
                        onPressed: store.blockReason(w) != null
                            ? null
                            : () {
                                if (store.buy(ItemKind.world, w)) ref.read(feedbackProvider).play(UiSound.unlock);
                              },
                      ),
                      if (store.blockReason(w) case final why?) Text(why, style: Type.text(12, strong: true, color: Palette.red)),
                    ],
                  ),
          ),
      ],
    );
  }
}
