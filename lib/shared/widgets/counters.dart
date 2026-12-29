import 'package:flutter/material.dart';

import '../../app/theme.dart';

/// Number that counts up or down to its new value.
class RollingNumber extends StatelessWidget {
  const RollingNumber(this.value, {super.key, required this.style});
  final int value;
  final TextStyle style;

  static String format(int n) {
    final s = n.abs().toString(), b = StringBuffer(n < 0 ? '-' : '');
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 == 0) b.write(',');
      b.write(s[i]);
    }
    return b.toString();
  }

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(end: value.toDouble()),
    duration: const Duration(milliseconds: 450),
    curve: Curves.easeOutCubic,
    builder: (_, v, _) => Text(format(v.round()), style: style.copyWith(fontFeatures: const [FontFeature.tabularFigures()])),
  );
}

class _Counter extends StatelessWidget {
  const _Counter({required this.image, required this.value, required this.label, required this.dark, this.onTap});
  final String image;
  final int value;
  final String label;
  final bool dark;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '$value $label',
    button: onTap != null,
    excludeSemantics: true,
    child: GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.fromLTRB(6, 5, 13, 5),
        decoration: BoxDecoration(color: dark ? Palette.shade : Palette.cream, borderRadius: BorderRadius.circular(99)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image.asset(image, width: 25, height: 25, filterQuality: FilterQuality.medium),
            const SizedBox(width: 6),
            RollingNumber(value, style: Type.title(18, color: dark ? Palette.cream : Palette.ink)),
          ],
        ),
      ),
    ),
  );
}

class CoinCounter extends StatelessWidget {
  const CoinCounter(this.value, {super.key, this.dark = true, this.onTap});
  final int value;
  final bool dark;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => _Counter(image: 'assets/images/coin.webp', value: value, label: 'coins', dark: dark, onTap: onTap);
}

class GiftCounter extends StatelessWidget {
  const GiftCounter(this.value, {super.key, this.dark = true, this.onTap});
  final int value;
  final bool dark;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => _Counter(image: 'assets/images/gift_red.webp', value: value, label: 'gifts', dark: dark, onTap: onTap);
}

/// A price, with the coin next to it.
class Price extends StatelessWidget {
  const Price(this.coins, {super.key, this.size = 18, this.color = Palette.ink});
  final int coins;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Image.asset('assets/images/coin.webp', width: size * 1.2, height: size * 1.2, semanticLabel: 'coins'),
      SizedBox(width: size * .25),
      Text(RollingNumber.format(coins), style: Type.title(size, color: color)),
    ],
  );
}
