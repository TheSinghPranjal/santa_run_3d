import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/audio/ui_audio.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';
import '../gameplay/game_controller.dart';
import 'garage_screen.dart';

/// Character, skateboard and trail selection. Tapping a card tries it on the
/// live model straight away, owned or not.
class SelectionScreen extends ConsumerStatefulWidget {
  const SelectionScreen({super.key, required this.kind});
  final ItemKind kind;

  @override
  ConsumerState<SelectionScreen> createState() => _SelectionScreenState();
}

class _SelectionScreenState extends ConsumerState<SelectionScreen> {
  late String _picked = ref.read(playerProvider).using(widget.kind);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _preview(view: true));
  }

  void _preview({bool view = false}) {
    if (!mounted) return;
    final k = widget.kind;
    ref
        .read(gameProvider.notifier)
        .preview(
          view: view
              ? switch (k) {
                  ItemKind.board => 'board',
                  ItemKind.trail => 'trail',
                  _ => 'garage',
                }
              : null,
          outfit: k == ItemKind.outfit ? _picked : null,
          board: k == ItemKind.board ? _picked : null,
          trail: k == ItemKind.trail ? _picked : null,
        );
  }

  @override
  Widget build(BuildContext context) {
    final p = ref.watch(playerProvider), store = ref.read(playerProvider.notifier), k = widget.kind, item = Catalog.find(k, _picked);
    final owned = p.owns(k, item.id), equipped = p.using(k) == item.id, block = store.blockReason(item);
    return SceneScaffold(
      title: switch (k) {
        ItemKind.outfit => 'Choose Santa',
        ItemKind.board => 'Choose a board',
        ItemKind.trail => 'Choose a trail',
        ItemKind.world => 'Choose a world',
      },
      coins: p.coins,
      child: Column(
        children: [
          SizedBox(
            height: 148,
            child: ListView(
              scrollDirection: Axis.horizontal,
              clipBehavior: Clip.none,
              children: [
                for (final i in Catalog.of(k))
                  Padding(
                    padding: const EdgeInsets.only(right: 10, bottom: 8),
                    child: CharacterCard(
                      item: i,
                      owned: p.owns(k, i.id),
                      equipped: p.using(k) == i.id,
                      selected: i.id == _picked,
                      onTap: () {
                        ref.read(feedbackProvider).play(UiSound.tap);
                        setState(() => _picked = i.id);
                        _preview();
                      },
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 6),
          Panel(
            margin: EdgeInsets.zero,
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.name, style: Type.title(22)),
                      const SizedBox(height: 2),
                      Text(owned || block == null ? item.blurb : block, style: Type.text(14, color: owned || block == null ? Palette.inkSoft : Palette.red, strong: !owned && block != null)),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                if (equipped)
                  Text('Riding', style: Type.title(20, color: Palette.green))
                else if (owned)
                  GameButton(label: 'Ride', tone: ButtonTone.green, size: 20, onPressed: () => store.equip(k, item.id))
                else
                  GameButton(
                    label: 'Buy',
                    tone: ButtonTone.gold,
                    size: 18,
                    trailing: Price(item.price, size: 17),
                    onPressed: block != null
                        ? null
                        : () {
                            if (store.buy(k, item)) {
                              ref.read(feedbackProvider)
                                ..play(UiSound.unlock)
                                ..heavy();
                            }
                          },
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
