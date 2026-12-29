import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/services/player_store.dart';
import '../../shared/models/settings.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';
import 'game_controller.dart';
import 'hud.dart';
import 'overlays/game_over_screen.dart';
import 'overlays/pause_screen.dart';
import 'overlays/revive_screen.dart';
import 'touch_layer.dart';

class GameplayScreen extends ConsumerStatefulWidget {
  const GameplayScreen({super.key});

  @override
  ConsumerState<GameplayScreen> createState() => _GameplayScreenState();
}

class _GameplayScreenState extends ConsumerState<GameplayScreen> {
  late bool _help = !ref.read(playerProvider).seenHelp;

  @override
  void initState() {
    super.initState();
    if (!_help) WidgetsBinding.instance.addPostFrameCallback((_) => ref.read(gameProvider.notifier).startRun());
  }

  void _begin() {
    ref.read(playerProvider.notifier).markHelpSeen();
    setState(() => _help = false);
    ref.read(gameProvider.notifier).startRun();
  }

  void _leave() {
    ref.read(gameProvider.notifier).quitRun();
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final phase = ref.watch(gameProvider.select((g) => g.phase)), game = ref.read(gameProvider.notifier);
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        switch (phase) {
          case GamePhase.running:
            game.pause();
          case GamePhase.paused:
            game.resume();
          case GamePhase.menu || GamePhase.over:
            Navigator.of(context).pop();
          default:
        }
      },
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: Stack(
          fit: StackFit.expand,
          children: [
            if (phase == GamePhase.running) ...[const TouchLayer(), const Hud()],
            AnimatedSwitcher(
              duration: const Duration(milliseconds: 240),
              child: _help
                  ? _HelpCard(onStart: _begin)
                  : switch (phase) {
                      GamePhase.paused => PauseScreen(onLeave: _leave),
                      GamePhase.down => const ReviveScreen(),
                      GamePhase.over => GameOverScreen(onHome: () => Navigator.of(context).pop()),
                      _ => const SizedBox.shrink(),
                    },
            ),
          ],
        ),
      ),
    );
  }
}

/// Dims the frozen scene and centres a card. Shared by pause, revive and results.
class OverlayCard extends StatelessWidget {
  const OverlayCard({super.key, required this.child, this.above});
  final Widget child;
  final Widget? above;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: const Color(0x7314203A),
    child: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: SlideIn(
              index: 0,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (above != null) Padding(padding: const EdgeInsets.only(bottom: 14), child: above),
                  Panel(margin: EdgeInsets.zero, padding: const EdgeInsets.all(20), child: child),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class _HelpCard extends ConsumerWidget {
  const _HelpCard({required this.onStart});
  final VoidCallback onStart;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tilt = ref.watch(settingsProvider).controls == ControlMode.tilt;
    Widget row(IconData icon, String title, String text) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(color: Palette.gold, borderRadius: BorderRadius.circular(15)),
            child: Icon(icon, color: Palette.ink, size: 28),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: Type.title(19)),
                Text(text, style: Type.text(14, color: Palette.inkSoft)),
              ],
            ),
          ),
        ],
      ),
    );
    return OverlayCard(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('How to ride', style: Type.title(29)),
          const SizedBox(height: 8),
          tilt ? row(Icons.screen_rotation_rounded, 'Tilt to steer', 'Lean the phone left or right.') : row(Icons.swipe_rounded, 'Drag to steer', 'Slide a finger anywhere. Santa follows it.'),
          row(Icons.keyboard_double_arrow_up_rounded, 'Tap to jump', 'Clears logs, barriers and gaps in bridges.'),
          row(Icons.turn_slight_right_rounded, 'Hold Drift to carve', 'Turns harder, scores up to ×3, and kicks you forward on release.'),
          row(Icons.bolt_rounded, 'Tap Power', 'Uses the power-up you are carrying.'),
          const SizedBox(height: 12),
          GameButton(label: 'Got it, go!', tone: ButtonTone.green, size: 24, expand: true, onPressed: onStart),
        ],
      ),
    );
  }
}
