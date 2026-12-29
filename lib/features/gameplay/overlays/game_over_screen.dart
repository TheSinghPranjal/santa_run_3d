import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/theme.dart';
import '../../../shared/widgets/counters.dart';
import '../../../shared/widgets/game_button.dart';
import '../game_controller.dart';
import '../gameplay_screen.dart';

class GameOverScreen extends ConsumerWidget {
  const GameOverScreen({super.key, required this.onHome});
  final VoidCallback onHome;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(gameProvider.select((g) => g.summary));
    if (s == null) return const SizedBox.shrink();
    final r = s.result, f = RollingNumber.format;
    Widget stat(String label, String value) => Container(
      padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 6),
      decoration: BoxDecoration(color: const Color(0x1F8C4A20), borderRadius: BorderRadius.circular(14)),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          FittedBox(child: Text(value, style: Type.title(19))),
          Text(label, style: Type.text(12.5, color: Palette.inkSoft)),
        ],
      ),
    );
    Widget note(IconData icon, String text) => Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        decoration: BoxDecoration(color: Palette.gold, borderRadius: BorderRadius.circular(14)),
        child: Row(
          children: [
            Icon(icon, size: 22, color: Palette.ink),
            const SizedBox(width: 10),
            Expanded(child: Text(text, style: Type.title(16))),
          ],
        ),
      ),
    );
    return OverlayCard(
      above: Text(s.bestDistance ? 'New best!' : 'Nice run', style: Type.title(44, color: s.bestDistance ? Palette.gold : Palette.cream).copyWith(shadows: Type.outline)),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TweenAnimationBuilder<double>(
            tween: Tween(begin: 0, end: r.distance.toDouble()),
            duration: const Duration(milliseconds: 900),
            curve: Curves.easeOutCubic,
            builder: (_, v, _) => Text('${f(v.round())} m', style: Type.title(52)),
          ),
          Text('Score ${f(r.score)}', style: Type.text(16, strong: true, color: Palette.inkSoft)),
          const SizedBox(height: 14),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Image.asset('assets/images/coin.webp', width: 40),
              const SizedBox(width: 6),
              Text('+${f(r.coinsEarned)}', style: Type.title(29)),
              const SizedBox(width: 24),
              Image.asset('assets/images/gift_red.webp', width: 40),
              const SizedBox(width: 6),
              Text('+${r.gifts}', style: Type.title(29)),
            ],
          ),
          const SizedBox(height: 14),
          if (s.levelsGained > 0) note(Icons.arrow_circle_up_rounded, s.levelsGained == 1 ? 'You levelled up' : 'Up ${s.levelsGained} levels'),
          for (final m in s.missionsDone) note(Icons.check_circle_rounded, 'Mission done: ${m.title}'),
          Row(
            children: [
              Expanded(child: stat('Top speed', '${(r.topSpeed * 3.6).round()} km/h')),
              const SizedBox(width: 8),
              Expanded(child: stat('Best drift', '${r.bestDrift} s')),
              const SizedBox(width: 8),
              Expanded(child: stat('Near misses', '${r.nearMisses}')),
            ],
          ),
          const SizedBox(height: 16),
          GameButton(label: 'Ride again', size: 25, expand: true, onPressed: ref.read(gameProvider.notifier).startRun),
          const SizedBox(height: 10),
          GameButton(label: 'Home', tone: ButtonTone.cream, size: 18, expand: true, onPressed: onHome),
        ],
      ),
    );
  }
}
