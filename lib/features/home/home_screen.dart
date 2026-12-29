import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/router.dart';
import '../../app/theme.dart';
import '../../core/audio/ui_audio.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/game_button.dart';
import '../../shared/widgets/progress_bar.dart';
import '../gameplay/game_controller.dart';
import '../splash/logo.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(gameProvider.notifier).showMenu();
      final saved = ref.read(playerProvider.notifier).recoverUnfinished();
      if (saved != null) _say('Your last run was cut short. ${RollingNumber.format(saved.result.coinsEarned)} coins saved.');
    });
  }

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Text(text, style: Type.text(15, color: Palette.cream)),
      backgroundColor: Palette.greenDeep,
      behavior: SnackBarBehavior.floating,
    ),
  );

  Future<void> _open(String route) async {
    await Navigator.of(context).pushNamed(route);
    if (mounted) ref.read(gameProvider.notifier).showMenu();
  }

  @override
  Widget build(BuildContext context) {
    final p = ref.watch(playerProvider), store = ref.read(playerProvider.notifier);
    final world = Catalog.find(ItemKind.world, p.using(ItemKind.world));
    final missionsReady = store.missions.any((m) => !p.missionsClaimed.contains(m.id) && (p.missionProgress[m.metric] ?? 0) >= m.target);
    return PopScope(
      canPop: false,
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: GestureDetector(
          // Drag anywhere on the scene to look round Santa.
          behavior: HitTestBehavior.translucent,
          onHorizontalDragUpdate: (d) => ref.read(gameProvider.notifier).turntable(-d.delta.dx * .008),
          child: DecoratedBox(
            decoration: const BoxDecoration(
              gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, stops: [0, .28, .62, 1], colors: [Color(0x8014365E), Color(0x0014365E), Color(0x003B1A12), Color(0xB33B1A12)]),
            ),
            child: SafeArea(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 520),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(14, 10, 14, 14),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Semantics(
                                button: true,
                                label: 'Profile, ${p.name}, level ${p.level}',
                                excludeSemantics: true,
                                child: GestureDetector(
                                  behavior: HitTestBehavior.opaque,
                                  onTap: () {
                                    ref.read(feedbackProvider).play(UiSound.tap);
                                    _open(Routes.profile);
                                  },
                                  child: Row(
                                    children: [
                                      PlayerAvatar(outfit: p.using(ItemKind.outfit), level: p.level),
                                      const SizedBox(width: 11),
                                      Flexible(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.title(17, color: Palette.cream).copyWith(shadows: Type.outline)),
                                            const SizedBox(height: 5),
                                            SizedBox(width: 92, child: ProgressBar(p.levelProgress, color: Palette.gold, height: 9, track: const Color(0x8C2A120C))),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                            GiftCounter(p.gifts, onTap: () => _open(Routes.shop)),
                            const SizedBox(width: 6),
                            CoinCounter(p.coins, onTap: () => _open(Routes.shop)),
                          ],
                        ),
                        const SizedBox(height: 14),
                        const Logo(size: 54),
                        Expanded(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.center,
                            children: [
                              Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  _Side(Icons.card_giftcard_rounded, 'Rewards', () => _open(Routes.rewards), dot: store.rewardReady),
                                  _Side(Icons.checklist_rounded, 'Missions', () => _open(Routes.missions), dot: missionsReady),
                                  _Side(Icons.emoji_events_rounded, 'Best runs', () => _open(Routes.leaderboard)),
                                ],
                              ),
                              const Spacer(),
                              Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  _Side(Icons.bolt_rounded, 'Powers', () => _open(Routes.powers)),
                                  _Side(Icons.storefront_rounded, 'Shop', () => _open(Routes.shop), dot: store.chestIn == Duration.zero),
                                  _Side(Icons.settings_rounded, 'Settings', () => _open(Routes.settings)),
                                ],
                              ),
                            ],
                          ),
                        ),
                        if (p.bestDistance > 0)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: Text('Best ${RollingNumber.format(p.bestDistance)} m', style: Type.title(19, color: Palette.cream).copyWith(shadows: Type.outline)),
                          ),
                        GameButton(label: 'Play', size: 34, expand: true, icon: Icons.play_arrow_rounded, onPressed: () => _open(Routes.play)),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: GameButton(label: 'Garage', size: 18, tone: ButtonTone.gold, expand: true, icon: Icons.skateboarding_rounded, onPressed: () => _open(Routes.garage)),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: GameButton(label: world.name, size: 18, tone: ButtonTone.green, expand: true, icon: Icons.landscape_rounded, onPressed: () => _open(Routes.worlds)),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Side extends StatelessWidget {
  const _Side(this.icon, this.label, this.onPressed, {this.dot = false});
  final IconData icon;
  final String label;
  final VoidCallback onPressed;
  final bool dot;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Column(
      children: [
        Stack(
          clipBehavior: Clip.none,
          children: [
            GameButton.icon(icon: icon, semanticLabel: dot ? '$label, something to collect' : label, onPressed: onPressed, size: 21),
            if (dot)
              Positioned(
                right: 0,
                top: -1,
                child: Container(
                  width: 17,
                  height: 17,
                  decoration: BoxDecoration(color: Palette.red, shape: BoxShape.circle, border: Border.all(color: Palette.cream, width: 2.5)),
                ),
              ),
          ],
        ),
        ExcludeSemantics(
          child: Text(label, style: Type.title(14, color: Palette.cream).copyWith(shadows: Type.outline)),
        ),
      ],
    ),
  );
}
