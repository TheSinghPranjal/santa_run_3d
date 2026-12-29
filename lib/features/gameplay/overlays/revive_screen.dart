import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/theme.dart';
import '../../../core/services/player_store.dart';
import '../../../shared/widgets/counters.dart';
import '../../../shared/widgets/game_button.dart';
import '../game_controller.dart';
import '../gameplay_screen.dart';

/// Offered once per run. The ring empties; when it does, the run ends.
class ReviveScreen extends ConsumerStatefulWidget {
  const ReviveScreen({super.key});

  @override
  ConsumerState<ReviveScreen> createState() => _ReviveScreenState();
}

class _ReviveScreenState extends ConsumerState<ReviveScreen> with SingleTickerProviderStateMixin {
  late final _timer = AnimationController(vsync: this, duration: const Duration(seconds: 7))
    ..addStatusListener((s) {
      if (s == AnimationStatus.completed) _give();
    })
    ..forward();
  bool _done = false;

  void _give() {
    if (_done) return;
    _done = true;
    ref.read(gameProvider.notifier).endRun();
  }

  @override
  void dispose() {
    _timer.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = ref.watch(playerProvider), token = p.reviveTokens > 0, can = token || p.coins >= PlayerStore.reviveCoins;
    final distance = ref.watch(gameProvider.select((g) => g.result?.distance ?? 0)), short = p.bestDistance - distance;
    return OverlayCard(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Back on the board?', style: Type.title(28)),
          const SizedBox(height: 4),
          Text(
            short > 0 ? '${RollingNumber.format(short)} m short of your best' : 'This is your longest run yet',
            style: Type.text(16, color: Palette.inkSoft),
          ),
          const SizedBox(height: 18),
          SizedBox.square(
            dimension: 112,
            child: Stack(
              alignment: Alignment.center,
              children: [
                AnimatedBuilder(
                  animation: _timer,
                  builder: (_, _) => SizedBox.expand(
                    child: CircularProgressIndicator(value: 1 - _timer.value, strokeWidth: 10, color: Palette.red, backgroundColor: const Color(0x2E8C4A20), strokeCap: StrokeCap.round),
                  ),
                ),
                const Icon(Icons.favorite_rounded, size: 58, color: Palette.red),
              ],
            ),
          ),
          const SizedBox(height: 20),
          GameButton(
            label: 'Get up',
            tone: ButtonTone.green,
            size: 24,
            expand: true,
            trailing: token ? Text(p.reviveTokens == 1 ? '1 token' : '${p.reviveTokens} tokens', style: Type.text(14, color: Palette.cream)) : const Price(PlayerStore.reviveCoins, size: 18, color: Palette.cream),
            onPressed: can
                ? () {
                    if (_done) return;
                    if (ref.read(gameProvider.notifier).revive()) _done = true;
                  }
                : null,
          ),
          const SizedBox(height: 10),
          GameButton(label: 'End run', tone: ButtonTone.cream, size: 18, expand: true, onPressed: _give),
        ],
      ),
    );
  }
}
