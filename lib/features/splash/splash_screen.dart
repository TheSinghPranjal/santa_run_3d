import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/router.dart';
import '../../app/theme.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';
import '../../shared/widgets/progress_bar.dart';
import '../gameplay/game_controller.dart';
import 'logo.dart';

class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  bool _shownLongEnough = false;
  bool _left = false;
  late final Timer _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer(const Duration(milliseconds: 1400), () {
      _shownLongEnough = true;
      _go();
    });
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  void _go() {
    if (_left || !_shownLongEnough || !mounted || ref.read(gameProvider).phase != GamePhase.menu) return;
    _left = true;
    Navigator.of(context).pushReplacementNamed(Routes.home);
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(gameProvider.select((g) => g.phase), (_, _) => _go());
    final g = ref.watch(gameProvider), failed = g.phase == GamePhase.failed;
    return Scaffold(
      backgroundColor: Palette.night,
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset('assets/images/home_bg.webp', fit: BoxFit.cover),
          const DecoratedBox(
            decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x6614365E), Color(0x0014365E), Color(0xCC3B1A12)])),
          ),
          const SnowDrift(),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                children: [
                  const SizedBox(height: 20),
                  const Logo(),
                  const Spacer(),
                  if (failed) ...[
                    Panel(
                      child: Text('The 3D game could not start. Update "Android System WebView" (or iOS) and open the app again.', textAlign: TextAlign.center, style: Type.text(15)),
                    ),
                    GameButton(label: 'Try again', onPressed: () => ref.invalidate(transportProvider)),
                  ] else ...[
                    Text(
                      g.progress < .5
                          ? 'Growing the palm trees'
                          : g.progress < .8
                          ? 'Combing the beard'
                          : 'Waxing the board',
                      style: Type.title(20, color: Palette.cream).copyWith(shadows: Type.outline),
                    ),
                    const SizedBox(height: 12),
                    SizedBox(width: 240, child: ProgressBar(g.progress, color: Palette.gold, track: const Color(0x66200A04))),
                  ],
                  const SizedBox(height: 24),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
