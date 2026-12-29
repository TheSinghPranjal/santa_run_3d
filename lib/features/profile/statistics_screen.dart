import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/services/player_store.dart';
import '../../shared/models/goals.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/festive_page.dart';

class StatisticsScreen extends ConsumerWidget {
  const StatisticsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(playerProvider), f = RollingNumber.format, runs = p.total(Metric.runs);
    final mins = p.playSeconds ~/ 60;
    Widget table(String title, List<(String, String)> rows) => Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: Type.title(21)),
          const SizedBox(height: 6),
          for (final (label, value) in rows)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                children: [
                  Expanded(child: Text(label, style: Type.text(15, color: Palette.inkSoft))),
                  Text(value, style: Type.title(18)),
                ],
              ),
            ),
        ],
      ),
    );
    return FestivePage(
      title: 'Statistics',
      children: [
        table('Distance', [
          ('Longest run', '${f(p.bestDistance)} m'),
          ('All runs together', '${(p.total(Metric.distance) / 1000).toStringAsFixed(1)} km'),
          ('Average run', runs == 0 ? '0 m' : '${f(p.total(Metric.distance) ~/ runs)} m'),
          ('Top speed', '${(p.topSpeed * 3.6).round()} km/h'),
        ]),
        table('Riding', [
          ('Runs', f(runs)),
          ('Time on the board', mins < 60 ? '$mins min' : '${mins ~/ 60} h ${mins % 60} min'),
          ('Best score', f(p.bestScore)),
          ('Jumps', f(p.total(Metric.jumps))),
          ('Time drifting', '${f(p.total(Metric.drift))} s'),
          ('Near misses', f(p.total(Metric.nearMisses))),
          ('Obstacles smashed', f(p.total(Metric.smashed))),
        ]),
        table('Collected', [('Coins on the track', f(p.total(Metric.coins))), ('Gifts', f(p.total(Metric.gifts))), ('Power-ups used', f(p.total(Metric.powers)))]),
      ],
    );
  }
}
