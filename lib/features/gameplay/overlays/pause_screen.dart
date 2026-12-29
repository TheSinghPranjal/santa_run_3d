import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/theme.dart';
import '../../../core/services/player_store.dart';
import '../../../shared/widgets/cards.dart';
import '../../../shared/widgets/counters.dart';
import '../../../shared/widgets/game_button.dart';
import '../game_controller.dart';
import '../gameplay_screen.dart';

class PauseScreen extends ConsumerWidget {
  const PauseScreen({super.key, required this.onLeave});
  final VoidCallback onLeave;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final h = ref.watch(hudProvider), s = ref.watch(settingsProvider), store = ref.read(playerProvider.notifier), game = ref.read(gameProvider.notifier);
    return OverlayCard(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Paused', style: Type.title(32)),
          Text('${RollingNumber.format(h.distance)} m, ${h.coins} coins, ${h.gifts} ${h.gifts == 1 ? 'gift' : 'gifts'}', style: Type.text(15, color: Palette.inkSoft)),
          const SizedBox(height: 10),
          SettingsToggle(label: 'Music', value: s.music, onChanged: (v) => store.updateSettings(s.copyWith(music: v))),
          SettingsToggle(label: 'Sound effects', value: s.sfx, onChanged: (v) => store.updateSettings(s.copyWith(sfx: v))),
          const SizedBox(height: 12),
          GameButton(label: 'Keep riding', tone: ButtonTone.green, size: 25, expand: true, onPressed: game.resume),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: GameButton(
                  label: 'Restart',
                  tone: ButtonTone.gold,
                  size: 18,
                  expand: true,
                  onPressed: () {
                    game.quitRun(); // banks what this run earned
                    game.startRun();
                  },
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: GameButton(label: 'End run', tone: ButtonTone.cream, size: 18, expand: true, onPressed: onLeave),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
