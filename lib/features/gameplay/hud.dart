import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/game_button.dart';
import 'game_controller.dart';

/// Overlay during a run. The middle of the screen stays empty: that is where
/// Santa and the next obstacles are.
class Hud extends ConsumerWidget {
  const Hud({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final h = ref.watch(hudProvider), level = ref.watch(playerProvider.select((p) => p.level)), game = ref.read(gameProvider.notifier);
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 8, 14, 14),
        child: Column(
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                IgnorePointer(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Semantics(
                        label: '${h.distance} metres',
                        excludeSemantics: true,
                        child: Text.rich(
                          TextSpan(
                            text: RollingNumber.format(h.distance),
                            children: [TextSpan(text: ' m', style: Type.title(20, color: Palette.cream))],
                          ),
                          style: Type.title(42, color: Palette.cream).copyWith(shadows: Type.outline, fontFeatures: const [FontFeature.tabularFigures()]),
                        ),
                      ),
                      const SizedBox(height: 4),
                      _Lives(h.lives),
                      const SizedBox(height: 8),
                      Text('Level $level   ${h.kmh.round()} km/h', style: Type.title(15, color: Palette.cream).copyWith(shadows: Type.outline)),
                      const SizedBox(height: 8),
                      for (final p in h.powers) _PowerTimer(p, key: ValueKey(p.id)),
                    ],
                  ),
                ),
                const Spacer(),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    GameButton.icon(icon: Icons.pause_rounded, semanticLabel: 'Pause', onPressed: game.pause, size: 18),
                    const SizedBox(height: 6),
                    IgnorePointer(child: CoinCounter(h.coins)),
                    const SizedBox(height: 6),
                    IgnorePointer(child: GiftCounter(h.gifts)),
                  ],
                ),
              ],
            ),
            const IgnorePointer(child: _Toast()),
            IgnorePointer(child: _DriftMeter(h.multiplier)),
            const Spacer(),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                HoldButton(label: 'Drift', size: 82, tone: ButtonTone.red, onDown: () => game.drift(true), onUp: () => game.drift(false)),
                _PowerSlot(h.slot, onUse: game.usePower),
                HoldButton(label: 'Jump', size: 98, tone: ButtonTone.green, onDown: game.jump),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Lives extends StatelessWidget {
  const _Lives(this.lives);
  final int lives;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '$lives lives left',
    child: Row(
      children: [
        for (var i = 0; i < 3; i++)
          AnimatedScale(
            duration: const Duration(milliseconds: 260),
            curve: Curves.elasticOut,
            scale: i < lives ? 1 : .8,
            child: Icon(Icons.favorite_rounded, size: 27, color: i < lives ? const Color(0xFFFF4553) : const Color(0x66FFFFFF), shadows: Type.outline),
          ),
      ],
    ),
  );
}

class _PowerTimer extends StatelessWidget {
  const _PowerTimer(this.p, {super.key});
  final ActivePower p;

  @override
  Widget build(BuildContext context) {
    final info = PowerInfo.find(p.id), low = p.left < 1.5;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: SizedBox.square(
        dimension: 52,
        child: Stack(
          alignment: Alignment.center,
          children: [
            const DecoratedBox(
              decoration: BoxDecoration(color: Palette.shade, shape: BoxShape.circle),
              child: SizedBox.expand(),
            ),
            SizedBox.expand(
              child: Padding(
                padding: const EdgeInsets.all(2.5),
                child: CircularProgressIndicator(value: (p.left / p.total).clamp(0, 1), strokeWidth: 5, color: low ? Palette.red : info.color, backgroundColor: const Color(0x33FFFFFF), strokeCap: StrokeCap.round),
              ),
            ),
            Image.asset(info.image, width: 31),
            Positioned(
              bottom: -1,
              right: 0,
              child: Text('${p.left.ceil()}', semanticsLabel: '${info.name}, ${p.left.ceil()} seconds', style: Type.title(17, color: Palette.cream).copyWith(shadows: Type.outline)),
            ),
          ],
        ),
      ),
    );
  }
}

class _DriftMeter extends StatelessWidget {
  const _DriftMeter(this.multiplier);
  final double multiplier;

  @override
  Widget build(BuildContext context) => AnimatedOpacity(
    duration: const Duration(milliseconds: 140),
    opacity: multiplier > 1.05 ? 1 : 0,
    child: Text(
      'Drift ×${multiplier.toStringAsFixed(1)}',
      style: Type.title(20 + 7 * (multiplier - 1), color: Color.lerp(Palette.cream, Palette.gold, ((multiplier - 1) / 2).clamp(0, 1))!).copyWith(shadows: Type.outline),
    ),
  );
}

/// Pop-up words such as "Close one!".
class _Toast extends ConsumerWidget {
  const _Toast();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (id, text) = ref.watch(toastProvider);
    if (id == 0) return const SizedBox(height: 34);
    return SizedBox(
      height: 34,
      child: TweenAnimationBuilder<double>(
        key: ValueKey(id),
        tween: Tween(begin: 0, end: 1),
        duration: const Duration(milliseconds: 1150),
        builder: (_, t, _) => Opacity(
          opacity: t < .7 ? 1 : (1 - (t - .7) / .3).clamp(0, 1),
          child: Transform.scale(
            scale: Curves.elasticOut.transform((t * 2.2).clamp(0, 1)),
            child: Text(text, style: Type.title(27, color: Palette.gold).copyWith(shadows: Type.outline)),
          ),
        ),
      ),
    );
  }
}

/// Reacts on touch-down, not on release: every millisecond counts in a jump.
class HoldButton extends StatefulWidget {
  const HoldButton({super.key, required this.label, required this.size, required this.tone, required this.onDown, this.onUp, this.child, this.enabled = true});
  final String label;
  final double size;
  final ButtonTone tone;
  final VoidCallback onDown;
  final VoidCallback? onUp;
  final Widget? child;
  final bool enabled;

  @override
  State<HoldButton> createState() => _HoldButtonState();
}

class _HoldButtonState extends State<HoldButton> {
  int? _pointer;

  void _end(PointerEvent e) {
    if (e.pointer != _pointer) return;
    setState(() => _pointer = null);
    widget.onUp?.call();
  }

  @override
  void dispose() {
    if (_pointer != null) widget.onUp?.call();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tone, down = _pointer != null, s = widget.size;
    return Semantics(
      button: true,
      enabled: widget.enabled,
      label: widget.label,
      excludeSemantics: true,
      onTap: widget.enabled ? widget.onDown : null,
      child: Listener(
        behavior: HitTestBehavior.opaque,
        onPointerDown: (e) {
          if (_pointer != null || !widget.enabled) return;
          setState(() => _pointer = e.pointer);
          widget.onDown();
        },
        onPointerUp: _end,
        onPointerCancel: _end,
        child: AnimatedOpacity(
          duration: const Duration(milliseconds: 150),
          opacity: widget.enabled ? 1 : .55,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 60),
            width: s,
            height: s,
            margin: EdgeInsets.only(top: down ? 5 : 0, bottom: down ? 1 : 6),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [t.light, t.base]),
              boxShadow: [
                BoxShadow(color: t.edge, offset: Offset(0, down ? 1 : 6)),
                if (!down) const BoxShadow(color: Color(0x4D200A04), offset: Offset(0, 12), blurRadius: 14),
              ],
            ),
            child: widget.child ?? Text(widget.label, style: Type.title(s * .235, color: t.text)),
          ),
        ),
      ),
    );
  }
}

class _PowerSlot extends StatelessWidget {
  const _PowerSlot(this.slot, {required this.onUse});
  final String? slot;
  final VoidCallback onUse;

  @override
  Widget build(BuildContext context) {
    final info = slot == null ? null : PowerInfo.find(slot!);
    return Column(
      children: [
        if (info != null) Text(info.name, style: Type.title(14, color: Palette.cream).copyWith(shadows: Type.outline)),
        const SizedBox(height: 4),
        HoldButton(
          label: info == null ? 'Power, empty' : 'Use ${info.name}',
          size: 82,
          tone: ButtonTone.gold,
          enabled: info != null,
          onDown: onUse,
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 260),
            transitionBuilder: (c, a) => ScaleTransition(
              scale: CurvedAnimation(parent: a, curve: Curves.elasticOut),
              child: c,
            ),
            child: info == null ? Text('Power', key: const ValueKey(''), style: Type.title(18)) : Image.asset(info.image, key: ValueKey(info.id), width: 56),
          ),
        ),
      ],
    );
  }
}
