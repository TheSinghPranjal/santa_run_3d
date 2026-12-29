import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/router.dart';
import '../../app/theme.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';

/// The game is fully offline, so this ranks the player's own real runs. No
/// invented rivals.
class LeaderboardScreen extends ConsumerStatefulWidget {
  const LeaderboardScreen({super.key});

  @override
  ConsumerState<LeaderboardScreen> createState() => _LeaderboardScreenState();
}

class _LeaderboardScreenState extends ConsumerState<LeaderboardScreen> {
  String? _world;

  @override
  Widget build(BuildContext context) {
    final all = ref.watch(playerProvider.select((p) => p.topRuns)), runs = [
      for (final r in all)
        if (_world == null || r.world == _world) r,
    ];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return FestivePage(
      title: 'Best runs',
      children: [
        SizedBox(
          height: 52,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: [
              for (final (id, name) in [(null, 'All worlds'), for (final w in Catalog.worlds) (w.id, w.name)])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(name, style: Type.title(15, color: _world == id ? Palette.ink : Palette.cream)),
                    selected: _world == id,
                    showCheckmark: false,
                    selectedColor: Palette.gold,
                    backgroundColor: Palette.shade,
                    side: BorderSide.none,
                    shape: const StadiumBorder(),
                    onSelected: (_) => setState(() => _world = id),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        if (runs.isEmpty)
          Panel(
            child: Column(
              children: [
                Text(_world == null ? 'No runs yet' : 'No runs here yet', style: Type.title(22)),
                const SizedBox(height: 4),
                Text('Your best 25 runs will be ranked here.', style: Type.text(15, color: Palette.inkSoft)),
                const SizedBox(height: 14),
                GameButton(label: 'Ride now', onPressed: () => Navigator.of(context).pushReplacementNamed(Routes.play)),
              ],
            ),
          )
        else
          Panel(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(
              children: [
                for (final (i, r) in runs.indexed)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    child: Row(
                      children: [
                        SizedBox(
                          width: 38,
                          child: Text('${i + 1}', style: Type.title(i < 3 ? 27 : 19, color: i < 3 ? const [Color(0xFFD99A10), Color(0xFF8795A6), Color(0xFFB4693A)][i] : Palette.inkSoft)),
                        ),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${RollingNumber.format(r.distance)} m', style: Type.title(20)),
                              Text('${Catalog.find(ItemKind.world, r.world).name}${r.at == null ? '' : ', ${r.at!.day} ${months[r.at!.month - 1]}'}', style: Type.text(13, color: Palette.inkSoft)),
                            ],
                          ),
                        ),
                        Text(RollingNumber.format(r.score), style: Type.title(17, color: Palette.red)),
                      ],
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}
