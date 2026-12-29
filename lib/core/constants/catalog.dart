import 'package:flutter/material.dart';

/// Everything that can be unlocked, with its price and level requirement.
/// The ids match the ones in `game_web/src/config.js`.
@immutable
class CatalogItem {
  const CatalogItem({
    required this.id,
    required this.name,
    required this.blurb,
    this.price = 0,
    this.level = 1,
    this.image,
    this.colors = const [],
  });

  final String id;
  final String name;
  final String blurb;

  /// Cost in coins. Zero means it is owned from the start.
  final int price;

  /// Player level needed before it can be bought.
  final int level;
  final String? image;
  final List<Color> colors;

  bool get isFree => price == 0;
}

/// The kinds of unlockable, used as keys in the save file.
enum ItemKind { outfit, board, trail, world }

abstract final class Catalog {
  static const outfits = [
    CatalogItem(id: 'classic', name: 'Classic Santa', blurb: 'The suit that started it all.', image: 'assets/images/santa_classic.webp'),
    CatalogItem(id: 'cool', name: 'Cool Santa', blurb: 'Shades on, whatever the weather.', price: 600, level: 2, image: 'assets/images/santa_cool.webp'),
    CatalogItem(id: 'elf', name: 'Elf Santa', blurb: 'Borrowed from the workshop.', price: 1200, level: 3, image: 'assets/images/santa_elf.webp'),
    CatalogItem(id: 'snow', name: 'Snow Santa', blurb: 'Hard to spot in a blizzard.', price: 2200, level: 5, image: 'assets/images/santa_snow.webp'),
    CatalogItem(id: 'reindeer', name: 'Reindeer Santa', blurb: 'Antlers, and a very red nose.', price: 3600, level: 7, image: 'assets/images/santa_reindeer.webp'),
    CatalogItem(id: 'golden', name: 'Golden Santa', blurb: 'Crowned king of the mountain.', price: 8000, level: 10, image: 'assets/images/santa_golden.webp'),
  ];

  static const boards = [
    CatalogItem(id: 'classic', name: 'Classic Red', blurb: 'Seven plies of holiday maple.', image: 'assets/images/board_classic.webp'),
    CatalogItem(id: 'express', name: 'Christmas Express', blurb: 'Candy stripes, brass trucks.', price: 500, level: 2, image: 'assets/images/board_express.webp'),
    CatalogItem(id: 'ice', name: 'Ice Blade', blurb: 'Glows like a glacier.', price: 1500, level: 4, image: 'assets/images/board_ice.webp'),
    CatalogItem(id: 'golden', name: 'Golden Board', blurb: 'Polished by very patient elves.', price: 3000, level: 6, image: 'assets/images/board_golden.webp'),
    CatalogItem(id: 'neon', name: 'Neon Board', blurb: 'Lights up the night runs.', price: 4500, level: 8, image: 'assets/images/board_neon.webp'),
    CatalogItem(id: 'aurora', name: 'Aurora Board', blurb: 'A slice of the northern sky.', price: 7000, level: 11, image: 'assets/images/board_aurora.webp'),
  ];

  static const trails = [
    CatalogItem(id: 'snow', name: 'Snow Trail', blurb: 'A clean white line.', colors: [Color(0xFFFFFFFF), Color(0xFFCFE9FF)]),
    CatalogItem(id: 'goldSpark', name: 'Golden Spark Trail', blurb: 'Sparks off the edge.', price: 900, level: 3, colors: [Color(0xFFFFE27A), Color(0xFFFF9A2C)]),
    CatalogItem(id: 'rainbow', name: 'Rainbow Trail', blurb: 'Every colour at once.', price: 1800, level: 5, colors: [Color(0xFFFF4F6D), Color(0xFFFFD23F), Color(0xFF4DD06A), Color(0xFF4FC3FF)]),
    CatalogItem(id: 'star', name: 'Magical Star Trail', blurb: 'Leaves stars behind you.', price: 3200, level: 8, colors: [Color(0xFFC9A6FF), Color(0xFF7FF0FF)]),
  ];

  static const worlds = [
    CatalogItem(id: 'tropical', name: 'Lantern Bay', blurb: 'Golden light, palms and waterfalls.', image: 'assets/images/world_tropical.webp'),
    CatalogItem(id: 'snow', name: 'Frostpine Peak', blurb: 'Deep snow, cabins and frozen rivers.', image: 'assets/images/world_snow.webp'),
    CatalogItem(id: 'lagoon', name: 'Moonlit Lagoon', blurb: 'Fireflies and lanterns after dark.', price: 1500, level: 4, image: 'assets/images/world_lagoon.webp'),
    CatalogItem(id: 'aurora', name: 'Aurora Ridge', blurb: 'Night skiing under the northern lights.', price: 3000, level: 7, image: 'assets/images/world_aurora.webp'),
  ];

  static List<CatalogItem> of(ItemKind kind) => switch (kind) {
    ItemKind.outfit => outfits,
    ItemKind.board => boards,
    ItemKind.trail => trails,
    ItemKind.world => worlds,
  };

  static CatalogItem find(ItemKind kind, String id) => of(kind).firstWhere((i) => i.id == id, orElse: () => of(kind).first);
}

/// A power-up and what each upgrade level gives.
@immutable
class PowerInfo {
  const PowerInfo(this.id, this.name, this.effect, this.color, this.base, this.perLevel);

  final String id;
  final String name;
  final String effect;
  final Color color;

  /// Duration in seconds at level 0, and the gain per level. Mirrors config.js.
  final double base;
  final double perLevel;

  String get image => 'assets/images/power_$id.webp';
  double duration(int level) => base + perLevel * level;

  static const maxLevel = 5;
  static int upgradeCost(int level) => const [150, 350, 700, 1300, 2400][level.clamp(0, 4)];

  static const all = [
    PowerInfo('magnet', 'Gift Magnet', 'Pulls in coins and gifts. Upgrades widen its reach.', Color(0xFFFF4F6D), 8, 1.6),
    PowerInfo('shield', 'Snow Shield', 'Takes a crash for you. Levels 2 and 4 add a hit.', Color(0xFF4FBDEB), 14, 2.5),
    PowerInfo('rocket', 'Rocket Boost', 'Top speed, and nothing stands in your way.', Color(0xFFFF8A2C), 4.2, .6),
    PowerInfo('superJump', 'Super Jump', 'Much higher jumps with longer hang time.', Color(0xFF4CC25A), 9, 1.5),
    PowerInfo('wings', 'Santa Wings', 'Glide above every obstacle.', Color(0xFFE9B64A), 6, .9),
    PowerInfo('doubleCoins', 'Double Coins', 'Every coin and gift counts twice.', Color(0xFFF2AE1C), 11, 1.8),
  ];

  static PowerInfo find(String id) => all.firstWhere((p) => p.id == id, orElse: () => all.first);
}
