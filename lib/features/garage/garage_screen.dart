import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/router.dart';
import '../../app/theme.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';
import '../gameplay/game_controller.dart';

/// Hub over the live model: what is equipped, and the way to each collection.
class GarageScreen extends ConsumerStatefulWidget {
  const GarageScreen({super.key});

  @override
  ConsumerState<GarageScreen> createState() => _GarageScreenState();
}

class _GarageScreenState extends ConsumerState<GarageScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _show());
  }

  void _show() {
    if (mounted) ref.read(gameProvider.notifier).showMenu('garage');
  }

  @override
  Widget build(BuildContext context) {
    final p = ref.watch(playerProvider);
    Widget tile(ItemKind kind, String label, String route) {
      final item = Catalog.find(kind, p.using(kind)), all = Catalog.of(kind);
      return Expanded(
        child: Panel(
          margin: EdgeInsets.zero,
          padding: const EdgeInsets.fromLTRB(8, 10, 8, 8),
          child: Column(
            children: [
              Text(label, style: Type.title(17)),
              SizedBox(
                height: 82,
                child: item.image != null
                    ? Image.asset(item.image!, fit: BoxFit.contain)
                    : Center(
                        child: SizedBox(width: 78, height: 32, child: TrailSwatch(item.colors)),
                      ),
              ),
              const SizedBox(height: 4),
              Text('${p.owned[kind]?.length ?? 1} of ${all.length}', style: Type.text(13, color: Palette.inkSoft)),
              const SizedBox(height: 6),
              GameButton(
                label: 'Change',
                semanticLabel: 'Change $label',
                size: 14,
                tone: ButtonTone.gold,
                expand: true,
                onPressed: () async {
                  await Navigator.of(context).pushNamed(route);
                  _show();
                },
              ),
            ],
          ),
        ),
      );
    }

    return SceneScaffold(
      title: 'Garage',
      coins: p.coins,
      child: Row(
        children: [
          tile(ItemKind.outfit, 'Santa', Routes.santas),
          const SizedBox(width: 10),
          tile(ItemKind.board, 'Board', Routes.boards),
          const SizedBox(width: 10),
          tile(ItemKind.trail, 'Trail', Routes.trails),
        ],
      ),
    );
  }
}

/// See-through page: controls at the bottom, live Santa above them.
class SceneScaffold extends ConsumerWidget {
  const SceneScaffold({super.key, required this.title, required this.coins, required this.child});
  final String title;
  final int coins;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    backgroundColor: Colors.transparent,
    body: GestureDetector(
      behavior: HitTestBehavior.translucent,
      onHorizontalDragUpdate: (d) => ref.read(gameProvider.notifier).turntable(-d.delta.dx * .012),
      child: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, stops: [0, .2, .6, 1], colors: [Color(0x9914365E), Color(0x0014365E), Color(0x003B1A12), Color(0xA63B1A12)]),
        ),
        child: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 14),
                child: Column(
                  children: [
                    Row(
                      children: [
                        GameButton.icon(icon: Icons.arrow_back_rounded, semanticLabel: 'Back', onPressed: () => Navigator.of(context).maybePop(), size: 17),
                        const SizedBox(width: 12),
                        Expanded(child: Text(title, style: Type.title(29, color: Palette.cream).copyWith(shadows: Type.outline))),
                        CoinCounter(coins),
                      ],
                    ),
                    const Spacer(),
                    child,
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
