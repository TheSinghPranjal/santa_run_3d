import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../features/gameplay/game_controller.dart';
import 'counters.dart';
import 'game_button.dart';

/// Layout shared by every full-screen page: the current world as a backdrop,
/// a title row with the balance, and drifting snow.
class FestivePage extends ConsumerStatefulWidget {
  const FestivePage({super.key, required this.title, required this.children, this.showGifts = false, this.footer});
  final String title;
  final List<Widget> children;
  final bool showGifts;
  final Widget? footer;

  @override
  ConsumerState<FestivePage> createState() => _FestivePageState();
}

class _FestivePageState extends ConsumerState<FestivePage> {
  late final GameController _game = ref.read(gameProvider.notifier);

  @override
  void initState() {
    super.initState();
    _game.cover();
  }

  @override
  void dispose() {
    _game.uncover();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = ref.watch(playerProvider), world = Catalog.find(ItemKind.world, p.using(ItemKind.world));
    return Scaffold(
      backgroundColor: Palette.night,
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset(world.image!, fit: BoxFit.cover, alignment: const Alignment(0, -.6)),
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x9914365E), Color(0x5914365E), Color(0xB33B1A12)]),
            ),
          ),
          const IgnorePointer(child: SnowDrift()),
          SafeArea(
            bottom: false,
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
                      child: Row(
                        children: [
                          GameButton.icon(icon: Icons.arrow_back_rounded, semanticLabel: 'Back', onPressed: () => Navigator.of(context).maybePop(), size: 17),
                          const SizedBox(width: 12),
                          Expanded(
                            child: FittedBox(
                              alignment: Alignment.centerLeft,
                              fit: BoxFit.scaleDown,
                              child: Text(
                                widget.title,
                                style: Type.title(29, color: Palette.cream).copyWith(shadows: Type.outline),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          if (widget.showGifts) ...[GiftCounter(p.gifts), const SizedBox(width: 6)],
                          CoinCounter(p.coins),
                        ],
                      ),
                    ),
                    Expanded(
                      child: ListView(
                        padding: EdgeInsets.fromLTRB(14, 6, 14, 20 + MediaQuery.paddingOf(context).bottom),
                        children: [for (final (i, c) in widget.children.indexed) SlideIn(index: i, child: c)],
                      ),
                    ),
                    if (widget.footer != null) SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(14, 6, 14, 12), child: widget.footer)),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Cream card with a soft wooden edge. Everything readable sits on one of these.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.margin = const EdgeInsets.only(bottom: 14), this.highlight = false});
  final Widget child;
  final EdgeInsets padding;
  final EdgeInsets margin;
  final bool highlight;

  @override
  Widget build(BuildContext context) => Container(
    margin: margin,
    padding: padding,
    decoration: BoxDecoration(
      gradient: const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFFFFFAF0), Color(0xFFFCE8C8)]),
      borderRadius: BorderRadius.circular(22),
      boxShadow: [BoxShadow(color: highlight ? Palette.gold : Palette.sandDeep, offset: const Offset(0, 5)), const BoxShadow(color: Color(0x47200A04), offset: Offset(0, 14), blurRadius: 20, spreadRadius: -6)],
      border: highlight ? Border.all(color: Palette.gold, width: 3) : null,
    ),
    child: child,
  );
}

/// Section heading on the backdrop.
class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing});
  final String text;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(4, 8, 4, 10),
    child: Row(
      children: [
        Expanded(
          child: Text(text, style: Type.title(21, color: Palette.cream).copyWith(shadows: Type.outline)),
        ),
        ?trailing,
      ],
    ),
  );
}

/// Items glide up one after another when a page opens.
class SlideIn extends StatelessWidget {
  const SlideIn({super.key, required this.index, required this.child});
  final int index;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return child;
    final delay = min(index, 8) * .07;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: (380 * (1 + delay * 2)).round()),
      child: child,
      builder: (_, v, c) {
        final t = Curves.easeOutCubic.transform(((v * (1 + delay) - delay)).clamp(0, 1).toDouble());
        return Opacity(
          opacity: t,
          child: Transform.translate(offset: Offset(0, 26 * (1 - t)), child: c),
        );
      },
    );
  }
}

/// Light snowfall drawn with a single painter.
class SnowDrift extends StatefulWidget {
  const SnowDrift({super.key, this.count = 34});
  final int count;

  @override
  State<SnowDrift> createState() => _SnowDriftState();
}

class _SnowDriftState extends State<SnowDrift> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 40));
  late final _flakes = [
    for (final r = Random(5); _made < widget.count; _made++) (r.nextDouble(), r.nextDouble(), 1.0 + r.nextDouble() * 2.6, 2 + r.nextInt(4), r.nextDouble() * 6),
  ];
  int _made = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    MediaQuery.disableAnimationsOf(context) ? _c.stop() : _c.repeat();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(child: CustomPaint(painter: _SnowPainter(_c, _flakes)));
}

class _SnowPainter extends CustomPainter {
  _SnowPainter(this.t, this.flakes) : super(repaint: t);
  final Animation<double> t;
  final List<(double, double, double, int, double)> flakes;

  @override
  void paint(Canvas canvas, Size s) {
    final p = Paint();
    for (final (x, y, r, speed, ph) in flakes) {
      final fy = (y + t.value * speed) % 1.0, fx = x + .02 * sin(ph + t.value * 40);
      canvas.drawCircle(Offset(fx * s.width, fy * (s.height + 20) - 10), r, p..color = Color.fromRGBO(255, 255, 255, .25 + r * .12));
    }
  }

  @override
  bool shouldRepaint(_SnowPainter old) => false;
}
