import 'package:flutter/material.dart';

import '../../app/theme.dart';

/// Candy-cane progress bar.
class ProgressBar extends StatelessWidget {
  const ProgressBar(this.value, {super.key, this.color = Palette.red, this.height = 14, this.stripes = true, this.track = const Color(0x2E8C4A20)});
  final double value;
  final Color color;
  final double height;
  final bool stripes;
  final Color track;

  @override
  Widget build(BuildContext context) => Semantics(
    value: '${(value.clamp(0, 1) * 100).round()}%',
    child: ClipRRect(
      borderRadius: BorderRadius.circular(height),
      child: ColoredBox(
        color: track,
        child: SizedBox(
          height: height,
          width: double.infinity,
          child: TweenAnimationBuilder<double>(
            tween: Tween(end: value.clamp(0, 1).toDouble()),
            duration: const Duration(milliseconds: 500),
            curve: Curves.easeOutCubic,
            builder: (_, v, _) => CustomPaint(painter: _BarPainter(v, color, stripes)),
          ),
        ),
      ),
    ),
  );
}

class _BarPainter extends CustomPainter {
  _BarPainter(this.v, this.color, this.stripes);
  final double v;
  final Color color;
  final bool stripes;

  @override
  void paint(Canvas canvas, Size s) {
    if (v <= 0) return;
    final r = RRect.fromRectAndRadius(Rect.fromLTWH(0, 0, (s.width * v).clamp(s.height, s.width), s.height), Radius.circular(s.height));
    canvas.save();
    canvas.clipRRect(r);
    canvas.drawRRect(r, Paint()..color = color);
    if (stripes) {
      final p = Paint()
        ..color = const Color(0x40FFFFFF)
        ..strokeWidth = s.height * .5;
      for (var x = -s.height; x < s.width; x += s.height * 1.3) {
        canvas.drawLine(Offset(x, s.height * 1.2), Offset(x + s.height * 1.4, -s.height * .2), p);
      }
    }
    canvas.drawRect(Rect.fromLTWH(0, 0, s.width, s.height * .32), Paint()..color = const Color(0x33FFFFFF));
    canvas.restore();
  }

  @override
  bool shouldRepaint(_BarPainter o) => o.v != v || o.color != color;
}
