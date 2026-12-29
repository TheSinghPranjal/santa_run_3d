import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/services/player_store.dart';
import '../features/gameplay/game_controller.dart';
import 'router.dart';
import 'theme.dart';

/// The 3D view is mounted once, underneath the navigator. Home, garage and play
/// are see-through pages on top of it, so there is a single graphics context
/// and no loading between screens.
class SantaSkateApp extends ConsumerStatefulWidget {
  const SantaSkateApp({super.key});

  @override
  ConsumerState<SantaSkateApp> createState() => _SantaSkateAppState();
}

class _SantaSkateAppState extends ConsumerState<SantaSkateApp> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      // Calls, notifications shade, app switcher: stop the loop and save.
      onInactive: () => ref.read(gameProvider.notifier).setBackground(true),
      onHide: () => ref.read(gameProvider.notifier).setBackground(true),
      onResume: () {
        ref.read(gameProvider.notifier).setBackground(false);
        ref.read(playerProvider.notifier).refreshDay();
      },
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Santa Skate 3D',
    debugShowCheckedModeBanner: false,
    theme: buildTheme(),
    onGenerateRoute: onGenerateRoute,
    initialRoute: Routes.splash,
    builder: (context, child) => Stack(
      fit: StackFit.expand,
      children: [
        const ColoredBox(color: Palette.night),
        const _GameLayer(),
        // Keep the layout intact with very large system text.
        MediaQuery.withClampedTextScaling(maxScaleFactor: 1.25, child: child!),
      ],
    ),
  );
}

class _GameLayer extends ConsumerWidget {
  const _GameLayer();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(gameProvider.select((_) => 0)); // starts listening to the game
    return IgnorePointer(child: ref.watch(transportProvider).view());
  }
}
