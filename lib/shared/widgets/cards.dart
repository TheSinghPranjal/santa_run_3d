import 'package:flutter/material.dart';

import '../../app/theme.dart';
import '../../core/constants/catalog.dart';
import '../models/goals.dart';
import 'counters.dart';
import 'festive_page.dart';
import 'game_button.dart';
import 'progress_bar.dart';

/// Round portrait of the equipped Santa.
class PlayerAvatar extends StatelessWidget {
  const PlayerAvatar({super.key, required this.outfit, this.size = 52, this.level});
  final String outfit;
  final double size;
  final int? level;

  @override
  Widget build(BuildContext context) => SizedBox.square(
    dimension: size,
    child: Stack(
      clipBehavior: Clip.none,
      children: [
        Container(
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFF7CC4DE), Color(0xFFFFD49A)]),
            border: Border.all(color: Palette.cream, width: size * .06),
          ),
          child: ClipOval(
            child: OverflowBox(
              maxWidth: size * 2.0,
              maxHeight: size * 2.9,
              alignment: const Alignment(-.12, -.60),
              child: Image.asset(Catalog.find(ItemKind.outfit, outfit).image!, width: size * 2.0),
            ),
          ),
        ),
        if (level != null)
          Positioned(
            right: -size * .10,
            bottom: -size * .06,
            child: Container(
              padding: EdgeInsets.symmetric(horizontal: size * .13, vertical: size * .03),
              decoration: BoxDecoration(color: Palette.red, borderRadius: BorderRadius.circular(99), border: Border.all(color: Palette.cream, width: 2)),
              child: Text('$level', style: Type.title(size * .25, color: Palette.cream)),
            ),
          ),
      ],
    ),
  );
}

/// Picture tile used for outfits, boards and trails.
class CharacterCard extends StatelessWidget {
  const CharacterCard({super.key, required this.item, required this.owned, required this.equipped, required this.selected, required this.onTap});
  final CatalogItem item;
  final bool owned;
  final bool equipped;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: selected,
    label: '${item.name}, ${equipped
        ? 'equipped'
        : owned
        ? 'owned'
        : '${item.price} coins'}',
    excludeSemantics: true,
    child: GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        width: 104,
        padding: const EdgeInsets.all(7),
        decoration: BoxDecoration(
          color: selected ? Palette.cream : const Color(0xD9FFF0D6),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: selected ? Palette.gold : Colors.transparent, width: 3.5),
          boxShadow: const [BoxShadow(color: Color(0x40200A04), offset: Offset(0, 5), blurRadius: 10)],
        ),
        child: Column(
          children: [
            Expanded(
              child: item.image != null
                  ? Image.asset(item.image!, fit: BoxFit.contain)
                  : Center(
                      child: SizedBox(height: 30, width: 76, child: TrailSwatch(item.colors)),
                    ),
            ),
            const SizedBox(height: 4),
            SizedBox(
              height: 22,
              child: Center(
                child: equipped
                    ? Text('Riding', style: Type.title(15, color: Palette.green))
                    : owned
                    ? Text('Owned', style: Type.title(15, color: Palette.inkSoft))
                    : Price(item.price, size: 15),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Painted streak in the colours of a trail.
class TrailSwatch extends StatelessWidget {
  const TrailSwatch(this.colors, {super.key});
  final List<Color> colors;

  @override
  Widget build(BuildContext context) => CustomPaint(painter: _TrailPainter(colors));
}

class _TrailPainter extends CustomPainter {
  _TrailPainter(this.colors);
  final List<Color> colors;

  @override
  void paint(Canvas canvas, Size s) {
    final rect = Offset.zero & s, path = Path()
      ..moveTo(0, s.height * .85)
      ..cubicTo(s.width * .3, s.height * 1.1, s.width * .45, -s.height * .15, s.width, s.height * .3)
      ..cubicTo(s.width * .5, s.height * .35, s.width * .4, s.height * 1.25, 0, s.height * .85);
    final paint = Paint()..shader = LinearGradient(colors: colors).createShader(rect);
    canvas
      ..drawPath(
        path,
        Paint()
          ..shader = LinearGradient(colors: colors).createShader(rect)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 7),
      )
      ..drawPath(path, paint);
  }

  @override
  bool shouldRepaint(_TrailPainter o) => o.colors != colors;
}

class WorldCard extends StatelessWidget {
  const WorldCard({super.key, required this.item, required this.selected, required this.action});
  final CatalogItem item;
  final bool selected;
  final Widget action;

  @override
  Widget build(BuildContext context) => Panel(
    highlight: selected,
    padding: EdgeInsets.zero,
    child: ClipRRect(
      borderRadius: BorderRadius.circular(19),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AspectRatio(aspectRatio: 1.75, child: Image.asset(item.image!, fit: BoxFit.cover, alignment: const Alignment(0, -.25))),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 14, 12),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.name, style: Type.title(22)),
                      const SizedBox(height: 2),
                      Text(item.blurb, style: Type.text(14, color: Palette.inkSoft)),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                action,
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class PowerUpCard extends StatelessWidget {
  const PowerUpCard({super.key, required this.power, required this.level, required this.coins, required this.onUpgrade});
  final PowerInfo power;
  final int level;
  final int coins;
  final VoidCallback onUpgrade;

  @override
  Widget build(BuildContext context) {
    final maxed = level >= PowerInfo.maxLevel, cost = maxed ? 0 : PowerInfo.upgradeCost(level);
    String s(double v) => v == v.roundToDouble() ? '${v.round()}' : v.toStringAsFixed(1);
    return Panel(
      padding: const EdgeInsets.all(12),
      child: Row(
        children: [
          Container(
            width: 74,
            height: 74,
            padding: const EdgeInsets.all(7),
            decoration: BoxDecoration(color: power.color.withValues(alpha: .22), borderRadius: BorderRadius.circular(18)),
            child: Image.asset(power.image),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(power.name, style: Type.title(19)),
                Text(power.effect, style: Type.text(13, color: Palette.inkSoft)),
                const SizedBox(height: 7),
                Row(
                  children: [
                    for (var i = 0; i < PowerInfo.maxLevel; i++)
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 300),
                        margin: const EdgeInsets.only(right: 4),
                        width: 15,
                        height: 9,
                        decoration: BoxDecoration(color: i < level ? power.color : const Color(0x2E8C4A20), borderRadius: BorderRadius.circular(4)),
                      ),
                    const SizedBox(width: 4),
                    Flexible(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(maxed ? '${s(power.duration(level))} s' : '${s(power.duration(level))} to ${s(power.duration(level + 1))} s', maxLines: 1, style: Type.text(13, strong: true)),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          if (maxed)
            Text('Max', style: Type.title(18, color: Palette.green))
          else
            GameButton(label: '', semanticLabel: 'Upgrade ${power.name} for $cost coins', trailing: Price(cost, size: 16), tone: ButtonTone.gold, size: 13, onPressed: coins >= cost ? onUpgrade : null),
        ],
      ),
    );
  }
}

/// A goal with progress and a claim button. Used by missions and achievements.
class MissionCard extends StatelessWidget {
  const MissionCard({super.key, required this.title, this.detail, required this.progress, required this.target, required this.reward, required this.claimed, required this.onClaim});
  final String title;
  final String? detail;
  final int progress;
  final int target;
  final int reward;
  final bool claimed;
  final VoidCallback onClaim;

  factory MissionCard.mission(Mission m, {required int progress, required bool claimed, required VoidCallback onClaim}) =>
      MissionCard(title: m.title, progress: progress, target: m.target, reward: m.reward, claimed: claimed, onClaim: onClaim);

  @override
  Widget build(BuildContext context) {
    final done = progress >= target;
    return Panel(
      highlight: done && !claimed,
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: Type.title(18)),
                if (detail != null) Text(detail!, style: Type.text(14, color: Palette.inkSoft)),
                const SizedBox(height: 8),
                ProgressBar(progress / target, color: done ? Palette.green : Palette.red),
                const SizedBox(height: 4),
                Text('${RollingNumber.format(progress > target ? target : progress)} / ${RollingNumber.format(target)}', style: Type.text(13, color: Palette.inkSoft)),
              ],
            ),
          ),
          const SizedBox(width: 14),
          if (claimed)
            const Icon(Icons.check_circle_rounded, color: Palette.green, size: 40, semanticLabel: 'Claimed')
          else if (done)
            GameButton(label: 'Claim', tone: ButtonTone.green, size: 16, onPressed: onClaim)
          else
            Price(reward, size: 18),
        ],
      ),
    );
  }
}

/// One day on the daily-reward ladder.
class RewardCard extends StatelessWidget {
  const RewardCard({super.key, required this.day, required this.coins, required this.gifts, required this.state, this.wide = false});
  final int day;
  final int coins;
  final int gifts;
  final RewardState state;
  final bool wide;

  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: const Duration(milliseconds: 250),
    padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
    decoration: BoxDecoration(
      color: switch (state) {
        RewardState.claimed => const Color(0x331F8A4A),
        RewardState.today => Palette.gold,
        RewardState.locked => const Color(0x1F8C4A20),
      },
      borderRadius: BorderRadius.circular(16),
    ),
    child: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Text(
          state == RewardState.today ? 'Today' : 'Day $day',
          style: Type.text(13, strong: true, color: state == RewardState.today ? Palette.ink : Palette.inkSoft),
        ),
        const SizedBox(height: 4),
        if (state == RewardState.claimed)
          const SizedBox(height: 44, child: Icon(Icons.check_rounded, color: Palette.green, size: 34))
        else
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Image.asset('assets/images/coin.webp', height: 44),
              if (gifts > 0) Image.asset(day == 7 ? 'assets/images/gift_golden.webp' : 'assets/images/gift_red.webp', height: wide ? 46 : 30),
            ],
          ),
        const SizedBox(height: 4),
        FittedBox(child: Text(gifts > 0 ? '$coins + $gifts gift${gifts > 1 ? 's' : ''}' : '$coins', style: Type.title(16))),
      ],
    ),
  );
}

enum RewardState { claimed, today, locked }

/// Switch row for the settings page.
class SettingsToggle extends StatelessWidget {
  const SettingsToggle({super.key, required this.label, this.detail, required this.value, required this.onChanged});
  final String label;
  final String? detail;
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: Type.text(16, strong: true)),
                if (detail != null) Text(detail!, style: Type.text(13, color: Palette.inkSoft)),
              ],
            ),
          ),
          Switch(
            value: value,
            onChanged: onChanged,
            activeThumbColor: Palette.cream,
            activeTrackColor: Palette.green,
            inactiveThumbColor: Palette.cream,
            inactiveTrackColor: const Color(0x668C4A20),
            trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
          ),
        ],
      ),
    ),
  );
}

class SettingsSlider extends StatelessWidget {
  const SettingsSlider({super.key, required this.label, required this.value, required this.min, required this.max, required this.onChanged, this.format});
  final String label;
  final double value;
  final double min;
  final double max;
  final ValueChanged<double>? onChanged;
  final String Function(double)? format;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const SizedBox(height: 6),
      Row(
        children: [
          Expanded(child: Text(label, style: Type.text(16, strong: true))),
          Text(format?.call(value) ?? '${(value * 100).round()}%', style: Type.text(15, color: Palette.inkSoft)),
        ],
      ),
      Slider(value: value.clamp(min, max), min: min, max: max, onChanged: onChanged, semanticFormatterCallback: format),
    ],
  );
}
