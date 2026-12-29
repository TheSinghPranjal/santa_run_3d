import 'package:flutter/material.dart';

/// Colours taken from the game itself: coat red, lantern gold, bay teal, sand.
abstract final class Palette {
  static const red = Color(0xFFD4202A);
  static const redDeep = Color(0xFF8C1019);
  static const green = Color(0xFF1F8A4A);
  static const greenDeep = Color(0xFF0D4F28);
  static const gold = Color(0xFFFFC53A);
  static const goldDeep = Color(0xFFB06C0C);
  static const cream = Color(0xFFFFF6E6);
  static const sand = Color(0xFFF8DFB8);
  static const sandDeep = Color(0xFFC99C63);
  static const ink = Color(0xFF3B1A12);
  static const inkSoft = Color(0xFF7A5140);
  static const night = Color(0xFF14365E);
  static const shade = Color(0x8C2A120C);
}

abstract final class Type {
  static const display = 'Lilita';
  static const body = 'Nunito';

  static TextStyle title(double size, {Color color = Palette.ink}) => TextStyle(fontFamily: display, fontSize: size, height: 1.05, color: color, letterSpacing: .2);

  static TextStyle text(double size, {Color color = Palette.ink, bool strong = false}) =>
      TextStyle(fontFamily: body, fontSize: size, height: 1.35, color: color, fontWeight: strong ? FontWeight.w800 : FontWeight.w600);

  /// Numbers over the 3D view need an edge to stay readable on sand and snow.
  static const outline = [Shadow(color: Color(0x99301008), offset: Offset(0, 2.5), blurRadius: 0), Shadow(color: Color(0x66301008), blurRadius: 9)];
}

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: Palette.red, primary: Palette.red, secondary: Palette.gold, surface: Palette.cream, onSurface: Palette.ink);
  return ThemeData(
    colorScheme: scheme,
    fontFamily: Type.body,
    scaffoldBackgroundColor: Colors.transparent,
    splashFactory: InkSparkle.splashFactory,
    sliderTheme: const SliderThemeData(
      activeTrackColor: Palette.red,
      inactiveTrackColor: Color(0x33A0522D),
      thumbColor: Palette.red,
      overlayColor: Color(0x22D4202A),
      trackHeight: 8,
    ),
  );
}
