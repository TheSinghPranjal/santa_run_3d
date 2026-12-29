import 'package:flutter/material.dart';

import '../../app/theme.dart';

class Logo extends StatelessWidget {
  const Logo({super.key, this.size = 66});
  final double size;

  @override
  Widget build(BuildContext context) {
    Widget line(String t, double s, Color fill, Color edge) => Stack(
      children: [
        for (final d in [Offset(0, s * .10), Offset(0, s * .05)])
          Transform.translate(
            offset: d,
            child: Text(t, style: Type.title(s, color: edge)),
          ),
        Text(
          t,
          style: TextStyle(
            fontFamily: Type.display,
            fontSize: s,
            height: 1.05,
            letterSpacing: .2,
            foreground: Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = s * .10
              ..strokeJoin = StrokeJoin.round
              ..color = edge,
          ),
        ),
        Text(t, style: Type.title(s, color: fill)),
      ],
    );
    return Semantics(
      header: true,
      label: 'Santa Skate 3D',
      excludeSemantics: true,
      child: FittedBox(
        child: Column(
          children: [
            Transform.rotate(angle: -.045, child: line('Santa', size, Palette.cream, Palette.redDeep)),
            Transform.translate(
              offset: Offset(0, -size * .16),
              child: Transform.rotate(angle: -.045, child: line('Skate 3D', size * 1.12, Palette.gold, Palette.redDeep)),
            ),
          ],
        ),
      ),
    );
  }
}
