import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/audio/ui_audio.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';

/// Coins without real money: a free chest every four hours, and a trading post
/// for the gifts picked up on the mountain.
class CoinShopScreen extends ConsumerStatefulWidget {
  const CoinShopScreen({super.key});

  @override
  ConsumerState<CoinShopScreen> createState() => _CoinShopScreenState();
}

class _CoinShopScreenState extends ConsumerState<CoinShopScreen> {
  static const _trades = [(5, 60, 'gift_red'), (20, 280, 'gift_blue'), (60, 950, 'gift_golden')];
  static const _tokenCost = 200;
  late final Timer _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));

  @override
  void initState() {
    super.initState();
    _tick;
  }

  @override
  void dispose() {
    _tick.cancel();
    super.dispose();
  }

  void _done(bool ok) => ref.read(feedbackProvider).play(ok ? UiSound.reward : UiSound.deny);

  @override
  Widget build(BuildContext context) {
    final p = ref.watch(playerProvider), store = ref.read(playerProvider.notifier), wait = store.chestIn;
    String two(int n) => '$n'.padLeft(2, '0');
    return FestivePage(
      title: 'Coin shop',
      showGifts: true,
      children: [
        Panel(
          highlight: wait == Duration.zero,
          child: Row(
            children: [
              Image.asset('assets/images/gift_glowing.webp', width: 78),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Free chest', style: Type.title(21)),
                    Text(wait == Duration.zero ? '${PlayerStore.chestCoins} coins, ready now' : 'Ready in ${wait.inHours}:${two(wait.inMinutes % 60)}:${two(wait.inSeconds % 60)}', style: Type.text(14, color: Palette.inkSoft)),
                  ],
                ),
              ),
              GameButton(label: 'Open', tone: ButtonTone.green, size: 18, onPressed: wait == Duration.zero ? () => _done(store.openChest()) : null),
            ],
          ),
        ),
        const SectionTitle('Trade gifts for coins'),
        for (final (gifts, coins, image) in _trades)
          Panel(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Image.asset('assets/images/$image.webp', width: 54),
                const SizedBox(width: 10),
                Expanded(child: Text('$gifts gifts', style: Type.title(20))),
                GameButton(label: '', semanticLabel: 'Trade $gifts gifts for $coins coins', trailing: Price(coins, size: 17), tone: ButtonTone.gold, size: 15, onPressed: p.gifts >= gifts ? () => _done(store.tradeGifts(gifts, coins)) : null),
              ],
            ),
          ),
        const SectionTitle('Second chances'),
        Panel(
          child: Row(
            children: [
              const Icon(Icons.favorite_rounded, color: Palette.red, size: 48),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Revive token', style: Type.title(20)),
                    Text('Gets you back up after a wipeout. You have ${p.reviveTokens}.', style: Type.text(14, color: Palette.inkSoft)),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              GameButton(label: '', semanticLabel: 'Buy a revive token for $_tokenCost coins', trailing: const Price(_tokenCost, size: 17), tone: ButtonTone.gold, size: 15, onPressed: p.coins >= _tokenCost ? () => _done(store.buyReviveToken(_tokenCost)) : null),
            ],
          ),
        ),
      ],
    );
  }
}
