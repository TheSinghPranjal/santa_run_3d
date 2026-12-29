import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/router.dart';
import '../../app/theme.dart';
import '../../core/constants/catalog.dart';
import '../../core/services/player_store.dart';
import '../../shared/models/goals.dart';
import '../../shared/models/player_data.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/counters.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';
import '../../shared/widgets/progress_bar.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(playerProvider), done = Achievement.all.where((a) => p.total(a.metric) >= a.target).length;
    Widget fact(String label, String value) => Expanded(
      child: Column(
        children: [
          FittedBox(child: Text(value, style: Type.title(23))),
          Text(label, textAlign: TextAlign.center, style: Type.text(13, color: Palette.inkSoft)),
        ],
      ),
    );
    return FestivePage(
      title: 'Profile',
      children: [
        Panel(
          child: Column(
            children: [
              PlayerAvatar(outfit: p.using(ItemKind.outfit), size: 116),
              const SizedBox(height: 10),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Flexible(child: Text(p.name, overflow: TextOverflow.ellipsis, style: Type.title(28))),
                  IconButton(
                    onPressed: () => showDialog<void>(context: context, builder: (_) => _RenameDialog(p.name)),
                    icon: const Icon(Icons.edit_rounded, color: Palette.inkSoft, size: 21),
                    tooltip: 'Change name',
                  ),
                ],
              ),
              Text('Level ${p.level}', style: Type.title(18, color: Palette.red)),
              const SizedBox(height: 8),
              ProgressBar(p.levelProgress, color: Palette.gold),
              const SizedBox(height: 5),
              Text('${RollingNumber.format(PlayerData.xpFor(p.level + 1) - p.xp)} XP to level ${p.level + 1}', style: Type.text(13, color: Palette.inkSoft)),
              const SizedBox(height: 16),
              Row(children: [fact('Best run', '${RollingNumber.format(p.bestDistance)} m'), fact('Runs', RollingNumber.format(p.total(Metric.runs))), fact('Achievements', '$done/${Achievement.all.length}')]),
            ],
          ),
        ),
        for (final (label, icon, route) in const [
          ('Statistics', Icons.bar_chart_rounded, Routes.statistics),
          ('Achievements', Icons.military_tech_rounded, Routes.achievements),
          ('Best runs', Icons.emoji_events_rounded, Routes.leaderboard),
        ])
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: GameButton(label: label, icon: icon, tone: ButtonTone.cream, expand: true, onPressed: () => Navigator.of(context).pushNamed(route)),
          ),
      ],
    );
  }
}

class _RenameDialog extends ConsumerStatefulWidget {
  const _RenameDialog(this.name);
  final String name;

  @override
  ConsumerState<_RenameDialog> createState() => _RenameDialogState();
}

class _RenameDialogState extends ConsumerState<_RenameDialog> {
  late final _text = TextEditingController(text: widget.name);

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _save() {
    ref.read(playerProvider.notifier).rename(_text.text);
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) => Dialog(
    backgroundColor: Colors.transparent,
    child: Panel(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Your name', style: Type.title(22)),
          const SizedBox(height: 10),
          TextField(controller: _text, maxLength: 16, autofocus: true, textAlign: TextAlign.center, style: Type.title(22), onSubmitted: (_) => _save()),
          const SizedBox(height: 8),
          GameButton(label: 'Save', tone: ButtonTone.green, onPressed: _save),
        ],
      ),
    ),
  );
}
