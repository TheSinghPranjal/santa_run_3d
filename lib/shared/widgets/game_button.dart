import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/audio/ui_audio.dart';

enum ButtonTone {
  red(Color(0xFFEA434C), Palette.red, Palette.redDeep, Palette.cream),
  green(Color(0xFF34B266), Palette.green, Palette.greenDeep, Palette.cream),
  gold(Color(0xFFFFD766), Color(0xFFF2A81E), Palette.goldDeep, Palette.ink),
  cream(Color(0xFFFFFBF2), Color(0xFFF6E2BF), Palette.sandDeep, Palette.ink);

  const ButtonTone(this.light, this.base, this.edge, this.text);
  final Color light;
  final Color base;
  final Color edge;
  final Color text;
}

/// Chunky toy-like button that sinks when pressed.
class GameButton extends ConsumerStatefulWidget {
  const GameButton({super.key, required this.label, required this.onPressed, this.icon, this.tone = ButtonTone.red, this.size = 20, this.expand = false, this.trailing, this.semanticLabel});

  /// Round icon-only version.
  const GameButton.icon({super.key, required IconData this.icon, required this.onPressed, required String this.semanticLabel, this.tone = ButtonTone.cream, this.size = 20}) : label = '', expand = false, trailing = null;

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final ButtonTone tone;
  final double size;
  final bool expand;
  final Widget? trailing;
  final String? semanticLabel;

  @override
  ConsumerState<GameButton> createState() => _GameButtonState();
}

class _GameButtonState extends ConsumerState<GameButton> {
  bool _down = false;

  void _press(bool v) {
    if (widget.onPressed != null) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    final w = widget, on = w.onPressed != null, iconOnly = w.label.isEmpty, depth = w.size * .28, t = w.tone;
    final radius = BorderRadius.circular(iconOnly ? 99 : w.size * .95);
    final child = AnimatedContainer(
      duration: const Duration(milliseconds: 70),
      transform: Matrix4.translationValues(0, _down ? depth * .8 : 0, 0),
      margin: EdgeInsets.only(bottom: depth),
      padding: iconOnly ? EdgeInsets.all(w.size * .55) : EdgeInsets.symmetric(horizontal: w.size * 1.25, vertical: w.size * .62),
      constraints: const BoxConstraints(minHeight: 46, minWidth: 46),
      decoration: BoxDecoration(
        borderRadius: radius,
        gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [t.light, t.base]),
        boxShadow: [
          BoxShadow(color: t.edge, offset: Offset(0, _down ? depth * .2 : depth)),
          if (!_down) const BoxShadow(color: Color(0x40200A04), offset: Offset(0, 12), blurRadius: 16, spreadRadius: -4),
        ],
      ),
      child: Row(
        mainAxisSize: w.expand ? MainAxisSize.max : MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (w.icon != null) Icon(w.icon, size: w.size * 1.25, color: t.text),
          if (w.icon != null && !iconOnly) SizedBox(width: w.size * .4),
          if (!iconOnly)
            Flexible(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(w.label, maxLines: 1, style: Type.title(w.size, color: t.text)),
              ),
            ),
          if (w.trailing != null) ...[SizedBox(width: w.size * .45), w.trailing!],
        ],
      ),
    );
    return Semantics(
      button: true,
      enabled: on,
      label: w.semanticLabel ?? w.label,
      excludeSemantics: true,
      onTap: w.onPressed,
      child: MouseRegion(
        cursor: on ? SystemMouseCursors.click : SystemMouseCursors.basic,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: (_) => _press(true),
          onTapCancel: () => _press(false),
          onTapUp: (_) => _press(false),
          onTap: on
              ? () {
                  ref.read(feedbackProvider)
                    ..play(UiSound.tap)
                    ..light();
                  w.onPressed!();
                }
              : null,
          child: Opacity(opacity: on ? 1 : .5, child: child),
        ),
      ),
    );
  }
}
