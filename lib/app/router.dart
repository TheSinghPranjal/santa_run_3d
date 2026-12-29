import 'package:flutter/material.dart';

import '../core/constants/catalog.dart';
import '../features/gameplay/gameplay_screen.dart';
import '../features/garage/garage_screen.dart';
import '../features/garage/selection_screen.dart';
import '../features/home/home_screen.dart';
import '../features/leaderboard/leaderboard_screen.dart';
import '../features/missions/daily_rewards_screen.dart';
import '../features/missions/missions_screen.dart';
import '../features/powerups/power_shop_screen.dart';
import '../features/profile/achievements_screen.dart';
import '../features/profile/profile_screen.dart';
import '../features/profile/statistics_screen.dart';
import '../features/settings/settings_screen.dart';
import '../features/shop/coin_shop_screen.dart';
import '../features/splash/splash_screen.dart';
import '../features/worlds/world_screen.dart';

abstract final class Routes {
  static const splash = '/';
  static const home = '/home';
  static const play = '/play';
  static const garage = '/garage';
  static const santas = '/garage/santa';
  static const boards = '/garage/board';
  static const trails = '/garage/trail';
  static const powers = '/powers';
  static const missions = '/missions';
  static const rewards = '/rewards';
  static const worlds = '/worlds';
  static const settings = '/settings';
  static const profile = '/profile';
  static const statistics = '/profile/statistics';
  static const achievements = '/profile/achievements';
  static const leaderboard = '/leaderboard';
  static const shop = '/shop';
}

Route<void> onGenerateRoute(RouteSettings settings) {
  // See-through pages show the live 3D scene underneath.
  final (Widget page, bool opaque) = switch (settings.name) {
    Routes.home => (const HomeScreen(), false),
    Routes.play => (const GameplayScreen(), false),
    Routes.garage => (const GarageScreen(), false),
    Routes.santas => (const SelectionScreen(kind: ItemKind.outfit), false),
    Routes.boards => (const SelectionScreen(kind: ItemKind.board), false),
    Routes.trails => (const SelectionScreen(kind: ItemKind.trail), false),
    Routes.powers => (const PowerShopScreen(), true),
    Routes.missions => (const MissionsScreen(), true),
    Routes.rewards => (const DailyRewardsScreen(), true),
    Routes.worlds => (const WorldScreen(), true),
    Routes.settings => (const SettingsScreen(), true),
    Routes.profile => (const ProfileScreen(), true),
    Routes.statistics => (const StatisticsScreen(), true),
    Routes.achievements => (const AchievementsScreen(), true),
    Routes.leaderboard => (const LeaderboardScreen(), true),
    Routes.shop => (const CoinShopScreen(), true),
    _ => (const SplashScreen(), false),
  };
  return PageRouteBuilder<void>(
    settings: settings,
    opaque: opaque,
    transitionDuration: const Duration(milliseconds: 260),
    reverseTransitionDuration: const Duration(milliseconds: 200),
    pageBuilder: (_, _, _) => page,
    transitionsBuilder: (_, animation, secondary, child) {
      final curved = CurvedAnimation(parent: animation, curve: Curves.easeOutCubic);
      final fade = FadeTransition(
        opacity: curved,
        child: ScaleTransition(scale: Tween(begin: .97, end: 1.0).animate(curved), child: child),
      );
      // A see-through page would show the one below it, so that one fades out.
      return FadeTransition(opacity: Tween(begin: 1.0, end: 0.0).animate(CurvedAnimation(parent: secondary, curve: const Interval(0, .5))), child: fade);
    },
  );
}
